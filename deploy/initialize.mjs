// Run once per deployment, before either database is initialized. Never log secrets.
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync, chownSync } from 'node:fs'

const key = () => randomBytes(32).toString('hex')
const store = '/state/keys.json'
if (!existsSync(store)) {
  const values = {
    POSTGRES_PASSWORD: key(), APP_DB_PASSWORD: key(),
    KEYCLOAK_POSTGRES_PASSWORD: key(), KEYCLOAK_DB_PASSWORD: key(),
    KC_BOOTSTRAP_ADMIN_PASSWORD: key(), ADMIN_PASSWORD: key(),
    OIDC_CLIENT_SECRET: key(), OIDC_MANAGEMENT_SECRET: key(),
    OPENHEALTH_DATA_KEY: key(), OIDC_ADMIN_SUB: randomUUID(),
  }
  writeFileSync(store + '.new', JSON.stringify(values), { mode: 0o600 })
  renameSync(store + '.new', store)
}
const keys = JSON.parse(readFileSync(store, 'utf8'))
function provision(service, uid, entries) {
  const file = '/' + service + '/env'
  const text = Object.entries(entries).map(([name, value]) => {
    if (!/^[0-9a-f-]{36,64}$/.test(value)) throw Error('Invalid key for ' + name)
    return name + '=' + value + '\n'
  }).join('')
  writeFileSync(file + '.new', text, { mode: 0o400 })
  chownSync(file + '.new', uid, 0)
  renameSync(file + '.new', file)
}

const { POSTGRES_PASSWORD, APP_DB_PASSWORD, KEYCLOAK_DB_PASSWORD, OIDC_ADMIN_SUB,
  OIDC_CLIENT_SECRET, OIDC_MANAGEMENT_SECRET, OPENHEALTH_DATA_KEY, ADMIN_PASSWORD,
  KC_BOOTSTRAP_ADMIN_PASSWORD } = keys
const oidc = { OIDC_ADMIN_SUB, OIDC_CLIENT_SECRET, OIDC_MANAGEMENT_SECRET }
provision('db', 0, { POSTGRES_PASSWORD, APP_DB_PASSWORD })
provision('auth-db', 0, { POSTGRES_PASSWORD: keys.KEYCLOAK_POSTGRES_PASSWORD, KEYCLOAK_DB_PASSWORD })
provision('app', 1000, { ...oidc, PGPASSWORD: APP_DB_PASSWORD, OPENHEALTH_DATA_KEY })
provision('keycloak', 1000, { ...oidc, KC_DB_PASSWORD: KEYCLOAK_DB_PASSWORD, ADMIN_PASSWORD, KC_BOOTSTRAP_ADMIN_PASSWORD })
