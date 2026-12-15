// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addCopy,addNote,emptyFolder,latest,loadReceipt,parseFile,prepareDelivery,register,verifyCopy} from '../shared/portfolio.js'
import {createLock,openFolder,seal} from '../shared/portfolio-lock.js'
import {portfolioExample} from './portfolio-fixture.js'

const {appointment,old,report,other,plan,correction}=portfolioExample()
const base=[appointment,old,report,other,plan].reduce((f,c)=>addCopy(f,c,c.fingerprint),emptyFolder())
const folder=addNote(base,{doc:report.item.id,id:crypto.randomUUID(),kind:'Frage',text:'PRIVATE-FRAGE',
  quote:'23.11.2026',start:report.item.body.indexOf('23.11.2026')})
const west='Praxis West',ids=[report.item.id,plan.item.id]
const {delivery}=prepareDelivery(folder,west,'file',ids)
const sent=register(folder,delivery)
const next=addCopy(sent,correction,correction.fingerprint)
const received={format:'openhealth-receipt-v1',synthetic:true,deliveryId:delivery.id,recipient:west,
  channel:'file',revision:1,issuedAt:new Date().toISOString(),
  documents:ids.map((id,i)=>({id,status:i?'pending':'accepted',note:''}))}

test('Mappe · echte Signaturen, Fingerabdruck, Person, unveränderte Reihen und doppelte Eingaben',async()=>{
  for(const copy of [...base.copies,correction]) assert.deepEqual(await verifyCopy(copy.signed),copy)
  await assert.rejects(verifyCopy({...report.signed,data:plan.signed.data}))
  await assert.rejects(verifyCopy({...report.signed,key:other.signed.key}))
  await assert.rejects(verifyCopy({...plan.signed,group:'nicht erlaubt'}))
  assert.throws(()=>parseFile('{"id":"a","\\u0069d":"b"}'))
  assert.throws(()=>addCopy(folder,other,plan.fingerprint))
  assert.throws(()=>addCopy(folder,{...plan,item:{...plan.item,subject:{...plan.item.subject,birthDate:'1985-11-25'}}},plan.fingerprint))
  assert.throws(()=>addCopy(folder,{...plan,item:{...plan.item,id:crypto.randomUUID()}},plan.fingerprint))
  assert.equal(addCopy(folder,other,other.fingerprint),folder)
  assert.equal(latest(folder,plan.item),true)
  assert.equal(latest(folder,old.item),false)
  assert.throws(()=>addCopy(emptyFolder(),correction,correction.fingerprint))
})

test('Mappe · zwei gleichnamige Berichte, exakte Ausgabe, ergänzte Kopie nur an den richtigen Empfänger',async()=>{
  assert.equal(report.item.title,other.item.title)
  assert.deepEqual(delivery.documents,[report.signed,plan.signed])
  assert.doesNotMatch(JSON.stringify(await Promise.all(delivery.documents.map(verifyCopy))),/PRIVATE-FRAGE|Praxis Süd|Interner Vergleich|Übungskarte A/)
  assert.throws(()=>register(next,delivery))
  assert.deepEqual(prepareDelivery(next,west,'paper',[ids[0]]).delivery.documents,[report.signed,correction.signed])
  assert.deepEqual(prepareDelivery(next,west,'file',[correction.item.id]).delivery.documents,[correction.signed])
  assert.throws(()=>prepareDelivery(next,'Andere Praxis','file',[correction.item.id]))
  assert.throws(()=>addNote(folder,{...folder.notes[0],start:0}))
})

test('Belege · exakte Zuordnung, Kanal, Dubletten, spätere und widersprüchliche Meldungen',()=>{
  const pending=loadReceipt(sent,received)
  assert.equal(loadReceipt(pending,received),pending)
  const both={...received,revision:2,documents:received.documents.map(p=>({...p,status:'accepted'}))}
  const complete=loadReceipt(pending,both)
  assert.equal(loadReceipt(complete,received),complete)
  for(const bad of [{...received,recipient:'andere'},{...received,channel:'paper'},{...received,revision:3},
    {...received,documents:[received.documents[0],received.documents[0]]},{...received,deliveryId:crypto.randomUUID()},
    {...received,revision:2}]) assert.throws(()=>loadReceipt(complete,bad))
})

test('Mappe · große verschlüsselte Inhalte und verschachtelte doppelte Schlüssel',()=>{
  const large={data:'A'.repeat(9*1024*1024)}
  assert.deepEqual(parseFile(JSON.stringify(large)),large)
  assert.throws(()=>parseFile('{"object":{"name":"x","name":"y"}}'))
})

test('Mappe · beide Zugangswege, Kennwortwechsel, Integrität und verschlüsselte Vermerke',async()=>{
  const value=loadReceipt(next,received)
  const pass='ein langes Testkennwort'
  const {lock,code}=await createLock(pass)
  const raw=await seal(value,lock)
  assert.doesNotMatch(raw,/Testfall|Praxis West|PRIVATE-FRAGE|Physiotherapie|Übungsplan/)
  assert.notEqual(await seal(value,lock),raw)
  assert.deepEqual((await openFolder(raw,pass)).folder,value)
  assert.deepEqual((await openFolder(raw,code,true)).folder,value)
  await assert.rejects(openFolder(raw,'falsches Kennwort'))
  const damaged=JSON.parse(raw)
  damaged.data=(damaged.data[0]==='A'?'B':'A')+damaged.data.slice(1)
  await assert.rejects(openFolder(JSON.stringify(damaged),code,true))
  const changed=await createLock('nach einem Wechsel')
  const fresh=await seal(value,changed.lock)
  await assert.rejects(openFolder(fresh,code,true))
  assert.deepEqual((await openFolder(fresh,changed.code,true)).folder,value)
})
