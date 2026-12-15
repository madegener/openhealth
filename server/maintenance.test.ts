import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {initialPlan} from '../shared/maintenance.js'
import {testPool,testServer} from './testing.js'
import {migrations} from './schema.js'
import {migrate} from './migrate.js'
import {testProvider} from './test-provider.js'
import {sealJson} from './data-protection.js'

const report={
  format:'openhealth-maintenance/1',mode:'test',project:'a'.repeat(64),checkedAt:'2026-03-20T08:30:00Z',warnings:['network'],
  errors:['storage'],lastRunOk:false,backupAt:'2026-03-19T13:00:00Z',replica:true,
  restore:{snapshotAt:'2026-02-01T10:00:00Z',restoredAt:'2026-02-01T12:00:00Z',elapsedSeconds:60,ageAtStartSeconds:7140},
}
test('Wartung · getrennte Nachweise, geänderte Auswahl und minimale freigegebene Ausgabe',
  {skip:!process.env.TEST_DATABASE_URL},async t=>{
  const {url,login,pool}=await testServer(t)
  const admin=await login()
  async function send(path:string,body?:object,status=200,headers=admin) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,status,JSON.stringify(data))
    return data
  }
  const route='/maintenance'
  const first=await send(route)
  assert.deepEqual(first,{revision:0,report:null,plan:initialPlan})
  const keycloakId=randomUUID()
  await send('/users',{keycloakId,name:'Technik',email:'technik@example.invalid',role:'technical'},201)
  const tech=await login(keycloakId)
  await send(route,undefined,403,tech)
  await send(route+'/preview',{revision:0,recipient:'partner'},409)
  const source={...first,report}
  source.plan.details.contracts='MARKER-NAME MARKER-AKTE MARKER-KEY'
  await send(route,{...source,report:{...report,project:'MARKER-NAME'}},400)
  await send(route,{...source,report:{...report,errors:['Meine Logdatei']}},400)
  await send(route,source,403,tech)
  const data=await send(route,source)
  assert.equal(data.revision,1)
  await send(route,source,409)
  await send(route,{...data,report:{...report,project:'b'.repeat(64),restore:null}},409)
  await send(route,{...data,report:{...report,restore:null}},409)
  assert.deepEqual((await send(route)).report,report)
  const request={revision:1,recipient:'partner'}
  const {packet,token,until}=await send(route+'/preview',request)
  assert.doesNotMatch(JSON.stringify(packet),/MARKER|2026-/)
  assert.deepEqual(Object.keys(packet).sort(),['errors','format','lastRunOk','mode','recipient','replica','restoreChecked','version','warnings'])
  const exportRequest={...request,token,until,confirmed:true}
  await send(route+'/export',{...exportRequest,confirmed:false},400)
  await send(route+'/export',{...exportRequest,recipient:'internal'},409)
  await send(route+'/export',{...exportRequest,until:0},409)
  await send(route+'/export',exportRequest,409,await login())
  assert.deepEqual(await send(route+'/export',exportRequest),packet)
  await send(route,data)
  await send(route+'/export',exportRequest,409)
  assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='maintenance.exported'")).rowCount,1)
  assert.ok(!(await pool.query("SELECT encrypted FROM extension_records WHERE feature='maintenance'")).rows[0].encrypted.includes('MARKER'))
})

test('Schema 16 → 17 · Rücknahme des Fehlversuchs und bestehende Erweiterungen unverändert',
  {skip:!process.env.TEST_DATABASE_URL},async t=>{
  const pool=await testPool(t)
  const tail=migrations.splice(16)
  const upgrade=()=>migrate(pool,testProvider,false)
  try {await upgrade()} finally {migrations.push(...tail)}
  const id=randomUUID()
  const original=sealJson('extension/'+id,{title:'Bestand 3.0'})
  const insert=(kind:string,key:string)=>pool.query(
    'INSERT INTO extension_records(id,feature,encrypted) VALUES ($1,$2,$3)',[key,kind,original])
  await insert('visits',id)
  const schema=async()=>(await pool.query('SELECT max(version) AS version FROM schema_versions')).rows[0].version
  assert.equal(await schema(),16)
  const unsupported={code:'23514'}
  await assert.rejects(insert('devices',randomUUID()),unsupported)
  migrations[16]+=';SELECT 1/0;'
  try {await assert.rejects(upgrade(),{code:'22012'})} finally {migrations[16]=tail[0]}
  assert.equal(await schema(),16)
  await assert.rejects(insert('devices',randomUUID()),unsupported)
  await upgrade()
  await upgrade()
  assert.equal(await schema(),migrations.length)
  assert.deepEqual((await pool.query('SELECT encrypted FROM extension_records WHERE id=$1',[id])).rows[0].encrypted,original)
  for(const name of ['devices','maintenance','proxy','planning','marketplace']) await insert(name,randomUUID())
  await assert.rejects(insert('unknown',randomUUID()),unsupported)
})
