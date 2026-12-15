import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { ApiError, identifier } from './helpers.js'

export interface IdentityAdmin {
  create(input: { name: string, email: string }): Promise<{ keycloakId: string, temporaryPassword: string }>
  resetPassword(id: string): Promise<{ temporaryPassword: string }>
  setEnabled(id: string, enabled: boolean): Promise<void>
  logout(id: string): Promise<void>
  /** Compensation for a failed local insert. Never expose as a public delete endpoint. */
  remove(id: string): Promise<void>
  credentials(id: string): Promise<{ type: string, label: string, createdAt: string | null }[]>
}

const managementClient = 'openhealth-accounts'
const unavailable = () => new ApiError(503, 'Keycloak-Kontoverwaltung nicht erreichbar oder nicht eingerichtet.')
const temporary = () => ({ type: 'password', value: randomBytes(21).toString('base64url'), temporary: true })
const credentialList = z.array(z.object({
  type: z.string(), userLabel: z.string().nullish(), createdDate: z.number().int().min(0).max(8640000000000000).nullish(),
}))
const userPath = (id: string) => '/users/' + identifier.parse(id)

async function request(url: string, init: RequestInit) {
  try {
    return await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(5000) })
  } catch {
    // Network errors and upstream bodies can contain credentials. Never forward them.
    throw unavailable()
  }
}

/** Client credentials stay on the API server. No master realm token is used at runtime. */
export function createIdentityAdmin(env: NodeJS.ProcessEnv = process.env): IdentityAdmin | undefined {
  const { OIDC_MANAGEMENT_SECRET: secret, OIDC_ISSUER: issuer } = env
  if (!secret) return undefined
  if (!issuer || secret.length < 32 || secret === env.OIDC_CLIENT_SECRET) {
    throw new Error('Die Keycloak-Kontoverwaltung benötigt ein separates Client-Geheimnis.')
  }
  const realm = new URL(issuer)
  const host = new URL(env.OIDC_INTERNAL_URL || realm.origin)
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(host.hostname)
  if (issuer !== realm.origin + realm.pathname || !/^\/realms\/[a-zA-Z0-9._-]+$/.test(realm.pathname)
      || realm.pathname === '/realms/master' || host.href !== host.origin + '/'
      || !(host.protocol === 'https:' || (host.protocol === 'http:' && local) || host.origin === 'http://keycloak:8080')) {
    throw new Error('Ungültiger Keycloak-Endpunkt für die Kontoverwaltung.')
  }

  const tokenUrl = host.origin + realm.pathname + '/protocol/openid-connect/token'
  const admin = host.origin + '/admin' + realm.pathname
  // Obtain one short-lived token per administrative operation. No shared token
  // cache and no retries of writes with uncertain completion.
  async function call(path: string, method = 'GET', body?: object): Promise<Response> {
    const grant = await request(tokenUrl, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: managementClient, client_secret: secret! }),
    })
    if (!grant.ok) throw unavailable()
    const token = (await grant.json().catch(() => null))?.access_token
    if (typeof token !== 'string' || !token) throw unavailable()
    const response = await request(admin + path, {
      method,
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    if (response.status === 409) throw new ApiError(409, 'In Keycloak existiert bereits ein Konto mit dieser Kennung oder E-Mail-Adresse.')
    if (response.status === 400) throw new ApiError(400, 'Keycloak hat die Kontodaten abgelehnt. Bitte prüfen Sie Name und E-Mail-Adresse.')
    if (response.status === 404) throw new ApiError(409, 'Das zugeordnete Keycloak-Konto wurde nicht gefunden.')
    if (!response.ok) throw unavailable()
    return response
  }

  return {
    async create({ email, name }) {
      const [firstName, ...rest] = name.trim().split(/\s+/)
      const password = temporary()
      const response = await call('/users', 'POST', {
        username: email, email, firstName, lastName: rest.join(' ') || firstName,
        enabled: true, emailVerified: false, credentials: [password], requiredActions: ['UPDATE_PASSWORD'],
      })
      // Keycloak returns the created ID in Location. Never follow that URL.
      const id = response.headers.get('location')?.split('/').pop()
      const parsed = identifier.safeParse(id)
      if (!parsed.success) throw unavailable()
      return { keycloakId: parsed.data, temporaryPassword: password.value }
    },
    async resetPassword(id) {
      const password = temporary()
      await call(userPath(id) + '/reset-password', 'PUT', password)
      return { temporaryPassword: password.value }
    },
    async setEnabled(id, enabled) {
      await call(userPath(id), 'PUT', { enabled })
    },
    async logout(id) {
      await call(userPath(id) + '/logout', 'POST')
    },
    async remove(id) {
      await call(userPath(id), 'DELETE')
    },
    async credentials(id) {
      const response = await call(userPath(id) + '/credentials')
      const parsed = credentialList.safeParse(await response.json().catch(() => null))
      if (!parsed.success) throw unavailable()
      // Never return credential IDs, credentialData, secretData or other upstream metadata.
      return parsed.data.map(cred => ({
        type: cred.type, label: cred.userLabel ?? '',
        createdAt: cred.createdDate == null ? null : new Date(cred.createdDate).toISOString(),
      }))
    },
  }
}
