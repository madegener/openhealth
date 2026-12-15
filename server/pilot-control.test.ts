import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {calendarDate,plusDays} from '../shared/dates.js'
import {checkpoints,type RecordData} from '../shared/rehearsal.js'
import {registerItems} from '../shared/pilot-register.js'
import type {PilotPlan,PilotRun} from '../shared/pilot.js'
import {testServer} from './testing.js'
import {readJson,sealJson} from './data-protection.js'
import {outstanding} from './pilot-state.js'
import {snapshotTransaction} from './helpers.js'
import {verifyAudit} from './audit-chain.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const today=calendarDate()
const stamp=(seconds=0)=>new Date(Date.now()-seconds*1000).toISOString()
const person={firstName:'Lina',lastName:'Testfall',birthDate:'2000-01-01'}
const resume=()=>({kind:'resume',cause:'Grund behoben',reconciliation:'Papier geprüft',retest:'Test 09',decision:'Fortsetzen',backupAt:stamp()})
async function fixture(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const admin=await login()
  const request=(session:typeof admin)=>(path:string,body?:object,method=body?'POST':'GET',key:string=randomUUID())=>
    fetch(url+path,{method,headers:{...session,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body)})
  const raw=request(admin)
  async function send(path:string,body?:object,method=body?'POST':'GET',status=200,key?:string) {
    const res=await raw(path,body,method,key)
    if(res.status!==status) assert.fail([path,res.status,await res.text()].join(' '))
    return res.status===204?null:res.json()
  }
  const owner=(await send('/me')).user.id
  async function create(n:number) {
    const keycloakId=randomUUID()
    const {id}=await send('/users',{name:'Empfang '+n,email:'platz'+n+'@example.invalid',role:'reception',keycloakId},'POST',201)
    return {id,call:request(await login(keycloakId)),again:async()=>request(await login(keycloakId))}
  }
  const desk=await create(1),other=await create(2)
  const site='Übungsort '+randomUUID()
  const profile={site,lead:'Leitung',source:'Fiktives Altsystem',devices:'Labor',risks:'Synthetische Fälle'}
  const probe=await send('/rehearsals',{synthetic:true,profile},'POST',201)
  const context='rehearsal/'+probe.id
  const data:RecordData={profile,build:probe.build,findings:[],
    results:checkpoints.map(({id})=>({id,owner:'Team',date:today,result:'passed',note:'Testbeleg'})),
    paper:[{id:randomUUID(),number:'B1',area:'Praxis',result:'present',owner:'Test A',reviewer:'Test B',note:'Probe'}]}
  // Only testServer's disposable schema. The browser suite enters all 51 results through the API.
  await pool.query('UPDATE rehearsal_runs SET protected_data=$1 WHERE id=$2',[sealJson(context,data),probe.id])
  const plan:PilotPlan={site,purpose:'Test',allowedData:'Erfundene Eingaben',roles:'Leitung und Empfang',capacity:1,
    team:[owner,desk.id],assignments:[{process:'patients',owner:'Empfang',place:'Übung'}],
    existingSystem:'Fiktives Altsystem',support:'Labor',fallback:'Papier',start:today,end:plusDays(today,5),
    backupMinutes:60,rehearsalId:probe.id}
  const createPilot=async(value=plan):Promise<PilotRun>=>send('/pilots',{plan:value,synthetic:true},'POST',201)
  let current=await createPilot()
  const path='/pilots/'+current.id
  const update=async(change:object,status=200)=>{
    const value=await send(path,{revision:current.revision,...change},'PATCH',status)
    if(status===200) current=value
    return value
  }
  const fill=async()=>{
    for (const {id} of registerItems) await update({kind:'register',value:{id,decision:'verified',feature:id,
      purpose:'Test',source:'Übungsdaten',version:'09',basis:'Simulation',owner:'Leitung',reviewer:'Test',evidence:'Beleg',
      date:today,next:'Testende',reviewBy:''}})
  }
  const start=async()=>{await fill();return update({kind:'start',decision:'Übung beginnen',backupAt:stamp()})}
  const latest=async():Promise<PilotRun>=>current=(await send('/pilots?id='+current.id)).run
  return {owner,desk,other,send,pool,plan,path,raw,createPilot,update,start,fill,latest}
}

