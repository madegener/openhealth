import type {AppointmentType,PatientSummary} from './types.js'

export const portalHorizon=180
export const receiptDays=14
export interface PortalTime {date:string,start:string,end:string}
export interface PublicSlot extends PortalTime {id:string}
export interface PortalSlot extends PublicSlot {
  revision:number
  userId:string
  type:AppointmentType
  room:string
  site?:string
  state:'open'|'closed'|'booked'
  available:boolean
}
export interface PortalContact {firstName:string,lastName:string,birthDate:string,phone:string}
export type RequestState='requested'|'offered'|'agreed'|'booked'|'declined'|'withdrawn'
export interface Receipt {
  revision:number
  slot:PortalTime
  move?:{slot:PortalTime,agreed:boolean,available:boolean}
  review?:true
  status:RequestState|'conflict'|'changed'|'cancelled'
}
export const portalLabels:Record<Receipt['status'],string>={
  requested:'Angefragt',offered:'Gegenvorschlag',agreed:'Vorschlag angenommen',booked:'Bestätigt',
  declined:'Abgelehnt',withdrawn:'Vorschlag abgelehnt',conflict:'Platz nicht mehr frei',
  changed:'Termin geändert',cancelled:'Termin entfällt',
}
export interface PortalRequest {
  id:string
  revision:number
  channel:'web'|'phone'
  contact:PortalContact
  createdAt:string
  slotId:string
  originalId:string
  status:RequestState
  conflict:boolean
  wish?:PortalTime
}
export interface PortalBooking {
  id:string
  revision:number
  channel:PortalRequest['channel']
  contact:PortalContact
  appointmentRevision:number
  patientRevision:number
  slotId:string
  move?:{slotId:string,agreed:boolean,available:boolean}
}
export interface PortalBoard {slots:PortalSlot[],requests:PortalRequest[]}
export function matchesContact(person:PatientSummary,contact:PortalContact) {
  const clean=(s:string)=>s.normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase()
  return person.birthDate===contact.birthDate && clean(person.firstName)===clean(contact.firstName) &&
    clean(person.lastName)===clean(contact.lastName)
}
