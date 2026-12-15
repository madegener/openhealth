import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {testServer} from './testing.js'
import type {Appointment} from '../shared/types.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const path='/appointments'
const absences=path+'/absences'
const waiting=path+'/waitlist'
const range={from:'2028-03-20',to:'2028-04-04'}
const preference={...range,start:'09:00',end:'11:00',type:'Behandlung'}

async function fixture(t:TestContext) {
  const {pool,url,login}=await testServer(t)
  const session=await login()
  function client(headers:Record<string,string>) {
    return async (route:string,input?:object,status:number|number[]=input?201:200,method=input?'POST':'GET',key?:string)=>{
      const result=await fetch(url+route,{method,headers:{...headers,'Content-Type':'application/json',
        ...(key && {'Idempotency-Key':key})},body:JSON.stringify(input)})
      const reply=result.status===204?undefined:await result.json()
      assert.ok([status].flat().includes(result.status),method+' '+route+' '+result.status+' '+JSON.stringify(reply))
      return reply
    }
  }
  const call=client(session)
  const {user}=await call('/me')
  const patients=await Promise.all(['Grün','Blau'].map(lastName=>call('/patients',{firstName:'Test',lastName,birthDate:'1999-01-02'})))
  const slot={patientId:patients[0].id,userId:user.id,date:range.from,type:'Behandlung',room:'West',start:'09:00',end:'09:30'}
  const otherId=patients[1].id
  async function staff(role:string,coverageOnly=false) {
    const keycloakId=randomUUID()
    const {id}=await call('/users',{name:'Test',role,coverageOnly,email:keycloakId+'@example.invalid',keycloakId})
    return {id,signIn:async()=>client(await login(keycloakId))}
  }
  return {pool,call,staff,slot,otherId}
}

test('Terminfolge bleibt bei Überschneidungen vollständig aus. Wiederholung und Sommerzeit ändern keine Termine',pg,async t=>{
  const {call,pool,slot}=await fixture(t)
  const blocker=await call(path,{...slot,date:'2028-04-03'})
  const batch={...slot,count:3,intervalWeeks:1}
  await call(path+'/repeat',{...batch,count:53},400)
  await call(path+'/repeat',{...batch,date:'9999-12-30'},400)
  await call(path+'/repeat',{...batch,intervalWeeks:0},400)
  const failed=await call(path+'/repeat',batch,409)
  assert.match(failed.error,/03\.04\.2028/)
  assert.equal((await pool.query('SELECT id FROM appointments')).rowCount,1)
  await call(path+'/'+blocker.id+'?revision=1',undefined,204,'DELETE')
  const key=randomUUID()
  const send=()=>call(path+'/repeat',batch,201,'POST',key)
  const [booked,retry]=await Promise.all([send(),send()])
  assert.deepEqual(retry,booked)
  assert.deepEqual(booked.map((s:Appointment)=>[s.date,s.start]),[
    ['2028-03-20','09:00'],['2028-03-27','09:00'],['2028-04-03','09:00'],
  ])
  assert.equal((await pool.query('SELECT id FROM appointments')).rowCount,3)
})

test('Abwesenheiten und Termine derselben Person schließen sich auch bei konkurrierender Buchung aus',pg,async t=>{
  const {call,slot}=await fixture(t)
  const leave={userId:slot.userId,...range}
  const [a,b]=await Promise.all([call(absences,leave,[201,409]),call(path,slot,[201,409])])
  assert.equal(Number(!!a.id)+Number(!!b.id),1)
  if (b.id) {
    await call(absences,leave,409)
    await call(path+'/'+b.id+'/cancel',{revision:1,reason:'Termin verschoben'},200)
  }
  const saved=a.id?a:await call(absences,leave)
  assert.deepEqual(await call(absences),[saved])
  await call(absences,{...leave,to:'2028-03-19'},400)
  await call(absences,{...leave,from:range.to},409)
  await call(path,{...slot,date:range.to},409)
  const next=await call(path,{...slot,date:'2028-04-05'})
  await call(path+'/'+next.id,{date:range.from,revision:1},409,'PATCH')
  await call(absences+'/'+saved.id,undefined,204,'DELETE')
  const changed=await call(path+'/'+next.id,{date:range.from,room:'Nord',revision:1},200,'PATCH')
  assert.equal(changed.room,'Nord')
  assert.equal(changed.revision,2)
})

test('Absage gibt den Platz frei, bleibt im Verlauf und erlaubt genau einen Ersatz für dieselbe Person',pg,async t=>{
  const {call,pool,slot,otherId}=await fixture(t)
  const original=await call(path,slot)
  const route=path+'/'+original.id
  await call('/workflows/new',{name:'Nachholen',event:'appointment.cancelled',title:'Ersatz anbieten',
    active:true,delay:0,assignee:null},201,'PUT')
  const reason='Privater Grund'
  await call(route+'/cancel',{revision:1,reason:'  '},400)
  await call(route+'/cancel',{revision:2,reason},409)
  const key=randomUUID()
  const cancel=()=>call(route+'/cancel',{revision:1,reason},200,'POST',key)
  const cancelled=await cancel()
  assert.deepEqual(await cancel(),cancelled)
  const tasks=await call('/tasks')
  assert.equal(tasks.length,1)
  assert.equal(tasks[0].patientId,slot.patientId)
  assert.equal(tasks[0].title,'Ersatz anbieten')
  assert.equal(JSON.stringify(tasks).includes(reason),false)
  assert.equal(cancelled.cancellationReason,reason)
  assert.equal(cancelled.cancelledBy,slot.userId)
  assert.ok(cancelled.cancelledAt)
  const {rows:[row]}=await pool.query('SELECT cancellation_reason FROM appointments WHERE id=$1',[original.id])
  assert.equal(row.cancellation_reason.includes(reason),false)
  assert.deepEqual(await call(path+'?from='+range.from+'&to='+range.to),[])
  assert.deepEqual(await call('/patients/'+slot.patientId+'/appointments'),[cancelled])
  await call(route+'?revision=2',undefined,409,'DELETE')
  await call(route,{room:'Nord',revision:2},409,'PATCH')
  const replacement={...slot,replacesId:original.id}
  await call(path,{...replacement,patientId:otherId},400)
  const attempts=await Promise.all([range.from,range.to].map(date=>call(path,{...replacement,date},[201,409])))
  assert.equal(attempts.filter(item=>item.id).length,1)
  const booked=attempts.find(item=>item.id)
  assert.equal(booked.replacesId,original.id)
  await call(path+'/'+booked.id,{patientId:otherId,revision:1},409,'PATCH')
  await call(path+'/'+booked.id+'?revision=1',undefined,409,'DELETE')
  await call(path+'/'+booked.id+'/cancel',{revision:1,reason:'Nachholtermin verschoben'},200)
  assert.equal((await call(path,{...slot,replacesId:booked.id})).replacesId,booked.id)
})

