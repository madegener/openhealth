import { createHash, randomBytes } from 'node:crypto'
import { Router, type Request, type RequestHandler } from 'express'
import { randomNonce, randomPKCECodeVerifier, randomState } from 'openid-client'
import type { Pool } from 'pg'
import { z } from 'zod'
import {disabledFeatures} from './features.js'
import type { User } from '../shared/types.js'
import { actorSql } from './access.js'
import { coverageEndSql, coverageScopeSql } from './coverage.js'
import { restrictCoverage } from './coverage-policy.js'
import { ApiError, audit, transaction } from './helpers.js'
import { enrollmentActions, type IdentityProvider, type LoginFlow } from './keycloak.js'

const sessionName = 'openhealth_session'
const flowName = 'openhealth_flow'
const sessionHours = 8
const newToken = () => randomBytes(32).toString('base64url')
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

// Keep only a coarse label. Never store raw UA data or use it for authorization.
function deviceLabel(ua = '') {
  const browser = /Edg[eAiOS]*\//i.test(ua) ? 'Edge' : /Firefox|FxiOS/i.test(ua) ? 'Firefox'
    : /Chrome|CriOS/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'Browser'
  const platform = /Android/i.test(ua) ? 'Android' : /iPad|iPhone/i.test(ua) ? 'iOS'
    : /Windows/i.test(ua) ? 'Windows' : /Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : null
  return platform ? browser + ' · ' + platform : browser
}

function cookieHash(req: Request, name: string) {
  const value = req.cookies[name]
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value) ? digest(value) : null
}

// This endpoint receives server-to-server POSTs. A signed Keycloak logout
// event is the only credential. Consume its identifier in the same transaction
// so a retried subject-wide logout cannot revoke a newly opened session.
export function backchannelLogout(pool: Pool, provider: IdentityProvider): RequestHandler {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store')
    const token = req.body?.logout_token
    if (typeof token !== 'string') return void res.sendStatus(400)
    const event = await provider.verifyLogout(token).catch(() => null)
    if (!event || !(event.sid || event.sub)) return void res.sendStatus(400)
    await transaction(pool, async db => {
      await db.query('DELETE FROM oidc_logout_events WHERE expires_at <= now()')
      const first = await db.query(`
        INSERT INTO oidc_logout_events (issuer, event_hash, expires_at)
        VALUES ($1, $2, now() + interval '10 minutes') ON CONFLICT DO NOTHING`,
      [provider.issuer, digest(event.jti)])
      if (!first.rowCount) return
      const { rows } = await db.query(`
        DELETE FROM sessions s USING users u WHERE s.user_id = u.id AND s.oidc_issuer = $1
          AND ($2::text IS NULL OR s.oidc_sid = $2) AND ($3::text IS NULL OR u.oidc_sub = $3)
        RETURNING s.user_id`, [provider.issuer, event.sid, event.sub])
      for (const { user_id } of rows) await audit(db, user_id, 'session.revoked', user_id)
    })
    res.status(200).end()
  }
}

async function endSession(pool: Pool, hash: string | null, action: string) {
  if (!hash) return null
  return transaction(pool, async db => {
    const { rows: [old] } = await db.query('DELETE FROM sessions WHERE token_hash = $1 RETURNING user_id, sealed_refresh', [hash])
    if (old) await audit(db, old.user_id, action, old.user_id)
    return old?.sealed_refresh ?? null
  })
}

type Session = {
  user: User
  sessionId: string
  idleUntil: Date
  expiresAt: Date
  check: boolean
  sealed: string
  patientScope: string[] | null
}

