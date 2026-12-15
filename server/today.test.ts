import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {test, type TestContext} from 'node:test'
import {calendarDate, plusDays} from '../shared/dates.js'
import type {TodayList} from '../shared/today.js'
import {migrations} from './schema.js'
import {migrate} from './migrate.js'
import {testProvider} from './test-provider.js'
import {testPool, testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const date=calendarDate()
const later=plusDays(date,1)
const physio='/modules/physiotherapy'
const psycho='/modules/psychotherapy'
async function setup(t:TestContext) {
  const {pool,url,login}=await testServer(t)
  async function client(sub?:string) {
    const headers=await login(sub)
    return async (path:string,body?:object,status=200,method=body?'POST':'GET')=>{
      const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
      const data=await response.json()
      assert.equal(response.status,status,path+' '+JSON.stringify(data))
      return data
    }
  }
  const call=await client()
  for (const id of [physio,psycho]) {
    await call(id+'/install',{})
    await call(id+'/activate',{})
  }
  const patient=await call('/patients',{firstName:'Nora',lastName:'Übung',birthDate:'1998-01-02',insurance:'Nicht anzeigen'},201)
  const {user}=await call('/me')
  const create=(module:string,formId:string,values:object)=>call(module+'/patients/'+patient.id+'/entries',{formId,values},201)
  const series=await create(physio,'series',{title:'Übung A',prescribed:date,units:6,treatment:'Krankengymnastik'})
  const slot={seriesId:series.id,type:'Behandlung',patientId:patient.id,date,start:'10:00',end:'10:30',userId:user.id}
  const appointment=await call('/appointments',slot,201)
  const cancel=(id:string)=>call('/appointments/'+id+'/cancel',{reason:'Diskret',revision:1})
  await cancel(appointment.id)
  const add=(form:string,values:object)=>create(psycho,form,{date,...values})
  const due=await add('applications',{name:'Diskret',stage:'In Vorbereitung',followUp:date})
  await add('applications',{name:'Diskret',stage:'In Vorbereitung',followUp:later})
  const approved=await add('applications',{name:'Bewilligt',stage:'Bewilligt'})
  const quota=await add('quota',{name:'Reihe',units:3,application:approved.id})
  const path=psycho+'/patients/'+patient.id+'/quota-drafts/'+quota.id+'/session'
  await call(path,{revision:0,values:{date,report:'Nicht anzeigen'}},200,'PUT')
  const member=async (role:string,options:object={})=>{
    const keycloakId=randomUUID()
    const {id}=await call('/users',{name:'Team',email:keycloakId+'@example.invalid',keycloakId,roles:[role],...options},201)
    return {id,connect:()=>client(keycloakId)}
  }
  return {pool,call,member,patient,slot,appointment,series,create,cancel,due,quota,approved,add,path,url,login}
}

test('Heute · genaue Vorgänge, zwei Arbeitsplätze, wieder abgesagter Ersatz und abgeschlossene Serie',pg,async t=>{
  const {call,slot,appointment,cancel,create,series,member,url,login}=await setup(t)
  const reception=await (await member('reception')).connect()
  const list:TodayList=await reception('/today')
  assert.deepEqual(list.failed,[])
  assert.deepEqual(list.items.map(e=>e.source),['replacement'])
  assert.equal(list.items[0].reference,series.id)
  const target='/today/replacement/'+appointment.id
  assert.deepEqual(await reception(target),list.items[0])
  assert.deepEqual(await call(target),list.items[0])
  const book=async()=>fetch(url+'/appointments',{method:'POST',headers:{...await login(),'Content-Type':'application/json'},
    body:JSON.stringify({...slot,replacesId:appointment.id})})
  const pair=await Promise.all([book(),book()])
  assert.deepEqual(pair.map(r=>r.status).sort(),[201,409])
  await reception(target,undefined,404)
  assert.deepEqual((await reception('/today')).items,[])
  const next=await pair.find(r=>r.ok)!.json()
  await cancel(next.id)
  assert.deepEqual((await reception('/today')).items.map((e:{id:string})=>e.id),[next.id])
  await create(physio,'close',{kind:'Abgebrochen',series:series.id,reason:'Ende',checked:0})
  assert.deepEqual((await reception('/today')).items,[])
})

test('Heute · keine Inhalte, fremden Entwürfe oder erledigten Wiedervorlagen, aktueller Zugriff beim Öffnen',pg,async t=>{
  const {call,member,due,add,path,quota,approved}=await setup(t)
  const list:TodayList=await call('/today')
  assert.deepEqual(list.failed,[])
  assert.equal(list.items.length,3)
  assert.doesNotMatch(JSON.stringify(list),/Diskret|Nicht anzeigen|phone|email|notes|encrypted/)
  const draft=list.items.find(i=>i.source==='draft')!
  assert.equal(draft.caseId,approved.id)
  assert.equal(draft.reference,quota.id)
  const other=await (await member('admin')).connect()
  assert.equal((await other('/today')).items.length,2)
  await other('/today/draft/'+draft.id,undefined,404)
  assert.equal((await call('/today/followUp/'+due.id)).reference,due.id)
  await add('decision',{application:due.id,stage:'Eingereicht',followUp:later})
  await call('/today/followUp/'+due.id,undefined,404)
  await call(path,{revision:1,values:null},200,'PUT')
  await call('/today/draft/'+draft.id,undefined,404)
  assert.equal((await call('/today')).items.length,1)
  await call('/today/unknown/'+draft.id,undefined,400)
})

test('Heute · beschränkte Konten, deaktiviertes Modul und Ausfall nur einer Quelle',pg,async t=>{
  const {pool,call,member,patient,appointment}=await setup(t)
  const account=await member('reception',{coverageOnly:true})
  const scoped=await account.connect()
  assert.equal((await scoped('/today')).items.length,0)
  await scoped('/today/replacement/'+appointment.id,undefined,404)
  const now=Date.now()
  await call('/coverage/'+account.id+'/grants',{patientId:patient.id,startsAt:new Date(now-60000).toISOString(),
    endsAt:new Date(now+600000).toISOString()},201)
  assert.equal((await (await account.connect())('/today')).items.length,1)
  await pool.query("UPDATE coverage_grants SET ends_at=now()-interval '1 second' WHERE user_id=$1",[account.id])
  assert.equal((await (await account.connect())('/today')).items.length,0)
  await call(physio+'/deactivate',{})
  await call('/today/replacement/'+appointment.id,undefined,404)
  await pool.query('ALTER TABLE module_drafts RENAME TO inaccessible_drafts')
  const result:TodayList=await call('/today')
  assert.deepEqual(result.failed,['draft'])
  assert.deepEqual(result.items.map(item=>item.source),['followUp'])
})

test('Schema 14 → 15 · alte Wünsche überstehen Migration und Neustart',pg,async t=>{
  const pool=await testPool(t)
  const tail=migrations.splice(14)
  try { await migrate(pool,testProvider,true) } finally { migrations.push(...tail) }
  const {rows:[row]}=await pool.query(`INSERT INTO calendar_waitlist(patient_id,type,starts_on,ends_on,starts_at,ends_at)
    SELECT id,'Behandlung',current_date,current_date,'09:00','12:00' FROM patients LIMIT 1 RETURNING *`)
  await migrate(pool,testProvider,true)
  await migrate(pool,testProvider,true)
  assert.deepEqual((await pool.query('SELECT * FROM calendar_waitlist')).rows,[{...row,duration:null,preferred_staff:null,preferred_room:null}])
})
