import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test, type TestContext } from 'node:test'
import type { ModuleEntry } from '../../shared/modules.js'
import { seriesSummary, type SeriesState, type WorkItem } from '../../shared/series.js'
import type { Appointment } from '../../shared/types.js'
import { requestCopy, testServer } from '../testing.js'
import { readCatalog } from './catalog.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const base='/modules/physiotherapy'
const intake={title:'Verordnung A',prescribed:'2020-03-01',units:6,treatment:'Krankengymnastik'}
const date='2020-03-02'
const notes='Vertraulicher Verlauf'
const session=(a:Appointment,evidence='Bestätigt')=>({
  series:a.seriesId,appointment:a.id,appointmentRevision:a.revision,date:a.date,evidence,notes,
})

async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const owner=await login()
  function client(headers:Record<string,string>) {
    return async (path:string,body?:object,status=body ? 201 : 200,method=body?'POST':'GET',key?:string)=>{
      const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json',
        ...(key && {'Idempotency-Key':key})},body:JSON.stringify(body)})
      const reply=status===204 && response.status===204 ? undefined : await response.json()
      assert.equal(response.status,status,method+' '+path+' '+JSON.stringify(reply))
      return reply
    }
  }
  const call=client(owner)
  await call(base+'/install',{},200)
  await call(base+'/activate',{},200)
  const patient=await call('/patients',{firstName:'Anton',lastName:'Beispiel',birthDate:'2000-02-20'})
  const {user}=await call('/me')
  const path=base+'/patients/'+patient.id
  const slot=(seriesId:string,day=date)=>({
    userId:user.id,patientId:patient.id,date:day,type:'Behandlung',start:'10:00',end:'10:30',room:'West',seriesId,
  })
  async function staff(role:string,coverageOnly=false) {
    const keycloakId=randomUUID()
    const account=await call('/users',{name:role,email:keycloakId+'@example.invalid',keycloakId,roles:[role],coverageOnly})
    return {account,signIn:async()=>client(await login(keycloakId))}
  }
  async function summary(id:string):Promise<WorkItem> {
    const list:WorkItem[]=await call(base+'/worklist')
    return list.find(item=>item.seriesId===id)!
  }
  const entry=(formId:string,values:object,status=201)=>call(path+'/entries',{formId,values},status)
  return {call,owner,pool,url,path,patient,slot,staff,entry,summary}
}

test('Empfang sieht ausschließlich Planungsdaten. Alte Titel, Ziele und Abbruchgründe bleiben geschützt',pg, async t=>{
  const {call,staff,path,entry,pool}=await setup(t)
  const reception=await (await staff('reception')).signIn()
  await reception(path+'/entries',undefined,403)
  await reception(path+'/entries',{formId:'series',values:intake},403)
  await reception(path+'/series',{...intake,goal:'Fremdes Ziel'},400)
  await reception(base+'/worklist',undefined,403)
  const old=await entry('series',{...intake,goal:notes,title:'Alte klinische Angabe'})
  await pool.query("UPDATE module_entries SET created_at='2018-01-01' WHERE id=$1",[old.id])
  await entry('plan',{date,series:old.id,exercises:notes})
  await entry('close',{kind:'Abgebrochen',series:old.id,reason:notes,checked:0})
  const key=randomUUID()
  const save=(status=201)=>reception(path+'/series',{...intake,number:'A-1',issuer:'Testpraxis'},status,'POST',key)
  assert.deepEqual(await save(),await save())
  const state:SeriesState=await reception(path+'/series')
  assert.equal(state.clinical,false)
  assert.equal(state.entries.length,3)
  assert.doesNotMatch(JSON.stringify(state),/Alte klinische Angabe|Vertraulicher Verlauf|goal|reason/)
  assert.equal(state.entries[0].values.number,'A-1')
  assert.equal((await call(path+'/series')).clinical,true)
  const technical=await (await staff('technical')).signIn()
  await technical(path+'/series',undefined,403)
  await technical(base+'/worklist',undefined,403)
  await call(base+'/deactivate',{},200)
  await save(409)
  await call(path+'/series',undefined,409)
  await call(base+'/worklist',undefined,409)
})

