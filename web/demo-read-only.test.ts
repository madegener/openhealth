import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { calendarDate, monday, plusDays } from '../shared/dates'
import type { ChartDocument } from '../shared/documents'
import { specialtyFrom } from './src/demo-cases'
import { practiceData } from './src/demo-data'
import type { Desk, DeskOverview } from '../shared/desk'
import type { SearchResult } from '../shared/search'
import type { Appointment, ChartEntry, Patient, PatientPage, PatientSummary } from '../shared/types'
import { createDemo, guest, readDemo } from './src/demo'
import type { User } from '../shared/types'
import type { ModuleInfo } from '../shared/modules'
import type { PracticeReport } from '../shared/practice-overview'
import type { LedgerRow } from '../shared/billing'
import type { QuotaBoard } from '../shared/quota-board'
import type { WorkItem } from '../shared/series'
import type { DemoCase } from './src/demo-admin'

const search = (q: string) => readDemo<PatientPage>('/patients/search', 'POST', { q, offset: 0, limit: 10 })

test('Startseite zeigt dieselben Termine und offenen Aufgaben wie Kalender und Aufgabenliste', async () => {
  const home = await readDemo<DeskOverview>('/desk/overview', 'GET')
  assert.equal(home.day, calendarDate())
  const slots = await readDemo<Appointment[]>('/appointments?from=' + home.day + '&to=' + home.day, 'GET')
  assert.ok(slots.length > 0 && slots.some(slot => slot.userId === guest.id))
  assert.deepEqual(home.appointments, slots.map(({ id, patientId, userId, status, start, end, room, type }) =>
    ({ id, patientId, userId, status, start, end, room, type })))
  const desk = await readDemo<Desk>('/desk', 'GET')
  assert.equal(home.tasks.length, 4)
  assert.deepEqual(home.tasks.map(task => task.id), desk.tasks.filter(t => !t.done).map(t => t.id))
  await assert.rejects(() => readDemo('/tasks/' + home.tasks[0].id, 'PATCH', { done: true, revision: 1 }), /schreibgeschützt/)
  assert.deepEqual((await readDemo<DeskOverview>('/desk/overview', 'GET')).tasks, home.tasks)
})

test('Gast kann über die Suche eine Beispielakte mit Einträgen öffnen', async () => {
  assert.ok(guest.active)
  assert.notEqual(guest.role, 'admin')
  assert.deepEqual(new Set(guest.permissions), new Set(['core.calendar.read', 'core.patients.read', 'core.records.read', 'core.documents.read']))
  const { items, total } = await search('Wagner')
  assert.equal(total, 1)
  assert.equal(items[0].firstName, 'Laura')
  assert.equal((await search('KeinBeispielname')).total, 0)
  const path = '/patients/' + items[0].id
  const patient = await readDemo<Patient>(path, 'GET')
  assert.equal(patient.id, items[0].id)
  assert.equal(patient.lastName, 'Wagner')
  const entries = await readDemo<ChartEntry[]>(path + '/entries', 'GET')
  assert.ok(entries.length > 0 && entries.every(entry => entry.patientId === patient.id))
  const hits = await readDemo<SearchResult>('/record-search', 'POST', { query: entries[0].title, area: 'chart' })
  assert.ok(hits.items.some(hit => hit.id === entries[0].id && hit.patient.id === patient.id))
})

test('Kalender begrenzt den Zeitraum inklusive Randtagen und löst die Patientennamen auf', async () => {
  const today = calendarDate()
  const appointments = (from: string, to: string) =>
    readDemo<Appointment[]>('/appointments?from=' + from + '&to=' + to, 'GET')
  const range = await appointments(plusDays(today, -7), plusDays(today, 7))
  assert.ok(range.length > 0)
  const { date, patientId } = range[0]
  assert.deepEqual(await appointments(date, date), range.filter(item => item.date === date))
  const people = await readDemo<PatientSummary[]>('/patients/lookup', 'POST', { ids: [patientId] })
  assert.deepEqual(people.map(person => person.id), [patientId])
})

test('Schreibversuche und unbekannte Routen werden abgelehnt und lassen die Beispieldaten unverändert', async () => {
  const path = '/patients/' + (await search('Wagner')).items[0].id
  const before = await readDemo<Patient>(path, 'GET')
  const draft = await readDemo<Patient>(path, 'GET')
  draft.lastName = 'Entwurf'
  assert.equal((await readDemo<Patient>(path, 'GET')).lastName, 'Wagner')
  for (const [method, url] of [
    ['POST', '/patients'], ['PATCH', path], ['DELETE', path], ['PUT', '/practice'],
    ['POST', '/portal/wishes'], ['GET', '/unknown'],
  ]) {
    await assert.rejects(() => readDemo(url, method, { lastName: 'Test' }), /schreibgeschützt/, method + ' ' + url)
  }
  assert.deepEqual(await readDemo<Patient>(path, 'GET'), before)
})

