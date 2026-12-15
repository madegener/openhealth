import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {calendarDate} from '../shared/dates.js'
import {testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const date=calendarDate()
const note={notes:'Geschützter Verlauf',exercises:'Test Übung A',evidence:'Bestätigt'}
const travel={appointmentRevision:1,revision:0,confirmed:true,before:15,after:10}
const prepare={appointmentRevision:1,revision:1,confirmed:true,include:['address','plan']}
async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  function client(headers:Record<string,string>) {
    return async (path:string,body?:object,status=200,method=body?'POST':'GET')=>{
      const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
      const reply=response.status===204?undefined:await response.json()
      assert.equal(response.status,status,method+' '+path+' '+JSON.stringify(reply))
      return reply
    }
  }
  const call=client(await login())
  const mod='/modules/physiotherapy'
  await call(mod+'/install',{})
  await call(mod+'/activate',{})
  const patient=await call('/patients',{firstName:'Nora',lastName:'West',birthDate:'1999-02-02',address:'Übungsweg 1',phone:'123456789'},201)
  const {user}=await call('/me')
  const path=mod+'/patients/'+patient.id
  const entry=(formId:string,values:object)=>call(path+'/entries',{formId,values},201)
  const series=await entry('series',{title:'Verordnung A',prescribed:date,units:6,treatment:'Krankengymnastik',goal:'Privates Ziel'})
  const plan=(exercises:string)=>entry('plan',{date,series:series.id,exercises})
  await plan('Erster Plan')
  const slot={userId:user.id,patientId:patient.id,date,type:'Behandlung',start:'10:00',end:'10:30',room:'West',seriesId:series.id}
  const a=await call('/appointments',slot,201)
  const base='/visits/'+a.id+'/'
  const visit=(action:string,data:object,status=200)=>call(base+action,data,status)
  const sessions=async()=>Number((await pool.query("SELECT COUNT(*) FROM module_entries WHERE form_id='session'")).rows[0].count)
  return {call,client,pool,login,plan,slot,visit,base,a,sessions}
}

