// SPDX-License-Identifier: AGPL-3.0-only
import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {calendarDate, plusDays} from '../shared/dates.js'
import {testServer} from './testing.js'
import type {VideoStatus} from '../shared/video.js'

async function setup(t:TestContext) {
  const prior=process.env.SEED_DEMO
  process.env.SEED_DEMO='true'
  t.after(()=>{if(prior===undefined) delete process.env.SEED_DEMO; else process.env.SEED_DEMO=prior})
  const {pool,url,login}=await testServer(t,true,undefined,true)
  const session=await login()
  async function send(path:string,body:object,expected=200,staff=true,method='POST') {
    const response=await fetch(url+path,{method,headers:{'Content-Type':'application/json',...(staff?session:{})},
      body:JSON.stringify(body)})
    const result=await response.json()
    assert.equal(response.status,expected,path+' '+JSON.stringify(result))
    return result
  }
  const {rows:[owner]}=await pool.query('SELECT user_id FROM sessions WHERE session_id=$1',[session['X-OpenHealth-Session']])
  const {rows:[person]}=await pool.query('SELECT id FROM patients LIMIT 1')
  const {rows:[other]}=await pool.query("SELECT id FROM users WHERE role='practitioner' LIMIT 1")
  const day=calendarDate()
  const appointment={date:day,userId:owner.user_id,patientId:person.id,type:'Sprechstunde',
    start:'01:10',end:'02:10',notes:'private Testnotiz'}
  const {id}=await send('/appointments',appointment,201)
  const slot2=await send('/appointments',{...appointment,start:'03:00',end:'04:00'},201)
  const foreign=await send('/appointments',{...appointment,userId:other.id,start:'04:00',end:'05:00'},201)
  const hostId=randomUUID(),guestId=randomUUID()
  const host=(command:object,status=200,revision=1,slot=id,client=hostId):Promise<VideoStatus>=>
    send('/video/rooms/'+slot,{client,revision,command},status)
  const guest=(token:string,command:object,status=200,client=guestId):Promise<VideoStatus>=>
    send('/video/guest',{client,token,command},status,false)
  const service=(enabled:boolean,status=200)=>send('/video/service',{enabled},status,true,'PUT')
  return {send,host,guest,service,id,pool,person,slot2,foreign,login,url}
}

const db={skip:!process.env.TEST_DATABASE_URL}
const status={action:'status'}
const invite={action:'invite'}
const link=({room,generation}:VideoStatus)=>({room,generation})

test('Video · eigene Termine, einmalige Einladung, Umbuchung, Deaktivierung und Absage',db,async t=>{
  const {host,guest,service,id,send,pool,slot2,foreign}=await setup(t)
  await host(invite,410)
  process.env.SEED_DEMO='false'
  await service(true,410)
  process.env.SEED_DEMO='true'
  await service(true)
  await host(invite,404,1,foreign.id)
  const [first,second]=await Promise.all([host(invite),host(invite)])
  assert.equal(first.room,second.room)
  assert.equal([first,second].filter(r=>r.invitation).length,1)
  const token=(first.invitation||second.invitation)!
  assert.ok(!JSON.stringify(first).includes('private'))
  assert.ok(!JSON.stringify(await guest(token,status)).includes(id))
  assert.equal((await pool.query('SELECT token_hash FROM video_rooms')).rows[0].token_hash,
    createHash('sha256').update(token).digest('hex'))
  const another=await host(invite,200,1,slot2.id)
  assert.notEqual(another.room,first.room)
  await send('/appointments/'+id,{revision:1,date:plusDays(calendarDate(),1)},200,true,'PATCH')
  await guest(token,status,410)
  await host(invite,409)
  const moved=await host(invite,200,2)
  assert.notEqual(moved.room,first.room)
  await send('/appointments/'+id+'/cancel',{revision:2,reason:'Test'})
  await guest(moved.invitation!,status,410)
  await service(false)
  await service(true)
  await guest(another.invitation!,status,410)
  assert.equal((await pool.query('SELECT * FROM video_rooms')).rows.length,0)
})

