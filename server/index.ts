import { once } from 'node:events'
import { Pool } from 'pg'
import { createApp } from './app.js'
import { createKeycloak } from './keycloak.js'
import { migrate } from './migrate.js'
import { holdRuntimeLease } from './data-protection.js'

const { DATABASE_URL, PGDATABASE, EXISTING_ADMIN_ID, SEED_DEMO, HOST = '127.0.0.1', PORT = '3000' } = process.env
if (!DATABASE_URL && !PGDATABASE) throw new Error('DATABASE_URL oder PGDATABASE fehlt.')
const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 10_000 })
pool.on('error', error => console.error('Datenbankverbindung unterbrochen', error.name))

const lease=await pool.connect()
lease.on('error',()=>{
  console.error('Verbindung zur Wartungssperre verloren. Die Anwendung wird beendet.')
  process.exit(1)
})
try {
  await holdRuntimeLease(lease)
  const provider = createKeycloak()
  await migrate(pool, { ...provider, existingAdminId: EXISTING_ADMIN_ID }, SEED_DEMO === 'true')
  const app = createApp(pool, provider)
  const server = app.listen(Number(PORT), HOST)
  await once(server, 'listening')
  console.log(`OpenHealth läuft auf http://${HOST}:${PORT}`)

  const stop = () => server.close(() => {
    lease.release(true)
    void pool.end()
  })
  let stopping=false
  const shutdown=()=>{
    if (!stopping) {
      stopping=true
      stop()
    }
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
} catch (error) {
  lease.release(true)
  await pool.end()
  throw error
}
