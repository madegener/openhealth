#!/usr/bin/env node
// Run deliberately on the Compose host. The server never receives these master
// credentials. Existing realm data, user IDs and client secrets are preserved.
import { randomBytes } from 'node:crypto'
import { appendFileSync, lstatSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const args = process.argv.slice(2)
const file = args.find(arg => !arg.startsWith('-')) ?? '.env'
const template = JSON.parse(readFileSync(new URL('../keycloak/openhealth-realm.json', import.meta.url), 'utf8'))
const client = template.clients.find(item => item.clientId === 'openhealth-accounts')
const fail = message => { throw new Error(message) }
const getContent = () => readFileSync(file, 'utf8')
const newSecret = () => randomBytes(32).toString('hex')

function prepare() {
  const stat = lstatSync(file)
  if (!stat.isFile() || (stat.mode & 0o077)) fail('Für die Konfigurationsdatei werden Dateirechte 0600 benötigt.')
  const original = getContent()
  const env = parseEnv(original)
  if (!env.OIDC_CLIENT_SECRET || !env.OIDC_ADMIN_SUB) fail('Eine bestehende OpenHealth-Konfiguration mit Keycloak wird benötigt.')
  const additions = []
  for (const key of ['OIDC_MANAGEMENT_SECRET', 'OPENHEALTH_DATA_KEY']) {
    if (env[key] === undefined) {
      env[key] = newSecret()
      additions.push(key + '=' + env[key])
    } else if (!/^[a-f0-9]{64}$/i.test(env[key])) fail('Bitte den bestehenden Wert für ' + key + ' prüfen. Er wird nicht automatisch ersetzt.')
  }
  if (new Set([env.OIDC_CLIENT_SECRET, env.OIDC_MANAGEMENT_SECRET, env.OPENHEALTH_DATA_KEY]).size !== 3) {
    fail('Die Schlüssel müssen voneinander unabhängig sein.')
  }
  // Persist before the first write to Keycloak. Re-running after interruption
  // reuses exactly the same secret and never rotates the encryption key.
  if (additions.length) {
    if (getContent() !== original) fail('Die Konfiguration wurde zwischenzeitlich geändert.')
    appendFileSync(file, '\n' + additions.join('\n') + '\n', { flush: true })
    console.log('Fehlende Schlüssel ergänzt. Konfiguration jetzt getrennt geschützt sichern.')
  }
  return env
}

async function migrate(env) {
  const port = Number(env.KEYCLOAK_PORT || 8080)
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail('Ungültiger lokaler Keycloak-Port.')
  const base = 'http://127.0.0.1:' + port
  const send = async (path, init = {}) => {
    const response = await fetch(base + path, { ...init, signal: AbortSignal.timeout(10000), redirect: 'error' })
    if (!response.ok) fail('Keycloak meldet HTTP ' + response.status + ' bei ' + (init.method || 'GET') + ' ' + path.split('?')[0])
    return response
  }
  const token = async (realm, values) => {
    const response = await send('/realms/' + realm + '/protocol/openid-connect/token', {
      method: 'POST', body: new URLSearchParams(values),
    })
    const { access_token } = await response.json()
    if (!access_token) fail('Keycloak hat kein Zugriffstoken ausgestellt.')
    return access_token
  }
  if (!process.env.KC_UPGRADE_TOKEN && env.KC_BOOTSTRAP_ADMIN_PASSWORD === 'retired') {
    fail('Einrichtungskonto bereits abgelöst. Für das Update ein kurzlebiges KC_UPGRADE_TOKEN bereitstellen.')
  }
  const admin = process.env.KC_UPGRADE_TOKEN || await token('master', {
    grant_type: 'password', client_id: 'admin-cli',
    username: env.KC_BOOTSTRAP_ADMIN_USERNAME || 'bootstrap',
    password: env.KC_BOOTSTRAP_ADMIN_PASSWORD,
  })
  const api = (path, method, body) => send('/admin/realms/openhealth' + path, {
    method, headers: { authorization: 'Bearer ' + admin, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const get = async path => (await api(path, 'GET')).json()
  const getClient = async name => (await get('/clients?clientId=' + encodeURIComponent(name))).find(c => c.clientId === name)
  const checkSecret = async (record, expected) => {
    if (!record || (await get('/clients/' + record.id + '/client-secret')).value !== expected) {
      fail('Client und Konfigurationsdatei passen nicht zusammen. Keine bestehenden Geheimnisse werden überschrieben.')
    }
  }

  await checkSecret(await getClient('openhealth'), env.OIDC_CLIENT_SECRET)
  let current = await getClient(client.clientId)
  if (!current) {
    await api('/clients', 'POST', { ...client, secret: env.OIDC_MANAGEMENT_SECRET })
    current = await getClient(client.clientId)
  }
  await checkSecret(current, env.OIDC_MANAGEMENT_SECRET)
  if (!current.serviceAccountsEnabled || current.publicClient || current.standardFlowEnabled ||
      current.implicitFlowEnabled || current.directAccessGrantsEnabled || current.fullScopeAllowed || !current.enabled) {
    fail('Der vorhandene Verwaltungsclient wurde angepasst. Vor der Rechtevergabe die Konfiguration prüfen.')
  }
  const management = await getClient('realm-management')
  const role = await get('/clients/' + management.id + '/roles/manage-users')
  const clientPath = '/clients/' + current.id
  const svc = await get(clientPath + '/service-account-user')
  for (const path of [clientPath + '/scope-mappings/clients/', '/users/' + svc.id + '/role-mappings/clients/']) {
    const target = path + management.id
    if (!(await get(target)).some(r => r.id === role.id)) await api(target, 'POST', [role])
  }
  const appToken = await token('openhealth', {
    grant_type: 'client_credentials', client_id: client.clientId, client_secret: env.OIDC_MANAGEMENT_SECRET,
  })
  await send('/admin/realms/openhealth/users?max=1', { headers: { authorization: 'Bearer ' + appToken } })
  console.log('Kontoverwaltung mit eigenem Dienstkonto geprüft.')
  await upgradeFlow(get, api)
}

// Only replace the exact two-step login flow shipped with the earlier MVP.
// Build the new flow off-line and switch only after checking its executions.
async function upgradeFlow(get, api) {
  const current = (await get('')).browserFlow
  const root = '/authentication/flows'
  const executions = alias => root + '/' + encodeURIComponent(alias) + '/executions'
  const rows = await get(executions(current))
  if (current !== 'OpenHealth' || rows.length !== 2 ||
      rows[0].providerId !== 'auth-username-password-form' || rows[0].requirement !== 'REQUIRED' ||
      rows[1].providerId !== 'auth-otp-form' || !['REQUIRED', 'DISABLED'].includes(rows[1].requirement)) {
    console.log('Bereits aktualisierter oder individueller Anmeldeablauf bleibt bestehen.')
    return
  }
  const name = alias => alias + ' v2'
  const target = name(current)
  const marker = 'OpenHealth migration v2'
  const prior = (await get(root)).find(flow => flow.alias === target)
  if (prior && prior.description !== marker) fail('Die Bezeichnung für den neuen Anmeldeablauf wird bereits verwendet.')
  if (!prior) await api(root, 'POST', { alias: target, description: marker, providerId: 'basic-flow', topLevel: true, builtIn: false })
  async function configure(alias) {
    const path = executions(name(alias))
    const branch = template.authenticationFlows.find(f => f.alias === alias)
    const expected = branch.authenticationExecutions
    for (const step of expected) {
      const match = row => row.level === 0 && (step.flowAlias
        ? row.authenticationFlow && row.displayName === name(step.flowAlias) : row.providerId === step.authenticator)
      let item = (await get(path)).find(match)
      if (!item) {
        if (step.flowAlias) {
          await api(path + '/flow', 'POST', {
            alias: name(step.flowAlias), type: 'basic-flow', provider: 'basic-flow', priority: step.priority,
          })
        } else {
          await api(path + '/execution', 'POST', { provider: step.authenticator, priority: step.priority })
        }
        item = (await get(path)).find(match)
      }
      if (!item) fail('Keycloak konnte den neuen Anmeldeschritt nicht einrichten.')
      const requirement = alias === 'OpenHealth' && step.flowAlias ? rows[1].requirement : step.requirement
      if (item.requirement !== requirement) await api(path, 'PUT', { ...item, requirement })
      if (step.flowAlias) await configure(step.flowAlias)
      if ((await get(path)).find(match)?.requirement !== requirement) fail('Anmeldeschritt wurde nicht korrekt übernommen.')
    }
    if ((await get(path)).filter(r => r.level === 0).length !== expected.length) fail('Unerwartete Anmeldeschritte im neuen Ablauf.')
  }
  await configure(current)
  await api('', 'PUT', { browserFlow: target, webAuthnPolicyRpEntityName: 'OpenHealth',
    webAuthnPolicyAuthenticatorAttachment: 'cross-platform', webAuthnPolicySignatureAlgorithms: ['ES256', 'RS256'] })
  if ((await get('')).browserFlow !== target) fail('Neuer Anmeldeablauf konnte nicht aktiviert werden.')
  console.log('Sicherheitsschlüssel als Alternative zum Einmalcode ergänzt. Die bisherige Pflicht zum zweiten Faktor bleibt unverändert.')
}

try {
  const env = prepare()
  if (!args.includes('--prepare')) await migrate(env)
} catch (error) {
  console.error(error instanceof TypeError ? 'Lokales Keycloak nicht erreichbar. Port und Docker-Dienst prüfen.' : error.message)
  process.exitCode = 1
}
