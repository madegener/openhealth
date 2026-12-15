import { Router } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { can } from '../../shared/access.js'
import { calendarDate } from '../../shared/dates.js'
import { formPermission, type ModuleEntry, type ModuleManifest } from '../../shared/modules.js'
import { seriesSummary, type SeriesState, type WorkItem } from '../../shared/series.js'
import type { Appointment, PatientSummary, User } from '../../shared/types.js'
import { decode, fields as slotFields, type StoredAppointment } from '../appointments.js'
import { requireOwner } from '../coverage-admin.js'
import { readJson } from '../data-protection.js'
import { ApiError, audit, checkReadSession, identifier, requirePatient, requirePermission, snapshotTransaction } from '../helpers.js'
import { writeOnce } from '../operations.js'
import { activeModule, insertModuleEntry, parseEntry } from './entries.js'

type Values=ModuleEntry['values']
type Stored=Omit<ModuleEntry,'values'> & {protected_data:Buffer,legacy:boolean}
const planning=z.strictObject({
  title:z.string(), prescribed:z.string(), units:z.number(), treatment:z.string(),
  number:z.string().optional(), issuer:z.string().optional(),
})

function checkModule(manifest:ModuleManifest) {
  if (!manifest.series) throw new ApiError(404,'Das Modul unterstützt keine Serien.')
  return manifest.series
}

function scheduleAccess(user:User,manifest:ModuleManifest) {
  checkModule(manifest)
  if (!can(user,'core.calendar.manage') || !can(user,manifest.id+'.series.schedule') ||
      !manifest.permissions.includes('entries:write') || !manifest.permissions.includes('entries:read')) {
    throw new ApiError(403,'Kein Planungsrecht für dieses Modul.')
  }
}

function clinicalAccess(user:User,manifest:ModuleManifest) {
  return can(user,'core.records.read') && can(user,'core.calendar.read') &&
    manifest.forms.every(form=>can(user,formPermission(manifest.id,form.id,'read')))
}

// The old module might stay active well beyond a schema migration.
// Compare with its actual upgrade, before which titles could be confidential.
export async function readEntries(db:PoolClient,moduleId:string,patients:string[],clinical:boolean,forms?:string[]) {
  const {rows}=await db.query<Stored>(`
    SELECT e.id, e.module_id AS "moduleId", e.patient_id AS "patientId", e.form_id AS "formId",
      e.protected_data, e.author_id AS "authorId", u.name AS "authorName", e.created_at AS "createdAt",
      e.created_at < m.series_since AS legacy
    FROM module_entries e JOIN users u ON u.id=e.author_id
      JOIN module_installations m ON m.id=e.module_id
    WHERE e.module_id=$1 AND e.patient_id=ANY($2) AND ($3::text[] IS NULL OR e.form_id=ANY($3))
    ORDER BY e.created_at DESC, e.id`,[moduleId,patients,clinical ? forms : ['series','close']])
  return rows.map(({protected_data,legacy,...item}):ModuleEntry=>{
    const values=readJson<Values>(['module',item.patientId,item.authorId,moduleId,item.formId,item.id].join('/'),protected_data)
    if (clinical) return {...item,values}
    if (item.formId==='close') return {...item,values:{series:values.series,kind:values.kind}}
    const {prescribed,units,treatment,number,issuer}=values
    const title=legacy===false ? values.title : 'Altbestand · '+prescribed
    return {...item,values:{title,prescribed,units,treatment,number,issuer}}
  })
}

export async function readAppointments(db:PoolClient,seriesIds:string[]) {
  if (!seriesIds.length) return []
  const {rows}=await db.query<StoredAppointment>(`SELECT ${slotFields} FROM appointments
    WHERE series_id=ANY($1) ORDER BY day,starts_at,id`,[seriesIds])
  return rows.map(decode)
}

// Schedule writes and all clinical actions acquire the same parent row
// first. A statement after the lock sees the previous writer's commit.
async function openSeries(db:PoolClient,moduleId:string,patientId:string,id:string,forms?:string[]) {
  const locked=await db.query(`SELECT id FROM module_entries
    WHERE id=$1 AND patient_id=$2 AND module_id=$3 AND form_id='series' FOR UPDATE`,[id,patientId,moduleId])
  if (!locked.rowCount) throw new ApiError(404,'Serie nicht gefunden.')
  const entries=await readEntries(db,moduleId,[patientId],true,forms)
  const series=entries.find(e=>e.id===id)!
  const related=entries.filter(e=>e.values.series===id)
  if (related.some(e=>e.formId==='close')) throw new ApiError(409,'Die Serie ist bereits beendet.')
  return {series,related}
}

