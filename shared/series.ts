import type { ModuleEntry } from './modules.js'
import type { Appointment, PatientSummary } from './types.js'
import { calendarDate } from './dates.js'

export interface SeriesState {
  clinical: boolean
  entries: ModuleEntry[]
  appointments: Appointment[]
}

export interface WorkItem {
  patient: PatientSummary
  seriesId: string
  title: string
  prescribed: string
  units: number
  confirmed: number
  missing: number
  extra: number
  planned: number
  undocumented: number
  status: 'Offen'|'Abgeschlossen'|'Abgebrochen'
}

// The record, closure check and practice worklist all use these same rules.
// A calendar status, note correction or second piece of evidence is never a unit.
export function seriesSummary(
  series:ModuleEntry, entries:ModuleEntry[], appointments:Appointment[], today=calendarDate(),
):Omit<WorkItem,'patient'> {
  const related=entries.filter(e=>e.moduleId===series.moduleId && e.patientId===series.patientId && e.values.series===series.id)
  const proofs=new Map(related.filter(e=>e.formId==='proof').map(e=>[e.values.session,e]))
  const slots=appointments.filter(a=>a.patientId===series.patientId && a.seriesId===series.id && !a.cancelledAt)
  const booked=new Set(slots.map(a=>a.id))
  const linked=new Set<string>()
  let confirmed=0, missing=0, extra=0
  for (const entry of related) {
    if (entry.formId!=='session') continue
    const appointment=String(entry.values.appointment ?? proofs.get(entry.id)?.values.appointment ?? '')
    const valid=booked.has(appointment) && !linked.has(appointment)
    if (valid) linked.add(appointment)
    if (entry.values.review) extra++
    else if (valid && (entry.values.evidence==='Bestätigt' || proofs.has(entry.id))) confirmed++
    else missing++
  }
  const planned=slots.filter(a=>!linked.has(a.id))
  const result=related.find(e=>e.formId==='close')?.values.kind
  return {
    seriesId:series.id, title:String(series.values.title), prescribed:String(series.values.prescribed),
    units:Number(series.values.units), confirmed, missing, extra, planned:planned.length,
    undocumented:planned.filter(a=>a.date<today || a.status==='completed').length,
    status:result==='Abgeschlossen' || result==='Abgebrochen' ? result : 'Offen',
  }
}
