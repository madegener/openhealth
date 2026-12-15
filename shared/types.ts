/** Compatibility label only. Access is determined by the union of assigned permissions. */
export type Role = 'admin' | 'practitioner' | 'reception' | 'technical' | 'custom'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
  roles?: string[]
  roleNames?: string[]
  /** Available in /me and the administrative user directory. */
  permissions?: string[]
  /** Access limited to time-bound grants in addition to the account's role rights. */
  coverageOnly?: boolean
  /** Only explicitly assigned patients and active, time-limited exceptions. */
  teamOnly?: boolean
  disabledFeatures?: string[]
  canTreat?: boolean
  /** Only included in the administrative user directory. */
  keycloakId?: string | null
  managed?: boolean
  loginEmail?: string | null
}

export interface PatientSummary {
  id: string
  firstName: string
  lastName: string
  birthDate: string
}

export interface PatientPage {
  items: PatientSummary[]
  offset: number
  total: number
}

export interface Patient extends PatientSummary {
  revision: number
  phone: string
  email: string
  address: string
  insurance: string
}

export interface ChartEntry {
  treatedAt?: string
  id: string
  patientId: string
  authorId: string
  authorName: string
  createdAt: string
  title: string
  content: string
}

export const appointmentTypes = ['Sprechstunde', 'Vorsorge', 'Behandlung', 'Erstgespräch', 'Kontrolle', 'Akutsprechstunde'] as const
export type AppointmentType = typeof appointmentTypes[number]

export interface Appointment {
  revision: number
  id: string
  patientId: string
  userId: string
  date: string // YYYY-MM-DD, practice local time
  start: string // HH:mm
  end: string
  type: AppointmentType
  room: string
  notes: string
  status: 'planned' | 'arrived' | 'completed'
  seriesId?: string
  replacesId?: string
  cancelledAt?: string
  cancelledBy?: string
  cancellationReason?: string
  locked?: true
}

export type NewPatient = Omit<Patient, 'id' | 'revision'>
export type NewAppointment = Omit<Appointment, 'id' | 'revision' | 'cancelledAt' | 'cancelledBy' | 'cancellationReason' | 'locked'>
export type NewEntry = Pick<ChartEntry, 'title' | 'content' | 'treatedAt'>
