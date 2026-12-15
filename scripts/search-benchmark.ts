import assert from 'node:assert/strict'
import { test } from 'node:test'
import { writeFileSync } from 'node:fs'
import type { SearchResult } from '../shared/search.js'
import { transaction } from '../server/helpers.js'
import { insertEntry, insertPatient } from '../server/patients.js'
import { testProvider } from '../server/test-provider.js'
import { testServer } from '../server/testing.js'

const count = 10_000
const sessions = 10

function times(values: number[]) {
  const sorted = [...values].sort((a,b) => a-b)
  const percentile = (fraction: number) => Number(sorted[Math.ceil(sorted.length * fraction)-1].toFixed(1))
  return { p50Ms: percentile(.50), p95Ms: percentile(.95) }
}

test('Aktensuche mit 10.000 verschlüsselten Einträgen und zehn Sitzungen', {timeout: 300_000}, async t => {
  assert.ok(process.env.TEST_DATABASE_URL, 'Nur mit einer separaten TEST_DATABASE_URL ausführen.')
  const {pool,url,login} = await testServer(t,false,testProvider,true)
  const groups = [
    {label:'selten',query:'Einzelprüfung',interval:1000,expected:[] as string[]},
    {label:'häufig',query:'Serienprüfung',interval:5,expected:[] as string[]},
  ]

  await transaction(pool, async db => {
    const {rows:[author]} = await db.query('SELECT id FROM users WHERE oidc_issuer=$1 AND oidc_sub=$2',
      [testProvider.issuer,testProvider.adminSub])
    const patients: string[] = []
    for (let i=0; i<100; i++) {
      const patient = await insertPatient(db,{
        firstName:'Probe',lastName:'Testperson '+i,birthDate:'1980-01-01',
        phone:'',address:'',insurance:'',email:'',
      })
      patients.push(patient.id)
    }
    // Insert newest first with unique timestamps so the expected order is independent of UUIDs.
    for (let i=0; i<count; i++) {
      const markers = groups.filter(group => (i+1)%group.interval === 0)
      const createdAt = new Date(Date.UTC(2025,0,1)-i*60_000).toISOString()
      const entry = await insertEntry(db,{
        authorId:author.id,patientId:patients[Math.floor(i/100)],treatedAt:createdAt,
        title:'Synthetische Notiz '+i,
        content:'Synthetischer Eintrag ohne Patientenbezug. '.repeat(12)+markers.map(m=>m.query).join(' '),
      },undefined,createdAt)
      for (const group of markers) group.expected.push(entry.id)
    }
  })
  await pool.query('ANALYZE patients')
  await pool.query('ANALYZE chart_entries')
  const clients = await Promise.all(Array.from({length:sessions}, () => login()))
  assert.equal(new Set(clients.map(h => h['X-OpenHealth-Session'])).size,sessions)

  const report = []
  const stage = process.env.OPENHEALTH_BENCHMARK_STAGE
  for (const {label,query,interval,expected} of groups) {
    const first:number[] = [], following:number[] = [], complete:number[] = []
    const finished = await Promise.allSettled(clients.map(async headers => {
      let cursor:string|undefined, scanned=0, matched=0, pages=0
      const start = performance.now()
      do {
        const before = performance.now()
        const response = await fetch(url+'/record-search',{
          method:'POST',headers:{...headers,'Content-Type':'application/json'},
          body:JSON.stringify({area:'chart',query,cursor}),
        })
        assert.equal(response.status,200)
        const result:SearchResult = await response.json()
        const elapsed = performance.now()-before
        if (pages++ === 0) first.push(elapsed)
        else following.push(elapsed)
        assert.ok(result.scanned>0 && result.scanned<=256 && result.items.length<=25)
        scanned += result.scanned
        assert.ok(scanned<=count)
        for (const hit of result.items) {
          assert.ok(hit.kind==='entry' && hit.id===expected[matched], 'Treffer fehlt, ist doppelt oder falsch sortiert.')
          matched++
        }
        // A sparse page may be empty and still have a continuation cursor.
        cursor = result.next
      } while (cursor)
      complete.push(performance.now()-start)
      assert.equal(scanned,count)
      assert.equal(matched,count/interval)
      assert.equal(pages,Math.ceil(count/Math.min(256,25*interval)))
    }))
    for (const run of finished) if (run.status==='rejected') throw run.reason
    report.push(stage ? {label,first,following,complete} : {label,first:times(first),following:times(following),complete:times(complete)})
  }
  // No queries, text, cursor values, IDs, connection details or response bodies in the report.
  if (stage) {
    const postgres = Math.floor(Number((await pool.query('SHOW server_version_num')).rows[0].server_version_num)/10000)
    writeFileSync(stage,JSON.stringify({kind:'records',postgres,report}),{flag:'wx',mode:0o600})
  } else console.log(JSON.stringify(report))
})
