import {eventFor,openSource,sealSource,writePrivate} from './document-scope.js'
import {isRemedies} from '../shared/remedies.js'
import {createHash, randomUUID} from 'node:crypto'
import type {Request} from 'express'
import type {PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import {formPermission} from '../shared/modules.js'
import {appointmentTypes} from '../shared/types.js'
import {insertAppointment} from './appointments.js'
import {day} from './calendar-day.js'
import {treatmentTime} from './clinical.js'
import {open, sealJson} from './data-protection.js'
import {searchTerms} from './directory.js'
import {checkDocument, documentMime} from './document-check.js'
import {encrypt} from './documents.js'
import {ApiError, audit} from './helpers.js'
import {activeModule, insertModuleEntry, parseEntry} from './modules/entries.js'
import {lockSchedule, validateSeriesEntry} from './modules/series.js'
import {validateQuotaEntry} from './modules/quota.js'
import {hasGoalContext,validateGoalEntry} from './modules/goals.js'
import {validateSpeechEntry} from './modules/speech.js'
import {insertEntry, insertPatient, newPatient} from './patients.js'
import {identityCheck} from './record-identity.js'

export const sourceId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/)
export const hash = z.string().regex(/^[0-9a-f]{64}$/)
const time = z.iso.time({precision:-1})
const ref = {key:sourceId, patient:sourceId}
const schema = z.discriminatedUnion('kind',[
  newPatient.extend({kind:z.literal('patient'), key:sourceId}),
  z.strictObject({...ref, kind:z.literal('entry'), title:z.string().trim().min(1).max(200),
    content:z.string().trim().min(1).max(30000), treatedAt:treatmentTime}),
  z.strictObject({...ref, kind:z.literal('appointment'), staff:z.email().max(254), series:sourceId.optional(),
    type:z.enum(appointmentTypes), date:day, start:time, end:time, room:z.string().trim().max(100),
    notes:z.string().trim().max(2000).default('')}),
  z.strictObject({...ref, kind:z.literal('document'),scope:z.literal('confidential').optional(),filename:z.string().trim().min(1).max(180)
    .regex(/^[^\p{Cc}\p{Cf}/\\:]+$/u).refine(name=>Buffer.byteLength(name)<=256),
    base64:z.string().min(1), sha256:hash}),
  z.strictObject({...ref, kind:z.literal('module'), module:sourceId, version:z.string().max(64), form:sourceId,
    values:z.record(sourceId,z.union([z.string(),z.number()]))}),
])
type RecordInput = z.infer<typeof schema>
type Document = Extract<RecordInput,{kind:'document'}>
export type Target = {
  kind:RecordInput['kind']
  id:string
  patient:string
  staff?:string
  module?:string
  form?:string
  verifiedSha256?:string
}
export type Known = Map<string,Target>
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')

function requireReference(known:Known,key:unknown,kind:Target['kind'],patient?:string,module?:string,form?:string) {
  const match=typeof key==='string' && known.get(key)
  if (!match || match.kind!==kind || (patient && match.patient!==patient) ||
      (module && match.module!==module) || (form && match.form!==form)) {
    throw new ApiError(400,'Bezug fehlt oder ist nicht eindeutig. Person, Formular und Reihenfolge der Quelle prüfen.')
  }
  return match.id
}

// Recheck the stored original on both the first and all subsequent runs.
async function verifyFile(db:PoolClient,id:string,patient:string,expected:string,scope?:'confidential') {
  const {rows:[file]}=await db.query(`SELECT sha256,bytes,encrypted,protected_source,review_state,revision FROM chart_documents
    WHERE id=$1 AND patient_id=$2 FOR SHARE`,[id,patient])
  if (!file) throw new ApiError(409,'Dokumentzuordnung hat sich geändert. Original und Historie überprüfen.')
  const source=openSource(['source',patient,id,file.review_state,file.revision].join('/'),file.protected_source)
  if((typeof source==='string'?undefined:source.scope)!==scope) throw new ApiError(409,'Dokumentbereich stimmt nicht überein.')
  const bytes=open('document/'+patient+'/'+id,file.encrypted.subarray(284))
  const actual=digest(bytes)
  if (actual!==expected || actual!==file.sha256 || bytes.length!==file.bytes) {
    // An inconsistent database is never an ordinary source problem.
    throw new Error('Integritätsprüfung des gespeicherten Originals fehlgeschlagen.')
  }
  return actual
}