export async function lockSchedule(db:PoolClient,user:User,patientId:string,seriesId:string,type?:string,date?:string) {
  const {rows:[row]}=await db.query(`SELECT module_id FROM module_entries
    WHERE id=$1 AND patient_id=$2 AND form_id='series'`,[seriesId,patientId])
  if (!row) throw new ApiError(404,'Serie nicht gefunden.')
  const manifest=await activeModule(db,row.module_id,'entries:write')
  scheduleAccess(user,manifest)
  const {series}=await openSeries(db,manifest.id,patientId,seriesId,['series','close'])
  if (type && type!==manifest.series!.appointmentType) throw new ApiError(400,'Die Terminart passt nicht zur Serie.')
  if (date && date<series.values.prescribed) throw new ApiError(400,'Termin vor dem Beginn der Serie.')
}

function checkDate(date:string,series:ModuleEntry) {
  if (date<series.values.prescribed || date>calendarDate()) {
    throw new ApiError(400,'Datum ab Verordnung bis einschließlich heute wählen.')
  }
}

// The deferred FK is satisfied by the module entry inserted in this same
// writeOnce transaction. The note, audit event and reservation commit together.
async function linkAppointment(db:PoolClient,user:User,series:ModuleEntry,values:Values,date:string,sessionId:string) {
  if (!can(user,'core.calendar.manage')) throw new ApiError(403,'Kein Recht zur Terminbestätigung.')
  const appointment=identifier.parse(values.appointment)
  const revision=z.int().positive().parse(values.appointmentRevision)
  values.appointment=appointment
  checkDate(date,series)
  const updated=await db.query(`UPDATE appointments SET session_id=$1, status='completed', revision=revision+1
    WHERE id=$2 AND series_id=$3 AND patient_id=$4 AND day=$5 AND revision=$6
      AND cancelled_at IS NULL AND session_id IS NULL`,
    [sessionId,appointment,series.id,series.patientId,date,revision])
  if (!updated.rowCount) {
    throw new ApiError(409,'Datum, Zuordnung oder Version des Termins prüfen. Der Termin muss frei und gültig sein.')
  }
  await audit(db,user.id,'appointment.documented',appointment,series.patientId)
}

function checkReport(related:ModuleEntry[],values:Values,required:boolean) {
  if (!required && !values.report) return
  const last=related.find(e=>['session','plan','interim','report'].includes(e.formId))
  if (!last || last.formId!=='report' || last.id!==values.report) {
    throw new ApiError(409,'Bitte zuerst einen aktuellen Bericht für diese Serie erstellen.')
  }
}

async function closeSeries(db:PoolClient,series:ModuleEntry,related:ModuleEntry[],values:Values,required:boolean) {
  const slots=await readAppointments(db,[series.id])
  const counts=seriesSummary(series,related,slots)
  if (counts.confirmed!==values.checked) throw new ApiError(409,'Anzahl der bestätigten Einheiten erneut abgleichen.')
  if (counts.planned) throw new ApiError(409,'Bitte offene Termine zuerst dokumentieren oder absagen.')
  if ((await db.query('SELECT 1 FROM calendar_waitlist WHERE series_id=$1 LIMIT 1',[series.id])).rowCount) {
    throw new ApiError(409,'Bitte zuerst den offenen Wartelistenwunsch bearbeiten.')
  }
  if (values.kind==='Abgebrochen') {
    if (!values.reason) throw new ApiError(400,'Bitte den Abbruch begründen.')
    if (values.report) checkReport(related,values,true)
    return
  }
  if (counts.missing || counts.confirmed!==counts.units) {
    throw new ApiError(409,'Die bestätigten Einheiten stimmen nicht mit der Verordnung überein.')
  }
  checkReport(related,values,required)
}

export async function validateSeriesEntry(db:PoolClient,user:User,manifest:ModuleManifest,patientId:string,
  formId:string,values:Values,key:string) {
  const rules=checkModule(manifest)
  if (formId==='series') return
  if (!clinicalAccess(user,manifest)) throw new ApiError(403,'Leserechte für Kalender und vollständige Serie erforderlich.')
  const {series,related}=await openSeries(db,manifest.id,patientId,identifier.parse(values.series))
  if (formId==='close') return closeSeries(db,series,related,values,rules.requireReport)
  if (formId==='proof') {
    const target=related.find(e=>e.id===values.session && e.formId==='session')
    if (!target) throw new ApiError(400,'Sitzung und Nachweis gehören nicht zur selben Serie.')
    if (target.values.review || target.values.evidence==='Bestätigt' ||
        related.some(e=>e.formId==='proof' && e.values.session===target.id)) {
      throw new ApiError(409,'Die Sitzung benötigt keinen weiteren Nachweis.')
    }
    if (!target.values.appointment) {
      // Reconcile legacy notes only after an explicit date-matched assignment.
      const counts=seriesSummary(series,related,await readAppointments(db,[series.id]))
      if (counts.confirmed>=counts.units) throw new ApiError(409,'Keine offene Einheit für diesen Nachweis.')
      return linkAppointment(db,user,series,values,String(target.values.date),target.id)
    }
    if (values.appointment || values.appointmentRevision!==undefined) throw new ApiError(400,'Der Termin ist bereits zugeordnet.')
    return
  }
  if (formId==='session') {
    const used=related.filter(e=>e.formId==='session' && !e.values.review).length
    if (rules.overflow==='review' && used>=Number(series.values.units)) {
      if (!values.review) throw new ApiError(409,'Zusätzlichen Kontakt prüfen und begründen. Er zählt nicht als Einheit.')
    } else if (values.review) throw new ApiError(400,'Die Verordnung hat noch freie Einheiten.')
    if (!values.appointment) {
      // Compatibility with v1 clients. Such a note never confirms delivery.
      if (values.appointmentRevision!==undefined || values.evidence==='Bestätigt' ||
          (await db.query('SELECT 1 FROM appointments WHERE series_id=$1 LIMIT 1',[series.id])).rowCount) {
        throw new ApiError(400,'Bitte den zugehörigen Termin wählen.')
      }
      return
    }
    if (rules.evidence==='required' && !values.evidence) throw new ApiError(400,'Nachweisstatus auswählen.')
    return linkAppointment(db,user,series,values,String(values.date),key)
  }
  checkDate(String(values.date),series)
  if (formId==='report' && related.some(e=>['session','plan','interim'].includes(e.formId) && e.values.date>values.date)) {
    throw new ApiError(400,'Berichtsdatum vor dem letzten dokumentierten Kontakt.')
  }
}

