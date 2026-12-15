import type { ModuleEntry } from './modules.js'

export const quotaAdminForms = ['applications', 'decision', 'quota', 'adjustment']
export const quotaClinicalForms = ['session', 'report', 'close']

// Changing a balance also depends on the units already used and the closure.
export function quotaReadRequirements(formId: string): string[] {
  return ['applications','decision','quota'].includes(formId)
    ? [...quotaAdminForms] : [...quotaAdminForms, ...quotaClinicalForms]
}

// Use the recorded day before the creation time. The API sends ISO strings,
// while the database driver can return the same timestamp as a Date.
function chronological(a: ModuleEntry, b: ModuleEntry) {
  const dayA = String(a.values.date), dayB = String(b.values.date)
  if (dayA !== dayB) return dayA < dayB ? -1 : 1
  const elapsed = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  return elapsed || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

function related(parent: ModuleEntry, entries: ModuleEntry[], field: 'application' | 'quota') {
  return entries.filter(entry => entry.patientId === parent.patientId && entry.moduleId === parent.moduleId &&
    entry.values[field] === parent.id).sort(chronological)
}

export function applicationSummary(application: ModuleEntry, entries: ModuleEntry[]) {
  let latest = application.values
  let quotaId: string|undefined
  for (const entry of related(application, entries, 'application')) {
    if (entry.formId === 'quota') quotaId ??= entry.id
    if (entry.formId !== 'decision' || latest.stage === 'Bewilligt' || latest.stage === 'Abgelehnt') continue
    // A replacement decision without a date for follow-up clears the earlier one.
    latest = entry.values
  }
  const {stage,date,followUp} = latest
  const pending = stage === 'In Vorbereitung' || stage === 'Eingereicht'
  return {stage:String(stage),date:String(date),...(quotaId && {quotaId}),
    ...(pending && typeof followUp === 'string' && {followUp})}
}

export function quotaSummary(quota: ModuleEntry, entries: ModuleEntry[]) {
  let approved = Number(quota.values.units)
  let used = 0, sessions = 0
  let status: 'Offen'|'Abgeschlossen'|'Abgebrochen' = 'Offen'
  let lastDate = String(quota.values.date)
  for (const entry of related(quota, entries, 'quota')) {
    const {values} = entry
    switch (entry.formId) {
      case 'adjustment':
        approved += Number(values.delta)
        break
      case 'session':
        // Legacy sessions represent exactly one unit. Reports never consume units.
        used += Number(values.units ?? 1)
        sessions++
        break
      case 'report':
        break
      case 'close':
        if (values.kind === 'Abgeschlossen' || values.kind === 'Abgebrochen') status = values.kind
        break
      default:
        continue
    }
    if (String(values.date) > lastDate) lastDate = String(values.date)
  }
  const {reviewOn} = quota.values
  return {approved, used, remaining: approved - used, sessions, status, lastDate,
    ...(status === 'Offen' && typeof reviewOn === 'string' && {reviewOn})}
}