test('Sechs Einheiten mit Absage, Ersatz, Vertretung, Nachtrag und Bericht. Zweite Verordnung bleibt unverändert',pg, async t=>{
  const {call,owner,url,staff,patient,path,entry,slot,summary,pool}=await setup(t)
  const desk=await (await staff('reception')).signIn()
  const therapist=await (await staff('practitioner')).signIn()
  const {account,signIn}=await staff('practitioner',true)
  const {id:series}=await desk(path+'/series',intake)
  const other=await desk(path+'/series',{...intake,title:'Verordnung B'})
  const untouched=await summary(other.id)
  const booked:Appointment[]=await desk('/appointments/repeat',{...slot(series),count:6,intervalWeeks:1})
  const first:Appointment=await desk('/appointments/'+booked[0].id,{status:'completed',revision:1},200,'PATCH')
  assert.equal((await summary(series)).confirmed,0)
  assert.equal((await summary(series)).undocumented,6)
  const key=randomUUID()
  const payload={formId:'session',values:{...session(first),goal:'Ziel A',exercises:'Aufgabe A'}}
  const save=()=>therapist(path+'/entries',payload,201,'POST',key)
  const both=await Promise.all([save(),save()])
  assert.deepEqual(both[0],both[1])
  assert.equal((await summary(series)).confirmed,1)
  const cancelled=booked[1]
  await desk('/appointments/'+cancelled.id+'/cancel',{revision:1,reason:'Termin entfällt'},200)
  await entry('session',session({...cancelled,revision:2}),409)
  const replacement=await desk('/appointments',{...slot(series,cancelled.date),userId:account.id,replacesId:cancelled.id})
  assert.equal((await summary(series)).confirmed,1)
  const denied=await signIn()
  await denied(path+'/series',undefined,404)
  const grants='/coverage/'+account.id+'/grants'
  const grant=await call(grants,{patientId:patient.id,startsAt:new Date(Date.now()-10000),endsAt:new Date(Date.now()+300000)})
  const substitute=await signIn()
  const note=await substitute(path+'/entries',{formId:'session',values:{...session(replacement),exercises:'Übung A'}})
  assert.equal(note.authorId,account.id)
  await substitute('/patients/'+patient.id+'/amendments',{
    moduleId:'physiotherapy',entryId:note.id,kind:'addendum',reason:'Korrektur',content:'Übung B',
  })
  await call(grants+'/'+grant.id,undefined,204,'DELETE')
  await substitute(path+'/series',undefined,401)
  await (await signIn())(path+'/series',undefined,404)
  assert.equal((await summary(series)).confirmed,2)
  await entry('plan',{series,date,frequency:'Probewert',exercises:'Individueller Plan'})
  await entry('interim',{series,date:'2020-03-09',notes:'Zwischenbefund'})
  for (const appointment of booked.slice(2)) await therapist(path+'/entries',{formId:'session',values:session(appointment)})
  const report=await entry('report',{series,date:'2020-05-01',notes:'Abschlussbericht'})
  await entry('close',{series,kind:'Abgeschlossen',checked:6,report:report.id})
  const state:SeriesState=await call(path+'/series')
  assert.equal(state.appointments.length,7)
  assert.equal(state.appointments.filter(a=>a.locked).length,6)
  assert.equal(state.appointments.filter(a=>a.status==='completed').length,6)
  assert.equal(state.appointments.filter(a=>a.cancelledAt).length,1)
  assert.equal(state.entries.find(e=>e.id===note.id)?.values.exercises,'Übung A')
  const {patient:person,...item}=await summary(series)
  assert.equal(item.status,'Abgeschlossen')
  assert.equal(item.confirmed,6)
  assert.equal(item.missing+item.planned+item.extra,0)
  assert.deepEqual(item,seriesSummary(state.entries.find(e=>e.id===series)!,state.entries,state.appointments))
  assert.deepEqual(await summary(other.id),untouched)
  assert.deepEqual(Object.keys(person).sort(),['birthDate','firstName','id','lastName'])
  const copy=await requestCopy(url+'/patients/'+patient.id+'/archive',owner)
  assert.equal(copy.status,200)
  const bytes=Buffer.from(await copy.arrayBuffer())
  for (const value of ['Übung A','Übung B','Abschlussbericht','Individueller Plan',replacement.id,cancelled.id]) {
    assert.ok(bytes.includes(value),value)
  }
  const rows=(await pool.query('SELECT protected_data FROM module_entries')).rows
  assert.ok(rows.every(row=>!row.protected_data.includes(notes)))
  assert.equal((await pool.query("SELECT count(*) FROM audit_log WHERE action='module.entry.created'")).rows[0].count,String(rows.length))
})

