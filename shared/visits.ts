import type {PatientSummary} from './types.js'

export const visitFields=['address','phone','order','plan','previous'] as const
export type VisitField=typeof visitFields[number]
export const visitLabels:Record<VisitField,string>={
  address:'Anschrift',phone:'Telefon',order:'Verordnung und Ziel',plan:'Letzter Übungsplan',previous:'Letzter Sitzungsverlauf',
}
export const visitMinutes=30
export interface VisitStop {
  id:string
  patient:PatientSummary
  date:string
  start:string
  end:string
  appointmentRevision:number
  revision:number
  before:number
  after:number
  pending:boolean
  cancelled:boolean
  documented:boolean
}
export interface VisitVersion {
  date:string
  start:string
  end:string
  appointmentRevision:number
  patientRevision:number
  travelRevision:number
  series:string
}
export interface VisitReceipt {
  id:string
  base:VisitVersion
  include:VisitField[]
  expiresAt:number
  token:string
}
export interface VisitContent {
  label:string
  text:string
  changes:string[]
}
export interface VisitPacket {
  stop:VisitStop
  receipt:VisitReceipt
  content:VisitContent[]
  remaining:number
}
export interface VisitDraft {
  notes:string
  exercises:string
  evidence:'Offen'|'Bestätigt'
}
export type VisitResult={
  state:'applied'
  id:string
  revision:number
  sessionId:string
} | {
  state:'ready'|'conflict'
  id:string
  revision:number
  stop:VisitStop
  draft:VisitDraft
  original:VisitVersion
  changes:string[]
  token?:string
  current:VisitContent[]
}
