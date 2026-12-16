import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { calendarDate, plusDays } from '../shared/dates.js'
import { initialFilter, type Desk, type DeskOverview, type DeskSettings, type DeskTask } from '../shared/desk.js'
import type { User, Patient } from '../shared/types.js'
import { testServer } from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const select=(tasks:DeskTask[])=>tasks.map(({id,revision})=>({id,revision}))
const handover='/desk/handover'
const preferences='/desk/settings'
const overview='/desk/overview'

async function scenario(t:TestContext) {
  const {pool,url,login}=await testServer(t)
  const client=(headers:Record<string,string>)=>
    async <T=unknown>(path:string,method='GET',body?:unknown,expected=200,key?:string):Promise<T>=>{
      const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json',
        ...(key && {'Idempotency-Key':key})},body:JSON.stringify(body)})
      if(response.status!==expected) assert.fail(method+' '+path+' '+response.status+' '+await response.text())
      return expected===204 ? undefined as T : response.json()
    }
  const admin=client(await login())
  async function staff(name:string,role:string,flags:object={}) {
    const keycloakId=randomUUID()
    const {id}=await admin<User>('/users','POST',{name,email:keycloakId+'@example.invalid',keycloakId,roles:[role],...flags},201)
    const call=client(await login(keycloakId))
    return {id,call,relogin:async()=>client(await login(keycloakId))}
  }
  const reception=await staff('Empfang Nord','reception')
  const treatment=await staff('Behandlung Ost','practitioner')
  await admin('/workflows/new','PUT',{name:'Erstaufnahme',event:'patient.created',title:'Unterlagen prüfen',
    assignee:reception.id,delay:0,active:true},201)
  const first={firstName:'Nora',lastName:'West',birthDate:'1991-04-04'}
  const second={...first,birthDate:'1992-04-04'}
  const one=await admin<Patient>('/patients','POST',first,201)
  const {current}=await admin<{current:{token:string}}>('/patients','POST',second,409)
  const two=await admin<Patient>('/patients','POST',{...second,duplicateToken:current.token},201)
  const people=[one,two]
  return {pool,staff,admin,reception,treatment,people}
}

test('Startseite zeigt heutige Termine und eigene offene Aufgaben ohne Notizen oder Übergabedaten',pg,async t=>{
  const {admin,reception,treatment,staff,people}=await scenario(t)
  const day=calendarDate()
  const slot={patientId:people[0].id,userId:treatment.id,type:'Behandlung',room:'Raum 2'}
  const book=(start:string,end:string,status:string,date=day)=>admin<{id:string}>('/appointments','POST',
    {...slot,date,start,end,status,notes:'Nur im Kalender'},201)
  const arrived=await book('10:30','11:00','arrived')
  const completed=await book('09:30','10:00','completed')
  const cancelled=await book('10:00','10:30','planned')
  await admin('/appointments/'+cancelled.id+'/cancel','POST',{revision:1,reason:'Vertraulicher Grund'})
  await book('10:00','10:30','planned',plusDays(day,1))
  const [first,other]=(await reception.call<Desk>('/desk')).tasks
  await reception.call('/tasks/'+first.id,'PATCH',{done:true,revision:first.revision},204)
  assert.deepEqual(await reception.call<DeskOverview>(overview),{
    day,workspace:'reception',
    appointments:[
      {...slot,id:completed.id,start:'09:30',end:'10:00',status:'completed'},
      {...slot,id:arrived.id,start:'10:30',end:'11:00',status:'arrived'},
    ],
    tasks:[{id:other.id,revision:other.revision,patientId:other.patientId,due:other.due,title:other.title}],
  })
  const desk=await reception.call<Desk>('/desk')
  assert.deepEqual(desk.appointments.map(item=>item.id),[arrived.id])
  assert.equal(desk.tasks.length,2)
  assert.deepEqual((await admin<DeskOverview>(overview)).tasks,[])
  await admin(overview+'?ownerId='+reception.id,'GET',undefined,400)
  const technical=await staff('Technik','technical')
  await technical.call(overview,'GET',undefined,403)
  const role=await admin<{id:string}>('/roles','POST',{name:'Stammdaten',permissions:['core.patients.read']},201)
  const restricted=await staff('Stammdaten',role.id)
  await reception.call(handover,'POST',{tasks:select([other]),ownerId:reception.id,targetId:restricted.id})
  const result=await restricted.call<DeskOverview>(overview)
  assert.deepEqual(result.appointments,[])
  assert.deepEqual(result.tasks,[{id:other.id,revision:other.revision+1,patientId:other.patientId,due:other.due,title:other.title}])
})

