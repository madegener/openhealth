import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import express from 'express'
import { ApiError } from './helpers.js'
import { createIdentityAdmin } from './identity-admin.js'
import { createKeycloak, enrollmentActions } from './keycloak.js'

const env = {
  OIDC_ISSUER: 'https://login.example.invalid/realms/openhealth',
  APP_ORIGIN: 'https://praxis.example.invalid',
  OIDC_ADMIN_SUB: randomUUID(),
  OIDC_CLIENT_SECRET: randomBytes(32).toString('hex'),
  OIDC_MANAGEMENT_SECRET: randomBytes(32).toString('hex'),
}

test('Kontoverwaltung braucht ein eigenes Geheimnis und einen Praxis-Realm', () => {
  assert.equal(createIdentityAdmin({}), undefined)
  for (const invalid of [
    { OIDC_ISSUER: 'https://login.example.invalid/realms/master' },
    { OIDC_INTERNAL_URL: 'http://remote.invalid' },
    { OIDC_MANAGEMENT_SECRET: env.OIDC_CLIENT_SECRET },
  ]) assert.throws(() => createIdentityAdmin({ ...env, ...invalid }))
})

test('Registrierungen verwenden nur bekannte Keycloak-Aktionen und erfordern erneute Anmeldung', async () => {
  const kc = createKeycloak(env)
  const flow = { state: randomUUID(), nonce: randomUUID(), verifier: randomBytes(32).toString('base64url') }
  for (const action of enrollmentActions) {
    const { searchParams } = new URL(await kc.authorization(flow, action))
    assert.equal(searchParams.get('prompt'), 'login')
    assert.equal(searchParams.get('code_challenge_method'), 'S256')
    assert.equal(searchParams.get('kc_action'), {
      passkey: 'webauthn-register-passwordless', 'security-key': 'webauthn-register',
      totp: 'CONFIGURE_TOTP', password: 'UPDATE_PASSWORD',
    }[action])
  }
  assert.ok(!new URL(await kc.authorization(flow)).searchParams.has('kc_action'))
})

test('Dienstkonto schützt temporäre Kennwörter, Kontokennung und Anmeldemittel', async t => {
  const fake = express()
  const id = randomUUID()
  const bearer = randomUUID()
  const writes: { method: string, path: string, body: any }[] = []
  fake.use(express.urlencoded({ extended: false }), express.json())
  fake.post('/realms/openhealth/protocol/openid-connect/token', (req, res) => {
    if (req.body.client_id !== 'openhealth-accounts' || req.body.client_secret !== env.OIDC_MANAGEMENT_SECRET ||
        req.body.grant_type !== 'client_credentials') return void res.sendStatus(401)
    res.json({ access_token: bearer })
  })
  fake.use('/admin/realms/openhealth/users', (req, res) => {
    if (req.get('authorization') !== 'Bearer ' + bearer) return void res.sendStatus(401)
    if (req.method === 'GET') return void res.json([
      { type: 'otp', secretData: 'vertraulich', credentialData: 'vertraulich', userLabel: 'Telefon', createdDate: 1000 },
    ])
    writes.push({ method: req.method, path: req.path, body: req.body })
    if (req.path === '/') {
      if (writes.length > 1) return void res.status(409).send('vertraulich')
      return void res.location('https://login.example.invalid/admin/realms/openhealth/users/' + id).status(201).end()
    }
    res.status(204).end()
  })
  const server = fake.listen(0, '127.0.0.1')
  t.after(() => { server.close() })
  await once(server, 'listening')
  const management = createIdentityAdmin({ ...env, OIDC_INTERNAL_URL: 'http://127.0.0.1:' + (server.address() as AddressInfo).port })!
  const user = { name: 'Sina Muster', email: 'sina@example.invalid' }
  const created = await management.create(user)
  assert.equal(created.keycloakId, id)
  assert.equal(writes[0].body.credentials[0].value, created.temporaryPassword)
  assert.equal(writes[0].body.credentials[0].temporary, true)
  assert.deepEqual(writes[0].body.requiredActions, ['UPDATE_PASSWORD'])
  assert.deepEqual(await management.credentials(id), [{ type: 'otp', label: 'Telefon', createdAt: '1970-01-01T00:00:01.000Z' }])
  await assert.rejects(management.setEnabled('../clients', true))
  const reset = await management.resetPassword(id)
  assert.notEqual(reset.temporaryPassword, created.temporaryPassword)
  assert.equal(writes[1].body.temporary, true)
  await management.setEnabled(id, false)
  await management.logout(id)
  await management.remove(id)
  assert.deepEqual(writes.slice(1).map(w => w.method + ' ' + w.path), [
    'PUT /' + id + '/reset-password', 'PUT /' + id, 'POST /' + id + '/logout', 'DELETE /' + id,
  ])
  await assert.rejects(management.create(user), e => e instanceof ApiError && e.status === 409 && !e.message.includes('vertraulich'))
})
