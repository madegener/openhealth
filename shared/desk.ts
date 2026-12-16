import type { Task, TaskEvent } from './practice.js'
import type { Appointment } from './types.js'

export const workspaces = { reception:'Empfang', treatment:'Behandlung' }
export const deadlines = {
  all:'Alle Termine', today:'Heute', overdue:'Überfällig', next:'Nächste 7 Tage',
}
export type Workspace = keyof typeof workspaces
export type DeskFilter = {
  deadline:keyof typeof deadlines
  event:TaskEvent | 'all'
  incoming:boolean
}
export const initialFilter:DeskFilter = {deadline:'all',event:'all',incoming:false}
export type DeskSettings = {
  workspace:Workspace
  filters:Record<Workspace,DeskFilter>
  revision:number
}
export type DeskTask = Task & {
  revision:number
  event:TaskEvent
  handedFrom:string|null
  handedAt:string|null
}
export type DeskAppointment = Pick<Appointment,'id'|'patientId'|'userId'|'status'|'start'|'end'|'room'>
export type OverviewAppointment = DeskAppointment & Pick<Appointment,'type'>
export type OverviewTask = Pick<DeskTask,'id'|'patientId'|'title'|'due'|'revision'>
export type DeskOverview = {
  day:string
  appointments:OverviewAppointment[]
  tasks:OverviewTask[]
  workspace:Workspace
}
export interface Desk {
  tasks:DeskTask[]
  appointments:DeskAppointment[]
  day:string
  settings:DeskSettings
}
export const handoverLimit = 100
