import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import type { Appointment, ChartEntry, Patient, User } from '../shared/types.js'
import { migrate } from './migrate.js'
import { migrations } from './schema.js'
import { testProvider } from './test-provider.js'
import { testPool, testServer } from './testing.js'

const integration = { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt' }

function client(url: string, headers: Record<string, string> = {}) {
  return async <T = unknown>(path: string, status = 200, method = 'GET', body?: unknown) => {
    const response = await fetch(url + path, {
      method, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const text = await response.text()
    assert.equal(response.status, status, `${method} ${path}: ${text}`)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return (text && JSON.parse(text)) as T
  }
}

const example = { firstName: 'Klara', lastName: 'Muster', birthDate: '2000-02-29' }

test('Sitzungen, Kontosperren und lokale Rollen', integration, async t => {
  const { url, login } = await testServer(t)
  const guest = client(url)
  await guest('/health')
  assert.equal((await guest<{ user: User | null }>('/me')).user, null)
  await guest('/patients', 401)
  await guest('/modules', 401)
  await guest('/login', 404, 'POST', { email: 'admin@openhealth.local', password: 'falsch' })
  const cross = await fetch(url + '/logout', { method: 'POST', headers: { origin: 'https://other.invalid' } })
  assert.equal(cross.status, 403)

  const admin = client(url, await login())
  const { user } = await admin<{ user: User }>('/me')
  assert.equal(user.role, 'admin')
  assert.deepEqual(Object.keys(user).sort(), ['active', 'coverageOnly', 'email', 'id', 'name', 'permissions', 'role', 'roleNames', 'roles'])
  assert.deepEqual(user.roles, ['admin'])
  assert.ok(user.permissions?.includes('core.users.manage'))
  await admin('/users/' + user.id, 409, 'PATCH', { active: false })
  await admin('/users/' + user.id.toUpperCase(), 409, 'PATCH', { active: false })
  await admin('/users/' + user.id, 409, 'PATCH', { role: 'practitioner' })
  const staff = { name: 'Empfang', email: 'team@example.invalid', keycloakId: randomUUID(), role: 'reception' }
  await admin('/users', 400, 'POST', { ...staff, password: randomUUID() })
  const member = await admin<User>('/users', 201, 'POST', staff)
  assert.equal(member.keycloakId, staff.keycloakId)
  await admin('/users', 409, 'POST', { ...staff, keycloakId: null, email: staff.email.toUpperCase() })
  const reception = client(url, await login(staff.keycloakId))
  assert.ok((await reception<User[]>('/users')).every(row => !('keycloakId' in row)))
  await reception('/users', 403, 'POST', staff)
  await reception('/users/' + member.id, 403, 'PATCH', { role: 'admin' })
  await reception('/audit', 403)

  const { id } = await reception<Patient>('/patients', 201, 'POST', example)
  await reception('/patients/' + id + '/entries', 403)
  await reception('/patients/' + id + '/entries', 403, 'POST', { title: 'X', content: 'Y' })
  await admin('/users/' + member.id, 400, 'PATCH', { password: randomUUID() })
  await admin('/users/' + member.id, 200, 'PATCH', { role: 'practitioner' })
  await reception('/patients', 401)
  const doctor = client(url, await login(staff.keycloakId))
  await doctor('/patients/' + id + '/entries')
  await admin('/users/' + member.id, 200, 'PATCH', { active: false })
  await doctor('/patients', 401)
  await admin('/users/' + member.id, 200, 'PATCH', { active: true })
  await doctor('/patients', 401)
  await admin('/logout', 200, 'POST')
  await admin('/patients', 401)
})

test('Nur eine eindeutige, dauerhafte Keycloak-Verknüpfung je Benutzer', integration, async t => {
  const { url, login } = await testServer(t)
  const admin = client(url, await login())
  const [self] = await admin<User[]>('/users')
  assert.equal(self.keycloakId, testProvider.adminSub)
  await admin('/users/' + self.id, 409, 'PATCH', { keycloakId: null })
  await admin('/users/' + self.id, 409, 'PATCH', { keycloakId: randomUUID() })
  const staff = { name: 'Behandlung', email: 'team@example.invalid', role: 'practitioner' }
  await admin('/users', 400, 'POST', { ...staff, keycloakId: 'team@example.invalid' })
  await admin('/users', 409, 'POST', { ...staff, keycloakId: testProvider.adminSub })
  const pending = await admin<User>('/users', 201, 'POST', staff)
  assert.equal(pending.keycloakId, null)
  const path = '/users/' + pending.id
  await admin(path, 409, 'PATCH', { keycloakId: testProvider.adminSub })
  const keycloakId = randomUUID()
  const linked = await admin<User>(path, 200, 'PATCH', { keycloakId: keycloakId.toUpperCase() })
  assert.equal(linked.keycloakId, keycloakId)
  await admin(path, 409, 'PATCH', { keycloakId: null })
  await admin(path, 409, 'PATCH', { keycloakId: randomUUID(), role: 'admin' })
  const edited = await admin<User>(path, 200, 'PATCH', { email: 'neu@example.invalid' })
  assert.equal(edited.keycloakId, keycloakId)
  assert.equal(edited.role, 'practitioner')
  const events = await admin<{ action: string, entityId: string }[]>('/audit')
  assert.deepEqual(events.filter(e => e.action === 'user.linked').map(e => e.entityId), [pending.id])
  assert.equal(JSON.stringify(events).includes(keycloakId), false)
})

test('Patientenakte protokolliert Änderungen und Zugriffe ohne medizinische Freitexte', integration, async t => {
  const { url, login } = await testServer(t)
  const api = client(url, await login())
  await api('/patients', 400, 'POST', { ...example, birthDate: '2025-02-29' })
  await api('/patients', 400, 'POST', { ...example, birthDate: '2999-12-31' })
  await api('/patients', 400, 'POST', { ...example, unexpected: 123 })
  const patient = await api<Patient>('/patients', 201, 'POST', { ...example, insurance: 'Privat' })
  const path = '/patients/' + patient.id
  const updated = await api<Patient>(path, 200, 'PATCH', { revision:patient.revision, phone: '0800-123' })
  assert.deepEqual(updated, { ...patient, revision:2, phone: '0800-123' })
  assert.deepEqual(await api(path), updated)
  assert.deepEqual(await api('/patients'), [{id:patient.id,...example}])
  await api('/patients/' + randomUUID() + '/entries', 404)
  const body = { title: 'Verlauf', content: 'Ein vertraulicher Eintrag' }
  await api(path + '/entries', 400, 'POST', { ...body, authorId: randomUUID() })
  const entry = await api<ChartEntry>(path + '/entries', 201, 'POST', body)
  assert.equal(entry.patientId, patient.id)
  assert.equal(entry.authorName, 'Praxisadministration')
  assert.deepEqual(await api(path + '/entries'), [entry])
  const events = await api<{ action: string }[]>('/audit')
  assert.deepEqual(events.map(item => item.action), [
    'chart.viewed', 'chart.entry.created', 'patient.updated', 'patient.created',
  ])
  assert.equal(JSON.stringify(events).includes(body.content), false)
})

test('Gleichzeitige Termine, Raum-, Patienten- und Personalkonflikte sowie Tagesgrenzen', integration, async t => {
  const { url, login } = await testServer(t)
  const api = client(url, await login())
  const [admin] = await api<User[]>('/users')
  const other = await api<User>('/users', 201, 'POST', {
    name: 'Behandlung', email: 'team@example.invalid', role: 'practitioner',
  })
  const a = await api<Patient>('/patients', 201, 'POST', example)
  const b = await api<Patient>('/patients', 201, 'POST', { ...example, firstName: 'Kim' })
  const data = {
    userId: admin.id, patientId: a.id, type: 'Kontrolle', date: '2030-10-28',
    start: '08:00', end: '09:00', room: 'Kabine A',
  }
  await client(url)('/appointments', 401, 'POST', data)
  const headers = await login()
  const races = await Promise.all([0, 1].map(() => fetch(url + '/appointments', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data),
  })))
  assert.deepEqual(races.map(r => r.status).sort(), [201, 409])
  const initial = await races.find(r => r.status === 201)!.json() as Appointment
  const more = { ...data, userId: other.id, patientId: b.id, room: 'Kabine B', start: '08:30', end: '09:30' }
  await api('/appointments', 409, 'POST', { ...more, room: ' kabine a ' })
  await api('/appointments', 409, 'POST', { ...more, patientId: a.id })
  await api('/appointments', 409, 'POST', { ...more, userId: admin.id })
  await api('/appointments', 400, 'POST', { ...more, end: '08:00' })
  await api('/appointments', 400, 'POST', { ...more, end: '24:00' })
  await api('/appointments', 201, 'POST', more)
  const next = await api<Appointment>('/appointments', 201, 'POST', { ...data, start: '09:00', end: '09:30' })
  const target = '/appointments/' + initial.id
  await api(target, 409, 'PATCH', { revision:initial.revision, end: '09:15' })
  const updated = await api<Appointment>(target, 200, 'PATCH', { revision:initial.revision, status: 'arrived' })
  assert.deepEqual(updated, { ...initial, revision:2, status: 'arrived' })
  assert.deepEqual(await api('/patients/' + a.id + '/appointments'), [next, updated])
  assert.deepEqual(await api('/appointments?from=2030-10-27&to=2030-10-27'), [])
  assert.equal((await api<Appointment[]>('/appointments?from=2030-10-28&to=2030-10-28')).length, 3)
  await api(target+'?revision=2', 204, 'DELETE')
  await api(target+'?revision=2', 404, 'DELETE')
  assert.deepEqual(await api('/patients/' + a.id + '/appointments'), [next])
})

test('Erstdaten und Module werden bei erneutem Start nicht zurückgesetzt', integration, async t => {
  const { url, login, pool } = await testServer(t, true)
  const api = client(url, await login())
  const before = await api<Patient[]>('/patients')
  assert.ok(before.length > 10)
  assert.equal((await api<User[]>('/users')).length, 4)
  assert.ok((await api<ChartEntry[]>('/patients/' + before[0].id + '/entries')).length > 0)
  assert.ok((await api<Appointment[]>('/appointments?from=2000-01-01&to=2099-12-31')).length > 20)
  await migrate(pool, { ...testProvider, adminSub: randomUUID() }, true)
  assert.deepEqual(await api('/patients'), before)
  const users = await api<User[]>('/users')
  assert.equal(users.length, 4)
  assert.deepEqual(users.map(user => user.keycloakId).filter(Boolean), [testProvider.adminSub])
})

test('Upgrade bindet nur das explizit gewählte aktive Administratorkonto und verwirft alte Sitzungen', integration, async t => {
  const pool = await testPool(t)
  await pool.query(migrations[0])
  await pool.query(`
    CREATE TABLE schema_versions (version integer PRIMARY KEY);
    INSERT INTO schema_versions VALUES (1);
    INSERT INTO users (name, email, password_hash, role, active) VALUES
      ('Admin', 'admin@openhealth.local', 'old', 'admin', true),
      ('Leitung', 'leitung@example.invalid', 'old', 'admin', true),
      ('Inaktiv', 'inaktiv@example.invalid', 'old', 'admin', false),
      ('Team', 'team@example.invalid', 'old', 'reception', true);
    INSERT INTO sessions (token_hash, user_id, expires_at)
      SELECT 'old-session', id, now() + interval '1 hour' FROM users WHERE name = 'Leitung';
  `)
  const { rows } = await pool.query<{ name: string, id: string }>('SELECT name, id FROM users')
  const ids = Object.fromEntries(rows.map(row => [row.name, row.id]))
  for (const existingAdminId of [undefined, randomUUID(), ids.Inaktiv, ids.Team]) {
    await assert.rejects(migrate(pool, { ...testProvider, existingAdminId }, false), /EXISTING_ADMIN_ID/)
  }
  // An incorrect upgrade configuration must leave the entire v1 database intact.
  assert.equal((await pool.query('SELECT password_hash FROM users')).rowCount, 4)
  assert.equal((await pool.query('SELECT * FROM sessions')).rowCount, 1)
  await migrate(pool, { ...testProvider, existingAdminId: ids.Leitung }, true)
  const users = await pool.query('SELECT * FROM users')
  assert.equal(users.rowCount, 4)
  assert.ok(users.rows.every(user => !('password_hash' in user)))
  assert.deepEqual(users.rows.filter(user => user.oidc_sub).map(user => user.id), [ids.Leitung])
  const linked = users.rows.find(user => user.id === ids.Leitung)
  assert.equal(linked.oidc_issuer, testProvider.issuer)
  assert.equal(linked.oidc_sub, testProvider.adminSub)
  assert.equal((await pool.query('SELECT * FROM sessions')).rowCount, 0)
  assert.equal((await pool.query('SELECT * FROM patients')).rowCount, 0)
})