test('Persönliche Filter je Arbeitsbereich bleiben getrennt, erlauben keinen Freitext und erkennen veraltete Eingaben',pg,async t=>{
  const {reception,treatment,staff}=await scenario(t)
  const profile=await treatment.call<Desk>('/desk')
  assert.equal(profile.settings.workspace,'treatment')
  assert.equal((await treatment.call<DeskOverview>(overview)).workspace,'treatment')
  assert.equal((await reception.call<Desk>('/desk')).settings.workspace,'reception')
  const filter={...initialFilter,deadline:'today',incoming:true,event:'chart.entry.created'}
  const values={workspace:'treatment',filter,revision:0}
  await reception.call(preferences,'PUT',values,403)
  await reception.call(preferences,'PUT',{...values,workspace:'reception'},403)
  await treatment.call(preferences,'PUT',{...values,filter:{...filter,search:'Freitext'}},400)
  const key=randomUUID()
  const saved=await treatment.call<DeskSettings>(preferences,'PUT',values,200,key)
  assert.equal(saved.revision,1)
  assert.deepEqual(await treatment.call(preferences,'PUT',values,200,key),saved)
  await treatment.call(preferences,'PUT',values,409)
  const other={...initialFilter,deadline:'overdue'}
  await treatment.call(preferences,'PUT',{workspace:'reception',filter:other,revision:saved.revision})
  const restored=(await (await treatment.relogin())<Desk>('/desk')).settings
  assert.deepEqual(restored,{workspace:'reception',revision:2,filters:{reception:other,treatment:filter}})
  assert.equal((await treatment.call<DeskOverview>(overview)).workspace,'reception')
  assert.equal((await reception.call<Desk>('/desk')).settings.revision,0)
  const tech=await staff('Technik','technical')
  await tech.call('/desk','GET',undefined,403)
  await tech.call(preferences,'PUT',values,403)
  await tech.call(handover,'POST',{},403)
})

test('Übergabe wechselt Zuständigkeit atomar, sperrt fremde Zugriffe und lässt sich mit derselben Vorgangskennung wiederholen',pg,async t=>{
  const {reception,treatment,admin,pool}=await scenario(t)
  const {tasks}=await reception.call<Desk>('/desk')
  assert.equal(tasks.length,2)
  const move={tasks:select(tasks),ownerId:reception.id,targetId:treatment.id}
  await treatment.call('/desk?ownerId='+reception.id,'GET',undefined,403)
  await treatment.call(handover,'POST',move,403)
  await reception.call(handover,'POST',{...move,targetId:reception.id},400)
  await reception.call(handover,'POST',{...move,tasks:[move.tasks[0],move.tasks[0]]},400)
  await reception.call(handover,'POST',{...move,tasks:[move.tasks[0],{...move.tasks[1],revision:27}]},409)
  assert.equal((await reception.call<Desk>('/desk')).tasks.length,2)
  const key=randomUUID()
  await Promise.all([1,2].map(async()=>assert.deepEqual(await reception.call(handover,'POST',move,200,key),{transferred:2})))
  await reception.call('/tasks/'+tasks[0].id,'PATCH',{done:true},404)
  assert.deepEqual(await reception.call('/tasks'),[])
  const incoming=(await treatment.call<Desk>('/desk')).tasks
  assert.deepEqual(incoming.map(t=>t.id),tasks.map(t=>t.id))
  assert.ok(incoming.every(t=>t.handedFrom==='Empfang Nord' && t.handedAt && t.revision===2))
  const history=await pool.query(`SELECT h.* FROM task_handovers h JOIN audit_log a ON a.entity_id=h.id::text
    WHERE a.action='task.handed_over' AND a.user_id=h.actor_id`)
  assert.equal(history.rowCount,2)
  assert.ok(history.rows.every(h=>h.previous_owner===reception.id && h.next_owner===treatment.id && h.actor_id===reception.id))
  const path='/tasks/'+incoming[0].id
  await treatment.call(path,'PATCH',{done:true,revision:2},204)
  await treatment.call(path,'PATCH',{done:false,revision:2},409)
  const absence='/desk?ownerId='+treatment.id
  const queue=await admin<Desk>(absence)
  assert.equal(queue.tasks.length,1)
  assert.deepEqual(queue.appointments,[])
  const back={ownerId:treatment.id,targetId:reception.id}
  await admin(handover,'POST',{...back,tasks:select((await treatment.call<Desk>('/desk')).tasks)},409)
  await admin(handover,'POST',{...back,tasks:select(queue.tasks)})
  const [returned]=(await reception.call<Desk>('/desk')).tasks
  assert.equal(returned.handedFrom,'Behandlung Ost')
  assert.equal(returned.revision,3)
  await reception.call('/tasks/'+returned.id,'PATCH',{done:true,revision:1},409)
})

