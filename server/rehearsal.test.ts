import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {checkpoints,evaluate,type RecordData} from '../shared/rehearsal.js'
import {testServer} from './testing.js'
import {verifyAudit} from './audit-chain.js'
import {snapshotTransaction} from './helpers.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const profile={site:'Probelabor West',lead:'Leitung',source:'Fiktiv',devices:'Testkonfiguration',risks:'Nur Labortest'}
const day='2026-02-01'
const sheet={id:randomUUID(),number:'A-1',area:'Aufnahme',result:'entered' as const,owner:'Team 1',reviewer:'Team 2',note:'Buch 1'}
const issue={id:randomUUID(),title:'Nachtest fehlt',severity:'critical' as const,owner:'Leitung',plan:'Prüfen',retest:'',date:''}

test('Zehn Tage, fünf Aufgaben je Rolle und keine automatische Freigabe',()=>{
  assert.equal(new Set(checkpoints.map(c=>c.id)).size,checkpoints.length)
  assert.equal(new Set(checkpoints.map(c=>c.day)).size,10)
  const tasks=checkpoints.filter(c=>c.day===6)
  assert.equal(tasks.length,25)
  for(const role of new Set(tasks.map(c=>c.role))) assert.equal(tasks.filter(c=>c.role===role).length,5)
  const build={version:'0.6',schema:11,modules:['core@1'],demo:false}
  const run:RecordData={profile,build,findings:[],results:checkpoints.map(({id})=>({id,owner:'Test',date:day,result:'passed',note:'Beleg'})),paper:[sheet]}
  assert.equal(evaluate(run,build).blockers.length,0)
  assert.equal(evaluate(run,build).decision,'Separate Pilotentscheidung erforderlich')
  for(const current of [{...build,modules:[]},{...build,demo:true},{...build,schema:12}])
    assert.equal(evaluate(run,current).decision,'Testbetrieb fortsetzen')
  run.findings.push(issue)
  run.paper[0]={...sheet,result:'pending'}
  run.results[1].result='failed'
  run.results.pop()
  assert.equal(evaluate(run,build).blockers.length,4)
})

test('Leitung, spätere Sperrpunkte, Revisionen, Abgleich und verschlüsseltes Protokoll',pg,async t=>{
  const {url,login,pool}=await testServer(t)
  const owner=await login()
  async function send(path:string,body?:object,method=body?'POST':'GET',expected=200,session=owner,key=randomUUID()){
    const response=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body)})
    if (response.status!==expected) assert.fail(path+' '+response.status+' '+await response.text())
    return response.json()
  }
  const sub=randomUUID()
  await send('/users',{name:'Empfang',email:'team@example.invalid',keycloakId:sub,role:'reception'},'POST',201)
  const front=await login(sub)
  const base='/rehearsals'
  await send(base,undefined,'GET',403,front)
  assert.equal((await send(base)).run,null)
  await send(base,{profile,synthetic:false},'POST',400)
  const body={profile,synthetic:true}
  const key=randomUUID()
  const run=await send(base,body,'POST',201,owner,key)
  assert.deepEqual(run,await send(base,body,'POST',201,owner,key))
  const path=base+'/'+run.id
  const change={kind:'result',revision:1,value:{id:'setup',owner:'Leitung',date:day,result:'passed',note:'Beleg im Testordner'}}
  await send(path,change,'PATCH',403,front)
  await send(path,{...change,value:{...change.value,id:'unbekannt'}},'PATCH',400)
  await send(path,{...change,value:{...change.value,date:'2999-01-01'}},'PATCH',400)
  const answers=await Promise.all([0,1].map(()=>fetch(url+path,{method:'PATCH',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(change)})))
  assert.deepEqual(answers.map(r=>r.status).sort(),[200,409])
  await send(path,{kind:'paper',value:{...sheet,reviewer:'TEAM 1'},revision:2},'PATCH',400)
  await send(path,{kind:'paper',value:sheet,revision:2},'PATCH')
  await send(path,{kind:'paper',value:{...sheet,id:randomUUID()},revision:3},'PATCH',409)
  await send(path,{kind:'finding',value:issue,revision:3},'PATCH')
  await send(path,{kind:'finding',value:{...issue,severity:'low'},revision:4},'PATCH',409)
  await send(path,{kind:'finding',value:{...issue,date:day},revision:4},'PATCH',400)
  await send(path+'/report',{revision:4},'POST',403,front)
  await send(path+'/report',{revision:3},'POST',409)
  const report=await send(path+'/report',{revision:4})
  assert.equal(report.testOnly,true)
  assert.equal(report.open,1)
  assert.equal(report.passed,1)
  await send(path,{kind:'finding',value:{...issue,date:day,retest:'Ergebnis nachgewiesen'},revision:4},'PATCH')
  const after=await send(path+'/report',{revision:5})
  assert.equal(after.open,0)
  assert.equal(after.decision,'Testbetrieb fortsetzen')
  assert.deepEqual(after.run,(await send(base+'?id='+run.id)).run)
  assert.deepEqual(after.run.history[0].previous,{kind:'finding',value:issue})
  for (const key of ['site','devices','source'])
    await send(path,{kind:'profile',revision:5,value:{...profile,[key]:'Anderer Prüfstand'}},'PATCH',409)
  const failed={...change.value,result:'failed',note:'Zeit überschritten'}
  await send(path,{...change,revision:5,value:failed},'PATCH')
  await send(path,{...change,revision:6},'PATCH')
  await send(path,{kind:'profile',revision:7,value:{...profile,risks:'Gesondert geprüft'}},'PATCH')
  const updated=await send(path+'/report',{revision:8})
  assert.deepEqual(updated.run.history[2].previous,{kind:'result',value:failed})
  assert.equal(updated.run.history[2].revision,6)
  assert.equal(updated.run.history[3].previous.value.risks,profile.risks)
  assert.equal(updated.passed,1)
  const stored=await pool.query('SELECT protected_data FROM rehearsal_runs')
  assert.equal(stored.rowCount,1)
  assert.equal(stored.rows[0].protected_data.includes(Buffer.from(profile.site)),false)
  assert.ok((await snapshotTransaction(pool,verifyAudit)).ok)
})

