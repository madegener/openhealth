import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import type {AddressInfo} from 'node:net'
import {calendarDate,monday,plusDays} from '../shared/dates.js'
import type {Comparison,PlanInput,WorkProposal} from '../shared/planning.js'
import {initialPractice} from '../shared/practice.js'
import {verifyAudit} from './audit-chain.js'
import {sealJson} from './data-protection.js'
import {snapshotTransaction} from './helpers.js'
import {testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const compare='/planning/compare',prepare='/planning/prepare',callback='/planning/callback'
const date=plusDays(monday(calendarDate()),7)
function restore(t:TestContext,...keys:string[]) {
  for(const key of keys) {
    const old=process.env[key]
    t.after(()=>{if(old===undefined) delete process.env[key];else process.env[key]=old})
  }
}
async function fixture(t:TestContext) {
  const {pool,url,login}=await testServer(t)
  function client(headers:Record<string,string>) {
    return async(path:string,body?:object,status=200,method=body?'POST':'GET')=>{
      const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
      const reply=response.status===204?undefined:await response.json()
      assert.equal(response.status,status,path+' '+JSON.stringify(reply))
      return reply
    }
  }
  const send=client(await login())
  const {user}=await send('/me')
  const add=async(role:string)=>{
    const keycloakId=randomUUID()
    const {id}=await send('/users',{name:'Team '+role,role,email:keycloakId+'@example.invalid',keycloakId},201)
    return {id,call:client(await login(keycloakId))}
  }
  const other=await add('practitioner')
  const patient=async(firstName:string)=>(await send('/patients',{firstName,lastName:'Muster',birthDate:'2000-01-01'},201)).id
  const p1=await patient('Anna'),p2=await patient('Sara')
  const practice=await send('/practice',{...initialPractice,travelMinutes:20,enforceHours:true,locations:[
    {name:'Nord',address:'',rooms:['N1','N2']},{name:'Süd',address:'',rooms:['S1']},
  ]},200,'PUT')
  const slot={date,start:'14:00',end:'14:30',room:'N1',type:'Behandlung',patientId:p1,userId:user.id,notes:'Geheime Notiz'}
  const book=(value:object)=>send('/appointments',value,201)
  const earlier=await book({...slot,room:'N2',start:'09:00',end:'09:30'})
  const target=await book(slot)
  const parallel=await book({...slot,patientId:p2,userId:other.id,room:'N2'})
  const plan:PlanInput={week:date,variants:[{kind:'room',room:'N1'},{kind:'morning',userId:user.id,until:'12:00'}]}
  const preview=async(index=0,input:PlanInput=plan)=>{
    const result:Comparison=await send(compare,input)
    const selection={plan:input,token:result.token,expiresAt:result.expiresAt,index,confirmed:true}
    const work:WorkProposal=await send(prepare,{...selection,useModel:false})
    return {result,selection,work,request:{...selection,approval:work.approval,appointmentId:target.id}}
  }
  return {send,add,client,login,plan,pool,user,other,practice,slot,earlier,target,parallel,preview,book}
}

test('Wochenvergleich · zwei Szenarien und Standortwechsel ohne Änderung am Kalender',pg,async t=>{
  const {send,pool,plan,other,slot,preview}=await fixture(t)
  const calendar=async()=>(await pool.query('SELECT * FROM appointments ORDER BY id')).rows
  const before=await calendar()
  const {result,work}=await preview()
  assert.equal(result.total,3)
  assert.equal(result.freeRoomMinutes,8910)
  assert.equal(result.travelMinutes,0)
  const [a,b]=result.variants
  assert.deepEqual([a.kept,a.affected.length,a.replaceable,a.extraTravelMinutes,a.freeRoomMinutes],[2,1,1,20,5910])
  assert.deepEqual(a.affected[0].alternative,{date,start:'14:00',end:'14:30',room:'S1',location:'Süd'})
  assert.equal(a.affected[0].patientName,'Anna Muster')
  assert.deepEqual([b.kept,b.replaceable,b.freeRoomMinutes,b.extraTravelMinutes],[2,1,8910,0])
  assert.equal(b.affected[0].alternative?.start,'11:30')
  assert.equal(work.mode,'rules')
  assert.doesNotMatch(JSON.stringify(result),/Geheime Notiz|birthDate|phone/)
  assert.deepEqual(await calendar(),before)
  assert.deepEqual(await send('/tasks'),[])
  await other.call(compare,plan,403)
  await send(compare,{...plan,week:plusDays(date,1)},400)
  await send(compare,{...plan,variants:[plan.variants[0],{kind:'morning',userId:randomUUID(),until:'12:00'}]},409)
  await send(compare,{...plan,variants:[{kind:'room',room:'Geheim'},plan.variants[1]]},409)
  await send(compare,{...plan,patientId:slot.patientId},400)
})

test('Assistenz · separate Freigaben, Sitzungsbindung, doppelte Bestätigung, Aufgaben und Übergabe',pg,async t=>{
  const {send,client,login,user,add,pool,preview,earlier,target}=await fixture(t)
  const {selection,request}=await preview()
  await send(prepare,{...selection,useModel:false,confirmed:false},400)
  await send(callback,{...request,confirmed:false},400)
  await send(callback,{...request,index:1},409)
  await send(callback,{...request,appointmentId:earlier.id},409)
  await send(callback,{...request,book:true},400)
  await send(callback,{...request,send:true},400)
  await send(callback,{...request,expiresAt:Date.now()-1},409)
  await client(await login())(callback,request,409)
  assert.deepEqual(await send('/tasks'),[])
  const replay=await Promise.all([send(callback,request),send(callback,request)])
  assert.deepEqual(replay.map(r=>r.created).sort(),[false,true])
  const {tasks}=await send('/desk')
  assert.equal(tasks.length,1)
  const [task]=tasks
  assert.equal(task.event,'planning.callback')
  assert.equal(task.patientId,target.patientId)
  assert.equal(task.notify,true)
  assert.match(task.title,/Rückruf.*14:00/)
  assert.doesNotMatch(task.title,/Muster|Notiz/)
  const reception=await add('reception')
  await send('/desk/handover',{ownerId:user.id,targetId:reception.id,tasks:[{id:task.id,revision:task.revision}]})
  assert.deepEqual(await send('/tasks'),[])
  const [transferred]=await reception.call('/tasks')
  assert.equal(transferred.id,task.id)
  await reception.call('/tasks/'+task.id,{done:true},204,'PATCH')
  assert.equal((await preview(1)).work.tasks[0].existing,true)
  assert.deepEqual(await send(callback,request),{created:false})
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='planning.callback'")).rowCount,1)
  assert.equal((await snapshotTransaction(pool,db=>verifyAudit(db))).ok,true)
})

test('Assistenz · fremde Buchung, geänderte Zeit, Praxisänderung und Hausbesuch sperren alte Vorschläge',pg,async t=>{
  const {send,pool,preview,target,book,slot,other,parallel,practice,earlier}=await fixture(t)
  const first=await preview()
  const proposed=first.result.variants[0].affected[0].alternative!
  await send('/appointments/'+parallel.id+'/cancel',{revision:1,reason:'Anderer Raum'})
  await book({...slot,userId:other.id,patientId:parallel.patientId,room:proposed.room,start:proposed.start,end:proposed.end})
  await send(callback,first.request,409)
  await send(prepare,{...first.selection,useModel:false},409)
  const second=await preview()
  await send('/appointments/'+target.id,{revision:1,end:'14:45'},200,'PATCH')
  await send(callback,second.request,409)
  const third=await preview()
  await send('/practice',{...practice,travelMinutes:25},200,'PUT')
  await send(callback,third.request,409)
  const fourth=await preview(1)
  const visit=async(id:string,before:number,after:number)=>pool.query(
    "INSERT INTO extension_records(id,patient_id,feature,encrypted) VALUES($1,$2,'visits',$3)",
    [id,slot.patientId,sealJson('extension/'+id,{patient:slot.patientId,revision:1,before,after})])
  await visit(earlier.id,0,150)
  await send(callback,fourth.request,409)
  assert.equal((await preview(1)).result.variants[1].affected[0].alternative?.end,'09:00')
  await visit(target.id,20,20)
  const blocked=await preview()
  assert.match(blocked.result.variants[0].affected[0].blocked!,/Hausbesuch/)
  assert.deepEqual(blocked.work.tasks,[])
  await send(callback,blocked.request,409)
  assert.deepEqual(await send('/tasks'),[])
})

test('Assistenz · nur aggregierte Zahlen an lokales Modell und Regelbetrieb bei unerlaubter Ausgabe',pg,async t=>{
  restore(t,'OLLAMA_MODEL','OLLAMA_URL')
  const {send,preview}=await fixture(t)
  const requests:string[]=[]
  let output:object={ordering:'without-place'}
  const server=createServer(async(req,res)=>{
    let body=''
    for await(const chunk of req) body+=chunk
    requests.push(body)
    res.end(JSON.stringify({response:JSON.stringify(output)}))
  }).listen(0,'127.0.0.1')
  t.after(()=>{server.close()})
  await once(server,'listening')
  process.env.OLLAMA_URL='http://127.0.0.1:'+(server.address() as AddressInfo).port
  process.env.OLLAMA_MODEL='local-test'
  const {selection}=await preview()
  assert.equal(requests.length,0)
  const order=()=>send(prepare,{...selection,useModel:true})
  const local=await order()
  assert.equal(local.mode,'local')
  assert.equal(local.ordering,'without-place')
  assert.deepEqual(JSON.parse(JSON.parse(requests[0]).prompt),{rueckrufe:1,ohneErsatz:0})
  assert.doesNotMatch(requests[0],/Muster|Notiz|14:00|N1|S1|[a-f0-9]{8}-/)
  output={ordering:'chronological',book:true}
  assert.equal((await order()).mode,'fallback')
  process.env.OLLAMA_MODEL='cloud-example'
  assert.equal((await order()).mode,'fallback')
  assert.equal(requests.length,2)
  assert.deepEqual(await send('/tasks'),[])
})

test('Wochenvergleich · getrennte Abschaltung und Pilotsperre vor der Freigabe',pg,async t=>{
  restore(t,'OPENHEALTH_DISABLED_FEATURES')
  const {send,pool,plan,user,preview}=await fixture(t)
  const {selection,request}=await preview()
  process.env.OPENHEALTH_DISABLED_FEATURES='assistant'
  await send(compare,plan)
  await send(prepare,{...selection,useModel:false},404)
  await send(callback,request,404)
  process.env.OPENHEALTH_DISABLED_FEATURES='planning'
  await send(compare,plan,404)
  await send(callback,request,404)
  process.env.OPENHEALTH_DISABLED_FEATURES=''
  const id=randomUUID()
  await pool.query("INSERT INTO pilot_runs(id,owner_id,phase,protected_data) VALUES($1,$2,'paused',$3)",
    [id,user.id,sealJson('pilot/'+id,{plan:{team:[user.id]}})])
  await send(compare,plan,423)
  await send(callback,request,423)
  assert.equal((await pool.query('SELECT id FROM workflow_tasks')).rowCount,0)
})

test('Wochenvergleich · zwei Ersatzplätze blockieren sich, ein Rückruf bleibt ohne freien Platz möglich',pg,async t=>{
  const {send,plan,book,slot,preview,pool}=await fixture(t)
  const more=await book({...slot,start:'14:30',end:'15:00'})
  const input:PlanInput={...plan,variants:[plan.variants[0],{kind:'morning',userId:slot.userId,until:'08:30'}]}
  const {result,work,request}=await preview(1,input)
  const v=result.variants[1]
  assert.equal(v.replaceable,1)
  assert.equal(v.affected[0].alternative!.start,'08:00')
  assert.equal(v.affected[1].alternative,undefined)
  assert.equal(v.affected[2].alternative,undefined)
  assert.equal(work.tasks.length,3)
  assert.deepEqual(await send(callback,{...request,appointmentId:more.id}),{created:true})
  assert.equal((await pool.query('SELECT id FROM appointments')).rowCount,4)
  assert.equal((await send('/tasks')).length,1)
  await send('/workflows/new',{name:'Rückruf',event:'planning.callback',title:'Unzulässig',delay:0,active:true,assignee:null},400,'PUT')
})