test('Vertretung und Behandlungsteam sehen nur ihre Freigaben. Übergeben erzeugt keine Rechte',pg,async t=>{
  const {reception,treatment,people,staff,admin}=await scenario(t)
  const {tasks}=await reception.call<Desk>('/desk')
  const selected=tasks.filter(t=>t.patientId===people[0].id)
  const coverage=await staff('Vertretung','practitioner',{coverageOnly:true})
  const limited=await staff('Team','practitioner',{teamOnly:true})
  const move={ownerId:reception.id,tasks:select(selected)}
  for(const {id} of [coverage,limited]) await reception.call(handover,'POST',{...move,targetId:id},409)
  for(const [i,p] of people.entries()) {
    await admin('/appointments','POST',{patientId:p.id,userId:treatment.id,type:'Behandlung',date:calendarDate(),
      start:i?'10:30':'10:00',end:i?'11:00':'10:30',notes:'Nicht im Arbeitsbereich'},201)
  }
  const grantPath='/coverage/'+coverage.id+'/grants'
  const grant=await admin<{id:string}>(grantPath,'POST',{patientId:people[0].id,
    startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString()},201)
  const valid=await coverage.relogin()
  await reception.call(handover,'POST',{...move,targetId:coverage.id,tasks:select(tasks)},409)
  await reception.call(handover,'POST',{...move,targetId:coverage.id})
  const covered=await valid<Desk>('/desk')
  assert.equal(covered.tasks.length,1)
  assert.deepEqual(covered.appointments.map(item=>item.patientId),[people[0].id])
  assert.ok(!JSON.stringify(covered).includes('Nicht im Arbeitsbereich'))
  const summary=await valid<DeskOverview>(overview)
  assert.deepEqual(summary.appointments.map(item=>item.patientId),[people[0].id])
  assert.deepEqual(summary.tasks.map(item=>item.patientId),[people[0].id])
  await admin(grantPath+'/'+grant.id,'DELETE',undefined,204)
  await valid('/desk','GET',undefined,401)
  await valid(overview,'GET',undefined,401)
  const restricted=await (await coverage.relogin())<Desk>('/desk')
  assert.deepEqual(restricted.tasks,[])
  assert.deepEqual(restricted.appointments,[])
  assert.deepEqual((await limited.call<Desk>('/desk')).appointments,[])
  assert.deepEqual((await limited.call<DeskOverview>(overview)).appointments,[])
  await admin('/treatment/'+limited.id+'/assignments','POST',{patientId:people[0].id},201)
  await admin(handover,'POST',{ownerId:coverage.id,targetId:limited.id,tasks:select(covered.tasks)})
  const assigned=await (await limited.relogin())<Desk>('/desk')
  assert.deepEqual(assigned.tasks.map(t=>t.patientId),[people[0].id])
  assert.deepEqual(assigned.appointments.map(t=>t.patientId),[people[0].id])
})

test('Fachliche Auslöser, inaktive Konten und konkurrierende Übergaben werden serverseitig geprüft',pg,async t=>{
  const {treatment,admin,people,reception,staff,pool}=await scenario(t)
  await admin('/workflows/new','PUT',{name:'Nachtrag',event:'chart.entry.created',title:'Verlauf prüfen',
    assignee:treatment.id,delay:0,active:true},201)
  await admin('/patients/'+people[0].id+'/entries','POST',{title:'Befund',content:'Synthetische Daten'},201)
  const tasks=(await treatment.call<Desk>('/desk')).tasks
  assert.equal(tasks.length,1)
  const move={ownerId:treatment.id,tasks:select(tasks)}
  await treatment.call(handover,'POST',{...move,targetId:reception.id},409)
  const inactive=await staff('Ehemalig','practitioner')
  await admin('/users/'+inactive.id,'PATCH',{active:false})
  await treatment.call(handover,'POST',{...move,targetId:inactive.id},409)
  const second=await staff('West','practitioner')
  const third=await staff('Süd','practitioner')
  const attempts=await Promise.allSettled([second,third].map(u=>treatment.call(handover,'POST',{...move,targetId:u.id})))
  assert.equal(attempts.filter(result=>result.status==='fulfilled').length,1)
  assert.match(attempts.find(result=>result.status==='rejected')?.reason.message,/409/)
  assert.equal((await pool.query('SELECT * FROM task_handovers')).rowCount,1)
})
