// SPDX-License-Identifier: AGPL-3.0-only
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,generateKeyPairSync,randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {exerciseFixture} from './exercises-fixture.js'
import {sealJson} from './data-protection.js'
import {addCopy,emptyFolder,latest,loadReceipt,prepareDelivery,register,verifyCopy} from '../shared/portfolio.js'
import type {Delivery,Issued,Receipt} from '../shared/portfolio-format.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const setting='OPENHEALTH_PORTFOLIO_SIGNING_KEY_FILE'
const checked={identityChecked:true,thirdPartyChecked:true,storageChecked:true}
// Pass only the exact bytes selected by the person across the process
// boundary. The receiver has its own verifier and no access to the DB.
function receivingPractice(t:TestContext,fingerprint:string) {
  const dir=mkdtempSync(join(tmpdir(),'oh-receiver-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return (shipment:Delivery,id:string):Receipt=>{
    const file=join(dir,shipment.id+'.json')
    const receipt=join(dir,randomUUID()+'.json')
    const data=JSON.stringify(shipment)
    writeFileSync(file,data,{mode:0o600})
    execFileSync('python3',['-I','-B','scripts/portfolio_reader.py','receive',file,
      '--review',createHash('sha256').update(data).digest('hex'),'--recipient','Praxis West',
      '--state',join(dir,'local.db'),'--person','maja','--trust',fingerprint,'--accept',id,'--receipt',receipt],
      {env:{PATH:process.env.PATH},stdio:'pipe'})
    return JSON.parse(readFileSync(receipt,'utf8'))
  }
}
function provision(t:TestContext,mode:'disabled'|'invalid'|'ready') {
  const prior=process.env[setting]
  const dir=mkdtempSync(join(tmpdir(),'oh-issuer-'))
  t.after(()=>{
    if(prior===undefined) delete process.env[setting]
    else process.env[setting]=prior
    rmSync(dir,{recursive:true,force:true})
  })
  if(mode==='disabled') {
    delete process.env[setting]
    return
  }
  const path=join(dir,'private.pem')
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:mode==='ready'?3072:2048})
  writeFileSync(path,privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600})
  process.env[setting]=path
}

test('Unterlagenmappe · bei fehlendem oder unpassendem Schlüssel keine Ersatzsignatur',pg,async t=>{
  for(const mode of ['disabled','invalid'] as const) {
    provision(t,mode)
    const {call,patient}=await exerciseFixture(t)
    const url=patient+'/portfolio'
    assert.deepEqual(await call(url),{state:mode})
    await call(url+'/preview',{id:randomUUID()},409)
    await call(url+'/issue',{id:randomUUID(),token:'a'.repeat(64),...checked},409)
  }
})