test('Wege blockieren andere Buchungen und überlappende Wege bis zur Freigabe',pg,async t=>{
  const {call,slot,visit}=await setup(t)
  const b=await call('/appointments',{...slot,start:'11:00',end:'11:30'},201)
  await visit('travel',{...travel,after:31},409)
  await visit('travel',travel)
  await visit('travel',travel,409)
  await call('/visits/'+b.id+'/travel',{...travel,before:21},409)
  const near={...slot,start:'09:30',end:'09:55'}
  await call('/appointments',near,409)
  const before=process.env.OPENHEALTH_DISABLED_FEATURES
  try {
    process.env.OPENHEALTH_DISABLED_FEATURES='visits'
    await call('/visits?date='+date,undefined,404)
    await call('/appointments',near,409)
  } finally {
    if(before===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=before
  }
  await visit('travel',{...travel,revision:1,before:0,after:0})
  await call('/appointments',near,201)
})

test('Mitnahme ist selektiv und sitzungsgebunden, echte Übernahme bleibt auch parallel eindeutig',pg,async t=>{
  const {call,client,pool,login,visit,base,sessions,a}=await setup(t)
  await visit('travel',travel)
  assert.doesNotMatch(JSON.stringify(await call('/visits?date='+date)),/123456789|Übungsweg|Privates Ziel/)
  const packet=await visit('prepare',prepare)
  assert.deepEqual(packet.content.map((c:{text:string})=>c.text),['Übungsweg 1',date+' · Erster Plan'])
  assert.doesNotMatch(JSON.stringify(packet),/123456789|Privates Ziel/)
  const receipt=packet.receipt
  await client(await login())(base+'review',{receipt,...note},409)
  await visit('review',{receipt:{...receipt,include:['phone']},...note},409)
  const first=await visit('review',{receipt,...note})
  assert.equal(first.state,'ready')
  assert.deepEqual(await visit('review',{receipt,...note}),first)
  await visit('review',{receipt,...note,notes:'Anders'},409)
  assert.equal(await sessions(),0)
  const saved=(await pool.query("SELECT encrypted FROM extension_records WHERE feature='visits'")).rows[0]
  assert.equal(saved.encrypted.includes(note.notes),false)
  const body={id:first.id,revision:first.revision,confirmed:true}
  await visit('apply',{...body,confirmed:false},400)
  const [one,two]=await Promise.all([visit('apply',body),visit('apply',body)])
  assert.deepEqual(one,two)
  assert.equal(one.state,'applied')
  assert.equal(await sessions(),1)
  assert.equal((await pool.query('SELECT session_id FROM appointments WHERE id=$1',[a.id])).rows[0].session_id,one.sessionId)
})

test('Änderungen auch während der Prüfung erneut bewerten, abgesagten Besuch nur verwerfen',pg,async t=>{
  const {visit,plan,call,a,sessions,base,client,login}=await setup(t)
  await visit('travel',travel)
  const {receipt}=await visit('prepare',prepare)
  await plan('Aktueller Plan')
  const conflict=await visit('review',{receipt,...note})
  assert.equal(conflict.state,'conflict')
  const decision={id:conflict.id,revision:conflict.revision,confirmed:true}
  await visit('apply',decision,409)
  await plan('Erneut geändert')
  await visit('rebase',{...decision,token:conflict.token},409)
  const again=await client(await login())(base+'resume',{})
  assert.match(JSON.stringify(again.current),/Erneut geändert/)
  const result=await visit('rebase',{...decision,token:(await visit('resume',{})).token})
  assert.equal(result.state,'ready')
  await call('/appointments/'+a.id+'/cancel',{revision:1,reason:'Probe'})
  const blocked=await visit('resume',{})
  assert.equal(blocked.state,'conflict')
  assert.equal(blocked.token,undefined)
  await visit('apply',{...decision,revision:result.revision},409)
  await visit('discard',{...decision,revision:result.revision})
  await visit('review',{receipt,...note},409)
  assert.equal(await sessions(),0)
})

test('Zugang und Abschaltung serverseitig kontrollieren',pg,async t=>{
  const {client,call,login,visit}=await setup(t)
  const keycloakId=randomUUID()
  await call('/users',{name:'Empfang',email:keycloakId+'@example.invalid',keycloakId,roles:['reception']},201)
  await client(await login(keycloakId))('/visits?date='+date,undefined,403)
  const previous=process.env.OPENHEALTH_DISABLED_FEATURES
  try {
    process.env.OPENHEALTH_DISABLED_FEATURES='visits'
    await visit('travel',travel,404)
    await call('/visits?date='+date,undefined,404)
  } finally {
    if(previous===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=previous
  }
})

test('Vertretungsende begrenzt Mitnahme, Entzug verhindert Rückübertragung',pg,async t=>{
  const {client,call,login,slot,sessions}=await setup(t)
  const keycloakId=randomUUID()
  const account=await call('/users',{name:'Vertretung',email:keycloakId+'@example.invalid',keycloakId,
    roles:['practitioner'],coverageOnly:true},201)
  const second=await call('/appointments',{...slot,userId:account.id,start:'11:00',end:'11:30'},201)
  const path='/visits/'+second.id+'/'
  await call(path+'travel',travel,404)
  const grants='/coverage/'+account.id+'/grants'
  const endsAt=new Date(Date.now()+90000)
  const grant=await call(grants,{patientId:slot.patientId,startsAt:new Date(Date.now()-10000),endsAt},201)
  const sub=client(await login(keycloakId))
  await sub(path+'travel',travel)
  const packet=await sub(path+'prepare',prepare)
  assert.ok(packet.receipt.expiresAt<=endsAt.getTime())
  await call(grants+'/'+grant.id,undefined,204,'DELETE')
  await sub(path+'review',{receipt:packet.receipt,...note},401)
  const denied=client(await login(keycloakId))
  assert.deepEqual((await denied('/visits?date='+date)).items,[])
  await denied(path+'review',{receipt:packet.receipt,...note},404)
  assert.equal(await sessions(),0)
})
