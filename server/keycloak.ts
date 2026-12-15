import { hkdfSync } from 'node:crypto'
import { CompactEncrypt, compactDecrypt, createRemoteJWKSet, jwtVerify } from 'jose'
import * as oidc from 'openid-client'
import { createIdentityAdmin, type IdentityAdmin } from './identity-admin.js'

const requiredActions = {
  passkey: 'webauthn-register-passwordless',
  'security-key': 'webauthn-register',
  totp: 'CONFIGURE_TOTP',
  password: 'UPDATE_PASSWORD',
} as const
export type EnrollmentAction = keyof typeof requiredActions
export const enrollmentActions: readonly EnrollmentAction[] = Object.keys(requiredActions) as EnrollmentAction[]

export interface LoginFlow {
  state: string
  nonce: string
  verifier: string
}

export interface IdentityProvider {
  appOrigin: string
  issuer: string
  adminSub: string
  accountUrl: string
  adminUrl: string
  idleSeconds: number
  management?: IdentityAdmin
  authorization(flow: LoginFlow, action?: EnrollmentAction): Promise<string>
  authenticate(url: URL, flow: LoginFlow): Promise<{ sub: string, sid: string, authAt: number, sealedRefresh: string }>
  active(sealed: string): Promise<boolean>
  logout(sealed: string | null): Promise<string>
  verifyLogout(token: string): Promise<{ jti: string, sid?: string, sub?: string }>
}

function origin(value: string, internal = false) {
  const url = new URL(value)
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (value !== url.origin || !(url.protocol === 'https:' ||
      (url.protocol === 'http:' && local) || (internal && value === 'http://keycloak:8080'))) {
    throw new Error('Ungültige Adresse. HTTPS ohne abschließenden Schrägstrich verwenden.')
  }
  return value
}

const logoutEvent = 'http://schemas.openid.net/event/backchannel-logout'

