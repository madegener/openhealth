// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {accept,choose,destination,newQuestion,printable,response,sendQuestion} from '../shared/home-conversation.js'
import {issueTicket,readLetter,sealAnswer,verifyTicket} from '../shared/home-network.js'
import {deserialize,emptyFolder,serialize} from '../shared/portfolio.js'
import {createLock,openFolder,seal} from '../shared/portfolio-lock.js'
import {password,sampleQuestion,weekExample} from './home-fixture.js'
import {portfolioExample} from './portfolio-fixture.js'

const code='ac'.repeat(32)
const info={id:crypto.randomUUID(),practice:'Praxis West',day:'2099-12-01',time:'09:45',expires:'2099-12-08T23:00:00Z'}
const ticket=await issueTicket(info,code)
const folder=weekExample(),{copies,conversation:state}=folder
const [q]=state.questions,selection=[{id:q.id}]
const {state:pending,file}=await sendQuestion(state,copies,selection,ticket,code)
const sent=pending.exchanges[0]
const body={letterId:sent.letterId,receivedAt:'2026-12-01T10:08:00Z'}
const answer={text:'Das besprechen wir zusammen.',at:'2026-12-01T11:00:00Z',nextStep:'Karte mitbringen'}

test('Home · 6.0 einlesen, eigenständige leere Mappe und spätere Planbezüge prüfen',async()=>{
  assert.deepEqual(await deserialize('{"format":"openhealth-personal-v1","history":[],"notes":[],"copies":[]}'),emptyFolder())
  const legacy={format:'openhealth-personal-v1',history:[],notes:[],copies:copies.map(c=>c.signed)}
  const old=await deserialize(JSON.stringify(legacy))
  assert.deepEqual(old.copies,copies)
  assert.deepEqual(old.diary,emptyFolder().diary)
  await assert.rejects(deserialize(JSON.stringify({...legacy,diary:folder.diary})))
  const changed=structuredClone(folder)
  changed.diary.entries[0].plan=copies[0].item.id
  assert.throws(()=>serialize(changed))
  await assert.rejects(deserialize(serialize(folder).replace(copies[1].item.id,copies[0].item.id)))
  await assert.rejects(deserialize(serialize(folder).replace('"questions":','"questions":[],"questions":')))
})

test('Gespräch · Auswahl ohne Privatfelder, stabile Priorität und nur vollständige Originale',async()=>{
  const text=printable(choose(state,copies,selection),()=>assert.fail())
  assert.equal(text,'Gesprächsliste\n\n1. '+sampleQuestion)
  const other=state.questions[2]
  assert.deepEqual(choose(state,copies,[{id:other.id},...selection]).map(v=>v.text),[q.text,other.text])
  assert.throws(()=>choose(state,copies,[...selection,...selection]))
  assert.throws(()=>newQuestion('   '))
  assert.throws(()=>newQuestion('Frage\u202e'))
  const {correction,report}=portfolioExample()
  for(const c of [report,correction])assert.throws(()=>choose(state,[report,correction],[{id:q.id,attachment:c.item.id}]))
  const plan=copies[4]
  const withPlan=await sendQuestion(state,copies,[{id:q.id,attachment:plan.item.id}],ticket,code)
  const received=await readLetter(ticket,code,withPlan.file)
  assert.deepEqual(received.attachment,plan.signed)
  assert.deepEqual((await deserialize(serialize({...folder,conversation:withPlan.state}))).conversation,withPlan.state)
})

test('Network · Einladung, Praxis, Frist, genau eine Frage, kein privater Bezug im Klartext',async()=>{
  await assert.rejects(verifyTicket({...ticket,practice:'Nord'},code))
  await assert.rejects(verifyTicket(ticket,'bc'.repeat(32)))
  await assert.rejects(destination(state,await issueTicket({...info,expires:'2020-01-01T00:00:00Z'},code),code))
  await assert.rejects(sendQuestion(pending,copies,selection,ticket,code))
  await assert.rejects(sendQuestion(state,copies,[],ticket,code))
  await assert.rejects(sendQuestion(state,copies,[...selection,{id:state.questions[1].id}],ticket,code))
  const other=await issueTicket({...info,practice:'Nord'},code)
  await assert.rejects(readLetter(other,code,file))
  await assert.rejects(readLetter(ticket,code,{...file,data:file.data.slice(4)+file.data.slice(0,4)}))
  const letter=await readLetter(ticket,code,file)
  assert.notEqual(letter.id,q.id)
  assert.deepEqual(letter,{id:sent.letterId,question:q.text})
  assert.doesNotMatch(JSON.stringify(file),/Testfall|Praxis West|Uhr Nord|Arbeitstag/)
})

test('Network · Antworten bleiben dem Eingang zugeordnet, Wiederholungen und Widersprüche',async()=>{
  const receipt=await sealAnswer(ticket,code,body)
  const received=await accept(pending,receipt)
  assert.equal(await accept(received,receipt),received)
  const full=await sealAnswer(ticket,code,{...body,answer})
  const replied=await accept(received,full)
  assert.equal(await accept(replied,receipt),replied)
  assert.equal(await accept(replied,full),replied)
  assert.equal(replied.questions.filter(q=>q.discussed).length,0)
  assert.deepEqual((await response(sent,full)).answer,answer)
  await assert.rejects(accept(state,receipt))
  await assert.rejects(accept(pending,await sealAnswer(ticket,code,{...body,letterId:crypto.randomUUID()})))
  await assert.rejects(accept(replied,await sealAnswer(ticket,code,{...body,answer:{...answer,text:'Anderer Text'}})))
  await assert.rejects(accept(replied,await sealAnswer(ticket,code,{...body,receivedAt:'2026-12-01T10:09:00Z'})))
  await assert.rejects(accept(replied,{...full,debug:true}))
  const changed=structuredClone(folder)
  changed.conversation=structuredClone(replied)
  Object.assign(changed.conversation.questions[0],{memo:'Bleibt hier.',discussed:true,agreedStep:'Am Donnerstag nachfragen.'})
  changed.diary.entries[0].note='Spätere Änderung'
  const {lock}=await createLock(password)
  const raw=await seal(changed,lock)
  assert.doesNotMatch(raw,/Testfall|Arbeitstag|Donnerstag|Änderung|Bleibt hier/)
  const reopened=(await openFolder(raw,password)).folder
  assert.deepEqual(reopened,changed)
  assert.deepEqual(reopened.conversation.exchanges[0].file,file)
  await assert.rejects(deserialize(serialize(changed).replace(q.text,'Andere Frage')))
  await assert.rejects(deserialize(serialize(changed).replace(code,'ff'.repeat(32))))
})
