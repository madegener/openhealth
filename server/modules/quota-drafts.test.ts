import {test,type TestContext} from 'node:test'
import {randomBytes,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {migrations} from '../schema.js'
import {migrate} from '../migrate.js'
import {rotate} from '../rotation.js'
import {testProvider} from '../test-provider.js'
import {requestCopy,testServer,testPool} from '../testing.js'
import {verifyAudit} from '../audit-chain.js'
import {snapshotTransaction} from '../helpers.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const base='/modules/psychotherapy'
const date='2026-03-01'
const draft={revision:0,values:{date,report:'Unfertige Testnotiz',units:'1',duration:'35'}}
async function setup(t:TestContext){
  const {pool,url,login}=await testServer(t)
  const owner=await login()
  async function send(path:string,body?:object,status:number|number[]=200,session=owner,key=randomUUID()){
    const method=!body?'GET':path.includes('/quota-drafts/')?'PUT':'POST'
    const result=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json','Idempotency-Key':key},
      body:JSON.stringify(body)})
    if(!(Array.isArray(status)?status:[status]).includes(result.status)) assert.fail(path+' '+result.status+' '+await result.text())
    if(status!==204) return result.json()
  }
  await send(base+'/install',{})
  await send(base+'/activate',{})
  const person=await send('/patients',{firstName:'Test',lastName:'Fall',birthDate:'1996-04-04'},201)
  const record=base+'/patients/'+person.id
  const entries=record+'/entries'
  async function series(name:string){
    const application=await send(entries,{formId:'applications',values:{name,stage:'Bewilligt',date}},201)
    return (await send(entries,{formId:'quota',values:{application:application.id,name,date,units:2}},201)).id
  }
  const quota=await series('Serie A')
  const path=record+'/quota-drafts/'+quota
  const session=path+'/session'
  const report=path+'/report'
  return {pool,owner,login,url,send,person,entries,session,report,quota,series}
}

test('Modulentwürfe bleiben getrennt nach Person, Konto, Formular und Serie, auch bei Rechteentzug',pg,async t=>{
  const {owner,login,url,send,pool,person,entries,session,report,quota,series}=await setup(t)
  const other=await series('Serie B')
  const key=randomUUID()
  assert.deepEqual(await send(session),{values:null,revision:0})
  assert.deepEqual(await send(session,draft,200,owner,key),{revision:1})
  assert.deepEqual(await send(session,draft,200,owner,key),{revision:1})
  assert.deepEqual((await send(session)).values,draft.values)
  assert.equal((await send(report)).values,null)
  assert.equal((await send(session.replace(quota,other))).values,null)
  await send(session,{revision:1,values:{quota:other}},400)
  await send(session,{revision:1,values:{unbekannt:'123'}},400)
  await send(session,{revision:1,values:{report:'x'.repeat(10001)}},400)
  const second=await send('/patients',{firstName:'Test',lastName:'Anders',birthDate:'2000-09-11'},201)
  await send(session.replace(person.id,second.id),undefined,404)
  const stored=(await pool.query('SELECT encrypted FROM module_drafts')).rows[0].encrypted
  assert.ok(!stored.includes(draft.values.report))
  assert.ok(!JSON.stringify(await send(entries)).includes(draft.values.report))
  const copy=await requestCopy(url+'/patients/'+person.id+'/archive',owner)
  assert.ok(copy.ok && !Buffer.from(await copy.arrayBuffer()).includes(draft.values.report))
  const worker=randomUUID()
  await send('/users',{name:'Probe',email:worker+'@example.invalid',keycloakId:worker,roles:['admin']},201)
  const secondAccount=await login(worker)
  assert.equal((await send(session,undefined,200,secondAccount)).values,null)
  await send(session,{...draft,values:{report:'Konto B'}},200,secondAccount)
  assert.deepEqual((await send(session)).values,draft.values)
  const limited=randomUUID()
  await send('/users',{name:'Team',email:limited+'@example.invalid',keycloakId:limited,roles:['practitioner']},201)
  const practitioner=await login(limited)
  await send(session,undefined,403,practitioner)
  await send(session,draft,403,practitioner)
  await send(base+'/deactivate',{})
  await send(session,undefined,409)
  await send(session,draft,409,owner,key)
  assert.ok((await snapshotTransaction(pool,verifyAudit)).ok)
})

