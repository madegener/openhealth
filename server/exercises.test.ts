import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {exerciseFixture} from './exercises-fixture.js'
import type {ExerciseRelease} from '../shared/exercises.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const print=(releaseId:string)=>({action:'print',releaseId,confirmed:true})
const question=()=>({action:'feedback',kind:'question',text:'Frage zu A',operation:randomUUID(),confirmed:true})

test('Plan A und B · echte Serie, parallele Freigabe, verspätete Frage, Teamaufgabe und Rücknahme',pg,async t=>{
  const {call,portal,pool,release,plan,a,path,exercises,voice,preview,confirm,staff,control}=await exerciseFixture(t)
  const reception=await (await staff('reception')).signIn()
  const therapist=await (await staff('practitioner')).signIn()
  await reception(exercises,undefined,403)
  await reception(exercises,release(a.id),403)
  await call(exercises,{...release(a.id),confirmed:false},400)
  await call(path+'/series/'+control.id+'/exercises',release(a.id),409)
  const first=await therapist(exercises,release(a.id))
  const access={action:'read',code:first.code}
  assert.equal(first.code.length,32)
  assert.equal((await portal(access)).exercises,a.values.exercises)
  await portal({...access,code:'x'.repeat(32)},410)
  await portal({...access,patientId:randomUUID()},400)
  const candidate=await plan('Plan B · neue Karte')
  const read=await call(voice,preview('Plan anzeigen'))
  assert.match(read.content,/Plan A/)
  assert.equal((await call(exercises,print(first.id))).version,1)
  await call(exercises,release(candidate.id),409)
  const compete=()=>call(exercises,release(candidate.id,first.id))
  const pair=await Promise.allSettled([compete(),compete()])
  assert.equal(pair.filter(r=>r.status==='fulfilled').length,1)
  assert.match(String(pair.find(r=>r.status==='rejected')?.reason),/409/)
  const second=pair.find(r=>r.status==='fulfilled')!.value
  await call(voice,confirm(read.ticket),409)
  await call(exercises,print(first.id),409)
  const replaced=await portal(access)
  assert.equal(replaced.status,'replaced')
  assert.doesNotMatch(JSON.stringify(replaced),/Plan A|Plan B|Maja|Notiz|Testfall|patient|planId|issuer|frequency|digest/)
  const q={code:first.code,...question()}
  const [saved,again]=await Promise.all([portal(q),portal(q)])
  assert.deepEqual(saved,again)
  await portal({...q,text:'Verändert'},409)
  const manual=await call(exercises,{...question(),text:'Telefonisch',releaseId:first.id})
  assert.equal((await therapist('/desk')).tasks.filter((i:{id:string})=>i.id===saved.id || i.id===manual.id).length,2)
  const answer={action:'answer',releaseId:first.id,questionId:saved.id,text:'Antwort zu A',confirmed:true}
  await call(exercises,{...answer,releaseId:second.id},409)
  await call(exercises,answer)
  await call(exercises,answer,409)
  const after=await portal(access)
  assert.equal(after.feedback.length,1)
  assert.equal(after.feedback[0].answer,answer.text)
  assert.doesNotMatch(JSON.stringify(after),/Telefonisch|Plan B|answeredBy|operation/)
  assert.equal((await therapist('/desk')).tasks.find((i:{id:string})=>i.id===saved.id).done,true)
  const list:ExerciseRelease[]=(await call(exercises)).releases
  assert.deepEqual(list.map(i=>[i.status,i.feedback.length]),[['current',0],['replaced',2]])
  assert.doesNotMatch(JSON.stringify(list),/digest|operation|Notiz/)
  assert.equal((await portal({...access,code:second.code})).feedback.length,0)
  assert.equal((await call(exercises,print(second.id))).exercises,candidate.values.exercises)
  assert.equal((await call(path+'/series')).entries.filter((e:{formId:string})=>e.formId==='session').length,1)
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action='exercises.portal.feedback'")).rows[0].n,1)
  await call(exercises,{action:'withdraw',releaseId:first.id,confirmed:true})
  await portal(access,410)
  await portal(q,410)
  await call('/modules/physiotherapy/deactivate',{})
  await portal({...access,code:second.code},410)
  await call(exercises,print(second.id),409)
})

