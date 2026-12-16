import { calendarDate, localTime } from '../../shared/dates'
import { initialFilter, type Desk, type DeskOverview } from '../../shared/desk'
import type { SearchResult } from '../../shared/search'
import type { Appointment, Patient, PatientPage, PatientSummary } from '../../shared/types'
import { practices, specialtyFrom, type Specialty } from './demo-cases'
import { catalog, demoAdmin } from './demo-admin'
import { documentPreview, practiceData, previewLines, type DemoDocument } from './demo-data'

function summary({ id, firstName, lastName, birthDate }: Patient): PatientSummary {
  return { id, firstName, lastName, birthDate }
}

const normalize = (text: string) => text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/\p{M}/gu, '')

function directory(patients: Patient[], q: string, offset: number, limit: number): PatientPage {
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

export function createDemo(specialty: Specialty) {
  const data = practiceData(specialty)
  const { guest, users, practice, patients, entries, documents, appointments, tasks } = data
  const admin = demoAdmin(data,specialty)
  const files = new Map<string, ReturnType<typeof import('./demo-pdf').makeFile>>()

  // Load PDFKit only when opening a document list. Details and download share the same bytes.
  function file(doc: DemoDocument) {
    let result = files.get(doc.id)
    if (!result) {
      result = import('./demo-pdf').then(({ makeFile }) => makeFile(doc))
      files.set(doc.id, result)
    }
    return result
  }

  function search(query: string, area: unknown): SearchResult {
    const term = query.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase()
    const matches = (text: string) => text.normalize('NFC').toLowerCase().includes(term)
    const result: SearchResult = { items: [], scanned: 0 }
    if (area !== 'documents') {
      result.scanned += entries.length
      for (const { id, patientId, title, content, createdAt } of entries) {
        const excerpt = title + ' ' + content
        if (!matches(excerpt)) continue
        const patient = summary(patients.find(p => p.id === patientId)!)
        result.items.push({ kind: 'entry', label: 'Akteneintrag', id, patient, title, excerpt, createdAt })
      }
    }
    if (area !== 'chart') {
      result.scanned += documents.length
      for (const doc of documents) {
        const lines = previewLines(doc)
        const index = lines.findIndex(matches)
        if (index < 0 && !matches(doc.filename)) continue
        result.items.push({
          kind: 'document', label: 'Dokument', id: doc.id, patient: summary(doc.patient),
          title: doc.filename, excerpt: lines[index] ?? doc.filename, createdAt: doc.createdAt,
          revision: 1, line: index < 0 ? undefined : index + 1,
        })
      }
    }
    return result
  }

  function schedule(matches: (slot: Appointment) => boolean): Appointment[] {
    const today = calendarDate()
    const time = localTime()
    return appointments.filter(matches).map(slot => {
      if (slot.date < today || (slot.date === today && slot.end <= time)) return { ...slot, status: 'completed' }
      return { ...slot, status: slot.date === today && slot.start <= time ? 'arrived' : 'planned' }
    })
  }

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

  async function read(url: string, method: string, body: unknown): Promise<unknown> {
    if (method === 'GET') {
      if (url === '/users') return users
      if (url === '/practice') return practice
      if (url === '/modules') return catalog(specialty)
      if (url === '/appointments/absences') return []
      if (url === '/modules/billing/billing') return admin.ledger
      if (url === '/modules/physiotherapy/worklist' && specialty === 'physiotherapie') return admin.series()
      if (url.startsWith('/practice/overview?')) return admin.report(new URLSearchParams(url.split('?')[1]))
      if (url === '/demo/cases') return admin.cases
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
      const path = /^\/patients\/([^/]+)\/documents(?:\/([^/]+)(\/preview)?)?$/.exec(url)
      if (path) {
        const docs = documents.filter(doc => doc.patient.id === path[1])
        if (!docs.length) throw new Error('Patient nicht gefunden.')
        if (!path[2]) return Promise.all(docs.map(async doc => (await file(doc)).metadata))
        const doc = docs.find(doc => doc.id === path[2])
        if (!doc) throw new Error('Dokument nicht gefunden.')
        if (path[3]) return { text: previewLines(doc).join('\n'), preview: documentPreview(doc) }
        return (await file(doc)).blob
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
      if (url === '/audit/search') return admin.audit(body)
      if (url === '/modules/psychotherapy/quota-board/search' && specialty === 'psychotherapie') return admin.quotas(body)
      if (url === '/patients/lookup' && 'ids' in body && Array.isArray(body.ids)) {
        const ids = new Set(body.ids)
        return patients.filter(p => ids.has(p.id)).map(summary)
      }
      if (url === '/patients/search' && 'q' in body && typeof body.q === 'string') {
        const offset = 'offset' in body && typeof body.offset === 'number' ? body.offset : 0
        const limit = 'limit' in body && typeof body.limit === 'number' ? body.limit : 50
        return directory(patients, body.q, offset, limit)
      }
      if (url === '/record-search' && 'query' in body && typeof body.query === 'string') {
        return search(body.query, 'area' in body ? body.area : 'all')
      }
    }
    throw new Error('Die Online-Demo ist schreibgeschützt.')
  }

  async function readDemo<T>(url: string, method: string, body?: unknown): Promise<T> {
    return structuredClone(await read(url, method, body)) as T
  }
  return { guest, readDemo, exampleId: patients[0].id }
}

export const specialty = specialtyFrom(globalThis.location?.search ?? '')
export const options = Object.entries(practices).map(([id, profile]) => ({ id, label: profile.label }))
export const { guest, readDemo, exampleId } = createDemo(specialty)