async function worklist(db:PoolClient,moduleId:string) {
  // Only short summaries leave this function; do not retain all patients'
  // clinical records in memory while aggregating across the practice.
  const items:WorkItem[]=[]
  const today=calendarDate()
  let after:string|null=null
  for (;;) {
    const patients: {id:string,protected_data:Buffer}[]=(await db.query(`
      SELECT id,protected_data FROM patients p WHERE ($1::uuid IS NULL OR p.id>$1)
        AND EXISTS(SELECT 1 FROM module_entries e WHERE e.module_id=$2 AND e.patient_id=p.id AND e.form_id='series')
      ORDER BY p.id LIMIT 50`,[after,moduleId])).rows
    if (!patients.length) break
    const ids=patients.map(p=>p.id)
    const entries=await readEntries(db,moduleId,ids,true,['series','session','proof','close'])
    const series=entries.filter(e=>e.formId==='series')
    const appointments=await readAppointments(db,series.map(s=>s.id))
    for (const {id,protected_data} of patients) {
      const {firstName,lastName,birthDate}=readJson<PatientSummary>('patient/'+id,protected_data)
      const patient={id,firstName,lastName,birthDate}
      for (const order of series.filter(e=>e.patientId===id)) {
        items.push({patient,...seriesSummary(order,entries,appointments,today)})
      }
    }
    if (patients.length<50) break
    after=patients.at(-1)!.id
  }
  return items.sort((a,b)=>a.prescribed.localeCompare(b.prescribed)||a.seriesId.localeCompare(b.seriesId))
}

export function seriesRouter(pool:Pool) {
  const router=Router()
  const path='/:id/patients/:patientId/series'
  const read=requirePermission('core.patients.read','core.calendar.read')
  router.get(path,read,async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    const state=await snapshotTransaction(pool,async(db):Promise<SeriesState>=>{
      const manifest=await activeModule(db,req.params.id,'entries:read')
      checkModule(manifest)
      const clinical=clinicalAccess(req.user,manifest)
      if (!clinical) scheduleAccess(req.user,manifest)
      await requirePatient(db,patient)
      const entries=await readEntries(db,manifest.id,[patient],clinical)
      const appointments=await readAppointments(db,entries.filter(e=>e.formId==='series').map(e=>e.id))
      await audit(db,req.user.id,clinical?'series.viewed':'series.schedule.viewed',manifest.id,patient)
      return {clinical,entries,appointments}
    })
    await checkReadSession(pool,req)
    res.json(state)
  })
  router.post(path,read,requirePermission('core.calendar.manage'),async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    const moduleId=req.params.id
    const access=async(db:PoolClient)=>{
      const manifest=await activeModule(db,moduleId,'entries:write')
      scheduleAccess(req.user,manifest)
      return manifest
    }
    const entry=await writeOnce(req,pool,async db=>{
      const manifest=await access(db)
      await requirePatient(db,patient)
      const {fields}=parseEntry(manifest,{formId:'series',values:planning.parse(req.body)})
      return insertModuleEntry(db,req.user,moduleId,patient,'series',fields)
    },access)
    res.status(201).json(entry)
  })
  router.get('/:id/worklist',read,async(req,res)=>{
    requireOwner(req.user)
    const items=await snapshotTransaction(pool,async db=>{
      const manifest=await activeModule(db,req.params.id,'entries:read')
      checkModule(manifest)
      if (!clinicalAccess(req.user,manifest)) throw new ApiError(403,'Unvollständige Leserechte für die Arbeitsliste.')
      const result=await worklist(db,manifest.id)
      await audit(db,req.user.id,'series.worklist.viewed',manifest.id)
      return result
    })
    await checkReadSession(pool,req)
    res.json(items)
  })
  return router
}