test('Ohne gültigen Fachbereich startet die Physiotherapie', () => {
  for (const search of ['', '?fachbereich=unbekannt', '?fachbereich=constructor']) {
    assert.equal(specialtyFrom(search), 'physiotherapie')
  }
})

for (const [id, name, title, keyword] of [
  ['physiotherapie', 'Laura Wagner', 'Übungsplan', 'Gewichtsverlagerung'],
  ['psychotherapie', 'Johanna Stein', 'Schlaftagebuch', 'Spaziergang um 22.45'],
  ['hausarztpraxis', 'Martin Hansen', 'Laborbefund', 'Kreatinin'],
] as const) {
  test(id + ' zeigt die Verwaltung ohne Schreibrechte oder echte Sitzungen', async () => {
    const { guest, readDemo, exampleId } = createDemo(id)
    const users = await readDemo<User[]>('/users','GET')
    assert.ok(users.find(member=>member.id===guest.id)?.roles?.includes('admin'))
    assert.ok(users.some(member=>member.role==='reception' && !member.canTreat))
    assert.ok(!guest.roles?.includes('admin') && guest.permissions?.every(key=>key.endsWith('.read')))
    const modules = await readDemo<ModuleInfo[]>('/modules','GET')
    const active = modules.filter(m=>m.active).map(m=>m.id)
    assert.ok(active.includes({physiotherapie:'physiotherapy',psychotherapie:'psychotherapy',hausarztpraxis:'general-practice'}[id]))
    assert.ok(active.includes('billing') && active.length < modules.length)
    for (const [method,path] of [
      ['POST','/modules/kim/deactivate'], ['POST','/modules/kim/install'], ['POST','/roles'],
      ['POST','/users'], ['PATCH','/users/'+guest.id], ['POST','/audit/check'],
      ['GET','/sessions'], ['POST','/kim/send'], ['POST','/modules/billing/billing'],
    ]) await assert.rejects(readDemo(path,method,{}), /schreibgeschützt/)
    modules[0].active = false
    assert.ok((await readDemo<ModuleInfo[]>('/modules','GET'))[0].active)
    assert.deepEqual(await readDemo('/users','GET'),users)
    const records = await readDemo<DemoCase[]>('/demo/cases','GET')
    assert.equal(records[0].patient.id,exampleId)
    const doc = records[0].documents[0]
    const preview = await readDemo<{text:string}>('/patients/'+exampleId+'/documents/'+doc.id+'/preview','GET')
    assert.ok(preview.text.includes(doc.title) && preview.text.includes(name))
    if (id==='physiotherapie') {
      const rows = await readDemo<WorkItem[]>('/modules/physiotherapy/worklist','GET')
      assert.equal(rows[0].patient.id,exampleId)
      assert.ok(rows.every(r=>r.units===r.planned+r.confirmed+r.missing))
    } else if (id==='psychotherapie') {
      const board = await readDemo<QuotaBoard>('/modules/psychotherapy/quota-board/search','POST',{filter:'low'})
      assert.ok(board.items.length && board.items.every(item=>item.remaining!<=2))
      assert.equal(board.counts.low,board.items.length)
    }
  })

  test(id + ' verknüpft Praxisübersicht, Rechnungen, Protokoll und Kalender', async () => {
    const {readDemo,exampleId} = createDemo(id)
    const from = monday(calendarDate())
    const dates = 'from='+from+'&to='+plusDays(from,6)
    const report = await readDemo<PracticeReport>('/practice/overview?'+dates+'&billing=billing','GET')
    const appointments = await readDemo<Appointment[]>('/appointments?'+dates,'GET')
    assert.equal(report.days.length,7)
    assert.equal(report.totals.bookings,appointments.length)
    assert.equal(report.totals.capacityMinutes,report.totals.freeMinutes+report.totals.occupiedMinutes)
    const bills = await readDemo<LedgerRow[]>('/modules/billing/billing','GET')
    assert.ok(bills.some(b=>b.balance>0) && bills.some(b=>b.status==='Bezahlt'))
    assert.equal(report.outstanding?.cents,bills.reduce((sum,b)=>sum+b.balance,0))
    type Log = {items:{patientId:string,id:string}[],next:string|null}
    const first = await readDemo<Log>('/audit/search','POST',{limit:50})
    const second = await readDemo<Log>('/audit/search','POST',{limit:50,before:first.next})
    assert.ok(first.next && second.items.length && !second.next)
    assert.ok(!second.items.some(e=>first.items.some(f=>e.id===f.id)))
    const events = await readDemo<Log>('/audit/search','POST',{patientId:exampleId,action:'document.created'})
    assert.equal(events.items.length,2)
    assert.ok(events.items.every(event=>event.patientId===exampleId))
  })

  test(id + ' verbindet Tagesplan, Akten, Suchtreffer und schreibgeschützte PDF-Dateien', async () => {
    const specialty = specialtyFrom('?fachbereich=' + id)
    assert.equal(specialty, id)
    const { readDemo, exampleId } = createDemo(specialty)
    const home = await readDemo<DeskOverview>('/desk/overview', 'GET')
    assert.ok(home.appointments.some(a => a.patientId === exampleId))
    const { items } = await readDemo<PatientPage>('/patients/search', 'POST', { q: '' })
    assert.equal(items.length, 30)
    const example = items.find(p => p.id === exampleId)!
    assert.equal(example.firstName + ' ' + example.lastName, name)
    const find = (area: string) => readDemo<SearchResult>('/record-search', 'POST', { query: keyword, area })
    const hits = (await find('documents')).items
    assert.deepEqual((await find('all')).items, hits)
    assert.equal((await find('chart')).items.length, 0)
    assert.equal(hits.length, 1)
    const hit = hits[0]
    assert.equal(hit.patient.id, exampleId)
    assert.equal(hit.kind, 'document')
    assert.ok(hit.title.startsWith(title))
    const path = '/patients/' + exampleId + '/documents/' + hit.id
    const { text } = await readDemo<{text:string}>(path + '/preview', 'GET')
    assert.ok(text.includes(name))
    assert.ok(text.split('\n')[hit.line! - 1].includes(keyword))
    const other = path.replace(exampleId, items[1].id)
    await assert.rejects(readDemo(other, 'GET'), /nicht gefunden/)
    await assert.rejects(readDemo(other + '/preview', 'GET'), /nicht gefunden/)
    await assert.rejects(readDemo(path, 'DELETE'), /schreibgeschützt/)
    for (const patient of items) {
      const base = '/patients/' + patient.id
      const entries = await readDemo<ChartEntry[]>(base + '/entries', 'GET')
      const docs = await readDemo<ChartDocument[]>(base + '/documents', 'GET')
      assert.ok(entries.length > 0)
      assert.equal(docs.length, entries.length)
      if (patient.id === exampleId) assert.equal(docs.length, 2)
      for (const doc of docs) {
        assert.equal(doc.state, 'released')
        const docPath = base + '/documents/' + doc.id
        const preview = await readDemo<{text:string}>(docPath + '/preview', 'GET')
        assert.ok(preview.text.includes(patient.firstName + ' ' + patient.lastName))
        // The standard PDF fonts use WinAnsi. Check the synthetic text before encoding.
        assert.doesNotMatch(preview.text, /[^\x00-\xff–—„“”’…€]/u)
        const pdf = await readDemo<Blob>(docPath, 'GET')
        assert.equal(pdf.type, 'application/pdf')
        assert.equal(await pdf.slice(0, 5).text(), '%PDF-')
        assert.equal(doc.bytes, pdf.size)
        assert.equal(doc.sha256, createHash('sha256').update(new Uint8Array(await pdf.arrayBuffer())).digest('hex'))
      }
    }
  })

  test(id + ' zeigt an jedem Wochentag Termine ohne Doppelbuchungen', () => {
    for (let day = 0; day < 7; day++) {
      const today = plusDays('2026-03-23', day)
      const { appointments, entries } = practiceData(id, today)
      assert.ok(appointments.some(a => a.date === today))
      for (let i = 0; i < 5; i++) {
        assert.ok(appointments.filter(a => a.date === plusDays(monday(today), i)).length >= 4)
      }
      assert.ok(entries.every(e => e.createdAt.slice(0, 10) < today))
      appointments.forEach((a, i) => {
        assert.ok(!appointments.slice(i + 1).some(b => a.date === b.date && b.start < a.end &&
          (a.room === b.room || a.userId === b.userId || a.patientId === b.patientId)), JSON.stringify(a))
      })
    }
  })
}
