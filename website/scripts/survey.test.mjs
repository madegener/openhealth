import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { GET, POST } from '../app/api/umfrage/route.ts'
import { purgeExpired } from '../server/survey-db.ts'
import { features, survey } from '../content/survey.ts'

const answers = {
  role: '', software: 'Testprogramm', cost: '', pain: '', barrier: '',
  features: [], extra: '', need: '', testing: '', services: '', cooperative: '',
  comment: '', email: '', contact: false, consent: true,
}

test('Eine Antwort reicht, Kontakt ist freiwillig und erfordert eine gültige Adresse', () => {
  const valid = patch => survey.safeParse({ ...answers, ...patch }).success
  assert.ok(valid({}))
  assert.ok(valid({ contact: true, email: 'demo@example.test' }))
  for (const patch of [
    { software: ' ' }, { consent: false }, { contact: true }, { email: 'demo@example.test' },
    { contact: true, email: 'ungueltig' }, { role: 'x'.repeat(121) }, { ip: 'test' },
    { testing: 'unbekannt' }, { features: features.slice(0, 6) },
    { features: [features[0], features[0]] }, { features: features.slice(0, 5), extra: 'Test' },
  ]) assert.equal(valid(patch), false)
  assert.ok(valid({ features: features.slice(0, 4), extra: 'Test' }))
})

test('Next.js prüft Anfragen und erhält Antworten über Neustarts und Wiederholungen hinweg', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'openhealth-test-'))
  const file = join(dir, 'umfrage.sqlite')
  const origin = 'https://survey.example.test'
  const previous = { ...process.env }
  process.env.OPENHEALTH_SURVEY_DIR = dir
  process.env.OPENHEALTH_SITE_URL = origin
  t.after(() => {
    process.env = previous
    rmSync(dir, { recursive: true })
  })
  purgeExpired()
  const key = randomUUID()
  const send = (patch, from = origin, type = 'application/json') => POST(new Request(origin + '/api/umfrage/', {
    method: 'POST', headers: { origin: from, 'content-type': type },
    body: JSON.stringify({ key, answers: { ...answers, ...patch } }),
  }))
  assert.equal((await send({}, 'https://other.example.test')).status, 403)
  assert.equal((await send({}, origin, 'text/plain')).status, 415)
  assert.equal((await send({ pain: 'x'.repeat(17000) })).status, 413)
  assert.equal((await send({ consent: false })).status, 422)
  assert.equal((await send({ email: 'demo@example.test' })).status, 422)
  const response = await send({})
  assert.equal(response.status, 201)
  const { receipt } = await response.json()
  assert.match(receipt, /^[a-f0-9]{32}$/)
  purgeExpired()
  assert.equal((await (await send({})).json()).receipt, receipt)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const db = new DatabaseSync(file)
  try {
    const rows = db.prepare('SELECT * FROM responses').all()
    assert.equal(rows.length, 1)
    assert.deepEqual(JSON.parse(rows[0].answers), answers)
    assert.deepEqual(await GET().json(), { survey: 1 })
    db.exec('UPDATE responses SET created = 0')
    purgeExpired()
    assert.equal(db.prepare('SELECT count(*) AS n FROM responses').get().n, 0)
  } finally {
    db.close()
  }
})

test('Adminzugriff benötigt ein Passwort und eine gültige Sitzung', async t => {
  const { login, logout, readEntries } = await import('../server/survey-admin.ts')
  const { saveResponse } = await import('../server/survey-db.ts')
  const dir = mkdtempSync(join(tmpdir(), 'openhealth-admin-'))
  const previous = { ...process.env }
  t.after(() => {
    process.env = previous
    rmSync(dir, { recursive: true })
  })
  process.env.OPENHEALTH_SURVEY_DIR = dir
  delete process.env.OPENHEALTH_SURVEY_ADMIN_PASSWORD
  assert.equal(login('').error, 'gesperrt')
  process.env.OPENHEALTH_SURVEY_ADMIN_PASSWORD = 'kurz'
  assert.equal(login('kurz').error, 'gesperrt')
  const password = randomUUID()
  process.env.OPENHEALTH_SURVEY_ADMIN_PASSWORD = password
  assert.equal(login('falsch').error, 'passwort')
  assert.equal(readEntries(), null)
  assert.equal(readEntries('f'.repeat(64)), null)

  saveResponse(randomUUID(), answers)
  const { token } = login(password)
  assert.equal(readEntries(token).length, 1)
  process.env.OPENHEALTH_SURVEY_ADMIN_PASSWORD = randomUUID()
  assert.equal(readEntries(token), null)
  process.env.OPENHEALTH_SURVEY_ADMIN_PASSWORD = password
  logout(token)
  assert.equal(readEntries(token), null)

  const next = login(password)
  const db = new DatabaseSync(join(dir, 'umfrage.sqlite'))
  try {
    assert.notEqual(db.prepare('SELECT digest FROM admin_sessions').get().digest, next.token)
    db.exec('UPDATE admin_sessions SET expires = 0')
    assert.equal(readEntries(next.token), null)
    purgeExpired()
    assert.equal(db.prepare('SELECT count(*) AS n FROM admin_sessions').get().n, 0)
  } finally {
    db.close()
  }
  for (let i = 0; i < 10; i++) login('falsch')
  assert.equal(login(password).error, 'pause')
})

test('Umfrageauswertung trennt Antworten und eingewilligte Kontakte, auch im CSV', async () => {
  const { contactList, distribution, featureCounts, reportCsv } = await import('../server/survey-report.ts')
  const { choices } = await import('../content/survey.ts')
  const first = { ...answers, created: 3, contact: true, email: 'demo@example.test', testing: 'Ja',
    cooperative: choices.cooperative[0], features: [features[0]], pain: 'Test; "Zitat"\nZeile', role: '=2+2' }
  const rows = [
    first,
    { ...first, created: 2, email: 'DEMO@example.test', cooperative: choices.cooperative[1] },
    { ...answers, created: 1, contact: false, email: 'keine-freigabe@example.test' },
  ]
  assert.deepEqual(contactList(rows), [first])
  assert.deepEqual(contactList(rows, 'gruendung'), [first])
  assert.deepEqual(contactList(rows, 'mitglied'), [])
  assert.deepEqual(contactList(rows, 'test'), [first])
  assert.deepEqual(distribution(rows, 'cooperative').map(item => item.count), [1, 1, 0, 0, 0, 1])
  assert.deepEqual(featureCounts(rows)[0], { label: features[0], count: 2 })
  const data = reportCsv(rows, false)
  assert.ok(data.startsWith('\uFEFF'))
  assert.ok(data.includes('"Test; ""Zitat""\nZeile"'))
  assert.ok(data.includes('"\'=2+2"'))
  assert.doesNotMatch(data, /@example/)
  const contacts = reportCsv(rows, true, 'gruendung')
  assert.match(contacts, /demo@example.test/)
  assert.doesNotMatch(contacts, /DEMO|keine-freigabe|Zitat/)
  assert.doesNotMatch(reportCsv(rows, true, 'mitglied'), /@example/)
})
