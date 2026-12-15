import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'
import { Pool } from 'pg'
import { createApp } from './app.js'
import { migrate } from './migrate.js'
import { testProvider } from './test-provider.js'

// Each test worker uses an independent throwaway data key, never the deployment key.
process.env.OPENHEALTH_DATA_KEY = randomBytes(32).toString('hex')

// Integration tests use a private, single-use PostgreSQL schema. Never fall
// back to the application's database when the test database was not supplied.
export async function testPool(t: TestContext) {
  assert(process.env.TEST_DATABASE_URL, 'TEST_DATABASE_URL fehlt')
  const urlConfig = new URL(process.env.TEST_DATABASE_URL)
  const schema = 'test_' + randomUUID().replaceAll('-', '')
  urlConfig.searchParams.set('options', '-c search_path=' + schema)
  const pool = new Pool({ connectionString: urlConfig.toString() })
  t.after(async () => {
    try {
      await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
    } finally {
      await pool.end()
    }
  })
  await pool.query(`CREATE SCHEMA ${schema}`)
  assert.equal((await pool.query('SELECT current_schema()')).rows[0].current_schema, schema)
  return pool
}

export async function testServer(t: TestContext, seedDemo = false, provider = testProvider, localOrigin = false) {
  const pool = await testPool(t)
  await migrate(pool, provider, seedDemo)
  return servePool(t,pool,provider,localOrigin)
}

export async function servePool(t:TestContext,pool:Pool,provider=testProvider,localOrigin=false) {
  const server = createServer().listen(0, '127.0.0.1')
  t.after(() => { server.close() })
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/v1'

  server.on('request',createApp(pool, localOrigin ? {...provider, appOrigin:new URL(url).origin} : provider))

  // Business and role tests start with a session. The OIDC tests exercise
  // authorization, callback and cookie issuance through the HTTP endpoints.
  async function login(sub = provider.adminSub) {
    const token = randomBytes(32).toString('base64url')
    const hash = createHash('sha256').update(token).digest('hex')
    const { rows: [session] } = await pool.query<{ session_id: string }>(`
      INSERT INTO sessions (token_hash, user_id, oidc_issuer, oidc_sid, auth_at, idle_until, expires_at, sealed_refresh)
      SELECT $1, id, oidc_issuer, $2, now(), now() + interval '5 minutes', now() + interval '8 hours', 'test-only'
      FROM users WHERE active AND oidc_issuer = $3 AND oidc_sub = $4
      RETURNING session_id`, [hash, randomUUID(), provider.issuer, sub])
    assert.ok(session, 'Kein aktives, verknüpftes Testkonto gefunden.')
    return { cookie: 'openhealth_session=' + token, 'X-OpenHealth-Session': session.session_id }
  }
  return { pool, url, login }
}

// Exercise both halves of a full copy. Negative probes must preserve the
// denial from the review step rather than bypassing release checks.
export async function requestCopy(url: string, session: Record<string,string>) {
  const post = (target:string,body:object) => fetch(target,{method:'POST',
    headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
  const preview=await post(url+'/review',{})
  if (!preview.ok) return preview
  const {token}=await preview.json()
  return post(url,{token,omit:[],identityChecked:true,thirdPartyChecked:true,storageChecked:true})
}

// A small, self-contained document for upload, quarantine and export tests.
export function samplePdf(label:string) {
  const stream = 'BT /F1 14 Tf 40 700 Td ('+label+') Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream',
  ]
  let pdf = '%PDF-1.6\n'
  let xref = 'xref\n0 6\n0000000000 65535 f \n'
  objects.forEach((value,i)=>{
    xref+=String(Buffer.byteLength(pdf)).padStart(10,'0')+' 00000 n \n'
    pdf+=(i+1)+' 0 obj\n'+value+'\nendobj\n'
  })
  return Buffer.from(pdf+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+Buffer.byteLength(pdf)+'\n%%EOF')
}
