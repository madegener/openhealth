import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test,type TestContext} from 'node:test'
import type {WorkflowVersion} from '../shared/practice.js'
import {readCatalog} from './modules/catalog.js'
import {testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const sample={firstName:'Elli',lastName:'Muster',birthDate:'2001-02-03'}
const base={name:'Aufnahme',title:'Unterlagen prüfen',event:'patient.created',active:true,delay:1,notify:true}
async function fixture(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const admin=await login()
  async function send(path:string,body?:object,status=200,method=body?'POST':'GET',headers=admin,key?:string) {
    const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json',
      ...(key && {'Idempotency-Key':key})},body:JSON.stringify(body)})
    if(response.status!==status) assert.fail(method+' '+path+' '+response.status+' '+await response.text())
    if(status!==204) return response.json()
  }
  const {user}=await send('/me')
  const keycloakId=randomUUID()
  const staff=await send('/users',{name:'Empfang',email:'desk@example.invalid',keycloakId,role:'reception'},201)
  const headers=await login(keycloakId)
  const rule={...base,onlyActor:user.id,assignee:staff.id}
  return {send,pool,user,staff,headers,rule,admin,relogin:()=>login(keycloakId)}
}

test('Workflow · Probe ohne Folgen, Bedingung, lokale Hinweise, Frist und Wiederholung ohne Schleife',pg,async t=>{
  const {send,pool,user,staff,headers,rule,admin}=await fixture(t)
  const preview='/workflows/preview'
  await send(preview,{rule,actorId:staff.id},403,'POST',headers)
  await send(preview,{rule:{...rule,event:'task.completed'},actorId:user.id},400)
  const miss=await send(preview,{rule,actorId:staff.id})
  assert.equal(miss.matches,false)
  assert.equal(miss.notify,false)
  const hit=await send(preview,{rule,actorId:user.id})
  assert.equal(hit.matches,true)
  assert.equal(hit.ownerId,staff.id)
  assert.equal(hit.notify,true)
  assert.equal(hit.issue,null)
  assert.deepEqual(await send('/workflows'),[])
  assert.equal((await pool.query('SELECT id FROM workflow_versions')).rowCount,0)
  assert.equal((await pool.query('SELECT id FROM workflow_tasks')).rowCount,0)
  await send('/workflows/new',rule,201,'PUT')
  await send('/patients',{...sample,firstName:'Eva'},201,'POST',headers)
  assert.equal((await pool.query('SELECT id FROM workflow_tasks')).rowCount,0)
  const key=randomUUID()
  for(let i=0;i<2;i++) await send('/patients',sample,201,'POST',admin,key)
  const tasks=await send('/tasks',undefined,200,'GET',headers)
  assert.equal(tasks.length,1)
  assert.equal(tasks[0].due,hit.due)
  assert.equal(tasks[0].notify,true)
  await send('/tasks/'+tasks[0].id,{done:true},204,'PATCH',headers)
  assert.equal((await pool.query('SELECT id FROM workflow_tasks')).rowCount,1)
})

test('Workflow · Versionskonflikt, ursprüngliche Fassung und Historie ohne Freitext nach Löschung',pg,async t=>{
  const {send,pool,headers,rule}=await fixture(t)
  const current=await send('/workflows/new',rule,201,'PUT')
  const path='/workflows/'+current.id
  await send('/patients',sample,201)
  assert.equal(current.revision,1)
  const patch={...rule,revision:1,notify:false,delay:4,active:false}
  const updated=await send(path,patch,200,'PUT')
  assert.equal(updated.revision,2)
  await send(path,patch,409,'PUT')
  await send(path+'?revision=1',undefined,409,'DELETE')
  await send(path+'?revision=2',undefined,204,'DELETE')
  await send(path+'/history',undefined,403,'GET',headers)
  const history:WorkflowVersion[]=await send(path+'/history')
  assert.deepEqual(history.map(v=>[v.revision,v.action,v.delay,v.notify]),
    [[3,'deleted',4,false],[2,'updated',4,false],[1,'created',1,true]])
  assert.doesNotMatch(JSON.stringify(history),/Aufnahme|Unterlagen|patientId|Elli|Muster/)
  const {rows}=await pool.query(`SELECT t.rule_id,v.original_rule,v.revision FROM workflow_tasks t
    JOIN workflow_versions v ON t.version_id=v.id`)
  assert.deepEqual(rows,[{rule_id:null,original_rule:current.id,revision:1}])
})

test('Workflow · deaktivierter Empfänger bleibt als Klärungsfall sichtbar bis zur sicheren Übergabe',pg,async t=>{
  const {send,staff,headers,rule,user}=await fixture(t)
  const issues='/workflows/issues'
  await send(issues,undefined,403,'GET',headers)
  await send('/workflows/new',rule,201,'PUT')
  await send('/users/'+staff.id,{active:false},200,'PATCH')
  const result=await send('/workflows/preview',{rule,actorId:user.id})
  assert.equal(result.issue,'inactive')
  assert.equal(result.notify,false)
  await send('/patients',sample,201)
  const [issue]=await send(issues)
  assert.equal(issue.ownerId,staff.id)
  assert.equal(issue.issue,'inactive')
  assert.doesNotMatch(JSON.stringify(issue),/patientId|title|Elli|Muster/)
  await send('/desk/handover',{ownerId:issue.ownerId,targetId:user.id,tasks:[{id:issue.id,revision:issue.revision}]})
  assert.deepEqual(await send(issues),[])
  const [task]=await send('/tasks')
  assert.equal(task.id,issue.id)
})

