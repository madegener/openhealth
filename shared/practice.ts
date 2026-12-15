export interface Location {
  name: string
  address: string
  rooms: string[]
  staffIds?: string[]
}
export interface Hours {
  open: boolean
  start: string
  end: string
}
export interface Practice {
  name: string
  phone: string
  email: string
  locations: Location[]
  travelMinutes?: number
  hours: Hours[]
  enforceHours: boolean
  templates: { name: string, text: string }[]
  revision: number
}
export const initialPractice: Practice = {
  name: 'Meine Praxis', phone: '', email: '', revision: 0,
  locations: [{name: 'Hauptstandort', address: '', rooms: ['Raum 1', 'Raum 2', 'Raum 3']}],
  hours: Array.from({length: 7}, (_, i) => ({open: i < 5, start:'08:00', end:'18:00'})),
  enforceHours: false,
  templates: [
    {name:'Erstgespräch', text:'Anlass\n\nVorgeschichte\n\nBefund\n\nVereinbarungen\n'},
    {name:'Verlaufskontrolle', text:'Verlauf seit letztem Termin\n\nAktueller Befund\n\nWeiteres Vorgehen\n'},
  ],
}
export const triggers = {
  'patient.created': 'Patient angelegt',
  'appointment.created': 'Termin angelegt',
  'appointment.deleted': 'Termin gelöscht',
  'appointment.cancelled': 'Termin abgesagt',
  'chart.entry.created': 'Akteneintrag gespeichert',
  'document.created': 'Dokument abgelegt',
  'module.entry.created': 'Modulformular gespeichert',
}
export type Trigger = keyof typeof triggers
export const triggerRight:Record<Trigger,string> = {
  'patient.created':'core.patients.read', 'appointment.created':'core.calendar.read',
  'appointment.deleted':'core.calendar.read', 'chart.entry.created':'core.records.read',
  'appointment.cancelled':'core.calendar.read',
  'document.created':'core.documents.read','module.entry.created':'core.records.read',
}
// Manually approved callbacks can be read, reassigned and filtered like
// other tasks. They are never triggers for automatic workflow rules.
export const taskEvents={...triggers,'planning.callback':'Rückruf zum Wochenplan'}
export type TaskEvent=keyof typeof taskEvents
export const taskRight:Record<TaskEvent,string>={...triggerRight,'planning.callback':'core.calendar.read'}
export interface Workflow {
  id: string
  name: string
  event: Trigger
  title: string
  delay: number
  active: boolean
  assignee: string | null
  onlyActor: string | null
  notify: boolean
  revision: number
}
export interface WorkflowVersion extends Omit<Workflow,'id'|'name'|'title'> {
  action: 'created'|'updated'|'deleted'|'migrated'
  createdAt: string
  actorId: string | null
}
export interface WorkflowIssue {
  id: string
  ownerId: string
  revision: number
  event: TaskEvent
  due: string
  issue: 'inactive'|'permission'|'scope'
}
export interface WorkflowPreview {
  matches: boolean
  ownerId: string
  due: string
  notify: boolean
  issue: WorkflowIssue['issue'] | null
}
export interface Task {
  id: string
  title: string
  due: string
  done: boolean
  patientId: string
  source: string
  notify?: boolean
}
export interface DocumentInfo {
  id: string
  filename: string
  mime: string
  bytes: number
  authorName: string
  createdAt: string
}
export interface Draft { treatedAt?: string, title: string, content: string, revision: number }
