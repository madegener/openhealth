// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,randomUUID,sign} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {issueTicket,readAnswer,sealLetter,type Letter} from '../shared/home-network.js'
import {answer,networkPractice,note,question} from './home-network-fixture.js'
import {networkCommand,networkUpload} from './home-network.js'
import {readJson,sealJson} from './data-protection.js'
import type {Invitation} from './home-network-store.js'
import {exportData} from './exit.js'
import {audit,transaction} from './helpers.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const ask=():Letter=>({id:randomUUID(),question})
const change=(id:string,revision:number)=>({action:'answer',id,revision,answer,confirmed:true})
const document=(id:string,revision:number)=>({action:'note',id,revision,content:note,reviewed:true})
test('Network · die beiden Eingabeschemata entsprechen OpenAPI',()=>{
  const {components:{schemas}}=JSON.parse(readFileSync('server/openapi-network.json','utf8'))
  assert.deepEqual(schemas.Command,z.toJSONSchema(networkCommand))
  assert.deepEqual(schemas.Upload,z.toJSONSchema(networkUpload))
})

test('Network · zwei Praxen, Wiederholung nach Abbruch, eine Frage und eine bewusst verfasste Gesprächsnotiz',pg,async t=>{
  const [old,p]=await Promise.all([networkPractice(t,'Physio Alt'),networkPractice(t,'Physio Neu')])
  const {network,call,send,pool,patient,other}=p
  const provider=await (await p.staff('practitioner')).signIn()
  const reception=await (await p.staff('reception')).signIn()
  await reception(network,undefined,403)
  await reception(network,p.create,403)
  await call(network,{...p.create,confirmed:false},400)
  await call(network,{...p.create,id:old.slot.id},409)
  await call('/patients/'+other.id+'/network',p.create,409)
  await call(network,{...p.create,practice:old.name},409)
  const {ticket,code}=await p.invite()
  const id=ticket.id
  assert.deepEqual(Object.keys(ticket).sort(),['day','expires','format','id','practice','proof','synthetic','time'])
  assert.equal(ticket.practice,'Physio Neu')
  assert.equal(ticket.day,p.slot.date)
  assert.equal(ticket.time,'11:00')
  assert.equal((await p.list()).slots.length,0)
  await call(network,p.create,409)
  const letter=ask()
  const file=await sealLetter(ticket,code,letter)
  await old.send({file},410)
  await send({file,code},400)
  await send({file,question},400)
  await send({file},403,p.owner)
  await send({file},403,{Authorization:'unzulässig'})
  await send({file},403,{Origin:'https://example.invalid'})
  await send({file:{...file,data:'A'.repeat(280000)}},413)
  await send({file:{...file,iv:'AAAAAAAAAAAAAAAA'}},410)
  const receipts=await Promise.all(Array.from({length:5},()=>send({file})))
  for(const receipt of receipts) assert.deepEqual(receipt,receipts[0])
  assert.deepEqual(Object.keys(receipts[0]),['file'])
  const received=await readAnswer(ticket,code,receipts[0].file)
  assert.deepEqual(received,{letterId:letter.id,receivedAt:received.receivedAt})
  await send({file:receipts[0].file},400)
  await send({file:await sealLetter(ticket,code,letter)},410)
  await send({file:await sealLetter(ticket,code,ask())},410)
  assert.deepEqual((await old.list()).threads,[])
  const view=await p.list()
  assert.equal(view.threads.length,1)
  assert.deepEqual(view.threads[0].incoming,{question,receivedAt:received.receivedAt,via:'portal',recorded:false})
  const {rows:[row]}=await pool.query('SELECT encrypted FROM extension_records WHERE id=$1',[id])
  assert.ok(!row.encrypted.includes(code) && !row.encrypted.includes(question))
  const stored=readJson<Invitation>('extension/'+id,row.encrypted)
  assert.deepEqual(stored.incoming!.letter,letter)
  assert.equal(stored.appointmentId,p.slot.id)
  await call(network,document(id,2),409)
  await call(network,{...change(id,2),confirmed:false},400)
  await call(network,{...change(id,2),answer:{...answer,private:'Entwurf'}},400)
  await call(network,change(id,1),409)
  await call('/appointments/'+p.slot.id,{revision:1,status:'completed'},200,'PATCH')
  await provider(network,change(id,2))
  await provider(network,change(id,3),409)
  const reply=await send({file})
  const body=await readAnswer(ticket,code,reply.file)
  assert.deepEqual(body,{...received,answer:{...answer,at:body.answer?.at}})
  assert.deepEqual(reply,await provider(network,{action:'download',id,revision:3}))
  await provider(network,{...document(id,3),reviewed:false},400)
  await provider(network,{...document(id,3),content:'  '},400)
  assert.deepEqual(await call(patient+'/entries'),[])
  const review=await call(patient+'/archive/review',{})
  assert.equal(review.items.filter((r:{label:string})=>r.label.startsWith('Terminfrage')).length,2)
  await provider(network,document(id,3))
  await provider(network,document(id,3),409)
  await provider(network,document(id,4),409)
  const chart=await call(patient+'/entries')
  assert.equal(chart.length,1)
  assert.equal(chart[0].content,note)
  assert.doesNotMatch(JSON.stringify(chart),/Arbeitszeiten|Arbeitstag|Pausen/)
  const {rows:events}=await pool.query("SELECT action,entity_id FROM audit_log WHERE action LIKE 'network.%'")
  for(const action of ['received','answered','recorded']) assert.equal(events.filter(r=>r.action==='network.'+action).length,1)
  for(const secret of [code,p.person.id,p.slot.id,question,answer.text,note]) {
    assert.ok(!JSON.stringify(reply).includes(secret))
    if(secret!==p.person.id) assert.ok(!JSON.stringify(events).includes(secret))
  }
  for(const hidden of [code,file.data,reply.file.data,ticket.proof,ticket.id,letter.id])
    assert.ok(!JSON.stringify(review).includes(hidden))
  const records:unknown[]=[]
  await exportData(pool,p.user.id,async msg=>{if(msg.row?.data?.kind==='network') records.push(msg.row.data)})
  assert.equal(records.length,1)
  assert.ok(!JSON.stringify(records).includes(code))
  assert.ok(JSON.stringify(records).includes(question))
  await call(network,{action:'withdraw',id,revision:4,confirmed:true})
  await send({file},410)
  await call(network,{action:'download',id,revision:5},409)
  assert.ok((await p.list()).threads[0].incoming?.recorded)
  assert.deepEqual(await call(patient+'/entries'),chart)
})

