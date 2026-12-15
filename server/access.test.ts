import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { can, type AccessOverview, type AccessRole, type ActiveSession, type UserResult } from '../shared/access.js'
import type { User } from '../shared/types.js'
import type { IdentityAdmin } from './identity-admin.js'
import { migrate } from './migrate.js'
import { testProvider } from './test-provider.js'
import { testServer } from './testing.js'

const integration = { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt' }

function client(url: string, headers: Record<string, string>) {
  return async <T = unknown>(path: string, status = 200, method = 'GET', body?: unknown) => {
    const response = await fetch(url + path, {
      method, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    assert.equal(response.status, status, method + ' ' + path + ' (' + response.status + ')')
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return (status === 204 ? undefined : await response.json()) as T
  }
}

function profile(name: string, roles: string[]) {
  return { name, email: name + '@example.invalid', roles, keycloakId: randomUUID() }
}

test('Eigene Rollen, kombinierte Rechte und Modulfreigaben bleiben nach Neustart erhalten', integration, async t => {
  const { url, pool, login } = await testServer(t, true)
  const owner = client(url, await login())
  const overview = await owner<AccessOverview>('/roles')
  assert.equal(overview.managementEnabled, false)
  assert.ok(overview.permissions.some(p => p.id === 'physiotherapy.series.read'))
  await owner('/roles', 400, 'POST', { name: 'Frei', permissions: ['*'] })
  await owner('/roles', 400, 'POST', { name: 'Frei', permissions: ['core.invented'] })
  await owner('/roles/admin', 409, 'PATCH', { name: 'Nicht ändern' })
  const role = await owner<AccessRole>('/roles', 201, 'POST', { name: 'Einblick', permissions: ['physiotherapy.series.read'] })
  assert.deepEqual(role.permissions, ['core.patients.read', 'core.records.read', 'physiotherapy.series.read'])
  await owner('/roles', 409, 'POST', { name: 'EINBLICK', permissions: role.permissions })
  const staff = profile('staff', ['reception', role.id])
  const user = await owner<User>('/users', 201, 'POST', staff)
  await owner('/roles/' + role.id, 409, 'DELETE')
  await migrate(pool, testProvider, true)
  const assigned = client(url, await login(staff.keycloakId))
  const { user: actor } = await assigned<{ user: User }>('/me')
  assert.equal(actor.id, user.id)
  assert.deepEqual(new Set(actor.roles), new Set(staff.roles))
  assert.ok(can(actor, 'core.calendar.manage'))
  assert.ok(can(actor, 'physiotherapy.series.read'))
  assert.equal(can(actor, 'core.records.write'), false)
  const [patient] = await assigned<{ id: string }[]>('/patients')
  const entries = '/modules/physiotherapy/patients/' + patient.id + '/entries'
  await assigned(entries)
  await assigned(entries, 403, 'POST', {})
  await assigned('/patients/' + patient.id + '/entries', 403, 'POST', {})
  await owner('/roles/' + role.id, 200, 'PATCH', { permissions: ['core.records.write'] })
  await assigned('/me').then(me => assert.equal((me as {user: null}).user, null))
  await assigned('/patients', 401)
  const changed = await owner<User[]>('/users')
  assert.equal(changed.find(u => u.id === user.id)?.canTreat, true)
  await owner('/users/' + user.id, 200, 'PATCH', { roles: ['reception'] })
  await owner('/roles/' + role.id, 204, 'DELETE')
})

test('Technische Administration erhält keinen Aktenzugang und darf sich keine höheren Rechte geben', integration, async t => {
  const { url, login } = await testServer(t)
  const owner = client(url, await login())
  const [admin] = await owner<User[]>('/users')
  const input = profile('tech', ['technical'])
  const member = await owner<User>('/users', 201, 'POST', input)
  const technical = client(url, await login(input.keycloakId))
  await technical('/patients', 403)
  await technical('/audit', 403)
  await technical('/users')
  await technical('/roles')
  await technical('/users/' + admin.id, 403, 'PATCH', { active: false })
  await technical('/users/' + admin.id + '/reset-password', 403, 'POST')
  await technical('/users/' + member.id, 409, 'PATCH', { roles: ['admin'] })
  await technical('/users', 403, 'POST', profile('manual', ['technical']))
  await technical('/users', 403, 'POST', { ...profile('new', ['reception']), keycloakId: undefined })
  await technical('/roles', 403, 'POST', { name: 'Unzulässig', permissions: ['core.records.read'] })
  const lower = await technical<AccessRole>('/roles', 201, 'POST', {
    name: 'Modulbetreuung', permissions: ['core.modules.install'],
  })
  await technical('/roles/' + lower.id, 403, 'PATCH', { permissions: ['core.records.read'] })
  await technical('/users', 201, 'POST', { name: 'Hilfe', email: 'help@example.invalid', roles: [lower.id] })
  await owner('/users/' + member.id, 200, 'PATCH', { roles: ['technical', lower.id] })
  const fresh = client(url, await login(input.keycloakId))
  await fresh('/roles/' + lower.id, 409, 'PATCH', { name: 'Eigene Rolle' })
})

test('Gleichzeitige Deaktivierungen lassen mindestens ein aktives Leitungskonto bestehen', integration, async t => {
  const { url, pool, login } = await testServer(t)
  const first = await login()
  const actor = client(url, first)
  const [one] = await actor<User[]>('/users')
  const second = profile('second', ['admin'])
  const two = await actor<User>('/users', 201, 'POST', second)
  const other = await login(second.keycloakId)
  const responses = await Promise.all([[first, two.id], [other, one.id]].map(([headers, id]) =>
    fetch(url + '/users/' + id, {
      method: 'PATCH', headers: { ...headers as typeof first, 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: false }),
    })))
  assert.equal(responses.filter(r => r.status === 200).length, 1)
  assert.equal((await pool.query("SELECT id FROM users WHERE active AND role = 'admin'")).rowCount, 1)
})

test('Konten in Keycloak anlegen, sperren und zurücksetzen, ohne Geheimnisse zu protokollieren', integration, async t => {
  const calls: string[] = []
  const keycloakId = randomUUID()
  const initial = randomUUID()
  const reset = randomUUID()
  let unavailable = false
  const management: IdentityAdmin = {
    async create() { return { keycloakId, temporaryPassword: initial } },
    async resetPassword(id) { calls.push('reset-' + id); return { temporaryPassword: reset } },
    async setEnabled(id, enabled) {
      if (unavailable) throw new Error('test outage')
      calls.push(String(enabled) + '-' + id)
    },
    async logout(id) { calls.push('logout-' + id) },
    async remove(id) { calls.push('remove-' + id) },
    async credentials(id) { return [{ type: 'otp', label: 'Test', createdAt: null, hidden: id }] },
  }
  const { url, pool, login } = await testServer(t, false, { ...testProvider, management })
  const owner = client(url, await login())
  const pending = await owner<User>('/users', 201, 'POST', { name: 'Team', email: 'team@example.invalid', role: 'reception' })
  const path = '/users/' + pending.id
  const account = await owner<UserResult>(path, 200, 'PATCH', { provision: true })
  assert.equal(account.managed, true)
  assert.equal(account.temporaryPassword, initial)
  assert.equal(account.keycloakId, keycloakId)
  assert.equal((await owner<User>(path, 200, 'PATCH', {email: 'contact@example.invalid'})).loginEmail, pending.email)
  await owner(path, 409, 'PATCH', { provision: true })
  const staff = client(url, await login(keycloakId))
  assert.deepEqual(await staff('/credentials'), [{ type: 'otp', label: 'Test', createdAt: null }])
  await staff(path + '/reset-password', 403, 'POST')
  assert.deepEqual(await owner(path + '/reset-password', 200, 'POST'), { temporaryPassword: reset })
  assert.deepEqual(calls, ['logout-' + keycloakId, 'reset-' + keycloakId])
  await staff('/patients', 401)
  const renewed = client(url, await login(keycloakId))
  await owner(path + '/logout', 204, 'POST')
  await renewed('/patients', 401)
  await owner(path, 200, 'PATCH', { active: false })
  await owner(path, 200, 'PATCH', { active: true })
  assert.ok(calls.includes('false-' + keycloakId) && calls.includes('true-' + keycloakId))
  const next = client(url, await login(keycloakId))
  unavailable = true
  const result = await owner<UserResult>(path, 200, 'PATCH', { active: false })
  assert.ok(result.warning)
  await next('/patients', 401)
  const dumped = JSON.stringify([await owner('/users'), await owner('/audit'), (await pool.query('SELECT * FROM users')).rows])
  assert.ok(!dumped.includes(initial) && !dumped.includes(reset))
})

test('Sitzungsübersicht ist auf das eigene Konto oder autorisierte Personen beschränkt', integration, async t => {
  const { url, login } = await testServer(t)
  const owner = client(url, await login())
  const input = profile('employee', ['reception'])
  await owner('/users', 201, 'POST', input)
  const employee = client(url, await login(input.keycloakId))
  const second = client(url, await login(input.keycloakId))
  const sessions = await owner<ActiveSession[]>('/sessions')
  assert.equal(sessions.length, 3)
  const mine = await employee<ActiveSession[]>('/sessions')
  assert.equal(mine.length, 2)
  assert.equal(mine[0].current, true)
  assert.ok(!JSON.stringify(mine).includes(input.keycloakId))
  await employee('/sessions/' + sessions[0].id, 404, 'DELETE')
  await employee('/sessions/' + mine[0].id, 409, 'DELETE')
  await employee('/sessions/' + mine[1].id, 204, 'DELETE')
  await second('/patients', 401)
  await owner('/sessions/' + mine[0].id, 204, 'DELETE')
  await employee('/patients', 401)
})
