import {createHash,randomUUID} from 'node:crypto'
import type {Request} from 'express'
import type {PoolClient} from 'pg'
import {can} from '../../shared/access.js'
import {calendarDate,plusDays} from '../../shared/dates.js'
import {formPermission} from '../../shared/permissions.js'
import type {RecordData} from '../../shared/rehearsal.js'
import {seriesSummary} from '../../shared/series.js'
import type {User} from '../../shared/types.js'
import {caseName,type PracticeCase} from '../../shared/workshop.js'
import {readModuleAmendments} from '../archive.js'
import {ApiError,audit} from '../helpers.js'
import {insertPatient,newPatient} from '../patients.js'
import {identityCheck} from '../record-identity.js'
import {readCatalog,matchesCatalog} from './catalog.js'
import {activeModule,insertModuleEntry,parseEntry} from './entries.js'
import {readAppointments,readEntries} from './series.js'

const mod='physiotherapy'
const trusted=readCatalog().get(mod)
async function permissions(db:PoolClient,user?:User,write=false) {
  const manifest=await activeModule(db,mod,write?'entries:write':'entries:read')
  if(!matchesCatalog(manifest,trusted) || manifest.version!=='1.1.0')
    throw new ApiError(409,'Für diesen Praxisablauf ist Physiotherapie 1.1.0 aus dem lokalen Katalog erforderlich.')
  const rights=['core.patients.read','core.records.read','core.calendar.read','core.users.manage',
    ...manifest.forms.map(f=>formPermission(mod,f.id,'read'))]
  if(write) rights.push('core.patients.write','core.calendar.manage',mod+'.series.schedule','core.records.write',formPermission(mod,'series','write'))
  if(user && rights.some(p=>!can(user,p))) throw new ApiError(403,'Rechte zur Prüfung des Praxisablaufs fehlen.')
  return manifest
}

// Neither the patient nor the control series can be supplied by a client.
export async function prepareCase(db:PoolClient,req:Request,user:User,run:RecordData,
  value:Pick<PracticeCase,'device'|'observer'>) {
  const manifest=await permissions(db,user,true)
  const cases=run.cases ??= []
  if(cases.some(c=>c.device===value.device || c.observer===value.observer))
    throw new ApiError(409,'Gerät und Prüfkürzel dürfen je Durchlauf nur einmal verwendet werden.')
  const patientId=randomUUID()
  const person=newPatient.parse({firstName:'Maja',lastName:caseName(patientId),birthDate:'1996-02-13'})
  await identityCheck(db,req,person)
  await insertPatient(db,person,patientId)
  await audit(db,user.id,'patient.created',patientId,patientId)
  const {fields}=parseEntry(manifest,{formId:'series',values:{
    title:'Kontrollserie B',units:3,treatment:'Manuelle Therapie',prescribed:plusDays(calendarDate(),-49),
  }})
  const control=await insertModuleEntry(db,user,mod,patientId,'series',fields)
  cases.push({patientId,controlId:control.id,observer:value.observer,device:value.device,startedAt:new Date().toISOString()})
}

async function inspect(db:PoolClient,item:PracticeCase,forms:string[]) {
  const {patientId,controlId}=item
  const entries=await readEntries(db,mod,[patientId],true)
  const orders=entries.filter(e=>e.formId==='series')
  const primary=orders.length===2 ? orders.find(o=>o.id!==controlId) : undefined
  const control=orders.find(o=>o.id===controlId)
  const all=await readAppointments(db,orders.map(o=>o.id))
  const notes=await readModuleAmendments(db,patientId,mod,forms)
  const waiting=await db.query('SELECT id FROM calendar_waitlist WHERE series_id=$1',[controlId])
  const slots=all.filter(a=>a.seriesId===primary?.id)
  const original=slots.filter(a=>!a.replacesId)
  const replacement=slots.find(a=>a.replacesId && a.replacesId===original[1]?.id && !a.cancelledAt)
  const related=entries.filter(e=>primary && e.values.series===primary.id)
  const sessions=related.filter(e=>e.formId==='session')
  const sessionAt=(id?:string)=>id ? sessions.find(e=>e.values.appointment===id ||
    related.some(p=>p.formId==='proof' && p.values.session===e.id && p.values.appointment===id)) : undefined
  const first=sessionAt(original[0]?.id)
  const sub=sessionAt(replacement?.id)
  // Compare times in PostgreSQL at original precision. A later grant cannot prove past access.
  const grants=sub ? (await db.query(`SELECT g.id,g.revoked_at,
      u.coverage_only AND g.created_at<=e.created_at AND g.starts_at<=e.created_at AND g.ends_at>e.created_at
        AND (g.revoked_at IS NULL OR g.revoked_at>=e.created_at) AS valid,
      g.revoked_at IS NULL AND g.ends_at>now() AS outstanding
    FROM module_entries e JOIN coverage_grants g ON e.patient_id=g.patient_id AND e.author_id=g.user_id
      JOIN users u ON u.id=g.user_id WHERE e.id=$1 ORDER BY g.id`,[sub.id])).rows : []
  const summary=primary && seriesSummary(primary,entries,all)
  const substitute=!!sub && !!first && sub.authorId===replacement?.userId &&
    sub.authorId!==first.authorId && grants.some(g=>g.valid)
  const has=(id:string)=>related.some(e=>e.formId===id)
  const checks={
    order:summary?.units===6,
    slots:original.length===6 && slots.every(a=>!!a.room && !!a.userId),
    first:!!(first?.values.goal && first.values.notes && first.values.exercises && first.authorId===original[0]?.userId),
    replacement:!!replacement && slots.length===7 && !!original[1]?.cancelledAt && slots.filter(a=>a.cancelledAt).length===1,
    substitute,
    addendum:!!sub && notes.some(n=>n.entryId===sub.id && n.kind==='addendum'),
    ended:substitute && !grants.some(g=>g.outstanding),
    course:has('plan') && has('interim') && sessions.length===6,
    finish:has('report') && summary?.status==='Abgeschlossen' && summary.confirmed===6 &&
      !summary.extra && !summary.missing && !summary.planned,
    control:control?.values.units===3 && !all.some(a=>a.seriesId===controlId) && !waiting.rowCount &&
      !entries.some(e=>e.values.series===controlId) && !notes.some(n=>n.entryId===controlId),
  }
  // Bind the confirmation to evidence references, never put clinical text into the protocol.
  const hash=createHash('sha256').update(JSON.stringify([patientId,controlId,entries.map(e=>e.id),
    all.map(a=>[a.id,a.revision]),notes.map(n=>n.id),grants,checks])).digest('hex')
  return {checks,hash,confirmed:summary?.confirmed ?? 0,seriesId:primary?.id}
}

// Omitting the actor is reserved for the internal pilot readiness check.
// Only transient copies carry live measurements. The signed-off hash is persisted separately.
export async function refreshCases(db:PoolClient,run:RecordData,user?:User) {
  if(!run.cases?.length) return
  for(const item of run.cases) delete item.live
  let manifest
  try { manifest=await permissions(db,user) }
  catch(e) {
    if(e instanceof ApiError && (e.status===403 || e.status===409)) return
    throw e
  }
  for(const item of run.cases) item.live=await inspect(db,item,manifest.forms.map(f=>f.id))
}
