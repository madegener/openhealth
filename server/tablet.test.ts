import assert from 'node:assert/strict'
import {test} from 'node:test'
import {testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
test('Tablet · einmalige Übergabe, keine Rückgabe von Akteninhalten, Prüfung nur in der ausstellenden Sitzung',pg,async t=>{
  const {url,login,pool}=await testServer(t)
  const staff=await login(), other=await login()
  async function send(path:string,status:number,body?:object,headers:Record<string,string>={},method=body?'POST':'GET'){
    const response=await fetch(url+path,{method,headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
    assert.equal(response.status,status,path)
    return status===204?undefined:response.json()
  }
  const person={firstName:'Nora',lastName:'West',birthDate:'1999-02-02'}
  const {id}=await send('/patients',201,person,staff)
  const path='/patients/'+id+'/tablet'
  await send(path,401,{})
  const first=await send(path,201,{},staff)
  const offer=await send(path,201,{},staff)
  await send('/tablet/start',410,{code:first.code})
  const {code}=offer
  await send('/tablet/start',403,{code},staff)
  const started=await send('/tablet/start',200,{code})
  assert.deepEqual(Object.keys(started).sort(),['remaining','ticket'])
  const {ticket}=started
  await send('/tablet/start',410,{code})
  const check=path+'/'+offer.id
  await send(check,410,undefined,other)
  assert.deepEqual(await send(check,200,undefined,staff),{status:'started'})
  const values={...person,phone:'+49 1234'}
  await send('/tablet/submit',400,{ticket,values:{...values,patientId:id}})
  const post=()=>fetch(url+'/tablet/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket,values})})
  assert.deepEqual((await Promise.all([post(),post()])).map(r=>r.status).sort(),[204,410])
  await send(check,401)
  const view=await send(check,200,undefined,staff)
  assert.equal(view.values.phone,values.phone)
  assert.equal((await send('/patients/'+id,200,undefined,staff)).phone,'')
  await send(check,204,undefined,staff,'DELETE')
  await send(check,410,undefined,staff)
  const next=await send(path,201,{},staff)
  const open=await send('/tablet/start',200,{code:next.code})
  await send('/tablet/cancel',204,{ticket:open.ticket})
  await send('/tablet/submit',410,{ticket:open.ticket,values})
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action='tablet.reviewed' AND patient_id=$1",[id])).rows[0].n,1)
})

async function setup(t:import('node:test').TestContext) {
  const {url,login,pool}=await testServer(t)
  const staff=await login()
  async function send(path:string,status:number,body?:object,headers:Record<string,string>={},method=body?'POST':'GET'){
    const response=await fetch(url+path,{method,headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
    if(status===0) return response.status
    assert.equal(response.status,status,path)
    assert.equal(response.headers.get('cache-control'),'no-store')
    return status===204?undefined:response.json()
  }
  const person={firstName:'Nora',lastName:'West',birthDate:'1999-02-02'}
  const {id}=await send('/patients',201,person,staff)
  const path='/patients/'+id+'/tablet'
  const create=()=>send(path,201,{},staff)
  async function begin(){
    const offer=await create()
    const {ticket}=await send('/tablet/start',200,{code:offer.code})
    return {ticket,check:path+'/'+offer.id}
  }
  const values={...person,phone:'001234',address:'Musterweg'}
  return {staff,login,pool,send,create,begin,values,patient:'/patients/'+id}
}

test('Tablet · Ende der ausgebenden Sitzung beendet Start, laufende Abgabe und Status ohne Aktivitätsverlängerung',pg,async t=>{
  const {staff,pool,send,create,begin,values}=await setup(t)
  const session=[staff['X-OpenHealth-Session']]
  const expires=async()=>(await pool.query('SELECT idle_until FROM sessions WHERE session_id=$1',session)).rows[0].idle_until
  const {code}=await create()
  await pool.query("UPDATE sessions SET idle_until=clock_timestamp()-interval '1 second' WHERE session_id=$1",session)
  await send('/tablet/start',410,{code})
  await pool.query("UPDATE sessions SET idle_until=clock_timestamp()+interval '3 minutes' WHERE session_id=$1",session)
  await send('/tablet/start',410,{code})
  const {ticket}=await begin()
  const before=await expires()
  assert.deepEqual(Object.keys(await send('/tablet/status',200,{ticket})),['remaining'])
  assert.deepEqual(await expires(),before)
  await send('/lock',204,{},staff)
  await send('/tablet/submit',410,{ticket,values})
  await send('/tablet/status',410,{ticket})
})

test('Tablet · gesperrte Zuordnung, verworfene Antworten und geänderte Stammdaten',pg,async t=>{
  const {staff,send,create,begin,values,patient}=await setup(t)
  const approval={fields:['phone'],revision:1,confirmed:true}
  const bad=await begin()
  await send('/tablet/submit',204,{ticket:bad.ticket,values:{...values,birthDate:'2000-01-01'}})
  const conflict=await send(bad.check,409,undefined,staff)
  assert.doesNotMatch(JSON.stringify(conflict),/001234|Musterweg/)
  await send(bad.check+'/apply',409,approval,staff)
  const old=await begin()
  await send('/tablet/submit',204,{ticket:old.ticket,values})
  await send(old.check,200,undefined,staff)
  await create()
  await send(old.check+'/apply',410,approval,staff)
  const active=await begin()
  await send('/tablet/submit',204,{ticket:active.ticket,values})
  await send(active.check,200,undefined,staff)
  await send(patient,200,{revision:1,phone:'NEU'},staff,'PATCH')
  await send(active.check+'/apply',409,approval,staff)
  await send(active.check+'/apply',409,{...approval,revision:2},staff)
  assert.equal((await send(patient,200,undefined,staff)).phone,'NEU')
})

test('Tablet · Übernahme nur nach Prüfung durch das ausgebende Konto und nur einmal für ausgewählte Felder',pg,async t=>{
  const {staff,login,send,begin,values,patient,pool}=await setup(t)
  const {ticket,check}=await begin()
  const apply=check+'/apply'
  const approved={revision:1,fields:['phone'],confirmed:true}
  await send('/tablet/submit',204,{ticket,values})
  await send(apply,409,approved,staff)
  await send(check,200,undefined,staff)
  await send(apply,410,approved,await login())
  for(const patch of [{confirmed:false},{fields:['insurance']},{fields:[]},{fields:['phone','phone']},{phone:'Andere Nummer'}]) {
    await send(apply,400,{...approved,...patch},staff)
  }
  await send(apply,409,{...approved,fields:['email']},staff)
  const race=await Promise.all([send(apply,0,approved,staff),send(apply,0,approved,staff)])
  assert.deepEqual(race.sort(),[204,410])
  await send(check,410,undefined,staff)
  const current=await send(patient,200,undefined,staff)
  assert.equal(current.phone,values.phone)
  assert.equal(current.address,'')
  assert.equal(current.revision,2)
  assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='tablet.applied'")).rowCount,1)
})

test('Tablet · der Server verwirft auch bereits geprüfte Antworten nach zehn Minuten',pg,async t=>{
  const {staff,send,begin,values,patient}=await setup(t)
  const {ticket,check}=await begin()
  await send('/tablet/submit',204,{ticket,values})
  await send(check,200,undefined,staff)
  const now=Date.now()
  t.mock.method(Date,'now',()=>now+601000)
  await send(check+'/apply',410,{revision:1,fields:['phone'],confirmed:true},staff)
  assert.equal((await send(patient,200,undefined,staff)).phone,'')
})

test('Tablet · geänderte Rechte und Neuvergabe beenden den Bogen auch bei aktiver Sitzung',pg,async t=>{
  const {pool,begin,send,create,values}=await setup(t)
  const first=await begin()
  await create()
  await send('/tablet/status',410,{ticket:first.ticket})
  const {ticket}=await begin()
  await pool.query("UPDATE access_roles SET permissions=array_remove(permissions,'core.patients.write') WHERE id='admin'")
  await send('/tablet/status',410,{ticket})
  await send('/tablet/submit',410,{ticket,values})
})
