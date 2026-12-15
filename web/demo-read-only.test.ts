import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calendarDate, plusDays } from '../shared/dates'
import type { SearchResult } from '../shared/search'
import type { Appointment, ChartEntry, Patient, PatientPage, PatientSummary } from '../shared/types'
import { guest, readDemo } from './src/demo'

const search = (q: string) => readDemo<PatientPage>('/patients/search', 'POST', { q, offset: 0, limit: 10 })

test('Gast kann über die Suche eine Beispielakte mit Einträgen öffnen', () => {
  assert.ok(guest.active)
  assert.notEqual(guest.role, 'admin')
  assert.deepEqual(new Set(guest.permissions), new Set(['core.calendar.read', 'core.patients.read', 'core.records.read']))
  const { items, total } = search('Wagner')
  assert.equal(total, 1)
  assert.equal(items[0].firstName, 'Laura')
  assert.equal(search('KeinBeispielname').total, 0)
  const path = '/patients/' + items[0].id
  const patient = readDemo<Patient>(path, 'GET')
  assert.equal(patient.id, items[0].id)
  assert.equal(patient.lastName, 'Wagner')
  const entries = readDemo<ChartEntry[]>(path + '/entries', 'GET')
  assert.ok(entries.length > 0 && entries.every(entry => entry.patientId === patient.id))
  const hits = readDemo<SearchResult>('/record-search', 'POST', { query: entries[0].title, area: 'chart' })
  assert.ok(hits.items.some(hit => hit.id === entries[0].id && hit.patient.id === patient.id))
})

test('Kalender begrenzt den Zeitraum inklusive Randtagen und löst die Patientennamen auf', () => {
  const today = calendarDate()
  const appointments = (from: string, to: string) =>
    readDemo<Appointment[]>('/appointments?from=' + from + '&to=' + to, 'GET')
  const range = appointments(plusDays(today, -7), plusDays(today, 7))
  assert.ok(range.length > 0)
  const { date, patientId } = range[0]
  assert.deepEqual(appointments(date, date), range.filter(item => item.date === date))
  const people = readDemo<PatientSummary[]>('/patients/lookup', 'POST', { ids: [patientId] })
  assert.deepEqual(people.map(person => person.id), [patientId])
})

test('Schreibversuche und unbekannte Routen werden abgelehnt und lassen die Beispieldaten unverändert', () => {
  const path = '/patients/' + search('Wagner').items[0].id
  const before = readDemo<Patient>(path, 'GET')
  const draft = readDemo<Patient>(path, 'GET')
  draft.lastName = 'Entwurf'
  assert.equal(readDemo<Patient>(path, 'GET').lastName, 'Wagner')
  for (const [method, url] of [
    ['POST', '/patients'], ['PATCH', path], ['DELETE', path], ['PUT', '/practice'],
    ['POST', '/portal/wishes'], ['GET', '/unknown'],
  ]) {
    assert.throws(() => readDemo(url, method, { lastName: 'Test' }), /schreibgeschützt/, method + ' ' + url)
  }
  assert.deepEqual(readDemo<Patient>(path, 'GET'), before)
})
