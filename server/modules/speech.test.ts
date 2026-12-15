import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {calendarDate,plusDays} from '../../shared/dates.js'
import type {ImportReport} from '../../shared/import.js'
import type {ModuleEntry} from '../../shared/modules.js'
import {exerciseScope,speechBlockReason,speechCase,speechForms,speechId} from '../../shared/speech.js'
import {testServer} from '../testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const base='/modules/'+speechId
const tasks=['Geschichte mit Bild A','Ausgeschlossenes Material','Reihenfolge der Bilder prüfen']
const selection=[{position:1,text:tasks[0]},{position:3,text:tasks[2]}]

async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const owner=await login()
  function send(path:string,body?:object,headers:Record<string,string>={}) {
    return fetch(url+path,{method:body?'POST':'GET',headers:{...owner,'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
  }
  async function api(path:string,body?:object,status=200,headers?:Record<string,string>) {
    const response=await send(path,body,headers)
    if (response.status!==status) assert.fail(path+' · '+response.status+' · '+await response.text())
    return response.json()
  }
  async function account(permissions:string[]) {
    const keycloakId=randomUUID()
    const {id:role}=await api('/roles',{name:'Rolle '+keycloakId,permissions},201)
    await api('/users',{name:'Test',keycloakId,email:keycloakId+'@example.invalid',roles:[role]},201)
    return login(keycloakId)
  }
  await api(base+'/install',{})
  await api(base+'/activate',{})
  const data=JSON.parse(readFileSync('docs/examples/speech-therapy.json','utf8'))
  const preview:ImportReport=await api('/imports/preview',{data})
  const report:ImportReport=await api('/imports/commit',{data,token:preview.token,confirmed:true})
  assert.deepEqual(report.items.filter(i=>i.status!=='imported'),[])
  const id=(key:string)=>report.items.find(i=>i.key===key)!.targetId!
  const path=base+'/patients/'+id('F2')
  const entries=path+'/entries'
  const output=path+'/exercises'
  const old:ModuleEntry[]=await api(entries)
  const current=speechCase(old,id('F2-request-12'))!
  const date=calendarDate()
  const revision={formId:'plan',previousPlan:current.plan.id,values:{...current.plan.values,date,tasks:tasks.join('\n'),support:'Intern'}}
  async function next() {
    const {id:plan}=await api(entries,revision,201)
    const {id:session}=await api(entries,{formId:'session',values:{...current.session.values,plan,date,course:'Private Rückmeldung'}},201)
    const {id:report}=await api(entries,{formId:'report',values:{...current.report.values,date,session,body:'Privater Bericht'}},201)
    const {id:request}=await api(entries,{formId:'request',values:{...current.request.values,date,report}},201)
    const binding={request,plan,confirmed:true}
    const release={...binding,action:'release',reason:'Umfang der Vollmacht geprüft',expires:date,selection}
    const print=(review:string)=>({...binding,action:'print',review})
    return {plan,session,request,release,print}
  }
  return {api,send,pool,id,entries,output,current,revision,next,account,date}
}

test('Logopädie · Paula, neue Planfassung, eingeschränkte Ausgabe, Freigabe und Druck getrennt',pg,async t=>{
  const {api,entries,output,next,account,current,pool}=await setup(t)
  const reads=speechForms.map(f=>speechId+'.'+f+'.read')
  const reviewer=await account([...reads,speechId+'.review.write'])
  const printer=await account([...reads,'core.export.run'])
  const partial=await account([speechId+'.plan.read','core.export.run'])
  const auditor=await account(['core.audit.read','core.patients.read',speechId+'.plan.read'])
  const {release,print,session}=await next()
  const rows:ModuleEntry[]=await api(entries)
  assert.equal(rows.filter(e=>e.formId==='plan').length,2)
  assert.deepEqual(rows.find(e=>e.id===current.plan.id),current.plan)
  assert.equal(rows.find(e=>e.id===session)?.values.course,'Private Rückmeldung')
  await api(output,release,403,printer)
  await api(output,release,403,partial)
  const replay={...reviewer,'Idempotency-Key':randomUUID()}
  const {review}=await api(output,release,200,replay)
  assert.deepEqual(await api(output,release,200,replay),{review})
  await api(output,release,409,reviewer)
  await api(output,print(review),403,reviewer)
  await api(output,print(review),403,partial)
  const job={...printer,'Idempotency-Key':randomUUID()}
  const result={exercises:[tasks[0],tasks[2]]}
  assert.deepEqual(await api(output,print(review),200,job),result)
  assert.deepEqual(await api(output,print(review),200,job),result)
  assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='speech.exercises.printed'")).rowCount,1)
  const filter={action:'speech.exercises.printed'}
  const {items}=await api('/audit/search',filter,200,auditor)
  assert.equal(items.length,1)
  assert.equal(items[0].patientId,null)
  assert.equal(items[0].entityId,null)
  const withdraw={...print(review),action:'withdraw',reason:'Vollmacht zurückgezogen'}
  await api(output,withdraw,200,reviewer)
  await api(output,withdraw,409,reviewer)
  await api(output,print(review),409,job)
  await api(output,print(review),409,printer)
  await api(output,release,409,replay)
  await api(output,release,409,reviewer)
})

test('Logopädie · abgelaufene und abgelehnte Anliegen, fremde Bezüge und Freitext verleihen keine Freigabe',pg,async t=>{
  const {api,output,id,current,next,date,entries}=await setup(t)
  assert.match(speechBlockReason(current,'2026-03-28')!,/abgelaufen/)
  assert.match(speechBlockReason(current,'2026-03-27')!,/Keine einzelne Übung/)
  const {release,print,request}=await next()
  await api(output,{...print(current.review!.id),request:current.request.id,plan:current.plan.id},409)
  const rani=base+'/patients/'+id('F3')+'/exercises'
  await api(rani,{...release,plan:id('F3-plan-16'),request:id('F3-request-19')},409)
  await api(rani,{...print(id('F3-review-20')),plan:id('F3-plan-16'),request:id('F3-request-19')},409)
  await api(rani,release,409)
  await api(output,{...release,plan:current.plan.id},409)
  for (const change of [{confirmed:false},{selection:[]},{selection:[selection[0],selection[0]]},
    {selection:[{position:1,text:'Anderer Inhalt'}]},{selection:[{position:99,text:'Zusatz'}]},
    {expires:plusDays(date,-1)},{tasks:['Text aus fremder Quelle']}]){
    await api(output,{...release,...change},400)
  }
  const {id:forged}=await api(entries,{formId:'review',values:{...current.review!.values,
    scope:exerciseScope([1,3]),date,expires:date,request}},201)
  await api(output,print(forged),409)
  await api(output,{...print(forged),selection},400)
})

test('Logopädie · gleichzeitige Planänderungen und Freigaben, geänderte Quellen und Stilllegung',pg,async t=>{
  const {api,send,id,entries,output,next,revision}=await setup(t)
  const {release,print,plan}=await next()
  const approvals=await Promise.all([send(output,release),send(output,release)])
  assert.deepEqual(approvals.map(r=>r.status).sort(),[200,409])
  const {review}=await approvals.find(r=>r.ok)!.json()
  const job={'Idempotency-Key':randomUUID()}
  await api(output,print(review),200,job)
  await api(base+'/deactivate',{})
  await api(output,print(review),409,job)
  await api(base+'/activate',{})
  await api('/patients/'+id('F2')+'/amendments',{moduleId:speechId,entryId:plan,
    kind:'correction',reason:'Nachprüfung',content:'Übungen ändern'},201)
  await api(output,print(review),409,job)
  await api(output,print(review),409)
  await api(entries,revision,409)
  await api(entries,{...revision,previousPlan:undefined},409)
  const plans=await Promise.all(['Plan A','Plan B'].map(title=>send(entries,{...revision,previousPlan:plan,values:{...revision.values,title}})))
  assert.deepEqual(plans.map(r=>r.status).sort(),[201,409])
  await api(output,print(review),409)
  assert.equal((await api(entries) as ModuleEntry[]).filter(e=>e.formId==='plan').length,3)
})