test('Pilot · Vorbereitung ist Leitungssache, Umfang und Nachweise bleiben nachvollziehbar',pg,async t=>{
  const {desk,plan,send,path,update,fill,createPilot,pool,other}=await fixture(t)
  assert.equal((await desk.call('/pilots')).status,403)
  await send('/pilots',{synthetic:false,plan},'POST',400)
  await update({kind:'plan',value:{...plan,team:[randomUUID()]}},409)
  await update({kind:'plan',value:{...plan,assignments:[...plan.assignments,...plan.assignments]}},400)
  await update({kind:'plan',value:{...plan,end:plusDays(today,93)}},400)
  await update({kind:'start',decision:'Versuch',backupAt:stamp()},409)
  await fill()
  await update({kind:'start',decision:'Versuch',backupAt:stamp(4000)},409)
  await update({kind:'start',decision:'Versuch',backupAt:stamp(-100)},409)
  await update({kind:'plan',revision:1,value:plan},409)
  const changed=await update({kind:'plan',value:{...plan,site:'Anderer Standort'}})
  assert.equal(changed.register.length,0)
  assert.equal(changed.events.filter((e:{action:string})=>e.action==='register').length,11)
  assert.ok((await send('/pilots')).blockers.some((s:string)=>s.includes('Standort')))
  await createPilot()
  const report=await send(path+'/report',{revision:changed.revision})
  assert.equal(report.testOnly,true)
  assert.equal(report.runs.length,1)
  assert.ok(!JSON.stringify(report).includes(other.id))
  const {rows:[row]}=await pool.query('SELECT protected_data FROM pilot_runs WHERE id=$1',[changed.id])
  assert.equal(row.protected_data.includes(Buffer.from(plan.site)),false)
  assert.ok((await snapshotTransaction(pool,verifyAudit)).ok)
})

test('Pilot · letzter Platz, gesperrte Fremdkonten, nicht übertragene Prozesse und unveränderte Rechte',pg,async t=>{
  const {desk,other,raw,send,createPilot,update,start}=await fixture(t)
  const run=await start()
  assert.equal(run.phase,'active')
  assert.equal((await other.call('/patients')).status,401)
  const excluded=await other.again()
  assert.equal((await excluded('/patients')).status,403)
  assert.equal((await other.call('/pilots/'+run.id+'/stop',{reason:'loss',note:'Test'})).status,401)
  await send('/imports/preview',{},'POST',423)
  await send('/modules/physiotherapy/install',{},'POST',423)
  await send('/Appointments/',{},'POST',423)
  await send('/patients/'+randomUUID()+'/ai/draft',{},'POST',423)
  const result=await Promise.all([raw('/patients',person),desk.call('/patients',{...person,firstName:'Nora'})])
  assert.deepEqual(result.map(r=>r.status).sort(),[201,409])
  const [patient]=await send('/patients')
  await send('/patients/'+patient.id+'/entries',{title:'Übung',content:'Probe'},'POST',423)
  await update({kind:'plan',value:run.plan},409)
  await createPilot()
  assert.equal((await send('/pilots')).run.id,run.id)
})

test('Pilot · Sofortstopp ohne alte Revision, Abgleich, gesperrte Tagesprozesse und geordneter Abschluss',pg,async t=>{
  const {desk,send,update,start,path,latest,pool}=await fixture(t)
  const run=await start()
  const key=randomUUID()
  const incident={reason:'access',note:'Betroffenen Bereich abgrenzen'}
  for(let i=0;i<2;i++){
    const res=await desk.call(path+'/stop',incident,'POST',key)
    assert.equal(res.status,200)
    assert.equal((await res.json()).phase,'paused')
  }
  assert.equal((await latest()).incidents.length,1)
  assert.equal((await desk.call('/patients',person)).status,423)
  await update({...resume(),retest:''},400)
  await update({kind:'daily',value:{date:plusDays(today,-1),process:'patients',note:'Probe',ok:true}},409)
  const daily={date:today,process:'patients',note:'Probe',ok:false}
  await update({kind:'daily',value:daily})
  await update(resume(),409)
  await update({kind:'daily',value:{...daily,ok:true}})
  const resumed=await update(resume())
  assert.equal(resumed.phase,'active')
  await send('/patients',person,'POST',423)
  const end=await update({kind:'close',decision:'Ende',handover:'Sperrliste und Unterlagen geprüft'})
  assert.equal(end.phase,'closed')
  await update(resume(),409)
  assert.equal((await send('/pilots/status')),null)
  assert.equal(outstanding({...run,started:stamp()},plusDays(today,2)).length,3)
  assert.ok((await snapshotTransaction(pool,verifyAudit)).ok)
})

