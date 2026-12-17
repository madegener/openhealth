// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createNetwork,overview,run} from '../shared/discharge.js'
import {evidenceSteps,reviewedDetail} from '../shared/discharge-evidence.js'
import {visitTimes} from '../shared/discharge-exchange.js'
import {availableFacts,canReplace,contacts,factId,openOverview,openPersonalFile,overviewSchema,
  prepareEmergency,sealEmergency,sealOverview} from '../shared/discharge-personal.js'

const password='Lea-Testuebersicht-9'
const begin=()=>run(createNetwork(),'hospital',{type:'start'})
test('Patientenansicht · die Klinik zeigt den Besuch erst nach Zusage und Bestätigung',()=>{
  let s=begin()
  const first=overview(s.hospital!)
  assert.equal(first.visitAt,undefined)
  assert.deepEqual(availableFacts(first).map(factId),['identity','contact-hospital'])
  assert.throws(()=>prepareEmergency(first,['visit']))
  s=run(s,'careA',{type:'return',topic:'visit',reason:'Keine Kapazität'})
  s=run(s,'hospital',{type:'request',topic:'visit',target:'careB'})
  s=run(s,'careB',{type:'accept',topic:'visit',at:visitTimes[0]})
  assert.equal(overview(s.hospital!).visitAt,undefined)
  s=run(s,'hospital',{type:'confirmVisit'})
  const next=overview(s.hospital!)
  assert.equal(next.visitAt,visitTimes[0])
  assert.ok(canReplace(first,next))
  assert.ok(!canReplace(next,first)&&!canReplace(next,next))
  assert.ok(!canReplace(first,{...next,caseId:crypto.randomUUID()}))
  assert.ok(!overviewSchema.safeParse({...first,visitAt:next.visitAt}).success)
  assert.ok(!overviewSchema.safeParse({...next,visitAt:undefined}).success)
  assert.deepEqual(availableFacts(next).map(factId),['identity','contact-careB','contact-hospital','visit'])
})
test('Persönliche Datei · strikt, verschlüsselt, falsches Kennwort und geänderte Bytes abgewiesen',async()=>{
  const s=overview(begin().hospital!)
  const raw=await sealOverview(s,password)
  assert.deepEqual(Object.keys(JSON.parse(raw)),['format','synthetic','salt','iv','data'])
  assert.doesNotMatch(raw,/Lea Testfall|KLINIK-H9|"hospital"|1992-06|"practice"|PLAN-H9|2027-/)
  assert.deepEqual(await openOverview(raw,password),s)
  assert.notEqual(await sealOverview(s,password),raw)
  const altered=JSON.parse(raw)
  altered.data=(altered.data[0]==='A'?'B':'A')+altered.data.slice(1)
  await assert.rejects(openOverview(JSON.stringify(altered),password))
  await assert.rejects(openOverview(raw,password+'?'))
  await assert.rejects(openOverview('{"synthetic":true,'+raw.slice(1),password))
  await assert.rejects(sealOverview(s,'zu kurz'))
  const [a,b,c]=s.tasks
  for(const tasks of [[a,b,b],[a,{...b,ref:c.ref},c],[a,{...b,...reviewedDetail('plan',2,'Team Morgen')},c],
    [a,b,{...c,done:true}],[a,b,{...c,unit:'extra'}],[a,{...b,done:true,...reviewedDetail('plan',3,'Team Morgen')},c]]){
    assert.ok(!overviewSchema.safeParse({...s,tasks}).success)
  }
  assert.ok(!overviewSchema.safeParse({...s,patientId:crypto.randomUUID()}).success)
})
test('Auszug · nur gewählte Zeilen und Pflichtwarnungen, kein Rückschluss über eingebettete Vollansicht',async()=>{
  const first=overview(begin().hospital!)
  assert.throws(()=>prepareEmergency(first,[]))
  for(const id of ['lab','plan','contact-practice','unknown'])assert.throws(()=>prepareEmergency(first,[id]))
  assert.throws(()=>prepareEmergency(first,['identity','identity']))
  const card=prepareEmergency(first,['contact-hospital'])
  assert.equal(card.planConflict,2)
  assert.deepEqual(card.rows,[{kind:'contact',owner:'hospital'}])
  assert.doesNotMatch(JSON.stringify(card),/Lea|1992|caseId|TEST-H9|BESUCH|team|value|tasks|due/)
  const raw=await sealEmergency(card,password)
  assert.deepEqual(await openPersonalFile(raw,password),card)
  await assert.rejects(openOverview(raw,password))
  await assert.rejects(sealEmergency({...card,rows:[...card.rows,...card.rows]},password))
  assert.equal(contacts.hospital,'Klinik am Park')
})
test('Berichtigung öffnet nur den Laborpunkt und sperrt die alte Angabe für eine neue Ausgabe',async()=>{
  let s=begin()
  for(const topic of ['plan','lab'] as const)s=run(s,'practice',{type:'accept',topic})
  for(const {station,action} of evidenceSteps.slice(0,8))s=run(s,station,{type:'evidence',action})
  const first=overview(s.hospital!)
  const card=prepareEmergency(first,['plan','lab'])
  assert.equal(card.planConflict,undefined)
  const old=card.rows.find(f=>f.kind==='lab')
  assert.equal(old?.value,'7')
  for(const type of ['offerShift','takeShift'] as const)s=run(s,'practice',{type})
  for(const {station,action} of evidenceSteps.slice(8,11))s=run(s,station,{type:'evidence',action})
  const correction=overview(s.hospital!)
  assert.ok(canReplace(first,correction))
  assert.ok(!canReplace(correction,{...first,revision:correction.revision+1}))
  const pending=prepareEmergency(correction,['plan'])
  assert.equal(pending.labCorrection,2)
  assert.throws(()=>prepareEmergency(correction,['lab']))
  await assert.rejects(sealEmergency({...card,labCorrection:2},password))
  const {station,action}=evidenceSteps[11]
  s=run(s,station,{type:'evidence',action})
  const done=overview(s.hospital!)
  const after=prepareEmergency(done,['lab'])
  assert.equal(after.labCorrection,undefined)
  const corrected=after.rows.find(f=>f.kind==='lab')
  assert.equal(corrected?.value,'9')
  assert.equal(corrected?.unit,'Testeinheiten')
  assert.equal(old?.value,'7')
  assert.notEqual(after.copyId,card.copyId)
  assert.ok(canReplace(correction,done))
})
