import type {PatientSummary} from './types.js'

export interface DuplicateReview {
  kind:'duplicates'
  token:string
  matches:PatientSummary[]
  total:number
}
export interface PatientLink {
  id:string
  primaryId:string
  other:PatientSummary
  createdBy:string
  createdAt:string
  reason:string
  removedAt:string|null
  removedBy:string|null
  removalReason?:string
}

export type ReviewItem = {key:string, label:string, detail:string, requires?:string[]}

// Prerequisites always appear first in the review. Apply the same exclusions
// to the visible selection and to the final, server-validated archive.
export function omittedItems(items:ReviewItem[],excluded:string[]) {
  const hidden=new Set(excluded)
  for(const item of items) if(item.requires?.some(key=>hidden.has(key))) hidden.add(item.key)
  return [...hidden]
}
export type CopyPreview = {token:string, patient:PatientSummary, items:ReviewItem[]}

// The entered time always refers to the practice, including on travelling
// devices. Reject both missing and ambiguous wall times around DST changes.
export function berlinTime(iso:string) {
  return new Intl.DateTimeFormat('sv-SE',{
    timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short',hourCycle:'h23',
  }).format(new Date(iso)).replace(' ','T')
}
export function fromBerlin(wall:string) {
  const values = ['+01:00','+02:00'].map(zone=>new Date(wall+zone))
    .filter(d=>Number.isFinite(d.getTime()) && berlinTime(d.toISOString())===wall)
  if (values.length!==1) throw new Error('Bitte eine eindeutige Behandlungszeit außerhalb der Zeitumstellung wählen.')
  return values[0].toISOString()
}
