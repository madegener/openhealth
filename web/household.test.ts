// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deserialize,emptyFolder,serialize} from '../shared/portfolio.js'
import {actionFor,alertTime,applyFeedback,bind,emptyHousehold,issuePlan,manualAppointment,
  planFor,portableRule,receiveAppointment,setRule,suppression,trips,unpair,type Household} from '../shared/household.js'
import {advance,attach,feedback,pauseScreen,press} from '../shared/household-screen.js'
import {cancelled,defaultRule,depart,exampleDay,instant,isQuiet,moved,originalSlot,proposal,
  readRule,rehearseRule,wall} from '../shared/household-rules.js'
import {applyReply,currentRide,requestRide,syncRides} from '../shared/household-rides.js'
import {householdExample} from './household-fixture.js'

const when=(time:string)=>instant({day:exampleDay,time})
const ms=(time:string)=>Date.parse(when(time))
const approve=(h:Household)=>issuePlan(h,planFor(h,h.appointments.map(e=>e.signal.id)))
const start=()=>approve(bind(householdExample().household,{light:true,button:true}))
const plan=()=>start().issued!
test('Vorschau begründet jede Auslassung, einschließlich Ruhebeginn und Wechsel des Kalendertags',()=>{
  const rule=defaultRule(),p=rehearseRule(rule)
  assert.deepEqual(p.scenarios.map(s=>s.skipped),['Durch Umbuchung ersetzt',null,'Abgesagt','Ruhezeit'])
  assert.equal(p.pending,1)
  assert.equal(p.deviceCalls,0)
  assert.deepEqual(['21:59','22:00','06:59','07:00'].map(t=>isQuiet(rule,when(t))),[false,true,true,false])
  assert.equal(rehearseRule({...rule,display:false}).pending,0)
  assert.deepEqual(wall(depart({day:'2027-01-01',time:'00:15'},30)),{day:'2026-12-31',time:'23:45'})
  assert.equal(instant({day:'2026-07-14',time:'16:10'}),'2026-07-14T14:10:00.000Z')
  for(const day of ['2026-03-29','2026-10-25','2026-02-29'])assert.throws(()=>instant({day,time:'02:10'}))
})
test('Vorschlag erhält den gültigen Plan. Die Umbuchung ersetzt ihn samt Fahrt, auch nach Rückverschiebung',()=>{
  const h=start(),r=householdExample().rides
  assert.equal(receiveAppointment(h,originalSlot),h)
  const pending=receiveAppointment(h,proposal)
  assert.deepEqual(approve(pending).issued,h.issued)
  assert.equal(syncRides(r,trips(pending)),r)
  assert.throws(()=>receiveAppointment(pending,{...proposal,time:'09:45'}))
  const following=receiveAppointment(pending,{...moved,revision:5,status:'proposed',
    proposal:{day:exampleDay,time:'12:00'}})
  assert.equal(trips(following)[0].time,'11:00')
  assert.equal(following.outdated,true)
  const next=receiveAppointment(pending,moved)
  assert.equal(receiveAppointment(next,proposal),next)
  assert.equal(receiveAppointment(next,moved),next)
  assert.throws(()=>issuePlan(next,h.issued!))
  assert.equal(next.outdated,true)
  const trip=trips(next)[0]
  assert.equal(trip.time,'11:00')
  const updated=requestRide(syncRides(r,[trip]),trip,'Bruder','Am Tor')
  const answer={kind:'decision',answer:'accepted'} as const
  assert.throws(()=>applyReply(updated,[trip],r.rides[0].id,answer,'spoken'))
  const accepted=applyReply(updated,[trip],updated.rides[0].id,answer,'spoken')
  assert.equal(currentRide(accepted,trip)?.status,'accepted')
  const back=receiveAppointment(next,{...originalSlot,revision:6})
  assert.equal(currentRide(r,trips(back)[0]),undefined)
  const off=receiveAppointment(next,cancelled)
  assert.deepEqual(trips(off),[])
  assert.throws(()=>approve(off))
  assert.throws(()=>receiveAppointment(off,{...moved,revision:6}))
  assert.throws(()=>receiveAppointment(h,{...moved,patient:'Maja'}))
})
test('8.0 · Neustart 10:15, genau ein neutrales Signal 11 Uhr, zwei getrennte persönliche Taster',()=>{
  const h=start(),next=approve(receiveAppointment(h,moved)),file=next.issued!
  const old=attach(undefined,h.issued,ms('09:45'))
  const stopped=advance(pauseScreen(old),ms('10:00'))
  assert.deepEqual(stopped.seen,{})
  assert.deepEqual(advance(attach(stopped,h.issued,ms('10:15')),ms('10:15')).active,[])
  const on=attach(stopped,file,ms('10:15'))
  assert.equal(on,attach(on,file,ms('10:16')))
  assert.throws(()=>attach(on,h.issued,ms('10:16')))
  assert.throws(()=>attach(on,{...file,signals:[]},ms('10:16')))
  const id=file.signals[0].id
  assert.deepEqual(file.signals,[{id,at:when('11:00'),light:true,button:true}])
  assert.doesNotMatch(JSON.stringify(file),/Bruder|Am Tor|Maja|Praxis|diary|96ac577a/i)
  assert.deepEqual(advance(on,ms('10:59')).active,[])
  const active=advance(on,ms('11:00'))
  assert.deepEqual(active.active,[id])
  assert.equal(advance(active,ms('11:00')+3000),active)
  const other=approve(receiveAppointment(start(),moved))
  const second=advance(attach(undefined,other.issued,ms('10:15')),ms('11:00'))
  const done=press(active,id,'ack',ms('11:00'))
  assert.throws(()=>press(second,id,'ack',ms('11:00')))
  assert.throws(()=>press(done,id,'ack',ms('11:00')))
  const reply=feedback(done)
  assert.throws(()=>applyFeedback(other,reply,ms('11:00')))
  assert.throws(()=>applyFeedback(next,reply,ms('10:59')))
  const checked=applyFeedback(next,reply,ms('11:00'))
  assert.equal(suppression(checked,checked.appointments[0]),'Quittiert')
  assert.deepEqual(trips(checked),trips(next))
  assert.throws(()=>applyFeedback(checked,reply,ms('11:00')))
  assert.equal(second.active.length,1)
  assert.deepEqual(advance(attach(pauseScreen(done),file,ms('11:00')),ms('11:00')).active,[])
  assert.deepEqual(advance(on,ms('11:01')).active,[])
})
test('Persönliche Liste ohne Steuerung, Ruhezeit beim Verschieben, Wegezeit und manuelle Absage',()=>{
  const h=manualAppointment(emptyHousehold(),exampleDay,'22:27')
  const item=h.appointments[0]
  assert.equal(alertTime(h,item),when('21:57'))
  assert.throws(()=>actionFor(h,item.signal.id,'ack',when('21:56')))
  assert.throws(()=>actionFor(h,item.signal.id,'ack',when('22:12')))
  const later=actionFor(h,item.signal.id,'snooze',when('21:57'))
  assert.equal(suppression(later,later.appointments[0]),'Ruhezeit')
  assert.deepEqual(trips(later),trips(h))
  const early=setRule(later,{...defaultRule(),travelMinutes:60})
  assert.equal(trips(early)[0].time,'21:27')
  assert.equal(trips(early)[0].revision,2)
  assert.throws(()=>manualAppointment(early,exampleDay,'20:00',item))
  assert.throws(()=>receiveAppointment(early,{...item.booking,revision:2}))
  assert.deepEqual(trips(manualAppointment(early,exampleDay,'22:27',early.appointments[0],true)),[])
})
test('Vorlagen haben keine Gerätekennung, ein Wechsel erfordert leeren Ersatz und neue Zuordnung',()=>{
  const h=start(),template=portableRule({...h.rule,voice:true})
  for(const extra of [{channel:h.channel},{token:'abc'},{travelMinutes:721},{quiet:{start:'10:00',end:'10:00'}}])
    assert.throws(()=>readRule({...template,...extra}))
  const fresh=setRule(h,template,true)
  assert.deepEqual(fresh.assignment,{button:false,light:false})
  assert.equal(fresh.rule.voice,false)
  assert.throws(()=>approve(fresh))
  assert.throws(()=>unpair(fresh))
  const off=issuePlan(fresh,planFor(fresh,[]))
  assert.deepEqual(off.issued?.signals,[])
  const cleared=unpair(off)
  assert.equal(cleared.channel,undefined)
  assert.deepEqual(trips(cleared),trips(h))
  const next=approve(bind(cleared,{light:true,button:false}))
  assert.notEqual(next.channel,h.channel)
  assert.throws(()=>issuePlan(next,plan()))
  const signal=next.issued!.signals[0]
  assert.throws(()=>applyFeedback(next,{format:'openhealth-feedback-v1',synthetic:true,channel:next.channel,revision:1,
    actions:[{id:signal.id,at:signal.at,action:'ack'}]},ms('10:00')))
})
test('Mappen v1 und v2 starten ohne Kopplung. Der neue Stand prüft Zuordnungen beim Laden und Sichern',async()=>{
  const f=householdExample()
  f.household=start()
  const data=JSON.parse(serialize(f))
  assert.deepEqual(await deserialize(JSON.stringify(data)),f)
  assert.equal(data.format,'openhealth-personal-v3')
  data.household.issued.signals[0].at=when('10:30')
  await assert.rejects(deserialize(JSON.stringify(data)),/Signalplan/)
  assert.throws(()=>serialize({...f,household:receiveAppointment(f.household,moved)}),/veralteten Abholzeit/)
  const {copies,notes,history,diary,conversation}=emptyFolder()
  for(const old of [{format:'openhealth-personal-v1',copies,notes,history},
    {format:'openhealth-personal-v2',copies,notes,history,diary,conversation}])
    assert.deepEqual(await deserialize(JSON.stringify(old)),emptyFolder())
})
