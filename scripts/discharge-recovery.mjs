// SPDX-License-Identifier: AGPL-3.0-only
// node --import tsx --test scripts/discharge-recovery.mjs
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {act,emptyDesk,evolve,incoming,openCount,overview,pending} from '../shared/discharge.ts'
import {readMessage,receipt} from '../shared/discharge-exchange.ts'
import {openDesk,sealDesk} from '../shared/discharge-storage.ts'
import {dischargeExample} from '../web/discharge-fixture.ts'

const roles=['hospital','practice','careA','careB','pharmacy','lab']
const mapRoles=fn=>Object.fromEntries(roles.map(role=>[role,fn(role)]))

async function restart(t,desks,passwords){
  const dir=await mkdtemp(join(tmpdir(),'oh-discharge-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const file=role=>join(dir,role+'.ohstelle')
  await Promise.all(roles.map(async role=>{
    const raw=await sealDesk(desks[role],passwords[role])
    assert.ok(!raw.includes(desks[role].caseId))
    await writeFile(file(role),raw,{mode:0o600,flag:'wx'})
  }))
  const restored={}
  await Promise.all(roles.map(async role=>{
    const raw=await readFile(file(role),'utf8')
    restored[role]=await openDesk(raw,passwords[role])
    assert.deepEqual(restored[role],desks[role],role+' · vollständiges Journal einschließlich Belegen')
  }))
  return restored
}

// Different run, different identifiers and arrival order. Match every reference
// to its sender and position in that sender's outbox. Compare the public view
// and all six local projections without depending on event UUIDs or transport.
function comparable(desks){
  const ids=new Map([[desks.hospital.caseId,'case']])
  for(const role of roles)desks[role].outbound.forEach((m,i)=>ids.set(m.id,role+'.'+i))
  const local=mapRoles(role=>{
    const {events,inbound,receipts,...desk}=desks[role]
    return {...desk,events:events.length,inbound:inbound.map(m=>ids.get(m.id)).sort(),
      receipts:receipts.map(m=>ids.get(m.id)).sort()}
  })
  return JSON.parse(JSON.stringify({local,patient:overview(desks.hospital)},(_,v)=>ids.get(v)??v))
}

test('Entlassung · sechs getrennte Dateien, Schichtwechsel, verlorener Beleg und verspätete Statusmeldung',async t=>{
  const reference=dischargeExample()
  const caseId=crypto.randomUUID()
  const passwords=mapRoles(()=>crypto.randomUUID())
  let desks=mapRoles(role=>emptyDesk(role,caseId))
  const compare=(stage,count)=>{
    assert.equal(openCount(desks.hospital),count)
    assert.deepEqual(comparable(desks),comparable(reference[stage]),stage)
    for(const role of roles)assert.deepEqual(pending(desks[role]),[])
  }
  // Only JSON packets cross desks. No use of run(), synchronize() or the
  // fixture's commands, journals or case identifier to build this scenario.
  function local(role,command){desks[role]=evolve(desks[role],act(command))}
  function read(packet,via='file'){
    const m=readMessage(JSON.stringify(packet))
    desks[m.to]=evolve(desks[m.to],incoming(m,via,'H9-41'))
  }
  function send(packet){
    read(packet)
    read(receipt(packet))
  }
  function step(role,command){
    local(role,command)
    for(const message of pending(desks[role])){
      send(message)
      for(const followUp of pending(desks[message.to]))send(followUp)
    }
  }
  function evidence(role,action){step(role,{type:'evidence',action})}
  function review(version){
    evidence('practice',{kind:'assignLab',version,record:'H9-41'})
    evidence('practice',{kind:'reviewLab',version})
    evidence('practice',{kind:'informLab',version,channel:'phone'})
  }

  step('hospital',{type:'start'})
  compare('start',3)
  step('practice',{type:'question',topic:'plan',version:1})
  step('hospital',{type:'report',version:2})
  step('hospital',{type:'report',version:1})
  step('hospital',{type:'answer',topic:'plan'})
  step('practice',{type:'accept',topic:'plan'})
  step('practice',{type:'accept',topic:'lab'})
  step('careA',{type:'return',topic:'visit',reason:'Keine Kapazität'})
  compare('returned',3)
  step('hospital',{type:'request',topic:'visit',target:'careB'})
  step('careB',{type:'accept',topic:'visit',at:'2027-01-15T08:00:00.000Z'})
  step('hospital',{type:'confirmVisit'})
  compare('visit',2)
  evidence('practice',{kind:'askPlan',version:2})
  evidence('pharmacy',{kind:'answerPlan',version:2})
  evidence('practice',{kind:'documentPlan',version:2})
  compare('plan',1)
  evidence('practice',{kind:'orderLab'})
  evidence('lab',{kind:'issueLab',version:1})
  send(desks.lab.outbound[0])
  compare('received',1)
  review(1)
  compare('closed',0)

  local('practice',{type:'offerShift'})
  desks=await restart(t,desks,passwords)
  assert.equal(desks.practice.shiftOffered,true)
  assert.equal(desks.practice.team,'day')
  local('practice',{type:'takeShift'})
  local('lab',{type:'evidence',action:{kind:'issueLab',version:2}})
  // The clinic is offline. The correction reaches the practice via the
  // fallback channel but its receipt never reaches the lab.
  read(pending(desks.lab)[0],'fallback')
  desks=await restart(t,desks,passwords)
  assert.equal(desks.practice.team,'late')
  assert.equal(openCount(desks.hospital),0)
  assert.equal(openCount(desks.practice),1)
  assert.equal(desks.practice.points.lab.stage,'received')
  assert.equal(desks.practice.points.lab.version,2)
  assert.equal(pending(desks.lab).length,1)
  const practice=desks.practice
  const retry=pending(desks.lab)[0]
  send(retry)
  assert.equal(desks.practice,practice)
  const lab=desks.lab
  read(receipt(retry))
  assert.equal(desks.lab,lab)
  assert.deepEqual(pending(lab),[])

  const queue=pending(desks.practice)
  assert.equal(queue.length,3)
  const newest=queue.find(m=>m.body.topic==='lab'&&m.body.version===2)
  send(newest)
  assert.equal(openCount(desks.hospital),1)
  for(const earlier of queue)if(earlier!==newest)send(earlier)
  desks=await restart(t,desks,passwords)
  compare('corrected',1)
  review(2)
  desks=await restart(t,desks,passwords)
  compare('complete',0)
})

test('Entlassung · fremdes Kennwort und veränderte Stellendatei abweisen',async()=>{
  const {practice}=dischargeExample().complete
  const pass=crypto.randomUUID()
  const raw=await sealDesk(practice,pass)
  await assert.rejects(openDesk(raw,crypto.randomUUID()))
  const damaged=JSON.parse(raw)
  const bytes=Buffer.from(damaged.data,'base64')
  bytes[0]^=1
  damaged.data=bytes.toString('base64')
  await assert.rejects(openDesk(JSON.stringify(damaged),pass))
  assert.deepEqual(await openDesk(raw,pass),practice)
})
