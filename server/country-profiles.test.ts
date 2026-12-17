// SPDX-License-Identifier: AGPL-3.0-only
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {checkUpgrade,parseProfile,regionAt,ruleFor,type CountryProfile} from '../shared/country-profile.js'
import {compareReceipts,issueReceipt,receiptDifferences,resultFor,validateResult,type CountrySession} from '../shared/country-lab.js'
import {minutes} from '../shared/dates.js'
import type {ModuleEntry} from '../shared/modules.js'
import type {SeriesState,WorkItem} from '../shared/series.js'
import type {Appointment,User} from '../shared/types.js'
import {verifyAudit} from './audit-chain.js'
import {snapshotTransaction} from './helpers.js'
import {cluster,restorePractice,withLab,type Lab} from './recovery-fixture.js'
import {testProvider} from './test-provider.js'
import {servePool,testServer} from './testing.js'

const recovery=process.env.OPENHEALTH_TEST_COUNTRY_RECOVERY==='1'
const pg={skip:!recovery && !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const physio='/modules/physiotherapy'
const person={firstName:'Nora',lastName:'Testfall Ufer',birthDate:'1998-03-05'}
const instant=(day:number)=>'2027-01-'+day+'T09:00:00.000Z'
type Site='de'|'xz'
const profile=(site:Site,version='1.1.0')=>parseProfile(JSON.parse(
  readFileSync('docs/examples/country/'+site+'-'+version+'.json','utf8')))

function client(url:string,session:Record<string,string>) {
  return async <T=unknown>(path:string,body?:object,status=body?201:200,method=body?'POST':'GET')=>{
    const response=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const value=await response.json()
    assert.equal(response.status,status,method+' '+path+' '+JSON.stringify(value))
    return value as T
  }
}

// The API stores practice-local calendar slots. Resolve each actual slot against
// the seven distinct instants of this exercise, including the cancelled one.
// Neither identifiers nor chart text cross the profile boundary.
function sessions(p:CountryProfile,state:SeriesState):CountrySession[] {
  const {appointments,entries}=state
  const facts=entries.filter(e=>e.formId==='session')
  assert.equal(facts.length,6)
  assert.equal(appointments.length,7)
  const slots=[11,12,13,14,15,18,19].map(instant).map(iso=>({...regionAt(p,iso),iso}))
  const start=(a:Appointment)=>{
    const matches=slots.filter(s=>s.day===a.date && s.time===a.start)
    assert.equal(matches.length,1)
    return matches[0].iso
  }
  return appointments.map(a=>{
    const linked=facts.filter(e=>e.values.appointment===a.id)
    assert.equal(linked.length,a.cancelledAt?0:1)
    if(!a.cancelledAt){
      assert.equal(a.status,'completed')
      assert.equal(a.locked,true)
      assert.equal(linked[0].values.evidence,'Bestätigt')
      assert.equal(linked[0].values.date,a.date)
      assert.equal(linked[0].values.series,a.seriesId)
    }
    const item:CountrySession={start:start(a),minutes:minutes(a.end)-minutes(a.start),
      status:a.cancelledAt?'cancelled':'confirmed'}
    if(a.replacesId){
      const cancelled=appointments.find(old=>old.id===a.replacesId)
      assert.ok(cancelled?.cancelledAt)
      item.replaces=start(cancelled)
    }
    return item
  })
}

async function exercise(t:TestContext,site:Site) {
  const p=profile(site)
  const identity={...testProvider,adminSub:randomUUID(),issuer:'https://'+site+'.example.invalid/realms/country'}
  const {url,login,pool}=await testServer(t,false,identity)
  const headers=await login()
  const owner=client(url,headers)
  const {user:director}=await owner<{user:User}>('/me')
  await owner(physio+'/install',{},200)
  await owner(physio+'/activate',{},200)
  async function staff(role:'reception'|'practitioner'){
    const keycloakId=randomUUID()
    const {id}=await owner<User>('/users',{keycloakId,name:site+' '+role,email:keycloakId+'@example.invalid',role})
    return {id,keycloakId,call:client(url,await login(keycloakId))}
  }
  const {call:desk}=await staff('reception')
  const {id:userId,keycloakId,call:therapy}=await staff('practitioner')
  const {id:patientId}=await desk<{id:string}>('/patients',person)
  const path=physio+'/patients/'+patientId
  const {id:seriesId}=await desk<ModuleEntry>(path+'/series',{
    title:'Testserie Ufer',prescribed:'2027-01-08',units:6,treatment:'Krankengymnastik'})
  const slot=(n:number)=>{
    const {day:date,time:start}=regionAt(p,instant(n))
    const {time:end}=regionAt(p,new Date(Date.parse(instant(n))+30*60000).toISOString())
    assert.equal(start,site==='de'?'10:00':'09:00')
    return {seriesId,userId,patientId,date,start,end,type:'Behandlung',room:'Raum 1'}
  }
  const work=async()=>{
    const list=await owner<WorkItem[]>(physio+'/worklist')
    assert.equal(list.length,1)
    assert.equal(list[0].seriesId,seriesId)
    return list[0]
  }
  const planned:Appointment[]=[]
  for(const n of [11,12,13,15,18,19]) planned.push(await desk<Appointment>('/appointments',slot(n)))
  assert.equal((await work()).planned,6)
  const cancelled=planned[2]
  await desk('/appointments/'+cancelled.id+'/cancel',{revision:cancelled.revision,reason:'Testausfall'},200)
  assert.equal((await work()).planned,5)
  const newTime={...slot(14),replacesId:cancelled.id}
  const replacement=await desk<Appointment>('/appointments',newTime)
  await desk('/appointments',{...slot(20),replacesId:cancelled.id},409)
  assert.equal((await work()).planned,6)

  const notes='Lokaler Übungsverlauf '+site
  const record=(a:Appointment)=>({formId:'session',values:{appointment:a.id,appointmentRevision:a.revision,
    series:seriesId,date:a.date,evidence:'Bestätigt',notes}})
  await desk(path+'/entries',record(replacement),403)
  await therapy(path+'/entries',record({...cancelled,revision:cancelled.revision+1}),409)
  planned[2]=replacement
  for(const a of planned) await therapy(path+'/entries',record(a))
  const report=await therapy<ModuleEntry>(path+'/entries',{formId:'report',
    values:{series:seriesId,date:'2027-01-19',notes:'Abschluss '+site}})
  const close={series:seriesId,kind:'Abgeschlossen',checked:6,report:report.id}
  await therapy(path+'/entries',{formId:'close',values:{...close,checked:7}},409)
  await therapy(path+'/entries',{formId:'close',values:close})
  const summary=await work()
  assert.equal(summary.status,'Abgeschlossen')
  assert.equal(summary.confirmed,6)
  assert.equal(summary.missing+summary.extra+summary.planned,0)
  const state=await therapy<SeriesState>(path+'/series')
  const rows=sessions(p,state)
  assert.equal(rows.find(row=>row.start===instant(14))?.replaces,instant(13))
  const previous=profile(site,'1.0.0')
  assert.throws(()=>issueReceipt(previous,rows))
  checkUpgrade(previous,p)
  const receipt=issueReceipt(p,rows)
  assert.deepEqual(receipt.sessions.map(s=>s.start),[11,12,14,15,18,19].map(instant))
  assert.equal(receipt.totalMinutes,180)
  assert.equal(receipt.regionalId,site==='de'?'DE-0042':'XZ-0042')
  assert.equal(receipt.hours,site==='de'?'3,00':'3.00')
  assert.equal(receipt.sessions[3].date,site==='de'?'15.01.2027':'2027-01-15')
  const codes=site==='de'?['DE-A','DE-B']:['XZ-1','XZ-2']
  assert.deepEqual(receipt.sessions.map(s=>s.rule.code),[codes[0],codes[0],codes[0],codes[1],codes[1],codes[1]])
  assert.equal(ruleFor(previous,'2027-01-14').code,receipt.sessions[2].rule.code)
  const result=JSON.stringify(resultFor(p,rows))
  for(const value of [person.firstName,person.lastName,person.birthDate,notes,patientId,seriesId,userId,
    receipt.address,receipt.regionalId,...state.entries.map(e=>e.id),...state.appointments.map(a=>a.id)])
    assert.ok(!result.includes(value))
  assert.deepEqual(validateResult(JSON.parse(result),p),receipt)

  // Changing the role invalidates the old session. The notes still belong
  // to the original author and remain readable in the inactive archive.
  await owner('/users/'+userId,{roles:['reception']},200,'PATCH')
  await therapy(path+'/series',undefined,401)
  const changed=client(url,await login(keycloakId))
  await changed(path+'/entries',undefined,403)
  const limited=await changed<SeriesState>(path+'/series')
  assert.equal(limited.clinical,false)
  assert.ok(!JSON.stringify(limited).includes(notes))
  await owner(physio+'/deactivate',{},200)
  await owner(path+'/series',undefined,409)
  const archived=await owner<{entries:ModuleEntry[]}>(path+'/archive?purpose=review')
  assert.deepEqual(archived.entries,state.entries)
  await owner(physio+'/activate',{},200)
  assert.deepEqual(await owner(path+'/series'),state)
  assert.ok((await snapshotTransaction(pool,verifyAudit)).ok)
  return {site,pool,identity,director,headers,url,owner,path,state,profile:p,result,receipt,keycloakId}
}

type Practice=Awaited<ReturnType<typeof exercise>>

async function recover(t:TestContext,lab:Lab,site:Practice) {
  await restorePractice(lab,site,async pool=>{
    const {url,login}=await servePool(t,pool,site.identity)
    await client(url,site.headers)(site.path+'/series',undefined,401)
    await client(url,await login(site.keycloakId))(site.path+'/entries',undefined,403)
    const state=await client(url,await login())<SeriesState>(site.path+'/series')
    assert.deepEqual(state,site.state)
    assert.deepEqual(issueReceipt(site.profile,sessions(site.profile,state)),site.receipt)
    assert.ok((await snapshotTransaction(pool,verifyAudit)).ok)
  })
}

async function compare(t:TestContext,lab?:Lab) {
  // Only the test worker's Date is simulated. Session validity and storage
  // timestamps still use the isolated PostgreSQL server's own clock.
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-25T10:00:00Z')})
  try {
    const de=await exercise(t,'de')
    const xz=await exercise(t,'xz')
    for(const [local,other] of [[de,xz],[xz,de]]){
      await client(local.url,other.headers)(local.path+'/series',undefined,401)
      await local.owner(other.path+'/series',undefined,404)
      assert.throws(()=>validateResult(JSON.parse(other.result),local.profile))
      // Reconstruct from the published peer profile and the JSON probe,
      // without handing over another instance's in-memory profile or chart.
      const theirs=validateResult(JSON.parse(other.result),profile(other.site))
      assert.deepEqual(theirs,other.receipt)
    }
    assert.deepEqual(compareReceipts(de.receipt,xz.receipt),receiptDifferences)
    const successor=profile('xz','1.1.1')
    checkUpgrade(xz.profile,successor)
    const corrected=issueReceipt(successor,sessions(successor,xz.state))
    assert.deepEqual(corrected.sessions,xz.receipt.sessions)
    assert.deepEqual(issueReceipt(xz.profile,sessions(xz.profile,xz.state)),xz.receipt)
    assert.deepEqual(issueReceipt(de.profile,sessions(de.profile,de.state)),de.receipt)
    if(lab){
      await recover(t,lab,de)
      await recover(t,{source:lab.source,target:cluster(t)},xz)
    }
  } finally {t.mock.timers.reset()}
}

test('10.0 · getrennte Landesprofile, zwei Physiotherapieserien mit Ersatz, Belegvergleich und Rechteentzug',pg,async t=>{
  if(recovery) return withLab(t,compare)
  await compare(t)
})