test('Video · Wartebereich, getrennte Verbindungen, Abbruch, Fortsetzung und einmaliges Protokoll',db,async t=>{
  const {host,guest,service,id,send,pool,person,slot2}=await setup(t)
  await service(true)
  const room=await host(invite)
  const token=room.invitation!
  async function admit(state:VideoStatus) {
    const waiting=await guest(token,{action:'wait',...link(state)})
    const confirm={action:'admit',...link(waiting),checked:true,code:waiting.code}
    await guest(token,status,409,randomUUID())
    await guest(token,confirm,400)
    await guest(token,{action:'answer',...link(waiting),sdp:'v=0'},409)
    await host({...confirm,code:waiting.code==='aaaaaa'?'bbbbbb':'aaaaaa'},409)
    assert.equal((await host(status)).code,undefined)
    const ready=await host(confirm)
    assert.equal(ready.phase,'admitted')
    return ready
  }
  const one=await admit(room)
  const finish={action:'complete',confirmed:true,minutes:41,billing:'Privat',note:'Beispielnotiz'}
  await host({...finish,...link(one)},409)
  const paused=await host({action:'pause',...link(one)})
  assert.equal(paused.phase,'paused')
  assert.equal((await pool.query('SELECT status FROM appointments WHERE id=$1',[id])).rows[0].status,'planned')
  const two=await admit(paused)
  const offer={action:'offer',sdp:'v=0\r\n'}
  await host({...offer,...link(one)},409)
  await host({...offer,...link(two)})
  assert.equal((await guest(token,status)).peer,offer.sdp)
  const other=await host(invite,200,1,slot2.id)
  assert.equal((await guest(other.invitation!,status)).peer,undefined)
  await guest(token,{...link(two),action:'answer',sdp:'v=0\r\ntest'})
  assert.equal((await host(status)).peer,'v=0\r\ntest')
  const connected={action:'connected',...link(two)}
  await guest(token,connected)
  assert.equal((await host(connected)).connected,true)
  await host({...finish,...link(two)},409,1,id,randomUUID())
  const completed=await host({...finish,...link(two)})
  assert.equal(completed.phase,'completed')
  await host({...finish,...link(two)},404)
  await guest(token,status,410)
  await send('/appointments/'+id+'/cancel',{revision:2,reason:'Zu spät'},409)
  const {rows}=await pool.query(`SELECT a.video_entry_id FROM appointments a JOIN chart_entries c ON c.id=a.video_entry_id
    WHERE a.patient_id=$1 AND c.patient_id=a.patient_id AND a.id=$2 AND a.status='completed'`,[person.id,id])
  assert.equal(rows.length,1)
  const events=(await pool.query('SELECT * FROM audit_log WHERE entity_id=$1',[id])).rows
  assert.equal(events.filter(x=>x.action==='video.completed').length,1)
  assert.ok(!JSON.stringify(events).includes(token))
})

test('Video · Empfang bleibt ausgeschlossen, Sperren, Ablauf und Ersatzwege erzeugen keine Akteneinträge',db,async t=>{
  const {send,host,guest,service,id,pool,person,login,url}=await setup(t)
  const sub=randomUUID()
  await send('/users',{name:'Empfang',email:'empfang@example.invalid',keycloakId:sub,role:'reception'},201)
  const reception=await login(sub)
  await service(true)
  const response=await fetch(url+'/video/rooms/'+id,{method:'POST',
    headers:{...reception,'Content-Type':'application/json'},
    body:JSON.stringify({client:randomUUID(),revision:1,command:invite})})
  assert.equal(response.status,403)
  const count=async()=>Number((await pool.query('SELECT count(*) FROM chart_entries WHERE patient_id=$1',[person.id])).rows[0].count)
  const initial=await count()
  const room=await host(invite)
  process.env.SEED_DEMO='false'
  await guest(room.invitation!,status,410)
  process.env.SEED_DEMO='true'
  await pool.query("UPDATE video_rooms SET expires_at=clock_timestamp()-interval '1 minute'")
  await guest(room.invitation!,status,410)
  for(const action of ['revoke','callback','reschedule']) {
    const active=await host(invite)
    assert.equal((await host({action,...link(active)})).phase,'empty')
    await guest(active.invitation!,status,410)
  }
  assert.equal(await count(),initial)
  assert.equal((await pool.query('SELECT status FROM appointments WHERE id=$1',[id])).rows[0].status,'planned')
})