async function currentSession(pool: Pool, provider: IdentityProvider, hash: string | null) {
  if (!hash) return
  const read = async () => (await pool.query<Session>(`
    SELECT row_to_json(profile) AS "user",
      s.session_id AS "sessionId", least(s.idle_until, s.expires_at) AS "idleUntil",
      least(s.expires_at, ${coverageEndSql}) AS "expiresAt", ${coverageScopeSql} AS "patientScope",
      s.checked_at < now() - interval '60 seconds' AS "check", s.sealed_refresh AS sealed
    FROM sessions s JOIN users u ON s.user_id = u.id
    CROSS JOIN LATERAL (SELECT ${actorSql}) profile
    WHERE s.token_hash = $1 AND s.oidc_issuer = $2 AND u.oidc_issuer = $2 AND u.active
      AND s.expires_at > now() AND s.idle_until > now()`, [hash, provider.issuer])).rows[0]
  const session = await read()
  if (!session?.check) return session
  // Fail closed on revocation or a failed check, even if a backchannel
  // notification was missed. Re-read if a concurrent logout occurred.
  if (!await provider.active(session.sealed).catch(() => false)) {
    await endSession(pool, hash, 'session.revoked')
    return
  }
  await pool.query('UPDATE sessions SET checked_at = now() WHERE token_hash = $1', [hash])
  return read()
}

