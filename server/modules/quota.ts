import type { PoolClient } from 'pg'
import { can } from '../../shared/access.js'
import { calendarDate } from '../../shared/dates.js'
import { formPermission, type ModuleEntry, type ModuleManifest } from '../../shared/modules.js'
import { applicationSummary, quotaReadRequirements, quotaSummary } from '../../shared/quota.js'
import type { User } from '../../shared/types.js'
import { ApiError } from '../helpers.js'
import { readEntries } from './series.js'

// Keep the same prerequisites on writes, retries, amendments and imports.
// In particular, trial reductions must not reveal consumption to the office.
export function hasQuotaContext(user:User, manifest:ModuleManifest, form:string) {
  return !manifest.quotaSeries || (manifest.permissions.includes('entries:read') &&
    quotaReadRequirements(form).every(id => can(user,formPermission(manifest.id,id,'read'))))
}

type Values = ModuleEntry['values']

function applicationChange(parent:ModuleEntry, entries:ModuleEntry[], form:string, values:Values) {
  const {stage,date,quotaId}=applicationSummary(parent,entries)
  if (values.date < date) throw new ApiError(400,'Das Datum liegt vor dem letzten Antragsstand.')
  if (form==='quota') {
    if (stage!=='Bewilligt') throw new ApiError(409,'Eine Serie benötigt einen bewilligten Antrag.')
    if (quotaId) throw new ApiError(409,'Zu diesem Antrag gibt es bereits ein Kontingent.')
    return
  }
  if (stage==='In Vorbereitung' && values.stage==='Eingereicht') return
  if (stage==='Eingereicht' && (values.stage==='Bewilligt' || values.stage==='Abgelehnt')) return
  throw new ApiError(409,'Dieser Antragsstand ist nicht mehr möglich. Bitte den Verlauf prüfen.')
}

function quotaChange(parent:ModuleEntry, entries:ModuleEntry[], form:string, values:Values) {
  const {approved,remaining,used,sessions,status,lastDate}=quotaSummary(parent,entries)
  if (status!=='Offen') throw new ApiError(409,'Die Serie ist bereits beendet. Nachträge bleiben möglich.')
  if (values.date < lastDate) throw new ApiError(400,'Das Datum liegt vor dem letzten Eintrag der Serie.')
  if (form==='adjustment') {
    const total=approved+Number(values.delta)
    if (!values.delta || total<1 || total>999) throw new ApiError(400,'Das geänderte Kontingent muss zwischen 1 und 999 Einheiten liegen.')
    if (total<used) throw new ApiError(409,'Das neue Kontingent unterschreitet die bereits genutzten Einheiten.')
    return
  }
  if (form==='session') {
    if (Number(values.units ?? 1)>remaining) throw new ApiError(409,'Das verbleibende Kontingent reicht für diese Sitzung nicht aus.')
    return
  }
  if (form==='report') return
  if (form!=='close') throw new ApiError(400,'Unbekannter Vorgang.')
  const complete=values.kind==='Abgeschlossen'
  if (complete && (!sessions || remaining<0)) throw new ApiError(409,'Bitte zuerst die dokumentierten Sitzungen und das Kontingent abgleichen.')
  if ((!complete || remaining!==0) && !values.reason) {
    throw new ApiError(400,'Bitte den Abbruch oder die abweichende Zahl genutzter Einheiten begründen.')
  }
  if (complete || values.report) {
    // readEntries is in descending database creation order. A newer session,
    // adjustment or report invalidates a previously selected final report.
    const latest=entries.find(e=>e.values.quota===parent.id)
    if (latest?.formId!=='report' || latest.values.kind!=='Abschlussbericht' || latest.id!==values.report) {
      throw new ApiError(409,'Bitte einen aktuellen Abschlussbericht für diese Serie auswählen.')
    }
  }
}

// Serialize transitions on the immutable parent. Only read the current ledger
// after obtaining the lock so two stations cannot spend the same last unit.
export async function validateQuotaEntry(db:PoolClient,user:User,manifest:ModuleManifest,
  patientId:string,form:string,values:Values) {
  if (!hasQuotaContext(user,manifest,form)) throw new ApiError(403,'Leserechte für den zugehörigen Verlauf fehlen.')
  if (values.date>calendarDate()) throw new ApiError(400,'Bitte ein Datum bis einschließlich heute wählen.')
  if (values.followUp !== undefined) {
    if (values.stage!=='In Vorbereitung' && values.stage!=='Eingereicht')
      throw new ApiError(400,'Nur offene Anträge können eine Wiedervorlage haben.')
    if (values.followUp<values.date)
      throw new ApiError(400,'Die Wiedervorlage liegt vor dem Datum des Antragsstands.')
  }
  if (values.reviewOn !== undefined && values.reviewOn<values.date)
    throw new ApiError(400,'Die Kontingentprüfung liegt vor dem Datum des Kontingents.')
  if (form==='applications') return
  const application=form==='decision' || form==='quota'
  const parentId=application ? values.application : values.quota
  if (!parentId) throw new ApiError(400,'Bitte den bewilligten Antrag auswählen.')
  const locked=await db.query(`SELECT id FROM module_entries
    WHERE id=$1 AND module_id=$2 AND patient_id=$3 AND form_id=$4 FOR UPDATE`,
    [parentId,manifest.id,patientId,application?'applications':'quota'])
  if (!locked.rowCount) throw new ApiError(400,'Der Bezug gehört nicht zu diesem Vorgang.')
  const entries=await readEntries(db,manifest.id,[patientId],true,quotaReadRequirements(form))
  const parent=entries.find(e=>e.id===parentId)!
  if (application) applicationChange(parent,entries,form,values)
  else quotaChange(parent,entries,form,values)
}
