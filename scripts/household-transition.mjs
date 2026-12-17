// SPDX-License-Identifier: AGPL-3.0-only
// Only run against the public, synthetic 7.0 exercise. Both PostgreSQL
// instances are disposable, use private sockets and have no TCP listeners.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {fixture,contact,secret,route} from '../server/portal-fixture.ts'
import {withLab,restorePractice} from '../server/recovery-fixture.ts'
import {snapshotTransaction} from '../server/helpers.ts'
import {verifyAudit} from '../server/audit-chain.ts'
import {servePool} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {rotate} from '../server/rotation.ts'
import {openFolder,seal} from '../shared/portfolio-lock.ts'
import {applyFeedback,bind,issuePlan,planFor,receiveAppointment,setRule,suppression,trips} from '../shared/household.ts'
import {compare,commonTimes,requestRide,receiveInvitation,receiveReply,sendInvitation,sendReply,syncRides,wishFor} from '../shared/household-rides.ts'
import {advance,attach,feedback,pauseScreen,press} from '../shared/household-screen.ts'
import {instant} from '../shared/household-rules.ts'

test('7.0 → 8.0 · Umbuchung, Abholung, ein Signal und unabhängige Rücksicherung',t=>withLab(t,rehearse))
async function rehearse(t,lab){
  const dir=process.env.HOUSEHOLD_LEGACY_KIT
  assert.ok(dir,'HOUSEHOLD_LEGACY_KIT muss auf die entpackte synthetische Home-Übung 7.0 zeigen.')
  const password='Maja-Testmappe-7'
  const {folder,lock}=await openFolder(await readFile(join(dir,'Maja.ohmappe'),'utf8'),password)
  assert.equal(folder.copies.length,5)
  assert.ok(folder.diary.entries.length)
  assert.equal(folder.conversation.questions.length,3)
  assert.deepEqual(folder.household.appointments,[])
  assert.equal(folder.household.channel,undefined)
  const {web,desk,owner,load,open,pool,slot,reception}=await fixture(t)
  const {user:director}=await owner('/me')
  const client={...contact,lastName:'Testfall',birthDate:'1996-06-05'}
  const patient=await owner('/patients',client,201)
  const day=slot.date
  const ms=time=>Date.parse(instant({day,time}))
  const code=secret()
  const initial=await open({start:'10:30',end:'11:00'})
  const later=await open({start:'11:30',end:'12:00'})
  await web('/portal/requests',{code,slotId:initial.id,contact:client},201)
  const id=(await load()).requests[0].id
  const command=(revision,fields)=>desk(route(id)+'/move',{confirmed:true,patientRevision:patient.revision,
    appointmentRevision:1,revision,...fields})
  const exportSlot=revision=>web('/portal/appointment',{confirmed:true,code,revision,status:'booked'})
  const apt=await desk(route(id)+'/accept',{revision:1,identityConfirmed:true,patientRevision:patient.revision,patientId:patient.id},201)
  const first=await exportSlot(2)
  let h=receiveAppointment(folder.household,first)
  let rides=folder.rides
  async function agree(time,old){
    const trip=trips(h)[0]
    assert.equal(trip.time,time)
    rides=requestRide(syncRides(rides,[trip]),trip,'Bruder','Am Tor')
    const r=rides.rides[0]
    const access=await receiveInvitation(await sendInvitation(r),r.code)
    assert.deepEqual(access.request,{kind:'pickup',point:'Am Tor',day,time})
    if(old)await assert.rejects(receiveReply(rides,[trip],r.id,old))
    const answer=await sendReply(access,{kind:'decision',answer:'accepted'})
    rides=await receiveReply(rides,[trip],r.id,answer)
    assert.equal(rides.rides[0].status,'accepted')
    return answer
  }
  const old=await agree('10:00')
  h=bind(setRule(h,{...h.rule,display:false,light:true,button:true}),{light:true,button:true})
  const publish=()=>issuePlan(h,planFor(h,[h.appointments[0].signal.id]))
  h=publish()
  const stopped=pauseScreen(attach(undefined,h.issued,ms('09:45')))
  const c=compare(day,'Bruder',[{start:'09:00',end:'12:00'}])
  const incoming=await receiveInvitation(await sendInvitation(c),c.code)
  assert.deepEqual(incoming.request,{kind:'availability',day})
  const windows=await sendReply(incoming,{kind:'times',times:[{start:'11:00',end:'14:00'}]})
  rides=await receiveReply({...rides,comparison:c},trips(h),c.id,windows)
  const shared=commonTimes(c.own,rides.comparison.other)
  assert.deepEqual(shared,[{start:'11:00',end:'12:00'}])
  const wish=wishFor(rides.comparison,shared[0])
  assert.ok(wish.start<=later.start&&later.end<=wish.end)
  await command(2,{action:'offer',slotId:later.id})
  h=receiveAppointment(h,await exportSlot(3))
  assert.equal(h.outdated,false)
  assert.equal(syncRides(rides,trips(h)),rides)
  await web('/portal/move',{code,revision:3,accept:true,confirmed:true})
  assert.equal((await exportSlot(4)).time,'10:30')
  await command(4,{action:'commit'})
  const changed=await exportSlot(5)
  h=receiveAppointment(h,changed)
  assert.equal(receiveAppointment(h,await exportSlot(5)),h)
  assert.equal(h.outdated,true)
  await agree('11:00',old)
  h=publish()
  const on=attach(stopped,h.issued,ms('10:15'))
  assert.deepEqual(advance(on,ms('10:15')).active,[])
  const atEleven=advance(on,ms('11:00'))
  assert.equal(atEleven.active.length,1)
  const done=press(atEleven,atEleven.active[0],'ack',ms('11:00'))
  assert.deepEqual(advance(attach(done,h.issued,ms('11:00')),ms('11:00')).active,[])
  assert.equal(Object.keys(done.seen).length,1)
  folder.household=applyFeedback(h,feedback(done),ms('11:00'))
  folder.rides=rides
  const saved=await seal(folder,lock)
  const here=(await openFolder(saved,password)).folder
  assert.deepEqual(here,folder)
  assert.equal(suppression(here.household,here.household.appointments[0]),'Quittiert')
  assert.deepEqual(here.rides.rides.map(r=>r.status),['accepted','changed'])
  const before=process.env.OPENHEALTH_DATA_KEY
  t.after(()=>{process.env.OPENHEALTH_DATA_KEY=before})
  const next=randomBytes(32).toString('hex')
  assert.equal((await rotate(pool,{next})).status,'complete')
  process.env.OPENHEALTH_DATA_KEY=next
  assert.deepEqual(await exportSlot(5),changed)
  const source=await servePool(t,pool,testProvider,true)
  const previous=await source.login()
  await restorePractice(lab,{pool,identity:testProvider,director},async restored=>{
    const target=await servePool(t,restored,testProvider,true)
    const endpoint=target.url+'/appointments?from='+day+'&to='+day
    for(const headers of [reception,previous])assert.equal((await fetch(endpoint,{headers})).status,401)
    const invalid=await fetch(target.url+'/portal/status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})})
    assert.equal(invalid.status,404)
    const rows=await (await fetch(endpoint,{headers:await target.login()})).json()
    assert.equal(rows.length,1)
    assert.equal(rows[0].id,apt.id)
    assert.equal(rows[0].start,'11:30')
    for(const marker of [code,h.channel,h.appointments[0].signal.id,rides.rides[0].code,'Bruder','Am Tor'])
      assert.ok(!JSON.stringify(rows).includes(marker))
    assert.ok((await snapshotTransaction(restored,db=>verifyAudit(db))).ok)
    assert.deepEqual((await openFolder(saved,password)).folder,here)
  })
}