test('Warteliste prüft Wunschfenster und Zuordnung. Belegter Platz erhält den Wunsch, erfolgreiche Buchung verbraucht ihn einmal',pg,async t=>{
  const {call,slot,otherId}=await fixture(t)
  const request={patientId:slot.patientId,...preference}
  await call(waiting,{...request,end:'08:00'},400)
  const wish=await call(waiting,request)
  const booking={...slot,waitlistId:wish.id}
  await call(path,{...booking,patientId:otherId},409)
  await call(path,{...booking,date:'2028-04-05'},409)
  await call(path,{...booking,end:'11:01'},409)
  await call(path,{...booking,type:'Vorsorge'},409)
  await call(path,slot)
  await call(path,booking,409)
  assert.deepEqual(await call(waiting),[wish])
  const attempts=await Promise.all(['2028-03-21','2028-03-22'].map(date=>call(path,{...booking,date},[201,409])))
  assert.equal(attempts.filter(item=>item.id).length,1)
  assert.deepEqual(await call(waiting),[])
  await call(waiting+'/'+wish.id,undefined,404,'DELETE')
})

test('Vertretungen sehen und buchen nur zugeordnete Wünsche und vergeben keine praxisweiten Urlaubssperren',pg,async t=>{
  const {call,slot,otherId,staff}=await fixture(t)
  const {id,signIn}=await staff('practitioner',true)
  await call('/coverage/'+id+'/grants',{patientId:slot.patientId,
    startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+60000).toISOString()})
  const limited=await signIn()
  const hidden=await call(waiting,{patientId:otherId,...preference})
  const allowed=await call(waiting,{patientId:slot.patientId,...preference})
  assert.deepEqual(await limited(waiting),[allowed])
  await limited(waiting,{patientId:otherId,...preference},404)
  await limited(waiting+'/'+hidden.id,undefined,404,'DELETE')
  await limited(path,{...slot,patientId:otherId,waitlistId:hidden.id},404)
  await limited(path+'/repeat',{...slot,patientId:otherId,count:6,intervalWeeks:1},404)
  await limited(absences,{...range,userId:id},403)
  const other=await call(path,{...slot,patientId:otherId})
  await limited(path+'/'+other.id+'/cancel',{reason:'Nicht erlaubt',revision:1},404)
  await limited(path,{...slot,date:range.to,waitlistId:allowed.id})
  assert.deepEqual(await limited(waiting),[])
  const technical=await (await staff('technical')).signIn()
  await technical(waiting,undefined,403)
  await technical(absences,undefined,403)
})

test('Serienbindung bleibt bei Wiederholung, Warteliste und Ersatz erhalten. Deaktivierte Module sperren Änderungen',pg,async t=>{
  const {call,slot}=await fixture(t)
  const root='/modules/physiotherapy'
  await call(root+'/install',{},200)
  await call(root+'/activate',{},200)
  const series=await call(root+'/patients/'+slot.patientId+'/series',{
    title:'Testserie',prescribed:'2028-03-01',units:3,treatment:'Krankengymnastik',
  })
  const seriesId=series.id
  const batch={...slot,seriesId,count:2,intervalWeeks:1}
  await call(path+'/repeat',{...batch,type:'Kontrolle'},400)
  await call(path+'/repeat',{...batch,date:'2028-02-28'},400)
  const booked=await call(path+'/repeat',batch)
  assert.ok(booked.every((a:Appointment)=>a.seriesId===seriesId))
  const original=booked[0]
  await call(path+'/'+original.id,{type:'Kontrolle',revision:1},400,'PATCH')
  await call(path+'/'+original.id+'?revision=1',undefined,409,'DELETE')
  await call(path+'/'+original.id+'/cancel',{revision:1,reason:'Test'},200)
  await call(path,{...slot,replacesId:original.id},400)
  const request={...preference,seriesId,patientId:slot.patientId}
  await call(waiting,{...request,type:'Kontrolle'},400)
  const wish=await call(waiting,request)
  await call(path,{...slot,waitlistId:wish.id},409)
  const next=await call(path,{...slot,seriesId,waitlistId:wish.id,replacesId:original.id})
  assert.equal(next.seriesId,seriesId)
  assert.equal(next.replacesId,original.id)
  await call(root+'/deactivate',{},200)
  await call(path+'/'+next.id,{revision:1,room:'Ost'},409,'PATCH')
  await call(path+'/'+next.id+'/cancel',{revision:1,reason:'Test'},409)
  await call(waiting,request,409)
})