test('Pilot · überschrittene Sicherungsfrist wird vor dem nächsten Schreibversuch erzwungen',pg,async t=>{
  const {start,update,pool,send,latest}=await fixture(t)
  const run=await start()
  await update({kind:'backup',backupAt:stamp(),evidence:'Testquittung'})
  const {rows:[row]}=await pool.query('SELECT protected_data FROM pilot_runs')
  const key='pilot/'+run.id
  const data=readJson<object>(key,row.protected_data)
  await pool.query('UPDATE pilot_runs SET protected_data=$1',[sealJson(key,{...data,deadline:stamp(5)})])
  await send('/patients',person,'POST',423)
  const paused=await latest()
  assert.equal(paused.phase,'paused')
  assert.deepEqual(paused.incidents.map(i=>i.kind),['backup'])
  await update({kind:'backup',backupAt:stamp(),evidence:'Sperre umgehen'},409)
  assert.equal((await send('/patients')).length,0)
  await update(resume())
  await send('/patients',person,'POST',201)
})

test('Pilot · geänderte Teamrechte stoppen auch über bereits angemeldete Konten',pg,async t=>{
  const {start,desk,send,latest,update}=await fixture(t)
  await start()
  await send('/users/'+desk.id,{roles:['practitioner']},'PATCH')
  await send('/patients',person,'POST',423)
  assert.equal((await latest()).phase,'paused')
  const changed=await desk.again()
  assert.equal((await changed('/patients')).status,423)
  await update(resume(),409)
})


test('Pilot · Tagesabschluss sperrt auch Folgeaufgaben und vermeidet eine halbe Aufnahme',pg,async t=>{
  const {send,start,plan,update,pool,other}=await fixture(t)
  await send('/workflows/new',{event:'patient.created',title:'Prüfen',name:'Aufnahme',active:true,assignee:null,delay:1},'PUT',201)
  await update({kind:'plan',value:{...plan,assignments:[...plan.assignments,
    {process:'tasks',owner:'Leitung',place:'Arbeitsbereich'},{process:'calendar',owner:'Empfang',place:'Kalender'}]}})
  await start()
  await send('/appointments/absences',{userId:other.id,from:today,to:today},'POST',403)
  await update({kind:'daily',value:{date:today,process:'tasks',note:'Test',ok:true}})
  await send('/patients',person,'POST',423)
  assert.equal((await send('/patients')).length,0)
  assert.equal((await send('/tasks')).length,0)
  assert.ok((await snapshotTransaction(pool,verifyAudit)).ok)
})

test('Pilot · Start bindet geprüfte Rechte und Generalprobe an den Nachweis',pg,async t=>{
  const {fill,desk,send,update,plan}=await fixture(t)
  await fill()
  await send('/users/'+desk.id,{roles:['practitioner']},'PATCH')
  await send('/rehearsals/'+plan.rehearsalId,{kind:'result',revision:1,value:{id:'setup',owner:'Test',date:today,note:'Anderer Beleg',result:'passed'}},'PATCH')
  await update({kind:'start',decision:'Übung beginnen',backupAt:stamp()},409)
  const {blockers}=await send('/pilots')
  assert.ok(blockers.some((s:string)=>s.includes('Berechtigungen')))
  assert.ok(blockers.some((s:string)=>s.includes('Generalprobe geändert')))
})
