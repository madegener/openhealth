import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { test, type TestContext } from 'node:test'
import express from 'express'
import { exportJWK, generateKeyPair, SignJWT, type JWTPayload } from 'jose'
import { createKeycloak } from './keycloak.js'
import { testProvider } from './test-provider.js'
import { testServer } from './testing.js'

const integration = { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt' }
const clientId = 'openhealth'
const admin = testProvider.adminSub
const env = {
  OIDC_ISSUER: testProvider.issuer, APP_ORIGIN: testProvider.appOrigin, OIDC_ADMIN_SUB: admin,
  OIDC_CLIENT_SECRET: randomBytes(32).toString('hex'),
}

test('Konfiguration verweigert fehlende Geheimnisse und unsichere Zieladressen', () => {
  for (const invalid of [
    { APP_ORIGIN: 'http://praxis.example.invalid' }, { APP_ORIGIN: 'https://example.invalid/path' },
    { OIDC_INTERNAL_URL: 'http://external.example.invalid' }, { OIDC_CLIENT_SECRET: 'demo' },
    { OIDC_ISSUER: 'https://example.invalid/realms/x?test' }, { OPENHEALTH_IDLE_SECONDS: '0' },
  ]) assert.throws(() => createKeycloak({ ...env, ...invalid }))
})

// Local HTTP fixture with real RS256 signatures. Public issuer and internal
// address deliberately differ, just as they do with Docker Compose.
async function keycloak(t: TestContext) {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const other = await generateKeyPair('RS256')
  const jwk = { ...await exportJWK(publicKey), kid: 'one', alg: 'RS256' }
  const state = { nonce: '', challenge: '', code: '', active: true, checked: 0, loggedOut: 0 }
  const sid = randomUUID()
  const refresh = randomBytes(48).toString('hex')
  const sign = (claims: JWTPayload, wrongKey = false) => new SignJWT({
    iss: env.OIDC_ISSUER, aud: clientId, sub: admin, sid, iat: Math.floor(Date.now() / 1000), ...claims,
  }).setProtectedHeader({ alg: 'RS256', kid: 'one' }).setExpirationTime('5m').sign(wrongKey ? other.privateKey : privateKey)

  const app = express()
  const base = '/realms/openhealth/protocol/openid-connect'
  app.use(express.urlencoded({ extended: false }))
  app.get(base + '/certs', (_req, res) => res.json({ keys: [jwk] }))
  app.post(base + '/token', async (req, res) => {
    const { code, code_verifier, redirect_uri } = req.body
    if (redirect_uri !== env.APP_ORIGIN + '/api/v1/auth/callback' ||
        createHash('sha256').update(code_verifier).digest('base64url') !== state.challenge) {
      return void res.status(400).json({ error: 'invalid_grant' })
    }
    state.code = code
    const id_token = await sign({
      azp: clientId, auth_time: Math.floor(Date.now() / 1000), nonce: code === 'nonce' ? 'wrong' : state.nonce,
      email: 'admin@openhealth.local', sub: code === 'unknown' ? randomUUID() : admin,
      aud: code === 'aud' ? 'unrelated' : clientId, iss: code === 'iss' ? 'https://other.invalid' : env.OIDC_ISSUER,
    }, code === 'signature')
    res.json({ id_token, token_type: 'Bearer', access_token: 'access', refresh_token: refresh, expires_in: 300 })
  })
  app.post(base + '/token/introspect', (req, res) => {
    state.checked++
    res.json({ active: req.body.token === refresh && state.active })
  })
  app.post(base + '/logout', (req, res) => {
    if (req.body.refresh_token === refresh && req.body.client_secret === env.OIDC_CLIENT_SECRET) state.loggedOut++
    res.status(204).end()
  })
  const server = app.listen(0, '127.0.0.1')
  t.after(() => { server.close() })
  await once(server, 'listening')
  const provider = createKeycloak({ ...env, OIDC_INTERNAL_URL: 'http://127.0.0.1:' + (server.address() as AddressInfo).port })
  return { provider, state, sid, refresh, sign }
}

test('Signierte Keycloak-Abmeldungen verlangen Aussteller, Ziel, Zeit, Ereignis und Sitzungsbezug', async t => {
  const { provider, sid, sign } = await keycloak(t)
  const event = { jti: randomUUID(), events: { 'http://schemas.openid.net/event/backchannel-logout': {} } }
  assert.deepEqual(await provider.verifyLogout(await sign(event)), { jti: event.jti, sub: admin, sid })
  for (const invalid of [{ events: {} }, { nonce: 'not-allowed' }, { sub: undefined, sid: undefined },
    { iss: 'other' }, { aud: 'other' }, { iat: 100 }, { jti: undefined }]) {
    await assert.rejects(provider.verifyLogout(await sign({ ...event, ...invalid })))
  }
  await assert.rejects(provider.verifyLogout(await sign(event, true)))
})

async function loginTest(t: TestContext) {
  const fixture = await keycloak(t)
  const { url, pool, login } = await testServer(t, false, fixture.provider)
  async function begin() {
    const start = await fetch(url + '/auth/login', { redirect: 'manual' })
    assert.equal(start.status, 303)
    const cookie = start.headers.getSetCookie().find(s => s.startsWith('openhealth_flow='))!
    assert.match(cookie, /HttpOnly; Secure; SameSite=Lax/)
    const auth = new URL(start.headers.get('location')!)
    assert.equal(auth.origin + auth.pathname, env.OIDC_ISSUER + '/protocol/openid-connect/auth')
    const params = auth.searchParams
    assert.equal(params.get('prompt'), 'login')
    assert.equal(params.get('code_challenge_method'), 'S256')
    assert.equal(params.get('response_type'), 'code')
    assert.ok(params.get('state') && params.get('nonce'))
    fixture.state.challenge = params.get('code_challenge')!
    fixture.state.nonce = params.get('nonce')!
    return (code = 'valid', state = params.get('state'), value = cookie.split(';')[0]) =>
      fetch(url + '/auth/callback?code=' + code + '&state=' + state, {
        headers: { cookie: value }, redirect: 'manual',
      })
  }
  async function complete() {
    const callback = await begin()
    const result = await callback()
    assert.equal(result.headers.get('location'), '/')
    const session = result.headers.getSetCookie().find(s => s.startsWith('openhealth_session='))!
    assert.match(session, /HttpOnly; Secure; SameSite=Strict/)
    const cookie = session.split(';')[0]
    const me = await (await fetch(url + '/me', { headers: { cookie } })).json()
    assert.equal(me.user.role, 'admin')
    assert.ok(me.idleUntil < me.expiresAt)
    assert.ok(!JSON.stringify(me).includes(fixture.refresh))
    return { cookie, 'X-OpenHealth-Session': me.sessionId as string }
  }
  return { ...fixture, url, pool, login, begin, complete }
}

test('Browserbindung, einmaliger Callback, PKCE, Nonce, Signatur und feste Benutzer-ID', integration, async t => {
  const { url, begin, pool, state } = await loginTest(t)
  const start = await begin()
  assert.match((await start('valid', 'wrong')).headers.get('location')!, /expired/)
  assert.match((await start('valid', undefined, '')).headers.get('location')!, /expired/)
  assert.equal(state.code, '')
  assert.equal((await start()).headers.get('location'), '/')
  assert.match((await start()).headers.get('location')!, /expired/)
  for (const invalid of ['nonce', 'signature', 'iss', 'aud', 'unknown']) {
    const result = await (await begin())(invalid)
    assert.equal(result.headers.get('location'), '/?authError=' + (invalid === 'unknown' ? 'denied' : 'invalid'))
    assert.ok(!result.headers.getSetCookie().some(c => c.startsWith('openhealth_session=')))
  }
  await pool.query('UPDATE users SET active = false')
  assert.match((await (await begin())()).headers.get('location')!, /denied/)
  assert.equal((await pool.query('SELECT id FROM users')).rowCount, 1)
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action = 'session.login'")).rowCount, 1)
  assert.equal((await fetch(url + '/auth/login', { headers: { 'sec-fetch-site': 'cross-site' }, redirect: 'manual' })).status, 403)
})

test('Sperre und Abmeldung entfernen lokale Sitzung und widerrufen den verschlüsselten Refresh-Token', integration, async t => {
  const { url, pool, state, refresh, complete } = await loginTest(t)
  for (const path of ['lock', 'logout']) {
    const headers = await complete()
    const { rows: [stored] } = await pool.query('SELECT * FROM sessions')
    assert.ok(stored.sealed_refresh && !stored.sealed_refresh.includes(refresh))
    assert.ok(!headers.cookie.includes(stored.token_hash))
    const stale = { ...headers, 'X-OpenHealth-Session': randomUUID() }
    assert.equal((await fetch(url + '/patients', { headers: stale })).status, 401)
    assert.equal((await fetch(url + '/' + path, { method: 'POST', headers: stale })).status, 401)
    assert.equal((await fetch(url + '/patients', { headers })).status, 200)
    const result = await fetch(url + '/' + path, { method: 'POST', headers })
    assert.equal(result.status, path === 'lock' ? 204 : 200)
    if (path === 'logout') assert.deepEqual(await result.json(), { logoutUrl: env.APP_ORIGIN + '/' })
    assert.equal((await fetch(url + '/patients', { headers })).status, 401)
  }
  assert.equal(state.loggedOut, 2)
})

test('Hintergrundabfragen verlängern die Sitzung nicht, inaktive und widerrufene Sitzungen bleiben gesperrt', integration, async t => {
  const { url, pool, state, complete } = await loginTest(t)
  let headers = await complete()
  const me = async () => (await fetch(url + '/me', { headers })).json()
  const idle = (await me()).idleUntil
  assert.equal((await me()).idleUntil, idle)
  assert.equal((await fetch(url + '/activity', { method: 'POST', headers })).status, 204)
  assert.ok((await me()).idleUntil > idle)
  await pool.query("UPDATE sessions SET checked_at = now() - interval '65 seconds'")
  assert.ok((await me()).user)
  assert.equal(state.checked, 1)
  state.active = false
  await pool.query("UPDATE sessions SET checked_at = now() - interval '65 seconds'")
  assert.equal((await me()).user, null)
  for (const field of ['idle_until', 'expires_at']) {
    headers = await complete()
    await pool.query('UPDATE sessions SET ' + field + ' = now()')
    assert.equal((await me()).user, null)
    assert.equal((await fetch(url + '/activity', { method: 'POST', headers })).status, 401)
  }
})

test('Backchannel beendet nur die angegebene Sitzung, auch bei wiederholter Zustellung', integration, async t => {
  const { url, sign, complete, login, pool } = await loginTest(t)
  const headers = await complete()
  const other = await login()
  const post = (logout_token: string) => fetch(url + '/auth/backchannel-logout', {
    method: 'POST', body: new URLSearchParams({ logout_token }),
  })
  assert.equal((await post('invalid')).status, 400)
  const token = await sign({ jti: randomUUID(), events: { 'http://schemas.openid.net/event/backchannel-logout': {} } })
  assert.equal((await post(token)).status, 200)
  assert.equal((await post(token)).status, 200)
  assert.equal((await fetch(url + '/patients', { headers })).status, 401)
  assert.equal((await fetch(url + '/patients', { headers: other })).status, 200)
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action = 'session.revoked'")).rowCount, 1)
})

test('Erneute Zustellung einer kontoweiten Abmeldung lässt spätere Sitzungen bestehen', integration, async t => {
  const { url, sign, complete, login } = await loginTest(t)
  const headers = await complete()
  const logout_token = await sign({
    jti: randomUUID(), sid: undefined, events: { 'http://schemas.openid.net/event/backchannel-logout': {} },
  })
  const post = () => fetch(url + '/auth/backchannel-logout', { method: 'POST', body: new URLSearchParams({ logout_token }) })
  assert.equal((await post()).status, 200)
  assert.equal((await fetch(url + '/patients', { headers })).status, 401)
  const fresh = await login()
  assert.equal((await post()).status, 200)
  assert.equal((await fetch(url + '/patients', { headers: fresh })).status, 200)
})