async function insertFile(db:PoolClient,row:Document,patient:string,actor:string,id:string,source:string) {
  const data=Buffer.from(row.base64,'base64')
  if (data.toString('base64')!==row.base64 || digest(data)!==row.sha256) {
    throw new ApiError(400,'Prüfsumme oder Kodierung stimmt nicht. Originaldatei erneut exportieren.')
  }
  const mime=documentMime(data)
  if (!mime || checkDocument(data,row.filename,mime)) {
    throw new ApiError(400,'Dateiprüfung fehlgeschlagen. Unverändertes PDF, PNG oder JPEG prüfen.')
  }
  const provenance=sealSource(['source',patient,id,'pending',1].join('/'),'Übernahme · '+source+'/'+row.key,row.scope)
  await db.query(`INSERT INTO chart_documents
    (id,patient_id,author_id,mime,bytes,encrypted,series_id,sha256,protected_source)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[id,patient,actor,mime,data.length,
    encrypt(patient,id,row.filename,data),randomUUID(),row.sha256,provenance])
  await audit(db,actor,eventFor(row.scope,'received'),id,patient)
}

async function storeForm(db:PoolClient,req:Request,row:Extract<RecordInput,{kind:'module'}>,
    patient:string,id:string,known:Known) {
  const manifest=await activeModule(db,row.module,'entries:write')
  if (manifest.version!==row.version) throw new ApiError(409,'Modulversion weicht ab. Zuordnung für die aktive Fassung prüfen.')
  const form=manifest.forms.find(f=>f.id===row.form)
  if (!form) throw new ApiError(400,'Formular fehlt. Modul und Formularversion prüfen.')
  if (manifest.id==='hmv' || isRemedies(manifest)) throw new ApiError(409,'Heilmittel-Prüfläufe können nicht importiert werden.')
  if (manifest.reservations) throw new ApiError(409,'Platzvergabe und Rückmeldungen müssen im Modul bestätigt werden.')
  if (manifest.invoicing && form.id!=='service') {
    throw new ApiError(409,'Nur Leistungen lassen sich übernehmen. Rechnungs- und Zahlungsvorgänge erfordern die Privatabrechnung.')
  }
  if (!manifest.permissions.includes('entries:read') || !can(req.user,formPermission(row.module,row.form,'write')) ||
      !can(req.user,formPermission(row.module,row.form,'read')) || !hasGoalContext(req.user,manifest,row.form)) {
    throw new ApiError(403,'Keine Berechtigung für dieses Formular.')
  }
  const values={...row.values}
  for (const field of form.fields) {
    if (field.type!=='reference' || values[field.id]===undefined || values[field.id]==='') continue
    if (!can(req.user,formPermission(row.module,field.formId,'read'))) throw new ApiError(403,'Keine Leseberechtigung für Verweise.')
    values[field.id]=requireReference(known,values[field.id],'module',patient,row.module,field.formId)
  }
  if (manifest.series && (row.form==='session' || row.form==='proof') && values.appointment) {
    values.appointment=requireReference(known,values.appointment,'appointment',patient)
  }
  const {fields}=parseEntry(manifest,{formId:row.form,values})
  if (manifest.series) await validateSeriesEntry(db,req.user,manifest,patient,row.form,fields,id)
  if (manifest.quotaSeries) await validateQuotaEntry(db,req.user,manifest,patient,row.form,fields)
  if (manifest.goalSeries) await validateGoalEntry(db,req.user,manifest,patient,row.form,fields)
  await validateSpeechEntry(db,manifest,patient,row.form,fields,undefined,true)
  await insertModuleEntry(db,req.user,row.module,patient,row.form,fields,id)
}

const tables={patient:'patients',appointment:'appointments',entry:'chart_entries',module:'module_entries'} as const
export async function transfer(db:PoolClient,req:Request,raw:unknown,known:Known,source:string,
    previewRow:number|undefined,previous?:Target):Promise<Target> {
  const row=schema.parse(raw)
  const {kind}=row
  const actor=req.user.id
  const id=previous?.id ?? randomUUID()
  const patient=kind==='patient' ? id : requireReference(known,row.patient,'patient')
  const target:Target={kind,id,patient}
  if (kind==='module') Object.assign(target,{module:row.module,form:row.form})
  if(kind==='document' && row.scope && !writePrivate(req.user)) throw new ApiError(403,'Keine Rechte für vertrauliche Dokumente.')
  if (previous) {
    if (previous.kind!==kind || previous.patient!==patient) {
      throw new ApiError(409,'Frühere Zuordnung weicht ab. Ausgangsdaten abgleichen.')
    }
    if (kind==='document') target.verifiedSha256=await verifyFile(db,id,patient,row.sha256,row.scope)
    else {
      const field=kind==='patient'?'id':'patient_id'
      const match=await db.query('SELECT id FROM '+tables[kind]+' WHERE id=$1 AND '+field+'=$2 FOR SHARE',[id,patient])
      if (!match.rowCount) throw new ApiError(409,'Früheres Ziel fehlt. Historie vor erneuter Übernahme prüfen.')
    }
    return target
  }

  switch (kind) {
    case 'patient': {
      const {kind:_kind,key:_key,...input}=row
      await identityCheck(db,req,input)
      if (previewRow) {
        // A rolled-back nextval() still consumes a GDT number. Use a private
        // negative placeholder, visible only inside this preview savepoint.
        await db.query(`INSERT INTO patients (id,gdt_number,protected_data,search_terms)
          OVERRIDING SYSTEM VALUE VALUES ($1,$2,$3,$4)`,
        [id,-previewRow,sealJson('patient/'+id,input),searchTerms(input)])
      } else {
        await insertPatient(db,input,id)
        await audit(db,actor,'patient.created',id,patient)
      }
      break
    }
    case 'appointment': {
      const {rows:[staff]}=await db.query('SELECT id FROM users WHERE email=$1 AND active',[row.staff])
      if (!staff) throw new ApiError(400,'Betreuung fehlt. E-Mail-Adresse und aktives Teamkonto prüfen.')
      target.staff=staff.id
      const seriesId=row.series && requireReference(known,row.series,'module',patient,undefined,'series')
      if (seriesId) await lockSchedule(db,req.user,patient,seriesId,row.type,row.date)
      await insertAppointment(db,{patientId:patient,userId:staff.id,type:row.type,date:row.date,start:row.start,
        end:row.end,notes:row.notes,room:row.room,status:'planned',seriesId},id)
      await audit(db,actor,'appointment.created',id,patient)
      break
    }
    case 'entry':
      await insertEntry(db,{patientId:patient,authorId:actor,title:row.title,content:row.content,treatedAt:row.treatedAt},id)
      await audit(db,actor,'chart.entry.created',id,patient)
      break
    case 'document':
      await insertFile(db,row,patient,actor,id,source)
      target.verifiedSha256=await verifyFile(db,id,patient,row.sha256,row.scope)
      break
    case 'module':
      await storeForm(db,req,row,patient,id,known)
      break
  }
  return target
}
