import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {test} from 'node:test'
import {assess,observationPeriod,checkIds,type Attestation} from '../shared/acceptance.js'
import {calendarDate,clock,plusDays} from '../shared/dates.js'
import type {PilotRun,PilotPlan,PilotEvent} from '../shared/pilot.js'
import {checkpoints} from '../shared/rehearsal.js'
import {registerItems} from '../shared/pilot-register.js'
import {testServer} from './testing.js'
import {sealJson} from './data-protection.js'
import {verifyAudit} from './audit-chain.js'
import {snapshotTransaction} from './helpers.js'

const today=calendarDate()
const instant=(d:string)=>d+'T10:00:00.000Z'
const planFor=(owner:string,start:string):PilotPlan=>({
  site:'Labor Nord',purpose:'Erprobung',allowedData:'Testdaten',roles:'Leitung',capacity:10,team:[owner],
  existingSystem:'Muster',assignments:[{process:'therapy',place:'Probe',owner:'Leitung'},{process:'calendar',place:'Probe',owner:'Leitung'}],
  support:'Übungsdienst',fallback:'Papier',start,end:plusDays(start,27),backupMinutes:45,rehearsalId:''
})
const note=(id:Attestation['id'],date:string):Attestation=>({
  id,date,passed:true,owner:'Team A',reviewer:'Team B',reference:'Übungsbeleg 42',note:'Beispiel',
  ...(id==='recovery'?{lossMinutes:45,restartMinutes:240}:{}),...(id==='support'?{until:date}:{})
})

test('Abschluss · vier Kalenderwochen über Zeitwechsel, Abbruch, Lücke und veraltete Nachweise',()=>{
  const plan=planFor('A','2026-03-15')
  const start=instant(plan.start),end=instant(plan.end)
  const build={version:'Probe',schema:13,demo:false,modules:['physiotherapy@1.1.0']}
  const event=(action:string,at:string,detail:unknown={}):PilotEvent=>({actor:'A',revision:1,action,at,detail})
  const run:PilotRun={id:'a',ownerId:'A',plan,revision:1,register:[],incidents:[],phase:'closed',createdAt:start,
    updatedAt:end,started:start,closed:end,build,events:[event('start',start),event('close',end),
      ...checkIds.map(id=>event('attest',end,{value:note(id,plan.end)}))],
    days:Array.from({length:28},(_,i)=>plan.assignments.map(({process})=>({process,date:plusDays(plan.start,i),ok:true,note:'Test'}))).flat()}
  const observation={...observationPeriod(run,end),series:30}
  assert.equal(observation.days,28)
  const result=assess(run,observation,build,plan.end,[],0)
  assert.deepEqual(result.blockers,[])
  assert.equal(result.productionAllowed,false)
  assert.equal(result.testOnly,true)
  const changed=assess(run,{...observation,series:29},{...build,version:'Neu'},plusDays(plan.end,1),[],1)
  assert.match(changed.blockers.join(' '),/30 bestätigte/)
  assert.match(changed.blockers.join(' '),/Softwarestand/)
  assert.match(changed.blockers.join(' '),/Wartung abgelaufen/)
  run.days[10].ok=false
  assert.equal(observationPeriod(run,end).days,5)
  run.events.push(event('stop',instant(plusDays(plan.start,8))))
  assert.equal(observationPeriod(run,end).unresolved,true)
  assert.equal(observationPeriod(run,end).days,0)
  run.events.push(event('resume',instant(plusDays(plan.start,9))))
  assert.equal(observationPeriod(run,end).days,19)
  assert.ok(assess({...run,observation:undefined},null,build,plan.end,[],0).blockers.length)
})