test('Unterlagenmappe · nur bestätigte, aktuelle und personenbezogene Kopien aus der abgeschlossenen Serie',pg,async t=>{
  provision(t,'ready')
  const {call,portal,path,pool,patient,person,other,staff,exercises,release,plan,a,control}=await exerciseFixture(t)
  const url=patient+'/portfolio'
  const {user}=await call('/me')
  const reception=await (await staff('reception')).signIn()
  const practice=await (await staff('practitioner')).signIn()
  await reception(url,undefined,403)
  await practice(url,undefined,403)
  const initial=await call(url)
  const fingerprint=initial.fingerprint
  assert.match(fingerprint,/^[a-f0-9]{64}$/)
  assert.deepEqual(initial.items.map((item:Issued)=>item.kind),['appointment'])
  const preview=async(kind:string)=>{
    const choice=(await call(url)).items.find((item:Issued)=>item.kind===kind)
    assert.ok(choice,kind)
    assert.equal(choice.blocked,undefined)
    const {item,token}=await call(url+'/preview',{id:choice.id})
    assert.equal(item.id,choice.id)
    return {id:choice.id,token,...checked}
  }
  const issue=async(body:object)=>{
    const result=await verifyCopy(await call(url+'/issue',body))
    assert.equal(result.fingerprint,fingerprint)
    const json=JSON.stringify(result.item)
    for(const text of ['Notiz','Fremder Bericht','West',a.id,a.values.series,person.id,other.id,user.id,'Private Frage','Patientenakte']) {
      assert.ok(!json.includes(String(text)),'Unerwünschtes Detail in der Kopie')
    }
    assert.deepEqual(result.item.subject,{name:'Maja Testfall',birthDate:'1996-06-05'})
    return result
  }
  const appointment=await preview('appointment')
  await call(url+'/issue',{...appointment,thirdPartyChecked:false},400)
  await call(url+'/issue',{...appointment,body:'Beliebiger neuer Inhalt'},400)
  await call(url+'/issue',{...appointment,token:'a'.repeat(64)},409)
  await practice(url+'/issue',appointment,403)
  await call('/patients/'+other.id+'/portfolio/issue',appointment,409)
  const slot=await issue(appointment)
  assert.match(slot.item.body,/10:00 bis 10:30 Uhr · Abgeschlossen/)
  const first=await call(exercises,release(a.id))
  await portal({action:'feedback',kind:'question',code:first.code,text:'Private Frage',operation:randomUUID(),confirmed:true})
  const review=await preview('plan')
  const original=await issue(review)
  assert.equal(original.item.version,1)
  assert.ok(!JSON.stringify(original.item).includes(first.code))
  const next=await plan('Plan B · Übungskarte')
  const second=await call(exercises,release(next.id,first.id,false))
  await call(url+'/issue',review,409)
  const current=await issue(await preview('plan'))
  assert.equal(current.item.version,2)
  assert.equal(current.item.series,original.item.series)
  assert.match(current.item.reason!,/Übungen/)
  let folder=addCopy(addCopy(emptyFolder(),original,fingerprint),current,fingerprint)
  assert.equal(latest(folder,original.item),false)
  assert.equal(latest(folder,current.item),true)
  const prior=process.env.OPENHEALTH_DISABLED_FEATURES
  try {
    process.env.OPENHEALTH_DISABLED_FEATURES='exercises'
    assert.equal((await call(url)).items.some((entry:Issued)=>entry.kind==='plan'),false)
    process.env.OPENHEALTH_DISABLED_FEATURES='patientApp'
    await call(url,undefined,404)
    await call(url+'/issue',appointment,404)
  } finally {
    if(prior===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=prior
  }
  const {date,series}=a.values
  const add=async(formId:string,values:object)=>call(path+'/entries',{formId,values:{series,...values}},201)
  for(let hour=11;hour<=15;hour++) {
    const visit=await call('/appointments',{date,type:'Behandlung',start:hour+':00',end:hour+':30',room:'West',
      patientId:person.id,userId:user.id,seriesId:series},201)
    await add('session',{date,notes:'Interne Notiz',appointment:visit.id,appointmentRevision:visit.revision,evidence:'Bestätigt'})
  }
  const report=await add('report',{date,notes:'Sechs bestätigte Kontakte.'})
  await add('report',{date,series:control.id,notes:'Fremder Bericht'})
  assert.equal((await call(url)).items.find((entry:Issued)=>entry.kind==='report'),undefined)
  await add('close',{kind:'Abgeschlossen',checked:6,report:report.id})
  const form=await preview('report')
  const signed=await issue(form)
  assert.equal(signed.item.body,'Sechs bestätigte Kontakte.')
  assert.deepEqual(await issue(form),signed)
  folder=addCopy(folder,signed,fingerprint)
  const receive=receivingPractice(t,fingerprint)
  const firstDelivery=prepareDelivery(folder,'Praxis West','file',[signed.item.id,current.item.id]).delivery
  assert.equal(firstDelivery.documents.length,2)
  folder=register(folder,firstDelivery)
  const pending=receive(firstDelivery,signed.item.id)
  assert.equal(pending.documents.find(d=>d.id===current.item.id)?.status,'pending')
  assert.equal(pending.documents.find(d=>d.id===signed.item.id)?.status,'accepted')
  assert.deepEqual(receive(firstDelivery,signed.item.id),pending)
  folder=loadReceipt(folder,pending)
  await call(patient+'/amendments',{moduleId:'physiotherapy',entryId:report.id,kind:'correction',
    reason:'Fehler im Termindatum',content:'Termin war am 4. Dezember.'},201)
  await call(url+'/issue',form,409)
  // A new review must show the pending supplement without rewriting the signed original.
  const withCorrection=await call(url+'/preview',{id:form.id})
  assert.equal(withCorrection.corrections,1)
  assert.deepEqual(await issue({...form,token:withCorrection.token}),signed)
  const fixed=await issue(await preview('correction'))
  assert.equal(fixed.item.corrects,signed.item.id)
  assert.equal(fixed.item.series,signed.item.series)
  assert.equal(fixed.item.version,signed.item.version)
  assert.equal(fixed.item.reason,'Fehler im Termindatum')
  assert.throws(()=>addCopy(emptyFolder(),fixed,fingerprint))
  folder=addCopy(folder,fixed,fingerprint)
  assert.equal(folder.copies.length,4)
  const supplement=prepareDelivery(folder,'Praxis West','file',[fixed.item.id]).delivery
  folder=loadReceipt(register(folder,supplement),receive(supplement,fixed.item.id))
  folder=loadReceipt(folder,receive(firstDelivery,current.item.id))
  assert.deepEqual(folder.history.flatMap(h=>h.receipt?.documents.map(d=>d.status)),['accepted','accepted','accepted'])
  const printed=await preview('plan')
  await call(exercises,{action:'withdraw',releaseId:second.id,confirmed:true})
  await call(url+'/issue',printed,409)
  const {rows}=await pool.query("SELECT action,entity_id FROM audit_log WHERE action LIKE 'portfolio.%' AND patient_id=$1",[person.id])
  assert.equal(rows.filter(r=>r.action==='portfolio.issued').length,7)
  assert.doesNotMatch(JSON.stringify(rows),/Testfall|Sechs|Kontakte|Frage/)
  const run=randomUUID()
  await pool.query("INSERT INTO pilot_runs(id,owner_id,phase,protected_data) VALUES ($1,$2,'paused',$3)",
    [run,user.id,sealJson('pilot/'+run,{plan:{team:[user.id]}})])
  await call(url,undefined,423)
  await call(url+'/preview',{id:form.id},423)
  await call(url+'/issue',appointment,423)
})
