// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {applyReply,cancelRide,commonTimes,compare,currentRide,emptyRides,exampleRides,invitation,
  receiveInvitation,receiveReply,requestRide,ridesSchema,rideSummary,sendInvitation,sendReply,syncRides,
  wishFor,type Interval} from '../shared/household-rides.js'
import {emptyHousehold,receiveAppointment,setRule,trips} from '../shared/household.js'
import {cancelled,moved,originalSlot,proposal} from '../shared/household-rules.js'
import {deserialize,emptyFolder,serialize} from '../shared/portfolio.js'

const own=[{start:'09:00',end:'12:00'}],other=[{start:'11:00',end:'14:00'}]
const hour={start:'11:00',end:'12:00'}
const before=receiveAppointment(emptyHousehold(),originalSlot),[trip]=trips(before)
const movedHouse=receiveAppointment(before,moved),[changed]=trips(movedHouse)
const {day}=trip
const yes={kind:'decision',answer:'accepted'} as const
const no={kind:'decision',answer:'declined'} as const
const ask=()=>requestRide(emptyRides(),trip,'Bruder','Am Tor')
const windows=(start:string,end:string):Interval=>({start,end})
const open=async(r:Parameters<typeof sendInvitation>[0])=>receiveInvitation(await sendInvitation(r),r.code)

test('Zeitvergleich · nur freiwillige Zeitfenster, getrennte Schnitte, keine Wunschdaten außerhalb der Schnittmenge',()=>{
  assert.deepEqual(commonTimes(own,other),[hour])
  assert.deepEqual(commonTimes(own,[]),[])
  assert.deepEqual(commonTimes(own,[windows('12:00','13:00')]),[])
  const a=[windows('14:00','15:00'),windows('08:00','09:00'),windows('09:00','10:00')]
  const b=[windows('08:20','13:00'),windows('14:00','14:30')]
  assert.deepEqual(commonTimes(a,b),[windows('08:20','10:00'),windows('14:00','14:30')])
  assert.throws(()=>compare(day,'B',[windows('23:30','01:00')]))
  assert.throws(()=>compare(day,'B',[windows('11:00','11:00')]))
  assert.throws(()=>compare(day,'B',[...own,...other]))
  assert.throws(()=>compare('2026-03-29','B',[windows('02:05','10:00')]))
  assert.throws(()=>compare('2026-10-25','B',[windows('01:00','02:20')]))
  assert.throws(()=>compare('2026-02-29','B',own))
  const c=compare(day,'Bruder',own)
  assert.throws(()=>wishFor(c,hour))
  const result={...c,other}
  for(const window of [own[0],other[0],windows('11:20','11:10')])assert.throws(()=>wishFor(result,window))
  const subset=windows('11:30','11:50')
  assert.deepEqual(wishFor(result,subset),{format:'openhealth-wish-v1',synthetic:true,day,...subset})
  assert.deepEqual(Object.keys(wishFor(result,hour)).sort(),['day','end','format','start','synthetic'])
})

test('Zeitvergleich · Anfrage gibt nur den Tag weiter, Rückmeldung ist gebunden und kann leer sein',async()=>{
  const c=compare(day,'Bruder',own),initial={...emptyRides(),comparison:c}
  const access=await open(c)
  assert.deepEqual(access.request,{kind:'availability',day})
  assert.throws(()=>sendReply(access,yes))
  const file=await sendReply(access,{kind:'times',times:other})
  const next=await receiveReply(initial,[],c.id,file)
  assert.deepEqual(next.comparison?.other,other)
  assert.equal(await receiveReply(next,[],c.id,file),next)
  assert.equal(next.rides.length,0)
  assert.throws(()=>invitation(next.comparison!))
  const none=await sendReply(access,{kind:'times',times:[]})
  await assert.rejects(receiveReply(next,[],c.id,none))
  assert.deepEqual((await receiveReply(initial,[],c.id,none)).comparison?.other,[])
  const fresh=compare(day,'Bruder',own)
  await assert.rejects(receiveReply({...initial,comparison:fresh},[],fresh.id,file))
})

test('Begleitung · entschlüsselte Anfrage und Vorschau enthalten ausschließlich Treffpunkt, Datum und Abholung',async()=>{
  const state=ask(),r=state.rides[0]
  const file=await sendInvitation(r)
  assert.deepEqual(Object.keys(file).sort(),['data','format','id','iv','synthetic'])
  assert.equal(file.id,r.id)
  assert.equal(file.format,'openhealth-companion-v1')
  assert.equal(file.synthetic,true)
  const copy=await sendInvitation(r)
  assert.notEqual(copy.iv,file.iv)
  assert.notEqual(copy.data,file.data)
  assert.ok(!JSON.stringify(file).includes(r.code)&&!JSON.stringify(file).includes(trip.id))
  const access=await receiveInvitation(file,r.code)
  assert.deepEqual(access.request,invitation(r))
  assert.deepEqual(access.request,{kind:'pickup',point:'Am Tor',day,time:'10:00'})
  await assert.rejects(receiveInvitation({...file,id:crypto.randomUUID()},r.code))
  await assert.rejects(receiveInvitation(file,'ab'.repeat(32)))
  await assert.rejects(receiveInvitation({...file,extra:true},r.code))
  await assert.rejects(receiveReply(state,[trip],r.id,file))
  assert.throws(()=>sendReply(access,{kind:'times',times:own}))
  const accepted=await sendReply(access,yes)
  await assert.rejects(receiveInvitation(accepted,r.code))
  const after=await receiveReply(state,[trip],r.id,accepted)
  assert.equal(rideSummary(after,trip),'Zugesagt · Bruder')
  assert.equal(await receiveReply(after,[trip],r.id,accepted),after)
  assert.throws(()=>requestRide(after,trip,'Ersatz','Am Tor'))
  assert.throws(()=>requestRide(emptyRides(),trip,'B','Straße\u202e'))
})