test('Nur ein Nachweis je Sitzung und nur eine Sitzung je Termin. Der zusätzliche Kontakt bleibt außerhalb der Zählung',pg, async t=>{
  const {call,slot,path,entry,summary}=await setup(t)
  const {id:series}=await entry('series',{...intake,units:1})
  const [a,b]=await call('/appointments/repeat',{...slot(series),count:2,intervalWeeks:1})
  await entry('session',{...session(a),review:'Noch nicht erforderlich'},400)
  const left=await entry('session',session(a,'Offen'))
  await entry('session',{...session(a),review:'Zweiter Versuch'},409)
  await call('/appointments/'+a.id+'/cancel',{revision:2,reason:'Versuch'},409)
  assert.equal((await summary(series)).missing,1)
  assert.equal((await summary(series)).confirmed,0)
  await entry('session',session(b),409)
  const additional=await entry('session',{...session(b),review:'Zusätzlicher Kontakt geprüft'})
  await entry('proof',{series,session:additional.id,notes},409)
  const report=await entry('report',{series,date:b.date,notes})
  await entry('close',{series,kind:'Abgeschlossen',report:report.id,checked:0},409)
  const proof=()=>call(path+'/entries',{formId:'proof',values:{series,session:left.id,notes}})
  await proof()
  await entry('proof',{series,session:left.id,notes},409)
  const item=await summary(series)
  assert.deepEqual([item.confirmed,item.missing,item.extra],[1,0,1])
  await entry('close',{series,kind:'Abgeschlossen',report:report.id,checked:0},409)
  await entry('close',{series,kind:'Abgeschlossen',report:report.id,checked:1})
})

test('Zwei Arbeitsplätze konkurrieren um die letzte Einheit. Nur ein Kontakt darf die Einheit verbrauchen',pg, async t=>{
  const {call,slot,path,entry,summary,url,owner}=await setup(t)
  const {id:series}=await entry('series',{...intake,units:1})
  const appointments:Appointment[]=await call('/appointments/repeat',{...slot(series),count:2,intervalWeeks:1})
  const replies=await Promise.all(appointments.map(a=>fetch(url+path+'/entries',{method:'POST',
    headers:{...owner,'Content-Type':'application/json','Idempotency-Key':randomUUID()},
    body:JSON.stringify({formId:'session',values:session(a)})})))
  assert.deepEqual(replies.map(r=>r.status).sort(),[201,409])
  const blocked=appointments[replies.findIndex(r=>r.status===409)]
  await entry('session',{...session(blocked),review:'Nach Prüfung außerhalb der Serie'})
  const item=await summary(series)
  assert.deepEqual([item.confirmed,item.planned,item.extra],[1,0,1])
})