test('Network · ausgewählte Anlage, Dateieingang, Abgleich der Person und Trennung von Freigabecodes',pg,async t=>{
  const p=await networkPractice(t,'Praxis West')
  const {network,call,send}=p
  const {ticket,code}=await p.invite()
  const {id}=ticket
  const release=await call(p.exercises,p.release(p.a.id))
  const proxy=await fetch(p.url+'/patient-app/proxy',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'share',code:release.code,minutes:15,confirmed:true})})
  assert.equal(proxy.status,200)
  assert.equal((await p.list()).threads.length,1)
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
  function attachment(name:string) {
    const raw=Buffer.from(JSON.stringify({format:'openhealth-copy-v1',synthetic:true,id:randomUUID(),series:randomUUID(),
      version:1,kind:'plan',subject:{name,birthDate:'1996-06-05'},source:'Andere Praxis',author:'Testperson',
      title:'Ein Plan',createdAt:new Date().toISOString(),eventDate:null,body:'Übungskarte'}))
    return {key:publicKey.export({format:'der',type:'spki'}).toString('base64'),
      data:raw.toString('base64'),signature:sign('sha256',raw,privateKey).toString('base64')}
  }
  const wrong=await sealLetter(ticket,code,{...ask(),attachment:attachment('Andere Person')})
  await send({file:wrong},410)
  const letter={...ask(),attachment:attachment('Maja Testfall')}
  const file=await sealLetter(ticket,code,letter)
  const input={action:'import',id,file,confirmed:true}
  await call(network,{...input,id:randomUUID()},410)
  await call('/patients/'+p.other.id+'/network',input,410)
  await call(network,{...input,confirmed:false},400)
  const result=await call(network,input)
  assert.deepEqual(result,await call(network,input))
  assert.deepEqual(result,await send({file}))
  const {incoming}=(await p.list()).threads[0]
  assert.equal(incoming?.attachment?.item.body,'Übungskarte')
  assert.equal(incoming?.via,'manual')
  assert.deepEqual(await call(p.patient+'/entries'),[])
  await call(network,{action:'withdraw',id,revision:2,confirmed:true})
  await send({file},410)
  await call(network,change(id,3),409)
  await call(network,input,410)
})

