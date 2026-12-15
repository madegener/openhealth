import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { testServer } from './testing.js'
import { migrate } from './migrate.js'
import { testProvider } from './test-provider.js'

test('FHIR und GDT exportieren nur Stammdaten, Import zeigt geprüfte Vorschau ohne Speicherung', {
  skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt',
}, async t => {
  const { url, pool, login } = await testServer(t)
  const owner = await login()
  async function send(path: string, status = 200, body?: object, headers = owner) {
    const response = await fetch(url + path, {
      method: body ? 'POST' : 'GET', body: JSON.stringify(body), headers: { ...headers, 'content-type': 'application/json' },
    })
    assert.equal(response.status, status, path)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    if (path.endsWith('/fhir') && response.ok) assert.match(response.headers.get('content-type')!, /^application\/fhir\+json/)
    return response.json()
  }
  const input = {
    firstName: 'Renée', lastName: 'Müller', birthDate: '2000-02-29', insurance: 'Intern',
    phone: '0800-123', email: 'test@example.invalid', address: 'Musterstraße 1, Hamburg',
  }
  const { id } = await send('/patients', 201, input)
  const path = '/patients/' + id + '/export/'
  const fhir = await send(path + 'fhir')
  assert.equal(fhir.resourceType, 'Patient')
  assert.equal(fhir.id, id)
  assert.ok(!JSON.stringify(fhir).includes('Intern'))
  const base64 = (await send(path + 'gdt')).base64
  const lines = Buffer.from(base64, 'base64').toString('latin1').split('\r\n')
  assert.equal(lines.shift(), '01380006301')
  assert.equal(lines.shift(), '0148100' + String(Buffer.from(base64, 'base64').length).padStart(5, '0'))
  assert.ok(lines.includes('0153101Müller'))
  assert.ok(lines.includes('017310329022000'))
  await migrate(pool, testProvider, false)
  assert.equal((await send(path + 'gdt')).base64, base64)
  await send(path + 'gdt?number=abc', 400)
  const preview = (format: string, data: string, status = 200) =>
    send('/patients/import/preview', status, { format, data })
  assert.deepEqual(await preview('fhir', JSON.stringify(fhir)), { ...input, insurance: '' })
  assert.deepEqual(await preview('gdt', base64), { ...input, phone: '', email: '', insurance: '', address: '' })
  await preview('fhir', JSON.stringify({ ...fhir, birthDate: '2021-02-29' }), 400)
  await preview('fhir', 'not-json', 400)
  await preview('gdt', base64.slice(4), 400)
  await preview('gdt', Buffer.from('0008000').toString('base64'), 400)
  assert.equal((await pool.query('SELECT id FROM patients')).rowCount, 1)
  const log = (await pool.query('SELECT action FROM audit_log ORDER BY id')).rows
  assert.deepEqual(log.map(r => r.action), ['patient.created', 'patient.exported.fhir', 'patient.exported.gdt', 'patient.exported.gdt'])
  const keycloakId = randomUUID()
  await send('/users', 201, { name: 'Technik', email: 'tech@example.invalid', keycloakId, role: 'technical' })
  const tech = await login(keycloakId)
  await send(path + 'fhir', 403, undefined, tech)
  await send('/patients/import/preview', 403, { format: 'gdt', data: base64 }, tech)
})
