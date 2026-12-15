import {test, type TestContext} from 'node:test'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {calendarDate,plusDays} from '../shared/dates.js'
import {deliverLocalBatch} from './events.js'
import {verifyAudit} from './audit-chain.js'
import {snapshotTransaction} from './helpers.js'
import {holdRuntimeLease,open,readJson,sealJson} from './data-protection.js'
import {migrate} from './migrate.js'
import {rotate} from './rotation.js'
import {samplePdf,testPool,testServer} from './testing.js'
import {testProvider} from './test-provider.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const generate=()=>randomBytes(32).toString('hex')
const initial=process.env.OPENHEALTH_DATA_KEY!
const next=generate()

async function setup(t:TestContext) {
  t.after(()=>{process.env.OPENHEALTH_DATA_KEY=initial})
  const {url,login,pool}=await testServer(t)
  let session=await login()
  async function call(path:string,body?:object,status=body?201:200,method=body?'POST':'GET',key?:string) {
    const binary=Buffer.isBuffer(body)
    const result=await fetch(url+path,{method,headers:{
      ...session,...(key?{'Idempotency-Key':key}:{}),
      ...(binary?{'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'Test.pdf'}:{'Content-Type':'application/json'}),
    },body:binary?new Uint8Array(body):JSON.stringify(body)})
    if (result.status!==status) assert.fail(path+' '+result.status+' '+await result.text())
    if (result.headers.get('content-type')?.includes('octet-stream')) return Buffer.from(await result.arrayBuffer())
    return result.status===204?undefined:result.json()
  }
  const key=randomUUID()
  const input={firstName:'Klara',lastName:'Rotationsprobe',birthDate:'1992-02-29'}
  const patient=await call('/patients',input,201,'POST',key)
  const path='/patients/'+patient.id
  const find=async()=>call('/patients/search',{q:'Rotationspr'},200)
  const start=()=>migrate(pool,testProvider,false)
  const resume=async()=>{session=await login()}
  return {pool,patient,call,key,input,path,find,start,resume}
}

test('Unterbrechung, Fortsetzung und Wechsel aller Felder mit Index, Ereigniskette und Leseposition',pg, async t=>{
  const {pool,patient,call,key,input,path,find,start,resume}=await setup(t)
  const {user}=await call('/me')
  const patientId=patient.id
  const other=await call('/patients',{firstName:'Lea',lastName:'Test',birthDate:'2000-02-29'})
  const related=await call(path+'/links',{relatedId:other.id,revision:1,relatedRevision:1,reason:'Altakte zugeordnet',confirmed:true})
  await call(path+'/links/'+related.id,{reason:'Zuordnung korrigiert'},204,'DELETE')
  const person=await call('/users',{name:'Therapie',email:'therapie@example.invalid',keycloakId:randomUUID(),
    role:'practitioner',teamOnly:true})
  const team='/treatment/'+person.id
  const exception=await call(team+'/exceptions',{patientId,minutes:10,reason:'Dringende Nachfrage'})
  await call(team+'/exceptions/'+exception.id,undefined,204,'DELETE')
  await call(team+'/exceptions/'+exception.id+'/review',{result:'accepted',note:'Geprüft'},204,'PUT')
  const entry=await call(path+'/entries',{title:'Befund',content:'Probe'})
  const draft={title:'Privat',content:'Entwurf',revision:0}
  await call(path+'/draft',draft,200,'PUT')
  const change={kind:'addendum',reason:'Nach Prüfung',content:'Nachtrag'}
  await call(path+'/amendments',{entryId:entry.id,...change})
  const mod='/modules/physiotherapy'
  await call(mod+'/install',{},200)
  await call(mod+'/activate',{},200)
  const series=await call(mod+path+'/series',{title:'Probe',prescribed:'2020-06-01',units:3,treatment:'Krankengymnastik'})
  await call(path+'/amendments',{entryId:series.id,moduleId:'physiotherapy',...change})
  const appointment=await call('/appointments',{userId:user.id,patientId,date:'2020-06-02',type:'Behandlung',
    seriesId:series.id,start:'08:00',end:'08:30',notes:'Terminhinweis'})
  await call('/appointments/'+appointment.id+'/cancel',{reason:'Verschieben',revision:1},200)
  const file=samplePdf('Probe')
  const upload=await call(path+'/documents',file)
  const doc=path+'/documents/'+upload.id
  await call(doc+'/review',{revision:1,decision:'release',source:'Fiktiver Einsender',confirmed:true},200)
  const paths=[path,path+'/entries',path+'/amendments',path+'/amendments?moduleId=physiotherapy',team,
    path+'/links',path+'/draft',path+'/documents',doc,doc+'/history',mod+path+'/series',path+'/appointments']
  const snapshot=async()=>{
    const data:unknown[]=[]
    for (const p of paths) {
      const info=await call(p)
      if (p===team) delete info.serverNow
      data.push(info)
    }
    return data
  }
  const values=await snapshot()
  const search=await find()
  assert.equal(search.total,1)
  await deliverLocalBatch(pool,'test',async()=>{},3)
  const audit=async()=>snapshotTransaction(pool,verifyAudit)
  const before=await audit()
  const patientData=async()=>(await pool.query('SELECT protected_data,search_terms FROM patients WHERE id=$1',[patientId])).rows[0]
  const original=await patientData()
  const operation=async()=>(await pool.query('SELECT * FROM saved_operations WHERE operation=$1',[key])).rows[0]
  const saved=await operation()
  const logPos=async()=>(await pool.query('SELECT * FROM event_consumers WHERE consumer=$1',['test'])).rows[0]
  const checkpoint=await logPos()
  assert.equal(checkpoint.position,'3')
  assert.equal((await rotate(pool,{next,pauseAfter:1})).status,'paused')
  await assert.rejects(start(),/Schlüsselwechsel/)
  assert.deepEqual(await patientData(),original)
  const staged=async()=>pool.query('SELECT * FROM openhealth_key_staging WHERE scope=$1 ORDER BY a',['patients'])
  const prepared=await staged()
  assert.equal(prepared.rowCount,2)
  await assert.rejects(rotate(pool,{next:generate()}))
  process.env.OPENHEALTH_DATA_KEY=generate()
  await assert.rejects(rotate(pool,{next}))
  await assert.rejects(rotate(pool,{abort:true}))
  process.env.OPENHEALTH_DATA_KEY=initial
  assert.equal((await rotate(pool,{next,pauseAfter:2})).status,'paused')
  assert.deepEqual((await staged()).rows,prepared.rows)
  const complete=await rotate(pool,{next})
  assert.equal(complete.status,'complete')
  await assert.rejects(start(),/Datenschlüssel passt nicht/)
  assert.equal((await audit()).ok,false)
  const changed=await patientData()
  assert.notDeepEqual(changed.search_terms,original.search_terms)
  assert.notDeepEqual(changed.protected_data,original.protected_data)
  assert.throws(()=>open('patient/'+patientId,changed.protected_data))
  assert.equal((await pool.query('SELECT * FROM sessions')).rowCount,0)
  process.env.OPENHEALTH_DATA_KEY=next
  await start()
  const rotated=await audit()
  assert.ok(rotated.ok && before.ok && 'digest' in rotated && 'digest' in before)
  assert.equal(rotated.checked,before.checked)
  assert.notEqual(rotated.digest,before.digest)
  const cursor=await logPos()
  assert.equal(cursor.position,checkpoint.position)
  assert.notEqual(cursor.digest,checkpoint.digest)
  assert.equal(await deliverLocalBatch(pool,'test',async()=>{}),Number(before.checked)-3)
  assert.equal((await call('/me')).user,null)
  await resume()
  assert.deepEqual(await find(),search)
  assert.deepEqual(await snapshot(),values)
  const reservation=await operation()
  assert.notDeepEqual(reservation.fingerprint,saved.fingerprint)
  assert.notDeepEqual(reservation.result,saved.result)
  assert.deepEqual(readJson(['operation',saved.actor,key,saved.session_id].join('/'),reservation.result),{result:patient})
  await call('/patients',input,409,'POST',key)
  assert.equal((await audit()).ok,true)
})

test('Schlüsselwechsel erhält Pilotplan und Verlauf nach abgebrochener und fortgesetzter Rotation',pg,async t=>{
  const {pool,call}=await setup(t)
  const {user}=await call('/me')
  const id=randomUUID()
  const context='pilot/'+id
  const data={plan:{site:'Testlabor Nord',team:[user.id],rehearsalId:''},register:[],events:[],days:[],incidents:[]}
  const original=sealJson(context,data)
  await pool.query("INSERT INTO pilot_runs(id,owner_id,phase,protected_data) VALUES ($1,$2,'draft',$3)",[id,user.id,original])
  const encrypted=async()=>(await pool.query('SELECT protected_data FROM pilot_runs WHERE id=$1',[id])).rows[0].protected_data
  assert.equal((await rotate(pool,{next,pauseAfter:1})).status,'paused')
  assert.equal((await rotate(pool,{abort:true})).status,'aborted')
  assert.deepEqual(await encrypted(),original)
  assert.equal((await rotate(pool,{next,pauseAfter:1})).status,'paused')
  assert.equal((await rotate(pool,{next})).status,'complete')
  const changed=await encrypted()
  assert.notDeepEqual(changed,original)
  assert.throws(()=>open(context,changed))
  process.env.OPENHEALTH_DATA_KEY=next
  assert.deepEqual(readJson(context,changed),data)
  assert.throws(()=>open('pilot/'+randomUUID(),changed))
})

test('Schema 16 · Gebuchtes Portalfenster und zugeordnete Anfrage überstehen Abbruch und Schlüsselwechsel',pg,async t=>{
  const {pool,call,input,patient,start,resume}=await setup(t)
  const {user}=await call('/me')
  const desk='/portal-staff'
  const slot={userId:user.id,date:plusDays(calendarDate(),7),start:'09:00',end:'09:30',room:'Raum 2',type:'Behandlung'}
  const {id:slotId}=await call(desk+'/slots',slot)
  const contact={...input,phone:'030 5550199'}
  const code=randomBytes(24).toString('hex')
  await call(desk+'/phone',{slotId,contact,code})
  const [request]=(await call(desk)).requests
  const appointment=await call(desk+'/requests/'+request.id+'/accept',{
    patientId:patient.id,patientRevision:patient.revision,revision:request.revision,identityConfirmed:true,
  })
  const records=async()=>(await pool.query<{id:string,patient_id:string|null,revision:number,encrypted:Buffer}>(
    "SELECT id,patient_id,revision,encrypted FROM extension_records WHERE feature='portal' ORDER BY id")).rows
  const original=await records()
  assert.equal(original.length,2)
  assert.deepEqual(original.map(r=>[r.id,r.patient_id,r.revision]),[[slotId,null,2],[request.id,patient.id,2]])
  const decode=(r:typeof original[number])=>readJson<Record<string,unknown>>('extension/'+r.id,r.encrypted)
  const values=original.map(decode)
  assert.deepEqual(values[0],{...slot,kind:'slot',state:'booked'})
  assert.deepEqual(values[1].contact,contact)
  assert.equal(values[1].appointmentId,appointment.id)
  assert.equal(values[1].status,'booked')
  assert.ok(!original[1].encrypted.includes(contact.phone))
  assert.equal((await rotate(pool,{next,pauseAfter:1})).status,'paused')
  assert.equal((await rotate(pool,{abort:true})).status,'aborted')
  assert.deepEqual(await records(),original)
  assert.equal((await rotate(pool,{next,pauseAfter:1})).status,'paused')
  assert.equal((await rotate(pool,{next})).status,'complete')
  const changed=await records()
  assert.equal(changed.length,original.length)
  for (const [i,row] of changed.entries()) {
    assert.deepEqual({...row,encrypted:original[i].encrypted},original[i])
    assert.notDeepEqual(row.encrypted,original[i].encrypted)
    assert.throws(()=>decode(row))
  }
  process.env.OPENHEALTH_DATA_KEY=next
  await start()
  assert.deepEqual(changed.map(decode),values)
  assert.throws(()=>open('extension/'+slotId,changed[1].encrypted))
  await resume()
  assert.equal((await call(desk)).slots.find((s:{id:string})=>s.id===slotId).state,'booked')
  assert.equal((await call('/patients/'+patient.id+'/appointments'))[0].id,appointment.id)
})

test('Aktive App, unveränderter Schlüssel und fehlerhafte Eingaben verhindern den Start der Rotation',pg,async t=>{
  const {pool,start}=await setup(t)
  const lease=await pool.connect()
  try {
    await holdRuntimeLease(lease)
    await assert.rejects(rotate(pool,{next}),/App-Instanzen/)
  } finally {lease.release(true)}
  for(const key of [initial,'',next.slice(1),'z'.repeat(64)]) await assert.rejects(rotate(pool,{next:key}))
  await assert.rejects(rotate(pool,{next,pauseAfter:0}))
  await assert.rejects(rotate(pool,{abort:true}))
  await start()
})

test('Manipulierte Zwischenstände und defekte Protokollketten stoppen den Wechsel ohne Mischbestand',pg,async t=>{
  const {pool,start,path,call,patient}=await setup(t)
  const before=(await pool.query('SELECT * FROM patients')).rows
  const pause=()=>rotate(pool,{next,pauseAfter:1})
  const abort=()=>rotate(pool,{abort:true})
  await pause()
  await pool.query("UPDATE openhealth_key_staging SET payload=decode('00','hex')")
  await assert.rejects(rotate(pool,{next}))
  await assert.rejects(start(),/Schlüsselwechsel/)
  assert.deepEqual((await pool.query('SELECT * FROM patients')).rows,before)
  assert.equal((await abort()).status,'aborted')
  await start()
  assert.deepEqual(await call(path),patient)
  await pause()
  await pool.query("UPDATE audit_log SET action='unerwartet'")
  await assert.rejects(rotate(pool,{next}),/Protokoll/)
  assert.deepEqual((await pool.query('SELECT * FROM patients')).rows,before)
  await abort()
  await assert.rejects(rotate(pool,{next}),/Ereigniskette/)
})

test('Mehrere Stapel auf derselben Tabelle und über 500 protokollierte Ereignisse',pg,async t=>{
  t.after(()=>{process.env.OPENHEALTH_DATA_KEY=initial})
  const pool=await testPool(t)
  await migrate(pool,testProvider,true)
  const {insertPatient}=await import('./patients.js')
  const {audit,transaction}=await import('./helpers.js')
  await transaction(pool,async db=>{
    const actor=(await db.query('SELECT id FROM users LIMIT 1')).rows[0].id
    for (let i=0;i<101;i++) await insertPatient(db,{firstName:'Demo',lastName:'Stapel'+i,birthDate:'1980-02-09',
      email:'',phone:'',address:'',insurance:''},randomUUID())
    for (let i=0;i<505;i++) await audit(db,actor,'test.rotation',String(i))
  })
  const total=(await pool.query('SELECT count(*) FROM patients')).rows[0].count
  const done=async()=>(await pool.query("SELECT count(*) FROM openhealth_key_staging WHERE scope='patients'")).rows[0].count
  await rotate(pool,{next,pauseAfter:1})
  assert.equal(await done(),'100')
  await rotate(pool,{next,pauseAfter:1})
  assert.equal(await done(),total)
  await rotate(pool,{next})
  process.env.OPENHEALTH_DATA_KEY=next
  await migrate(pool,testProvider,false)
  assert.equal((await snapshotTransaction(pool,verifyAudit)).ok,true)
  assert.equal((await pool.query('SELECT count(*) FROM patients')).rows[0].count,total)
})

test('Wartungsbefehl prüft nach Prozessende den Stand, ohne Schlüssel auszugeben',pg,async t=>{
  const {pool}=await setup(t)
  const url=new URL(process.env.TEST_DATABASE_URL!)
  const schema=(await pool.query('SELECT current_schema() AS name')).rows[0].name
  url.searchParams.set('options','-c search_path='+schema)
  const run=(args:string[],input:string,expected?:string)=>{
    const result=spawnSync(process.execPath,['--import','tsx','server/rotate.ts',...args],{
      env:{PATH:process.env.PATH,USER:process.env.USER,DATABASE_URL:url.href,OPENHEALTH_DATA_KEY:initial},
      input,encoding:'utf8',timeout:20_000,
    })
    assert.ok(!result.error)
    for (const secret of [initial,next]) assert.ok(!(result.stdout+result.stderr).includes(secret))
    assert.equal(result.status,expected?0:1)
    if (expected) assert.equal(JSON.parse(result.stdout).status,expected)
  }
  run([],next+'\nX')
  run(['--status'],next,'ready')
  run(['--pause-after=1'],next+'\n','paused')
  run(['--status'],generate())
  run(['--status'],next,'paused')
  run(['--abort'],'','aborted')
  run(['--status'],next,'ready')
  run([],next,'complete')
  run(['--status'],next,'complete')
  run(['--abort'],'')
})