test('Umbuchung · erst die bestätigte Verschiebung beendet die bisherige Abholung, alte Antwort bleibt wirkungslos',async()=>{
  const initial=ask(),r=initial.rides[0]
  const file=await sendReply(await open(r),yes)
  const confirmed=await receiveReply(initial,[trip],r.id,file)
  const tentative=receiveAppointment(before,proposal)
  assert.equal(syncRides(confirmed,trips(tentative)),confirmed)
  assert.equal(rideSummary(confirmed,trips(tentative)[0]),'Zugesagt · Bruder')
  assert.equal(changed.time,'11:00')
  const obsolete=syncRides(confirmed,[changed])
  assert.equal(rideSummary(obsolete,changed),'Neu anfragen')
  assert.equal(currentRide(obsolete,trip),undefined)
  assert.deepEqual((await open(obsolete.rides[0])).request,{kind:'withdrawn',day,time:'10:00'})
  await assert.rejects(receiveReply(obsolete,[changed],r.id,file))
  const replacement=requestRide(obsolete,changed,'Bruder','Am Tor')
  const latest=replacement.rides[0]
  assert.notEqual(latest.code,r.code)
  await assert.rejects(receiveReply(replacement,[changed],latest.id,file))
  await assert.rejects(receiveReply(replacement,[changed],latest.id,{...file,id:latest.id}))
  assert.equal(rideSummary(replacement,changed),'Angefragt · Bruder')
  const second=await receiveReply(replacement,[changed],latest.id,await sendReply(await open(latest),yes))
  assert.equal(rideSummary(second,changed),'Zugesagt · Bruder')
  const again=receiveAppointment(movedHouse,moved)
  assert.equal(syncRides(second,trips(again)),second)
  const removed=receiveAppointment(again,cancelled)
  assert.equal(syncRides(second,trips(removed)).rides[0].status,'changed')
  assert.equal(syncRides(second,trips(setRule(again,{...again.rule,travelMinutes:45}))).rides[0].status,'changed')
})

test('Ersatz · Absage schlägt verspätete Zusage, Aufheben hat keinen Einfluss auf einen Praxistermin',async()=>{
  const a=ask(),first=a.rides[0],access=await open(first)
  const yesFile=await sendReply(access,yes)
  const b=await receiveReply(a,[trip],first.id,yesFile)
  const c=await receiveReply(b,[trip],first.id,await sendReply(access,no))
  assert.equal(rideSummary(c,trip),'Abgesagt · Bruder')
  await assert.rejects(receiveReply(c,[trip],first.id,yesFile))
  const backup=requestRide(c,trip,'Ersatz','Brücke'),bId=backup.rides[0].id
  const next=applyReply(backup,[trip],bId,yes,'spoken')
  assert.equal(rideSummary(next,trip),'Zugesagt · Ersatz')
  const closed=cancelRide(next,bId)
  assert.equal(rideSummary(closed,trip),'Fahrt aufgehoben')
  assert.throws(()=>applyReply(closed,[trip],bId,yes,'spoken'))
  assert.deepEqual(trips(before),[trip])
  const anotherTrip={...trip,id:crypto.randomUUID()}
  const otherState=requestRide(next,anotherTrip,'Begleitung','Am Tor')
  assert.equal(currentRide(cancelRide(otherState,bId),anotherTrip)?.status,'pending')
})

test('Privater Zustand · die Mappe weist doppelte, unvollständige und veraltete Zuordnungen ab',async()=>{
  const folder={...emptyFolder(),household:before,rides:exampleRides(trip)}
  const data=serialize(folder)
  const stored=await deserialize(data)
  assert.deepEqual(stored,folder)
  const first=folder.rides.rides[0]
  for(const additional of [first,{...first,id:crypto.randomUUID()},{...first,id:crypto.randomUUID(),code:'cd'.repeat(32)}]) {
    assert.equal(ridesSchema.safeParse({rides:[first,additional]}).success,false)
  }
  assert.throws(()=>serialize({...folder,household:movedHouse}))
  await assert.rejects(deserialize(JSON.stringify({...JSON.parse(data),household:movedHouse})))
  await assert.rejects(deserialize(JSON.stringify({...JSON.parse(data),rides:{rides:[{...first,person:undefined}]}})))
})