test('Parallel gespeicherte Entwürfe, Wiederholung, fehlgeschlagene Sitzung und atomare Übernahme',pg,async t=>{
  const {pool,send,owner,entries,session,quota}=await setup(t)
  const data={formId:'session',values:{quota,date,report:'Geprüft',units:1}}
  await send(session,draft)
  const results=await Promise.all(['A','B'].map(text=>send(session,{revision:1,values:{report:text}},[200,409])))
  assert.equal(results.filter(r=>r.revision===2).length,1)
  const current=await send(session)
  assert.equal(current.revision,2)
  await send(entries,{...data,draftRevision:1},409)
  await send(entries,{...data,values:{...data.values,units:3},draftRevision:2},409)
  assert.deepEqual(await send(session),current)
  const key=randomUUID()
  const input={...data,draftRevision:2}
  const saved=await send(entries,input,201,owner,key)
  assert.deepEqual(await send(entries,input,201,owner,key),saved)
  await send(entries,input,409)
  assert.equal((await send(session)).values,null)
  assert.equal((await send(session)).revision,3)
  await send(session,draft,409)
  assert.equal((await pool.query("SELECT id FROM module_entries WHERE form_id='session'")).rowCount,1)
  await send(session,{revision:3,values:draft.values})
  await send(entries,{formId:'close',values:{quota,date,kind:'Abgebrochen',reason:'Labor'}},201)
  await send(session,{revision:4,values:draft.values},409)
  assert.deepEqual((await send(session)).values,draft.values)
  await send(session,{revision:4,values:null})
  assert.equal((await send(session)).values,null)
})

test('Schlüsselwechsel erhält private Notizen, verworfene Entwürfe und Versionszähler',pg,async t=>{
  const {pool,send,session,report,login}=await setup(t)
  const previous=process.env.OPENHEALTH_DATA_KEY!
  t.after(()=>{process.env.OPENHEALTH_DATA_KEY=previous})
  await send(session,draft)
  await send(report,{revision:0,values:{notes:'Testbericht'}})
  await send(report,{revision:1,values:null})
  const bytes=async()=>(await pool.query("SELECT encrypted FROM module_drafts WHERE form_id='session'")).rows[0].encrypted
  const before=await bytes()
  const next=randomBytes(32).toString('hex')
  assert.equal((await rotate(pool,{next})).status,'complete')
  process.env.OPENHEALTH_DATA_KEY=next
  await migrate(pool,testProvider,false)
  const authenticated=await login()
  assert.notDeepEqual(before,await bytes())
  assert.deepEqual((await send(session,undefined,200,authenticated)).values,draft.values)
  const cleared=await send(report,undefined,200,authenticated)
  assert.equal(cleared.revision,2)
  assert.equal(cleared.values,null)
})

test('Schema 13 auf 14 mit fehlerhaftem Versuch, Wiederholung und unveränderten Stammdaten',pg,async t=>{
  const pool=await testPool(t)
  const tail=migrations.splice(13)
  try{await migrate(pool,testProvider,true)} finally{migrations.push(...tail)}
  const data=async()=>(await pool.query('SELECT id,protected_data FROM patients ORDER BY id')).rows
  const before=await data()
  assert.ok(before.length>0)
  migrations[13]+=' SELECT 1/0;'
  try{await assert.rejects(migrate(pool,testProvider,true),{code:'22012'})}finally{migrations[13]=tail[0]}
  assert.equal((await pool.query("SELECT to_regclass('module_drafts') AS name")).rows[0].name,null)
  await migrate(pool,testProvider,true)
  await migrate(pool,testProvider,true)
  assert.deepEqual(await data(),before)
  assert.equal((await pool.query('SELECT * FROM module_drafts')).rowCount,0)
})