test('Stoßzeit mit ähnlichen Namen, zwei Empfangsplätzen, Raumwechsel und erneutem Speichern',pg,async t=>{
  const {login,url}=await testServer(t)
  const owner=await login()
  const post=async(path:string,body:object,session=owner,method='POST')=>
    fetch(url+path,{method,body:JSON.stringify(body),headers:{...session,'Content-Type':'application/json'}})
  const [a,b]=await Promise.all([0,1].map(async i=>{
    const sub=randomUUID()
    const user=await post('/users',{name:'Platz '+i,email:'platz'+i+'@example.invalid',keycloakId:sub,role:'reception'})
    assert.equal(user.status,201)
    return login(sub)
  }))
  const {user}=await (await fetch(url+'/me',{headers:owner})).json()
  const people=[]
  for(const [firstName,birthDate] of [['Lina','1997-01-08'],['Lena','1996-01-08']]){
    const created=await post('/patients',{firstName,lastName:'Sommer',birthDate},a)
    assert.equal(created.status,201)
    people.push(await created.json())
  }
  const slot={userId:user.id,patientId:people[0].id,type:'Behandlung',date:'2026-10-12',start:'08:00',end:'08:30',room:'Raum 1'}
  const existing=await (await post('/appointments',slot,a)).json()
  assert.ok(existing.id)
  const path='/appointments/'+existing.id
  const changed=await Promise.all([post(path,{revision:1,room:'Raum 2'},a,'PATCH'),post(path,{revision:1,notes:'Rückruf'},b,'PATCH')])
  assert.deepEqual(changed.map(r=>r.status).sort(),[200,409])
  const latest=(await changed.find(r=>r.status===409)!.json()).current
  assert.equal(latest.patientId,people[0].id)
  const confirmed=await post(path,{revision:latest.revision,room:'Raum 2',notes:'Rückruf'},b,'PATCH')
  assert.equal(confirmed.status,200)
  assert.equal((await post('/appointments',{...slot,patientId:people[1].id},a)).status,409)
  const rows=await (await fetch(url+'/appointments?from='+slot.date+'&to='+slot.date,{headers:b})).json()
  assert.equal(rows.length,1)
  assert.equal(rows[0].room,'Raum 2')
  assert.equal(rows[0].patientId,people[0].id)
  assert.equal(rows[0].notes,'Rückruf')
})