export function authRouter(pool: Pool, provider: IdentityProvider) {
  const router = Router()
  const secure = provider.appOrigin.startsWith('https:')
  const sessionCookie = { path: '/api/v1', httpOnly: true, secure, sameSite: 'strict' } as const
  const flowCookie = { path: '/api/v1/auth/callback', httpOnly: true, secure, sameSite: 'lax' } as const
  const unauthorized = () => new ApiError(401, 'Bitte melden Sie sich erneut an.')
  const base = { environment: process.env.SEED_DEMO==='true' ? 'test' : 'practice', accountUrl: provider.accountUrl, idleSeconds: provider.idleSeconds }

  router.post('/login', (_req, res) => { res.status(404).json({ error: 'Endpunkt nicht gefunden.' }) })

  router.get('/auth/login', async (req, res) => {
    if (['cross-site', 'same-site'].includes(req.get('sec-fetch-site') ?? '')) throw new ApiError(403, 'Ungültige Herkunft.')
    const action = z.enum(enrollmentActions).optional().parse(req.query.action)
    if (action && !await currentSession(pool, provider, cookieHash(req, sessionName))) {
      return res.redirect(303, '/?authError=expired')
    }
    const old = await endSession(pool, cookieHash(req, sessionName), 'session.logout')
    if (old) await provider.logout(old)
    res.clearCookie(sessionName, sessionCookie)
    const token = newToken()
    const flow = { state: randomState(), nonce: randomNonce(), verifier: randomPKCECodeVerifier() }
    const url = await provider.authorization(flow, action)
    await pool.query('DELETE FROM oidc_flows WHERE expires_at <= now()')
    await pool.query('DELETE FROM sessions WHERE expires_at <= now() OR idle_until <= now()')
    const inserted = await pool.query(`
      INSERT INTO oidc_flows (token_hash, state, nonce, verifier, expires_at)
      SELECT $1, $2, $3, $4, now() + interval '10 minutes'
      WHERE (SELECT count(*) FROM oidc_flows) < 1000`, [digest(token), flow.state, flow.nonce, flow.verifier])
    if (!inserted.rowCount) throw new ApiError(429, 'Zu viele Anmeldungen. Bitte versuchen Sie es später erneut.')
    res.cookie(flowName, token, { ...flowCookie, maxAge: 600_000 })
    res.redirect(303, url)
  })

  router.get('/auth/callback', async (req, res) => {
    const url = new URL(provider.appOrigin + req.originalUrl)
    const params = url.searchParams
    const fail = (code: string) => res.redirect(303, '/?authError=' + code)
    if (url.pathname !== flowCookie.path || params.getAll('state').length !== 1) return fail('invalid')
    const { rows: [flow] } = await pool.query<LoginFlow>(`
      DELETE FROM oidc_flows WHERE token_hash = $1 AND state = $2 AND expires_at > now()
      RETURNING state, nonce, verifier`, [cookieHash(req, flowName), params.get('state')])
    if (!flow) return fail('expired')
    res.clearCookie(flowName, flowCookie)
    if (params.has('error') || params.getAll('code').length !== 1) return fail('invalid')
    let identity
    try {
      identity = await provider.authenticate(url, flow)
    } catch (error) {
      // Never log a callback URL, token or provider response.
      const unavailable = error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError')
      return fail(unavailable ? 'unavailable' : 'invalid')
    }
    const token = newToken()
    const allowed = await transaction(pool, async db => {
      const { rows: [user] } = await db.query(
        'SELECT id FROM users WHERE active AND oidc_issuer = $1 AND oidc_sub = $2 FOR SHARE', [provider.issuer, identity.sub])
      if (!user) return false
      await db.query(`
        INSERT INTO sessions (token_hash, user_id, oidc_issuer, oidc_sid, sealed_refresh, auth_at, idle_until, expires_at, device)
        SELECT $1, u.id, $3, $4, $5, to_timestamp($6), now() + $7 * interval '1 second',
          least(now() + $8 * interval '1 hour', ${coverageEndSql}), $9
        FROM users u WHERE u.id = $2`,
      [digest(token), user.id, provider.issuer, identity.sid, identity.sealedRefresh, identity.authAt,
        provider.idleSeconds, sessionHours, deviceLabel(req.get('user-agent'))])
      await audit(db, user.id, 'session.login', user.id)
      return true
    })
    if (!allowed) {
      await provider.logout(identity.sealedRefresh)
      return fail('denied')
    }
    res.cookie(sessionName, token, sessionCookie)
    res.redirect(303, '/')
  })

  router.get('/me', async (req, res) => {
    const session = await currentSession(pool, provider, cookieHash(req, sessionName))
    if (!session) return void res.json({ ...base, user: null })
    const { user, sessionId, idleUntil, expiresAt } = session
    restrictCoverage(user)
    const disabled=disabledFeatures()
    if(disabled.length) user.disabledFeatures=disabled
    if (!user.teamOnly) delete user.teamOnly // Preserve the v1 profile for existing clients.
    // A reviewed version change invalidates catalogs on other workstations.
    const { rows: [modules] } = await pool.query(`
      SELECT coalesce(string_agg(id || ':' || active::text || ':' || (manifest->>'version'), ',' ORDER BY id), '') AS revision
      FROM module_installations`)
    res.json({ ...base, user, sessionId, idleUntil, expiresAt, serverNow: new Date(), catalogRevision: modules.revision, managementEnabled: !!provider.management,
      adminUrl: user.roles?.includes('admin') ? provider.adminUrl : undefined })
  })

  // A stale tab must never act on the next person's session cookie. Lock
  // and logout must still work when the idle timeout just elapsed.
  for (const action of ['lock', 'logout']) {
    router.post('/' + action, async (req, res) => {
      const hash = cookieHash(req, sessionName)
      const sessionId = req.get('X-OpenHealth-Session')
      if (!hash || !sessionId) throw unauthorized()
      const valid = await pool.query('SELECT 1 FROM sessions WHERE token_hash = $1 AND session_id::text = $2 AND oidc_issuer = $3',
        [hash, sessionId, provider.issuer])
      if (!valid.rowCount) throw unauthorized()
      const sealed = await endSession(pool, hash, action === 'lock' ? 'session.locked' : 'session.logout')
      res.clearCookie(sessionName, sessionCookie)
      const logoutUrl = await provider.logout(sealed)
      if (action === 'lock') res.status(204).end()
      else res.json({ logoutUrl })
    })
  }

  router.use(async (req, _res, next) => {
    const session = await currentSession(pool, provider, cookieHash(req, sessionName))
    if (!session || session.sessionId !== req.get('X-OpenHealth-Session')) throw unauthorized()
    req.user = session.user
    restrictCoverage(req.user)
    req.patientScope = session.patientScope
    req.sessionId = session.sessionId
    next()
  })

  router.post('/activity', async (req, res) => {
    const updated = await pool.query(`
      UPDATE sessions SET last_activity = now(), idle_until = least(expires_at, now() + $2 * interval '1 second')
      WHERE token_hash = $1 AND idle_until > now() AND expires_at > now()`, [cookieHash(req, sessionName), provider.idleSeconds])
    if (!updated.rowCount) throw unauthorized()
    res.status(204).end()
  })
  return router
}
