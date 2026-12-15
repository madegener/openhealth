import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {testServer} from './testing.js'
import type {WaitingSuggestion} from '../shared/calendar.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const path='/appointments'
const absences=path+'/absences'
const waiting=path+'/waitlist'
const range={from:'2028-03-20',to:'2028-04-04'}
const preference={...range,start:'09:00',end:'11:00',type:'Behandlung'}

async function fixture(t:TestContext) {
  const {pool,url,login}=await testServer(t)
  const session=await login()
  function client(headers:Record<string,string>) {
    return async (route:string,input?:object,status:number|number[]=input?201:200,method=input?'POST':'GET',key?:string)=>{
      const result=await fetch(url+route,{method,headers:{...headers,'Content-Type':'application/json',
        ...(key && {'Idempotency-Key':key})},body:JSON.stringify(input)})
      const reply=result.status===204?undefined:await result.json()
      assert.ok([status].flat().includes(result.status),method+' '+route+' '+result.status+' '+JSON.stringify(reply))
      return reply
    }
  }
  const call=client(session)
  const {user}=await call('/me')
  const patients=await Promise.all(['Grün','Blau'].map(lastName=>call('/patients',{firstName:'Test',lastName,birthDate:'1999-01-02'})))
  const slot={patientId:patients[0].id,userId:user.id,date:range.from,type:'Behandlung',room:'West',start:'09:00',end:'09:30'}
  const otherId=patients[1].id
  async function staff(role:string,coverageOnly=false) {
    const keycloakId=randomUUID()
    const {id}=await call('/users',{name:'Test',role,coverageOnly,email:keycloakId+'@example.invalid',keycloakId})
    return {id,signIn:async()=>client(await login(keycloakId))}
  }
  return {pool,call,staff,slot,otherId}
}

const openings=waiting+'/openings'
const period=openings+'?'+new URLSearchParams(range)

test('Eine Lücke, drei Vorschläge, zwei Arbeitsplätze und nur eine verbindliche Buchung',pg,async t=>{
  const {call,slot,otherId,staff,pool}=await fixture(t)
  const reception=await (await staff('reception')).signIn()
  const third=await call('/patients',{firstName:'Test',lastName:'Rot',birthDate:'1999-02-02'})
  const original=await call(path,{...slot,notes:'Geheim'})
  const route=openings+'/'+original.id
  assert.deepEqual(await call(period),[])
  await call(path+'/'+original.id+'/cancel',{revision:1,reason:'Privat'},200)
  const exposed=await reception(period)
  assert.deepEqual(exposed,[{id:original.id,start:slot.start,end:slot.end,room:slot.room,userId:slot.userId,date:slot.date}])
  const wish={...preference,patientId:slot.patientId,duration:15,preferredRoom:'west',preferredStaff:slot.userId}
  const a=await call(waiting,wish)
  const b=await call(waiting,{...wish,start:'09:15',patientId:otherId})
  const c=await call(waiting,{...preference,patientId:third.id})
  const results=async():Promise<WaitingSuggestion[]> => (await reception(route)).suggestions
  assert.deepEqual(await results(),[{wish:a,start:'09:00',end:'09:15'},{wish:b,start:'09:15',end:'09:30'},
    {wish:c,start:'09:00',end:'09:30'}])
  const contact={waitlistId:c.id,previous:null,outcome:'missed'}
  const key=randomUUID()
  await reception(route+'/callback',contact,200,'POST',key)
  await reception(route+'/callback',contact,200,'POST',key)
  await call(route+'/callback',contact,409)
  const previous=(await results())[2].lastCall!.id
  await call(route+'/book',{waitlistId:c.id,previous,confirmed:true},409)
  await call(route+'/callback',{...contact,previous,outcome:'declined'},200)
  for(const w of [a,b]) await call(route+'/callback',{waitlistId:w.id,previous:null,outcome:'accepted'},200)
  const matches=await results()
  assert.equal(matches[2].lastCall?.outcome,'declined')
  const booked=await Promise.all([call,reception].map((send,i)=>send(route+'/book',{
    waitlistId:matches[i].wish.id,previous:matches[i].lastCall?.id,confirmed:true},[201,409])))
  const saved=booked.filter(row=>row.id)
  assert.equal(saved.length,1)
  assert.deepEqual(await call(waiting),saved[0].patientId===a.patientId?[b,c]:[a,c])
  assert.deepEqual(await call(period),[])
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action LIKE 'waitlist.call.%'")).rowCount,4)
})

test('Unpassende Wünsche, gesperrte Personen und Abwesenheiten werden ausgeschlossen',pg,async t=>{
  const {call,slot,otherId,staff}=await fixture(t)
  const original=await call(path,slot)
  const route=openings+'/'+original.id
  await call(path+'/'+original.id+'/cancel',{revision:1,reason:'Ausfall'},200)
  const other=await staff('practitioner',true)
  const restricted=await other.signIn()
  assert.deepEqual(await restricted(period),[])
  await restricted(route,undefined,409)
  const technical=await (await staff('technical')).signIn()
  await technical(period,undefined,403)
  const w={...preference,patientId:otherId}
  await call(waiting,{...w,duration:121},400)
  for(const pref of [{duration:45},{preferredRoom:'Ost'},{preferredStaff:other.id},{start:'09:20',duration:15}]) {
    const wish=await call(waiting,{...w,...pref})
    await call(path,{...slot,patientId:otherId,waitlistId:wish.id},409)
  }
  assert.deepEqual((await call(route)).suggestions,[])
  const valid=await call(waiting,w)
  await call('/coverage/'+other.id+'/grants',{patientId:slot.patientId,
    startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+60000).toISOString()})
  const partial=await other.signIn()
  assert.equal((await partial(period)).length,1)
  assert.deepEqual((await partial(route)).suggestions,[])
  await partial(route+'/callback',{waitlistId:valid.id,previous:null,outcome:'accepted'},409)
  assert.deepEqual((await call(route)).suggestions,[{wish:valid,start:'09:00',end:'09:30'}])
  await call(path,{...slot,userId:other.id,patientId:otherId,room:'Nord'})
  assert.deepEqual((await call(route)).suggestions,[])
  await call(absences,{userId:slot.userId,...range})
  assert.deepEqual(await call(period),[])
  await call(route+'/callback',{waitlistId:valid.id,previous:null,outcome:'accepted'},409)
})