test('Workflow · Entzug des Auslöserrechts und Wechsel der Aktenfreigabe werden erneut geprüft',pg,async t=>{
  const {send,staff,rule,user}=await fixture(t)
  const issues='/workflows/issues'
  await send('/workflows/new',rule,201,'PUT')
  await send('/patients',sample,201)
  assert.deepEqual(await send(issues),[])
  await send('/users/'+staff.id,{roles:['technical']},200,'PATCH')
  assert.equal((await send(issues))[0].issue,'permission')
  assert.equal((await send('/workflows/preview',{rule,actorId:user.id})).issue,'permission')
  await send('/users/'+staff.id,{roles:['reception']},200,'PATCH')
  await send('/coverage/'+staff.id,{coverageOnly:true},204,'PUT')
  assert.equal((await send(issues))[0].issue,'scope')
  assert.equal((await send('/workflows/preview',{rule,actorId:user.id})).issue,'scope')
})

test('Workflow · vertrauliche Aufgabe vor und nach Modulwechsel nur mit Formularrecht, Klärung durch Leitung',pg,async t=>{
  const {send,pool,user,staff,rule,relogin}=await fixture(t)
  const previous=JSON.parse(readFileSync('modules/psychotherapy/1.0.0.json','utf8'))
  await pool.query('INSERT INTO module_installations (id,manifest,active) VALUES ($1,$2,true)',[previous.id,previous])
  await send('/users/'+staff.id,{roles:['practitioner']},200,'PATCH')
  const headers=await relogin()
  await send('/workflows/new',{...rule,event:'module.entry.created'},201,'PUT')
  const {id}=await send('/patients',sample,201)
  const module='/modules/psychotherapy'
  const date='2025-01-03'
  await send(module+'/patients/'+id+'/entries',{formId:'applications',values:{name:'Beispiel',date,stage:'Bewilligt'}},201)
  const [issue]=await send('/workflows/issues')
  assert.equal(issue.issue,'permission')
  assert.doesNotMatch(JSON.stringify(issue),/patientId|title|psychotherapy|Beispiel/)
  const selected={ownerId:staff.id,targetId:user.id,tasks:[{id:issue.id,revision:issue.revision}]}
  const hidden=async()=>{
    assert.deepEqual(await send('/tasks',undefined,200,'GET',headers),[])
    assert.deepEqual((await send('/desk',undefined,200,'GET',headers)).tasks,[])
    await send('/tasks/'+issue.id,{done:true},404,'PATCH',headers)
    await send('/desk/handover',selected,409,'POST',headers)
  }
  await hidden()
  await send(module+'/upgrade',{from:'1.0.0',version:'1.2.0',confirmed:true},204)
  await hidden()
  await send('/desk/handover',selected)
  assert.deepEqual(await send('/workflows/issues'),[])
  const [owned]=(await send('/desk')).tasks
  assert.equal(owned.id,issue.id)
  await send('/desk/handover',{ownerId:user.id,targetId:staff.id,tasks:[{id:owned.id,revision:owned.revision}]},409)
  await send('/tasks/'+owned.id,{done:true},204,'PATCH')
})

test('Workflow · importiertes Kontingentmodul prüft pro Formular auch nach Rechteentzug, Standardmodule bleiben nutzbar',pg,async t=>{
  const {send,staff,rule,relogin}=await fixture(t)
  const module='kontingent-beispiel'
  await send('/modules/import',{...readCatalog().get('psychotherapy'),id:module},201)
  await send('/modules/'+module+'/activate',{})
  await send('/modules/gespraech/install',{})
  await send('/modules/gespraech/activate',{})
  const role=await send('/roles',{name:'Antragsprüfung',permissions:[module+'.applications.read']},201)
  await send('/users/'+staff.id,{roles:[role.id]},200,'PATCH')
  const headers=await relogin()
  await send('/workflows/new',{...rule,event:'module.entry.created'},201,'PUT')
  const date='2025-03-01'
  const source={kind:'module',module,patient:'P1',version:'1.2.0'}
  const data={format:'openhealth-lab/1',source:'Teststelle',synthetic:true,records:[
    {kind:'patient',key:'P1',...sample},
    {...source,key:'A1',form:'applications',values:{name:'Antrag',date,stage:'Bewilligt'}},
    {...source,key:'K1',form:'quota',values:{application:'A1',name:'Kontingent',date,units:2}},
    {...source,key:'S1',form:'session',values:{quota:'K1',date,report:'Vertraulicher Test'}},
  ]}
  const {token}=await send('/imports/preview',{data})
  const {items}=await send('/imports/commit',{data,token,confirmed:true})
  assert.deepEqual(items.map((item:{status:string})=>item.status),Array(4).fill('imported'))
  const [patient,application]=items.map((item:{targetId:string})=>item.targetId)
  await send('/patients/'+patient+'/amendments',{moduleId:module,entryId:application,kind:'addendum',
    reason:'Ergänzung',content:'Vertraulicher Nachtrag'},201)
  const tasks=await send('/tasks',undefined,200,'GET',headers)
  assert.equal(tasks.length,1)
  assert.equal(tasks[0].notify,true)
  assert.doesNotMatch(JSON.stringify(tasks),/Vertraulicher/)
  assert.equal((await send('/workflows/issues')).length,2)
  await send('/roles/'+role.id,{permissions:['core.records.read']},200,'PATCH')
  const updated=await relogin()
  assert.deepEqual((await send('/desk',undefined,200,'GET',updated)).tasks,[])
  assert.equal((await send('/workflows/issues')).length,3)
  await send('/modules/gespraech/patients/'+patient+'/entries',{formId:'protokoll',values:{datum:date,text:'Beispiel'}},201)
  assert.equal((await send('/tasks',undefined,200,'GET',updated)).length,1)
  assert.equal((await send('/workflows/issues')).length,3)
})