test('Abschluss · 30 Serien über die API, Abbruch, gesperrte Fremdwerte und revisionsfeste Testbelege',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt',timeout:120000},async t=>{
  const {url,login,pool}=await testServer(t)
  const session=await login()
  async function send(path:string,body?:object,method=body?'POST':'GET',expected?:number,key:string=randomUUID()) {
    const res=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json','Idempotency-Key':key},
      body:JSON.stringify(body)})
    if(expected?res.status!==expected:!res.ok) assert.fail([path,res.status,await res.text()].join(' '))
    return res.json()
  }
  const base='/modules/physiotherapy'
  await send(base+'/install',{})
  await send(base+'/activate',{})
  // A 0.9 installation has the current operational fields but no publication block.
  await pool.query("UPDATE module_installations SET manifest=manifest-'publication' WHERE id='physiotherapy'")
  const person=await send('/patients',{firstName:'Kira',lastName:'Übungsfall',birthDate:'1999-02-13'})
  const {user}=await send('/me')
  const plan=planFor(user.id,today)
  const profile={site:plan.site,lead:'Test',source:'Fiktiv',devices:'Labor',risks:'Synthetische Fälle'}
  const rehearsal=await send('/rehearsals',{synthetic:true,profile})
  plan.rehearsalId=rehearsal.id
  // Only the throwaway schema. The separate browser suite enters the 51 checks.
  const data={profile,build:rehearsal.build,findings:[],
    results:checkpoints.map(({id})=>({id,owner:'Probe',date:today,result:'passed',note:'Testbeleg'})),
    paper:[{id:randomUUID(),number:'B1',area:'Praxis',result:'present',owner:'A',reviewer:'B',note:'Test'}]}
  await pool.query('UPDATE rehearsal_runs SET protected_data=$1 WHERE id=$2',
    [sealJson('rehearsal/'+rehearsal.id,data),rehearsal.id])
  let run:PilotRun=await send('/pilots',{plan,synthetic:true})
  const path='/pilots/'+run.id
  const change=async(body:object,expected=200)=>{
    const value=await send(path,{revision:run.revision,...body},'PATCH',expected)
    if(expected===200) run=value
  }
  const entry=(formId:string,values:object)=>send(base+'/patients/'+person.id+'/entries',{formId,values})
  async function complete(i:number) {
    const {id:series}=await entry('series',{title:'Übung '+i,units:1,treatment:'Krankengymnastik',prescribed:today})
    const appointment=await send('/appointments',{userId:user.id,patientId:person.id,date:today,type:'Behandlung',
      start:clock(390+30*i),end:clock(420+30*i),room:'West',seriesId:series})
    await entry('session',{series,date:today,appointment:appointment.id,appointmentRevision:appointment.revision,
      evidence:'Bestätigt',notes:'Nur in der Akte sichtbar'})
    const report=await entry('report',{series,date:today,notes:'Übungsbericht'})
    await entry('close',{series,kind:'Abgeschlossen',checked:1,report:report.id})
  }
  await complete(0)
  for(const {id} of registerItems) await change({kind:'register',value:{id,decision:'verified',feature:id,
    purpose:'Test',source:'Muster',version:'1',basis:'Simulation',owner:'Leitung',reviewer:'B',evidence:'Beleg',
    date:today,next:'Testende',reviewBy:''}})
  await change({kind:'start',decision:'Probe',backupAt:new Date().toISOString()})
  await change({kind:'attest',value:note('team',today)},409)
  for(let i=1;i<=30;i++) await complete(i)
  const other=await entry('series',{title:'Abbruch',units:1,treatment:'Krankengymnastik',prescribed:today})
  await entry('close',{series:other.id,kind:'Abgebrochen',checked:0,reason:'Probe'})
  const interim=await send('/pilots')
  assert.equal(interim.assessment.observation.series,30)
  assert.equal(interim.assessment.observation.days,0)
  for(const {process} of plan.assignments) await change({kind:'daily',value:{process,date:today,ok:true,note:'Test'}})
  const end={kind:'close',decision:'Testende',handover:'Probe'}
  await change({...end,observation:{days:28,series:30}},400)
  await change(end)
  assert.equal(run.observation?.series,30)
  assert.equal(run.observation?.days,1)
  await complete(31)
  const proof=note('recovery',today)
  const record=(fields:object,status=400)=>change({kind:'attest',value:{...proof,...fields}},status)
  await record({reviewer:'team a'})
  await record({date:plusDays(today,-1)})
  await record({date:plusDays(today,1)})
  await record({lossMinutes:-1})
  await record({restartMinutes:undefined})
  await record({productionAllowed:true})
  await record({lossMinutes:46},200)
  assert.match((await send('/pilots')).assessment.blockers.join(' '),/Zeitziele verfehlt/)
  await change({kind:'attest',revision:run.revision-1,value:proof},409)
  await record({},200)
  const report=await send(path+'/report',{revision:run.revision})
  assert.equal(report.assessment.productionAllowed,false)
  assert.equal(report.assessment.observation.series,30)
  assert.equal(report.run.events.filter((e:PilotEvent)=>e.action==='attest').length,2)
  assert.doesNotMatch(report.assessment.blockers.join(' '),/Zeitziele verfehlt/)
  assert.doesNotMatch(JSON.stringify(report),/Nur in der Akte sichtbar|Übungsfall|Übungsbericht/)
  assert.equal((await pool.query('SELECT protected_data FROM pilot_runs WHERE id=$1',[run.id])).rows[0].protected_data.includes(Buffer.from(proof.reference)),false)
  assert.ok((await snapshotTransaction(pool,verifyAudit)).ok)
})
