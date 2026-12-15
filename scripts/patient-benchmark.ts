import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpus, arch, platform } from 'node:os'
import { writeFileSync } from 'node:fs'
import { testServer } from '../server/testing.js'
import { transaction } from '../server/helpers.js'
import { insertPatient } from '../server/patients.js'
import { testProvider } from '../server/test-provider.js'

export function synthetic(i: number) {
  const num = String(i).padStart(5, '0')
  return {
    firstName: ['Lina','Milo','Nora','Felix','Luise'][i%5],
    lastName: ['Müller','Weber','Testname','Muster','Richter','Schmidt','Meier'][i%7]+'-'+num,
    birthDate: (1940+i%70)+'-'+String(1+i%12).padStart(2,'0')+'-'+String(1+i%28).padStart(2,'0'),
    phone: '030 000 '+num, address: 'Beispielweg '+num+', Teststadt',
    insurance:'Gesetzlich', email:'test'+num+'@example.invalid',
  }
}

test('Patientenliste und Suche mit 10.000 synthetischen Personen', {timeout: 240_000}, async t => {
  assert.ok(process.env.TEST_DATABASE_URL,'Nur mit einer separaten TEST_DATABASE_URL ausführen.')
  const {pool,url,login} = await testServer(t,false,testProvider,true)
  await transaction(pool,async db => {
    for(let i=0;i<10000;i++) await insertPatient(db,synthetic(i))
  })
  await pool.query('ANALYZE patients')
  const clients = await Promise.all(Array.from({length:10},()=>login()))
  assert.equal(new Set(clients.map(h=>h['X-OpenHealth-Session'])).size,10)
  const stage = process.env.OPENHEALTH_BENCHMARK_STAGE
  const metrics = async (label:string,category:'search'|'list',loops:number) => {
    const times:number[] = [], sizes:number[] = []
    const search=category==='search'
    for(let i=0;i<loops;i++) await Promise.all(clients.map(async (headers,index) => {
      const q = ['Müll','Schmidt','Testname','Milo','Weber','Luise','Nora','Richter','194','Muster'][index]
      const start = performance.now()
      const response=await fetch(url+(search?'/patients/search':'/patients'), search ? {
        method:'POST', headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({q,limit:30,offset:0})
      }:{headers})
      const reply=await response.json()
      times.push(performance.now()-start)
      assert.equal(response.status,200)
      assert.equal((search?reply.items:reply).length,search?30:50)
      sizes.push(Number(response.headers.get('content-length')))
    }))
    times.sort((a,b)=>a-b)
    if (!stage) console.log(JSON.stringify({label,requests:times.length,p50:Math.round(times[Math.ceil(times.length*.5)-1]),p95:Math.round(times[Math.ceil(times.length*.95)-1]),meanBytes:Math.round(sizes.reduce((a,b)=>a+b)/sizes.length)}))
    return times
  }
  if (!stage) console.log({os:platform()+' '+arch(),cpu:cpus()[0]?.model,node:process.version,postgres:(await pool.query('SHOW server_version')).rows[0]})
  const list = await metrics('Neue Liste','list',2)
  const search = await metrics('Neue Suche','search',10)
  if (process.env.PILOT_BROWSER==='1') {
    const { browserTrial } = await import(new URL('./pilot-browser.mjs',import.meta.url).href)
    const browser = await browserTrial({pool,url,clients})
    if (stage) {
      const postgres = Math.floor(Number((await pool.query('SHOW server_version_num')).rows[0].server_version_num)/10000)
      writeFileSync(stage,JSON.stringify({kind:'patients',postgres,list,search,browser}),{flag:'wx',mode:0o600})
    }
  } else assert.ok(!stage,'Die Vergleichsmessung benötigt die Browserprobe.')
})