test('Einmalige Vorschau · Aktenwechsel, Auswahl, Nachtrag, Aufgabe, Vertretung und Entzug',pg,async t=>{
  const {call,patient,voice,preview,confirm,person,other,sessionId,staff,pool,exercises,a,release}=await exerciseFixture(t)
  const {id,signIn}=await staff('practitioner',true)
  const grants='/coverage/'+id+'/grants'
  const grant=await call(grants,{patientId:person.id,startsAt:new Date(Date.now()-10000),endsAt:new Date(Date.now()+300000)},201)
  const substitute=await signIn()
  await substitute(voice.replace(person.id,other.id),preview('Aufgabe Verboten'),404)
  await substitute(exercises,release(a.id),403)
  await substitute(voice,preview('Löschen'),400)
  await substitute(voice,{...preview('Nachtrag Text'),sessionId:randomUUID()},400)
  const old=await call(voice,preview('Nachtrag Verlassen'))
  await call('/patients/'+other.id)
  await call(voice,confirm(old.ticket),409)
  const discarded=await substitute(voice,preview('Nachtrag Abbrechen'))
  await substitute(voice,{action:'cancel',ticket:discarded.ticket})
  await substitute(voice,confirm(discarded.ticket),409)
  const text='Nur ein Nachtrag'
  const item=await substitute(voice,preview('Nachtrag '+text))
  assert.match(item.person,/Maja Testfall/)
  assert.match(item.target,new RegExp(sessionId.slice(0,8)))
  assert.equal(item.content,text)
  await call(voice,confirm(item.ticket),409)
  await substitute(voice,{...confirm(item.ticket),content:'Manipuliert'},400)
  await substitute(voice,{...confirm(item.ticket),confirmed:false},400)
  const changes=patient+'/amendments?moduleId=physiotherapy'
  assert.equal((await call(changes)).length,0)
  const result=await substitute(voice,confirm(item.ticket))
  await substitute(voice,confirm(item.ticket),409)
  const amended=await call(changes)
  assert.equal(amended.length,1)
  assert.equal(amended[0].id,result.id)
  assert.equal(amended[0].authorId,id)
  assert.equal(amended[0].content,text)
  const cmd=await call(voice,preview('Aufgabe Vertraulicher Rückruf'))
  const task=await call(voice,confirm(cmd.ticket))
  assert.equal((await call(voice)).tasks[0].text,'Vertraulicher Rückruf')
  assert.equal((await substitute(voice)).tasks.length,0)
  assert.ok((await call('/desk')).tasks.some((t:{id:string})=>t.id===task.id))
  assert.doesNotMatch(JSON.stringify((await pool.query('SELECT * FROM workflow_tasks')).rows),/Vertraulicher/)
  const stale=await substitute(voice,preview('Nachtrag Abgelaufen'))
  await call(grants+'/'+grant.id,undefined,204,'DELETE')
  await substitute(voice,confirm(stale.ticket),401)
  await (await signIn())(voice,undefined,404)
  assert.equal((await call(changes)).length,1)
})

test('Papierweg, Korrektur, Abschaltung und Zugang ohne Konto',pg,async t=>{
  const {call,portal,release,a,patient,exercises,voice}=await exerciseFixture(t)
  const paper=await call(exercises,release(a.id,null,false))
  assert.equal(paper.code,undefined)
  await call(exercises,print(paper.id))
  await call(exercises,{action:'withdraw',releaseId:paper.id,confirmed:true})
  const next=await call(exercises,release(a.id,paper.id))
  const access={action:'read',code:next.code}
  const original=process.env.OPENHEALTH_DISABLED_FEATURES
  try {
    process.env.OPENHEALTH_DISABLED_FEATURES='exercises,voice'
    await portal(access,404)
    await call(exercises,undefined,404)
    await call(voice,undefined,404)
  } finally {
    if(original===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=original
  }
  await portal(access)
  await call(patient+'/amendments',{moduleId:'physiotherapy',entryId:a.id,kind:'correction',reason:'Fehler',content:'Geprüft'},201)
  await portal(access,410)
  await call(exercises,print(next.id),409)
  await call(exercises,release(a.id,next.id),409)
})
