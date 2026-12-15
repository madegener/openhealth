import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { migrate } from './migrate.js'
import { samplePdf, testServer } from './testing.js'
import { testProvider } from './test-provider.js'
import type { PatientPage } from '../shared/types.js'

const pg = {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const person = {firstName:'Marie',lastName:'Müller-Kühn',birthDate:'1999-02-01',phone:'0171-1234567',email:'aufnahme@example.invalid'}
async function fixture(t:TestContext) {
  const {url,login,pool} = await testServer(t)
  const client = (session:Awaited<ReturnType<typeof login>>)=>async (path:string,method='GET',body?:unknown,status=200,key?:string)=>{
    const upload=Buffer.isBuffer(body)
    const result=await fetch(url+path,{method,headers:{
      ...session, ...(key?{'Idempotency-Key':key}:{}),
      ...(upload?{'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'test.pdf'}:{'Content-Type':'application/json'}),
    },body:upload?new Uint8Array(body):JSON.stringify(body)})
    assert.equal(result.status,status,method+' '+path+' '+(result.status!==status?await result.text():''))
    return result.status===204?null:result.json()
  }
  const headers = await login()
  return {pool,headers,first:client(headers),second:client(await login())}
}

test('Begrenzte Trefferseiten, Kontaktpräfixe, Namensvarianten und Aktualisierung ohne Klartextindex',pg,async t=>{
  const {first,pool}=await fixture(t)
  const original=await first('/patients','POST',person,201)
  for(let n=0;n<54;n++) await first('/patients','POST',{...person,lastName:'Name '+n},201)
  const page=await first('/patients')
  assert.equal(page.length,50)
  assert.deepEqual(Object.keys(page[0]).sort(),['birthDate','firstName','id','lastName'])
  const next=await first('/patients/search','POST',{q:'Marie',offset:50}) as PatientPage
  assert.equal(next.total,55)
  assert.equal(next.items.length,5)
  assert.equal(new Set([...page,...next.items].map(p=>p.id)).size,55)
  for(const q of ['müller','kuehn','Kuhn Marie','0171-1234567','0171 1234567','aufnahme@','01.02.1999','1999-02-01']){
    const result=await first('/patients/search','POST',{q,limit:10,offset:0})
    assert.equal(result.total,/^(0171|aufnahme|01|1999)/.test(q)?55:1,q)
  }
  await first('/patients/search','POST',{limit:1000},400)
  await first('/patients/lookup','POST',{ids:Array(201).fill(original.id)},400)
  assert.equal((await first('/patients/search','POST',{q:'Marie',offset:60})).total,55)
  assert.deepEqual(await first('/patients/'+original.id),original)
  await first('/patients/'+original.id,'PATCH',{revision:1,lastName:'Neu'})
  assert.equal((await first('/patients?q=muller')).length,0)
  assert.equal((await first('/patients?q=neu'))[0].id,original.id)
  const {rows:[row]}=await pool.query('SELECT search_terms FROM patients WHERE id=$1',[original.id])
  const index = await pool.query("SELECT reloptions FROM pg_class WHERE oid='patient_search'::regclass")
  assert.ok(index.rows[0].reloptions.includes('fastupdate=off'))
  assert.ok(row.search_terms.length>10)
  assert.ok(row.search_terms.every((v:string)=>/^[a-zA-Z0-9_-]{22}$/.test(v)))
})

test('Stammdaten- und Terminkonflikte liefern nur den aktuellen Stand. Veraltetes Löschen ist gesperrt.',pg,async t=>{
  const {first,second}=await fixture(t)
  const p=await first('/patients','POST',person,201)
  const path='/patients/'+p.id
  await first(path,'PATCH',{phone:'alt'},400)
  const updated=await first(path,'PATCH',{phone:'A',revision:p.revision})
  const conflict=await second(path,'PATCH',{email:'b@example.invalid',revision:p.revision},409)
  assert.deepEqual(conflict.current,updated)
  const merged=await second(path,'PATCH',{email:'b@example.invalid',revision:updated.revision})
  assert.equal(merged.phone,'A')
  assert.equal(merged.revision,3)
  const {user}=await first('/me')
  const original=await first('/appointments','POST',{patientId:p.id,userId:user.id,
    type:'Kontrolle',date:'2029-01-03',start:'09:00',end:'10:00'},201)
  const url='/appointments/'+original.id
  const key=randomUUID()
  const appointment=await first(url,'PATCH',{room:'A',revision:1},200,key)
  assert.deepEqual(await first(url,'PATCH',{room:'A',revision:1},200,key),appointment)
  assert.equal(appointment.revision,2)
  assert.deepEqual((await second(url,'PATCH',{notes:'B',revision:1},409)).current,appointment)
  await second(url,'DELETE',undefined,400)
  assert.deepEqual((await second(url+'?revision=1','DELETE',undefined,409)).current,appointment)
  assert.deepEqual(await first(path+'/appointments'),[appointment])
})

test('Parallele und erneute Speicherung bleibt nach Neustart eindeutig. Andere Sitzung und abweichender Inhalt sind gesperrt.',pg,async t=>{
  const {first,second,pool}=await fixture(t)
  const key=randomUUID()
  await first('/workflows/new','PUT',{name:'Aufnahme',title:'Formular prüfen',assignee:null,delay:1,active:true,event:'patient.created'},201)
  await first('/patients','POST',person,400,'ungültig')
  const attempts=await Promise.all(Array.from({length:5},()=>first('/patients','POST',person,201,key)))
  assert.equal(new Set(attempts.map(p=>p.id)).size,1)
  await migrate(pool,testProvider,false)
  assert.deepEqual(await first('/patients','POST',person,201,key),attempts[0])
  await first('/patients','POST',{...person,phone:'andere Eingabe'},409,key)
  await second('/patients','POST',person,409,key)
  assert.equal((await first('/tasks')).length,1)
  assert.equal((await first('/patients')).length,1)
  const {rows}=await pool.query('SELECT result FROM saved_operations')
  assert.equal(rows.length,1)
  assert.ok(!rows[0].result.includes(person.phone))
  const path='/patients/'+attempts[0].id+'/documents'
  const file=samplePdf('Test')
  const upload=randomUUID()
  const doc=await first(path,'POST',file,201,upload)
  assert.deepEqual(await first(path,'POST',file,201,upload),doc)
  await first(path,'POST',Buffer.concat([file,Buffer.from('x')]),409,upload)
  assert.equal((await first(path)).length,1)
})

test('Ein beim Speichern entzogener Zugang hinterlässt weder Eintrag noch Folgeaufgabe',pg,async t=>{
  const {pool,first,headers}=await fixture(t)
  const p=await first('/patients','POST',person,201)
  await first('/workflows/new','PUT',{name:'Dokumentation',title:'Prüfen',assignee:null,delay:1,active:true,event:'chart.entry.created'},201)
  const lock=await pool.connect()
  await lock.query('BEGIN')
  try {
    await lock.query('LOCK TABLE chart_entries IN ACCESS EXCLUSIVE MODE')
    const pending=first('/patients/'+p.id+'/entries','POST',{title:'Übergabe',content:'Probe'},401,randomUUID())
    let blocked=false
    for (let i=0;i<100 && !blocked;i++){
      blocked=!!(await pool.query("SELECT 1 FROM pg_locks WHERE relation='chart_entries'::regclass AND NOT granted")).rowCount
      if(!blocked) await new Promise(resolve=>setTimeout(resolve,10))
    }
    assert.ok(blocked)
    await pool.query('DELETE FROM sessions WHERE session_id=$1',[headers['X-OpenHealth-Session']])
    await lock.query('COMMIT')
    await pending
    for(const table of ['chart_entries','workflow_tasks','saved_operations']) {
      assert.equal((await pool.query('SELECT 1 FROM '+table)).rowCount,0)
    }
  } finally { await lock.query('ROLLBACK'); lock.release() }
})