export function createKeycloak(env: NodeJS.ProcessEnv = process.env): IdentityProvider {
  const { OIDC_ISSUER: issuer, OIDC_CLIENT_SECRET: secret, OIDC_ADMIN_SUB: adminSub,
    OIDC_CLIENT_ID: clientId = 'openhealth', APP_ORIGIN, OIDC_INTERNAL_URL } = env
  if (!issuer || !APP_ORIGIN || !secret || secret.length < 32 || !clientId || !adminSub) {
    throw new Error('Keycloak-Konfiguration unvollständig. Bitte scripts/setup.sh und die Installationsanleitung prüfen.')
  }
  const appOrigin = origin(APP_ORIGIN)
  const idpOrigin = origin(new URL(issuer).origin)
  const realm = issuer.slice(idpOrigin.length)
  if (issuer !== idpOrigin + realm || !/^\/realms\/[a-zA-Z0-9._-]+$/.test(realm) || new URL(issuer).pathname !== realm) {
    throw new Error('Ungültiger OIDC_ISSUER.')
  }
  if (appOrigin.startsWith('https:') !== idpOrigin.startsWith('https:')) throw new Error('Beide öffentlichen Adressen müssen dasselbe Protokoll verwenden.')
  const idleSeconds = Number(env.OPENHEALTH_IDLE_SECONDS ?? '300')
  if (!Number.isInteger(idleSeconds) || idleSeconds < 60 || idleSeconds > 28800) {
    throw new Error('OPENHEALTH_IDLE_SECONDS muss zwischen 60 und 28800 liegen.')
  }

  // The issuer used for signature/claim checks is always the public realm.
  // Only server-to-server requests use the private Compose network.
  const front = issuer + '/protocol/openid-connect'
  const back = origin(OIDC_INTERNAL_URL ?? idpOrigin, true) + realm + '/protocol/openid-connect'
  const config = new oidc.Configuration({
    issuer, authorization_endpoint: front + '/auth', end_session_endpoint: front + '/logout',
    token_endpoint: back + '/token', jwks_uri: back + '/certs', introspection_endpoint: back + '/token/introspect',
    id_token_signing_alg_values_supported: ['RS256'],
  }, clientId, { client_secret: secret, id_token_signed_response_alg: 'RS256' }, oidc.ClientSecretBasic(secret))
  config.timeout = 5
  if (front.startsWith('http:') || back.startsWith('http:')) oidc.allowInsecureRequests(config)
  oidc.enableNonRepudiationChecks(config)
  const jwks = createRemoteJWKSet(new URL(back + '/certs'), { timeoutDuration: 5000 })
  const key = new Uint8Array(hkdfSync('sha256', secret, issuer, 'OpenHealth refresh token v1/' + clientId, 32))
  async function unseal(sealed: string) {
    const { plaintext } = await compactDecrypt(sealed, key, {
      keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'],
    })
    return new TextDecoder().decode(plaintext)
  }

  return {
    issuer, adminSub, appOrigin, idleSeconds,
    management: createIdentityAdmin(env),
    accountUrl: issuer + '/account/',
    adminUrl: idpOrigin + '/admin/master/console/#' + realm.replace('/realms/', '/') + '/users',
    async authorization({ state, nonce, verifier }, action) {
      if (action !== undefined && !enrollmentActions.includes(action)) throw new Error('Unbekannte Anmeldeaktion.')
      return oidc.buildAuthorizationUrl(config, {
        scope: 'openid', response_type: 'code', redirect_uri: appOrigin + '/api/v1/auth/callback',
        prompt: 'login', max_age: '0', state, nonce,
        ...(action && { kc_action: requiredActions[action] }),
        code_challenge_method: 'S256', code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      }).href
    },
    async authenticate(url, flow) {
      const tokens = await oidc.authorizationCodeGrant(config, url, {
        expectedState: flow.state, expectedNonce: flow.nonce, pkceCodeVerifier: flow.verifier,
        idTokenExpected: true, maxAge: 600, // time for initial MFA enrollment
      })
      const claims = tokens.claims()
      if (!claims?.sub || typeof claims.sid !== 'string' || !claims.sid ||
          typeof claims.auth_time !== 'number' || claims.auth_time > Date.now() / 1000 + 30 ||
          claims.azp !== clientId || !tokens.refresh_token) throw new Error('Ungültige Keycloak-Sitzung.')
      const sealedRefresh = await new CompactEncrypt(new TextEncoder().encode(tokens.refresh_token))
        .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' }).encrypt(key)
      return { sub: claims.sub, sid: claims.sid, authAt: claims.auth_time, sealedRefresh }
    },
    async active(sealed) {
      const info = await oidc.tokenIntrospection(config, await unseal(sealed), { token_type_hint: 'refresh_token' })
      return info.active === true
    },
    async logout(sealed) {
      if (sealed) {
        try {
          const result = await fetch(back + '/logout', {
            method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
            body: new URLSearchParams({ client_id: clientId, client_secret: secret, refresh_token: await unseal(sealed) }),
          })
          if (result.ok) return appOrigin + '/'
        } catch { /* Local access has ended. Offer the browser logout flow as fallback. */ }
      }
      return oidc.buildEndSessionUrl(config, { client_id: clientId, post_logout_redirect_uri: appOrigin + '/' }).href
    },
    async verifyLogout(token) {
      const { payload } = await jwtVerify(token, jwks, {
        issuer, audience: clientId, algorithms: ['RS256'], requiredClaims: ['iat', 'jti', 'events'],
        clockTolerance: 10, maxTokenAge: '5m',
      })
      const { events, sid, sub, jti } = payload
      const event = events && typeof events === 'object' && !Array.isArray(events) ? (events as Record<string, unknown>)[logoutEvent] : null
      if ('nonce' in payload || !event || typeof event !== 'object' || Array.isArray(event) ||
          typeof jti !== 'string' || !jti || (!sid && !sub) ||
          (sid !== undefined && (typeof sid !== 'string' || !sid)) ||
          (sub !== undefined && (typeof sub !== 'string' || !sub))) throw new Error('Ungültige Abmeldung.')
      return { jti, sid, sub }
    },
  }
}
