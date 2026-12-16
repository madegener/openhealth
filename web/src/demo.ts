import { calendarDate, localTime, monday, plusDays } from '../../shared/dates'
import { demoData } from '../../shared/demo'
import { initialFilter, type Desk, type DeskOverview, type DeskTask } from '../../shared/desk'
import { initialPractice, taskEvents, type TaskEvent } from '../../shared/practice'
import type { SearchResult } from '../../shared/search'
import type { Appointment, Patient, PatientPage, PatientSummary, User } from '../../shared/types'

export const guest: User = {
  id: 'anna', name: 'Dr. Anna Keller', email: 'anna.keller@example.invalid',
  role: 'practitioner', active: true, canTreat: true,
  permissions: ['core.calendar.read', 'core.patients.read', 'core.records.read'],
}
const users: User[] = [
  guest,
  { id: 'jonas', name: 'Jonas Weber', email: 'jonas.weber@example.invalid', role: 'practitioner', active: true, canTreat: true },
  { id: 'lea', name: 'Dr. Lea Hoffmann', email: 'lea.hoffmann@example.invalid', role: 'practitioner', active: true, canTreat: true },
]

// Keep the generated IDs stable across the calendar, directory and records for this page load.
const { patients, appointments, entries } = demoData(users)
const day = calendarDate()

// Show a sample clinic on weekends too, without changing the local practice seed.
const week = monday(day)
for (const offset of [5, 6]) {
  const date = plusDays(week, offset)
  const sample = appointments.filter(a => a.date === plusDays(week, offset - 5))
  appointments.push(...sample.map(a => ({ ...a, id: crypto.randomUUID(), date })))
}
appointments.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))

function schedule(matches: (slot: Appointment) => boolean): Appointment[] {
  const today = calendarDate()
  const time = localTime()
  return appointments.filter(matches).map(slot => {
    if (slot.date < today || (slot.date === today && slot.end <= time)) return { ...slot, status: 'completed' }
    return { ...slot, status: slot.date === today && slot.start <= time ? 'arrived' : 'planned' }
  })
}

function task(index: number, title: string, event: TaskEvent, days: number, done = false): DeskTask {
  return {
    id: 'task-' + index, patientId: patients[index].id, title, event, source: taskEvents[event],
    due: plusDays(day, days), done, revision: 1, handedFrom: null, handedAt: null,
  }
}
const tasks: DeskTask[] = [
  { ...task(0, 'Rückruf zum Folgetermin', 'planning.callback', -1), notify: true },
  { ...task(2, 'Vorunterlagen auf Vollständigkeit prüfen', 'chart.entry.created', 0),
    handedFrom: users[1].name, handedAt: plusDays(day, -1) + 'T13:00:00Z' },
  task(4, 'Termin telefonisch bestätigen', 'appointment.created', 0),
  task(7, 'Kontaktdaten abgleichen', 'patient.created', 2),
  task(3, 'Aufnahmebogen zuordnen', 'patient.created', -1, true),
]

function overview(): DeskOverview {
  const today = calendarDate()
  return {
    day: today, workspace: 'reception',
    appointments: schedule(a => a.date === today).map(({ id, patientId, userId, status, start, end, room, type }) =>
      ({ id, patientId, userId, status, start, end, room, type })),
    tasks: tasks.filter(t => !t.done).map(({ id, patientId, title, due, revision }) =>
      ({ id, patientId, title, due, revision })),
  }
}

function summary({ id, firstName, lastName, birthDate }: Patient): PatientSummary {
  return { id, firstName, lastName, birthDate }
}

const normalize = (text: string) => text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/\p{M}/gu, '')

function directory(q: string, offset: number, limit: number): PatientPage {
  const text = q.trim()
  const phone = /^[+()0-9 /-]+$/.test(text) && !/^\d{4}-/.test(text)
  const terms = phone ? [text.replace(/\D/g, '')] : normalize(text).split(/\s+/)
  const matches = patients.filter(p => {
    const name = (p.firstName + ' ' + p.lastName).toLowerCase()
    const alternate = name.replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue')
    const fields = [name, alternate, p.email, p.phone.replace(/\D/g, ''), p.birthDate, p.birthDate.split('-').reverse().join('.')]
    const words = normalize(fields.join(' ')).split(' ')
    return terms.every(term => words.some(word => word.startsWith(term)))
  })
  return { offset, total: matches.length, items: matches.slice(offset, offset + limit).map(summary) }
}

function search(query: string): SearchResult {
  const term = query.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase()
  const items = entries.flatMap(({ id, patientId, title, content, createdAt }) => {
    const excerpt = (title + ' ' + content).normalize('NFC').replace(/\s+/gu, ' ')
    if (!excerpt.toLowerCase().includes(term)) return []
    const patient = summary(patients.find(p => p.id === patientId)!)
    return [{ kind: 'entry' as const, label: 'Akteneintrag', id, patient, title, excerpt, createdAt }]
  })
  return { items, scanned: entries.length }
}

function read(url: string, method: string, body: unknown): unknown {
  if (method === 'GET') {
    if (url === '/users') return users
    if (url === '/practice') return initialPractice
    if (url === '/modules' || url === '/appointments/absences') return []
    if (url === '/desk/overview') return overview()
    if (url === '/desk') {
      const { day, appointments, workspace } = overview()
      return {
        day, tasks,
        settings: { workspace, filters: { reception: initialFilter, treatment: initialFilter }, revision: 1 },
        appointments: appointments.filter(a => a.status !== 'completed'),
      } satisfies Desk
    }
    if (url.startsWith('/appointments?')) {
      const params = new URLSearchParams(url.slice(url.indexOf('?') + 1))
      const from = params.get('from'), to = params.get('to')
      if (from && to) return schedule(a => from <= a.date && a.date <= to)
    }
    const match = /^\/patients\/([^/]+)(?:\/(entries|appointments|amendments))?$/.exec(url)
    if (match) {
      const patient = patients.find(p => p.id === match[1])
      if (!patient) throw new Error('Patient nicht gefunden.')
      if (match[2] === 'entries') return entries.filter(e => e.patientId === patient.id)
      if (match[2] === 'appointments') return schedule(a => a.patientId === patient.id).reverse()
      if (match[2] === 'amendments') return []
      return patient
    }
  }
  if (method === 'POST' && body && typeof body === 'object') {
    if (url === '/patients/lookup' && 'ids' in body && Array.isArray(body.ids)) {
      const ids = new Set(body.ids)
      return patients.filter(p => ids.has(p.id)).map(summary)
    }
    if (url === '/patients/search' && 'q' in body && typeof body.q === 'string') {
      const offset = 'offset' in body && typeof body.offset === 'number' ? body.offset : 0
      const limit = 'limit' in body && typeof body.limit === 'number' ? body.limit : 50
      return directory(body.q, offset, limit)
    }
    if (url === '/record-search' && 'query' in body && typeof body.query === 'string') {
      return search(body.query)
    }
  }
  throw new Error('Die Online-Demo ist schreibgeschützt.')
}

export function readDemo<T>(url: string, method: string, body?: unknown): T {
  return structuredClone(read(url, method, body)) as T
}