test('Fremde Serien, Terminänderungen, unpassende Tage, fremde Nachweise und veraltete Berichte abweisen',pg,async t=>{
  const {call,slot,entry,summary}=await setup(t)
  const {id:series}=await entry('series',{...intake,units:1})
  const other=await entry('series',intake)
  await call('/appointments',{...slot(series),type:'Kontrolle'},400)
  await call('/appointments',slot(series,'2020-02-29'),400)
  const a=await call('/appointments',slot(series))
  await entry('session',{...session(a),series:other.id},409)
  await entry('session',{...session(a),date:'2020-03-03'},409)
  await entry('session',{...session(a),appointmentRevision:undefined},400)
  await entry('session',{series,date,notes},400)
  const moved=await call('/appointments/'+a.id,{revision:1,room:'Ost'},200,'PATCH')
  await entry('session',session(a),409)
  const note=await entry('session',session(moved,'Offen'))
  await entry('proof',{series:other.id,session:note.id,notes},400)
  await entry('proof',{series,session:note.id,notes})
  const report=await entry('report',{series,date,notes})
  const wrong=await entry('report',{series:other.id,date,notes})
  const close=(id:string)=>entry('close',{series,kind:'Abgeschlossen',checked:1,report:id},409)
  await close(wrong.id)
  await entry('interim',{series,date,notes})
  await close(report.id)
  const current=await entry('report',{series,date,notes})
  await entry('close',{series,kind:'Abgeschlossen',checked:1,report:current.id})
  await entry('plan',{series,date,exercises:'Zu spät'},409)
  await call('/appointments',slot(series,'2020-04-04'),409)
  assert.equal((await summary(other.id)).confirmed,0)
})

test('Abbruch verlangt Grund und Abgleich mit offenen Terminen sowie Warteliste',pg,async t=>{
  const {call,entry,slot,summary}=await setup(t)
  const {id:series}=await entry('series',intake)
  const interruption={series,kind:'Abgebrochen',checked:0}
  await entry('close',interruption,400)
  const end={...interruption,reason:'Umzug'}
  const {patientId,start,end:until,type}=slot(series)
  const wait=await call('/appointments/waitlist',{seriesId:series,patientId,from:date,to:date,type,start,end:until})
  await entry('close',end,409)
  await call('/appointments/waitlist/'+wait.id,undefined,204,'DELETE')
  const a=await call('/appointments',slot(series))
  await entry('close',end,409)
  await call('/appointments/'+a.id+'/cancel',{reason:'Umzug',revision:1},200)
  await entry('close',end)
  assert.equal((await summary(series)).status,'Abgebrochen')
  await entry('close',end,409)
})

test('Altbestand zählt erst nach Zuordnung eines datumsgleichen Termins mit eigenem Nachweis',pg,async t=>{
  const {call,entry,slot,path,summary}=await setup(t)
  const {id:series}=await entry('series',{...intake,units:1})
  await entry('session',{series,date,notes,evidence:'Bestätigt'},400)
  const old=await entry('session',{series,date,notes})
  assert.equal((await summary(series)).missing,1)
  assert.equal((await summary(series)).confirmed,0)
  const proof={series,session:old.id,notes:'Nachgetragen'}
  await entry('proof',proof,400)
  const apt=await call('/appointments',slot(series))
  const verified=await entry('proof',{...proof,appointment:apt.id,appointmentRevision:1})
  const item=await summary(series)
  assert.deepEqual([item.confirmed,item.missing,item.planned],[1,0,0])
  const entries:ModuleEntry[]=await call(path+'/entries')
  assert.equal(entries.find(e=>e.id===old.id)?.values.appointment,undefined)
  assert.equal(entries.find(e=>e.id===verified.id)?.values.appointment,apt.id)
})

test('Lokales zweites Serienmodul bestimmt Terminart und Berichtsanforderung ohne Sonderfall',pg,async t=>{
  const {call,patient,slot}=await setup(t)
  const source=readCatalog().get('physiotherapy')!
  const id='training'
  await call('/modules/import',{...source,id,name:'Testangebot',
    series:{...source.series,appointmentType:'Kontrolle',requireReport:false}})
  await call('/modules/'+id+'/activate',{},200)
  const prefix='/modules/'+id+'/patients/'+patient.id
  const {id:series}=await call(prefix+'/series',{...intake,units:1})
  await call('/appointments',slot(series),400)
  const a=await call('/appointments',{...slot(series),type:'Kontrolle'})
  await call(prefix+'/entries',{formId:'session',values:session(a)})
  await call(prefix+'/entries',{formId:'close',values:{series,kind:'Abgeschlossen',checked:1}})
  assert.deepEqual(await call(base+'/worklist'),[])
  assert.equal((await call('/modules/'+id+'/worklist'))[0].status,'Abgeschlossen')
})
