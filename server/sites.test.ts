import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {calendarDate} from '../shared/dates.js'
import {initialPractice,type Practice} from '../shared/practice.js'
import {testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const appointments='/appointments'
const suggestion=appointments+'/suggest'
async function setup(t:TestContext){
  const {url,login,pool}=await testServer(t)
  function client(headers:Record<string,string>) {
    return async (path:string,body?:object,status=200,method=body?'POST':'GET')=>{
      if(path===suggestion) body={...body,type:undefined}
      const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
      const reply=response.status===204?undefined:await response.json()
      assert.equal(response.status,status,method+' '+path+' '+JSON.stringify(reply))
      return reply
    }
  }
  const owner=await login()
  const call=client(owner)
  const {user}=await call('/me')
  const keycloakId=randomUUID()
  const sub=await call('/users',{name:'Vertretung',email:keycloakId+'@example.invalid',keycloakId,
    roles:['practitioner'],coverageOnly:true},201)
  const person=(firstName:string)=>call('/patients',{firstName,lastName:'Beispiel',birthDate:'2000-02-20'},201)
  const one=await person('Maja'),two=await person('Jana')
  const slot={userId:user.id,patientId:one.id,date:calendarDate(),start:'10:00',end:'10:30',room:'N1',type:'Behandlung'}
  const other={...slot,patientId:two.id,room:'S1'}
  const north={name:'Nord',address:'',rooms:['N1','N2'],staffIds:[user.id,sub.id]}
  const south={name:'Süd',address:'',rooms:['S1'],staffIds:[user.id]}
  const plan:Practice={...initialPractice,locations:[north,south],travelMinutes:20}
  const save=(value:Practice,status=200)=>call('/practice',value,status,'PUT')
  return {call,pool,slot,other,save,plan,north,south,sub,signIn:async()=>client(await login(keycloakId))}
}

test('Standorte · Pflichtfelder, Personalzuordnung, beidseitige Wege und Schutz bestehender Termine',pg,async t=>{
  const {call,slot,other,save,plan,north,south,sub}=await setup(t)
  await save({...plan,locations:[north]},400)
  await save({...plan,locations:[north,{...south,rooms:['n1']}]},400)
  await save({...plan,locations:[north,{...south,staffIds:[randomUUID()]}]},400)
  const current=await save(plan)
  await call(appointments,{...slot,room:''},409)
  await call(appointments,{...slot,room:'Unbekannt'},409)
  await call(appointments,{...other,userId:sub.id},409)
  await call(suggestion,{...other,userId:sub.id},409)
  await call(appointments,slot,201)
  await call(appointments,{...other,start:'09:20',end:'09:41'},409)
  await call(appointments,{...other,start:'10:49',end:'11:19'},409)
  await call(appointments,{...other,start:'10:50',end:'11:20'},201)
  await save({...current,travelMinutes:21},409)
  await save({...current,locations:[north,{...south,staffIds:[sub.id]}]},409)
  await save({...current,locations:[{...north,rooms:['N2','S1']},{...south,rooms:['N1']}]},409)
  assert.deepEqual(await call('/practice'),current)
})

test('Vorschläge · gleicher oder anderer Standort, Sperren, Parallelbuchung und Ersatz nach Absage',pg,async t=>{
  const {call,pool,slot,other,save,plan}=await setup(t)
  await call(suggestion,slot,409)
  await save({...plan,enforceHours:true,hours:plan.hours.map(h=>({...h,open:true,end:'12:00'}))})
  const first=await call(appointments,slot,201)
  assert.deepEqual(await call(suggestion,{...other,room:'N2'}),{start:'10:30',end:'11:00',location:'Nord'})
  const result=await call(suggestion,other)
  assert.deepEqual(result,{start:'10:50',end:'11:20',location:'Süd'})
  assert.equal((await pool.query('SELECT count(*) FROM appointments')).rows[0].count,'1')
  await call(suggestion,{...other,start:'11:35',end:'12:05'},409)
  const booked=await call(appointments,{...other,start:result.start,end:result.end},201)
  await call(appointments,{...other,start:result.start,end:result.end},409)
  await call(appointments+'/'+booked.id,{revision:1,start:'10:40'},409,'PATCH')
  await call(appointments+'/'+first.id+'/cancel',{revision:1,reason:'Wechsel'})
  const replacement=await call(appointments,{...slot,room:'S1',replacesId:first.id},201)
  assert.equal(replacement.replacesId,first.id)
  assert.equal(replacement.room,'S1')
  assert.deepEqual(await call(suggestion,{...other,start:'10:30',end:'10:50'}),{start:'10:30',end:'10:50',location:'Süd'})
})

test('Standortzuordnung erweitert keine Rechte der Vertretung, Entzug gilt an beiden Standorten',pg,async t=>{
  const {call,slot,other,save,plan,sub,signIn,north,south}=await setup(t)
  await save({...plan,locations:[north,{...south,staffIds:[...south.staffIds,sub.id]}]})
  const grants='/coverage/'+sub.id+'/grants'
  const grant=await call(grants,{patientId:slot.patientId,startsAt:new Date(Date.now()-10000),endsAt:new Date(Date.now()+300000)},201)
  const client=await signIn()
  const local={...slot,userId:sub.id}
  const remote={...local,room:'S1',start:'11:00',end:'11:30'}
  await client(appointments,local,201)
  await client(appointments,remote,201)
  for(const room of ['N1','S1']){
    await client(suggestion,{...other,userId:sub.id,room},404)
    await client(appointments,{...other,userId:sub.id,room},404)
  }
  await call(grants+'/'+grant.id,undefined,204,'DELETE')
  await client(suggestion,local,401)
  const denied=await signIn()
  await denied(suggestion,local,404)
  await denied(suggestion,remote,404)
  assert.deepEqual(await denied('/appointments?from='+slot.date+'&to='+slot.date),[])
})

test('Abschaltung sperrt Vorschläge und Änderungen der bestehenden Standortzuordnung',pg,async t=>{
  const {call,slot,save,plan}=await setup(t)
  const current=await save(plan)
  const previous=process.env.OPENHEALTH_DISABLED_FEATURES
  try {
    process.env.OPENHEALTH_DISABLED_FEATURES='sites'
    await call(suggestion,slot,404)
    await call(appointments,{...slot,room:'Nicht eingerichtet'},409)
    await save({...current,travelMinutes:0},409)
    const changed=await save({...current,name:'Laborpraxis'})
    assert.deepEqual(changed.locations,current.locations)
  } finally {
    if(previous===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=previous
  }
})
