import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {testServer} from './testing.js'
import {evaluate,type Finding} from '../shared/rehearsal.js'
import {priorities,reviewed,stepIds,type Step,type PracticeCase} from '../shared/workshop.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const finding:Finding={id:randomUUID(),severity:'high',title:'Ablauf im Labor',owner:'L1',plan:'Nochmals ausführen',date:'',retest:'',
  observed:{device:'desktop',step:'first',occurrences:3,expected:'Ein Eintrag nach Wiederholung'}}
test('Die drei häufigsten Beobachtungen werden nach Häufigkeit und Schwere ausgewählt',()=>{
  const results=[2,5,7,5].map((n,i)=>({...finding,id:String(i),severity:i===3?'critical' as const:'medium' as const,
    observed:{...finding.observed!,occurrences:n}}))
  assert.deepEqual(priorities([...results,{...finding,observed:undefined}]).map(f=>f.id),['2','3','1'])
  assert.equal(results[0].id,'0')
})
test('Geänderte, fehlende und widersprüchliche Prüfdaten bleiben offen',()=>{
  const checks=Object.fromEntries(stepIds.map(id=>[id,true])) as Record<Step,boolean>
  const item:PracticeCase={device:'desktop',patientId:'1',controlId:'2',observer:'P1',startedAt:'t',
    review:{hash:'a',minutes:4,actions:3,by:'u',at:'t'},live:{hash:'a',checks,confirmed:6}}
  assert.ok(reviewed(item))
  assert.ok(!reviewed({...item,live:undefined}))
  assert.ok(!reviewed({...item,live:{...item.live!,hash:'b'}}))
  checks.control=false
  assert.ok(!reviewed(item))
})
test('Nur die Leitung erstellt getrennte Übungsfälle. Keine Bestätigung ohne Nachweise und kein Überschreiben der Beobachtung',pg,async t=>{
  const {url,login,pool}=await testServer(t)
  const owner=await login()
  async function send(path:string,body?:object,status=200,session=owner,key=randomUUID()){
    const method=!body?'GET':path.match(/^\/rehearsals\/[a-f0-9-]+$/)?'PATCH':'POST'
    const res=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body)})
    if(res.status!==status) assert.fail(path+' '+res.status+' '+await res.text())
    if(status!==204) return res.json()
  }
  const profile={site:'Labor',lead:'Team',source:'Fiktiv',risks:'Test',devices:'Desktop und Tablet'}
  const start=()=>send('/rehearsals',{profile,synthetic:true},201)
  const value={device:'desktop',observer:'p1',synthetic:true}
  const create={revision:1,kind:'prepare',value}
  const empty=await start()
  await send('/rehearsals/'+empty.id,create,409)
  const mod='/modules/physiotherapy'
  await send(mod+'/install',{})
  await send(mod+'/activate',{})
  const run=await start()
  const path='/rehearsals/'+run.id
  const keycloakId=randomUUID()
  await send('/users',{name:'Empfang',email:'front@example.invalid',keycloakId,role:'reception'},201)
  await send(path,create,403,await login(keycloakId))
  await send(path,{...create,value:{...value,synthetic:false}},400)
  await send(path,{...create,value:{...value,patientId:randomUUID()}},400)
  const key=randomUUID()
  const prepared=await send(path,create,200,owner,key)
  assert.deepEqual(await send(path,create,200,owner,key),prepared)
  const item=prepared.cases[0]
  assert.equal(item.observer,'P1')
  assert.equal(item.live.checks.control,true)
  assert.equal(item.live.confirmed,0)
  await send(path,{...create,revision:2,value:{...value,observer:'X2'}},409)
  await send(path,{...create,revision:2,value:{...value,observer:'P1',device:'tablet'}},409)
  await send(path,{kind:'review',revision:2,value:{device:'desktop',hash:item.live.hash,actions:40,minutes:12,independent:true,confirmed:true}},409)
  await send(path,{kind:'finding',revision:2,value:{...finding,observed:{...finding.observed,device:'tablet'}}},409)
  const both=await send(path,{...create,revision:2,value:{...value,device:'tablet',observer:'p2'}})
  assert.equal(both.cases.length,2)
  assert.notEqual(both.cases[1].patientId,item.patientId)
  assert.equal((await pool.query('SELECT id FROM patients')).rowCount,2)
  const seen=await send(path,{revision:3,kind:'finding',value:finding})
  assert.equal(seen.cases.length,2)
  await send(path,{revision:4,kind:'finding',value:{...finding,observed:undefined}},409)
  await send(path,{revision:4,kind:'finding',value:{...finding,observed:{...finding.observed,occurrences:6}}},409)
  await send(path,{revision:4,kind:'finding',value:{...finding,date:'2026-03-01',retest:'P2 hat erneut geprüft'}})
  const report=await send(path+'/report',{revision:5})
  assert.equal(report.run.history[0].previous.value.observed.occurrences,3)
  assert.equal(evaluate(report.run,report.current).blockers.filter(b=>b.includes('Praxisablauf')).length,2)
  const stored=(await pool.query('SELECT protected_data FROM rehearsal_runs WHERE id=$1',[run.id])).rows[0].protected_data
  assert.ok(!stored.includes(item.patientId))
  await send(mod+'/deactivate',{})
  const closed=(await send('/rehearsals?id='+run.id)).run
  assert.equal(closed.cases[0].live,undefined)
  await send(path,{revision:5,kind:'profile',value:profile},409)
})