test('Network · Verschiebung, Absage, Wiederherstellung, Entzug, Funktionsschalter und Pilotstatus sperren den Zugang',pg,async t=>{
  const p=await networkPractice(t,'Physio Süd')
  const {network,call,send,pool}=p
  const issue=async()=>{
    const {ticket,code}=await p.invite()
    return {file:await sealLetter(ticket,code,ask())}
  }
  const first=await issue()
  await transaction(pool,db=>audit(db,p.user.id,'recovery.reviewed',randomUUID()))
  await send(first,410)
  assert.equal((await p.list()).threads[0].status,'recovered')
  const expired=await p.invite()
  const expiredId=expired.ticket.id
  const {rows:[row]}=await pool.query('SELECT encrypted FROM extension_records WHERE id=$1',[expiredId])
  const past=readJson<Invitation>('extension/'+expiredId,row.encrypted)
  past.ticket=await issueTicket({id:expiredId,practice:p.name,day:p.slot.date,time:p.slot.start,
    expires:'2001-01-01T00:00:00.000Z'},expired.code)
  await pool.query('UPDATE extension_records SET encrypted=$2 WHERE id=$1',[expiredId,sealJson('extension/'+expiredId,past)])
  await send({file:await sealLetter(past.ticket,expired.code,ask())},410)
  assert.equal((await p.list()).threads.find(r=>r.id===expiredId)?.status,'expired')
  const actor=await p.staff('practitioner')
  const signIn=await actor.signIn()
  const {ticket,code}=await signIn(network,p.create)
  await pool.query('UPDATE users SET active=false WHERE id=$1',[actor.id])
  await send({file:await sealLetter(ticket,code,ask())},410)
  const pending=await issue()
  const path='/appointments/'+p.slot.id
  await call(path,{revision:1,start:'11:30',end:'12:00'},200,'PATCH')
  await call(path,{revision:2,start:'11:00',end:'11:30'},200,'PATCH')
  await send(pending,410)
  await call(network,p.create,409)
  const invite=await call(network,{...p.create,revision:3})
  const current={file:await sealLetter(invite.ticket,invite.code,ask())}
  const previous=process.env.OPENHEALTH_DISABLED_FEATURES
  try {
    process.env.OPENHEALTH_DISABLED_FEATURES='patientApp'
    await send(current,404)
    await call(network,undefined,404)
  } finally {
    if(previous===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=previous
  }
  await call(path+'/cancel',{revision:3,reason:'Probe'})
  await send(current,410)
  assert.deepEqual((await p.list()).slots,[])
  const run=randomUUID()
  await pool.query("INSERT INTO pilot_runs(id,owner_id,phase,protected_data) VALUES ($1,$2,'paused',$3)",
    [run,p.user.id,sealJson('pilot/'+run,{plan:{team:[p.user.id]}})])
  await call(network,undefined,423)
  await call(network,p.create,423)
  await send(current,423)
})
