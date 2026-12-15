import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {testServer} from './testing.js'
import {pilotLock} from './pilot-state.js'
import {sealJson} from './data-protection.js'
import {calendarDate,plusDays} from '../shared/dates.js'
import type {PortalBoard} from '../shared/portal.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const path='/portal-staff'
const route=(id:string)=>path+'/requests/'+id
const secret=()=>randomBytes(24).toString('hex')
const contact={firstName:'Maja',lastName:'Portalprobe',birthDate:'1999-02-02',phone:'030 5550199'}
const other={...contact,birthDate:'2001-02-02'}
async function fixture(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const client=(headers:Record<string,string>)=>async(route:string,body?:object,expected:number|number[]=200,method=body?'POST':'GET',key?:string)=>{
    const result=await fetch(url+route,{method,headers:{...headers,'Content-Type':'application/json',
      ...(key && {'Idempotency-Key':key})},body:JSON.stringify(body)})
    const data=result.status===204?undefined:await result.json()
    assert.ok([expected].flat().includes(result.status),method+' '+route+' '+result.status+' '+JSON.stringify(data))
    assert.equal(result.headers.get('cache-control'),'no-store')
    return data
  }
  const owner=client(await login()),web=client({})
  const {user}=await owner('/me')
  const person=await owner('/patients',contact,201)
  const second=await owner('/patients',other,201)
  const slot={userId:user.id,date:plusDays(calendarDate(),7),start:'09:00',end:'09:30',room:'Privater Raum',type:'Behandlung'}
  const identity={patientId:person.id,patientRevision:person.revision,revision:1,identityConfirmed:true}
  async function staff(role:string,coverageOnly=false) {
    const keycloakId=randomUUID()
    await owner('/users',{name:'Empfang',email:keycloakId+'@example.invalid',keycloakId,role,coverageOnly},201)
    return client(await login(keycloakId))
  }
  const desk=await staff('reception')
  const open=(fields:object={})=>desk(path+'/slots',{...slot,...fields},201)
  const load=async():Promise<PortalBoard>=>desk(path)
  return {owner,web,person,second,slot,identity,staff,desk,open,load,pool,url}
}

test('Terminportal · Web und Telefon konkurrieren um eine Freigabe. Die andere Anfrage bleibt zur Klärung',pg,async t=>{
  const {web,desk,staff,slot,open,load,identity,second,pool}=await fixture(t)
  const desk2=await staff('reception')
  const {id:slotId}=await open()
  const {date,start,end}=slot
  assert.deepEqual(await web('/portal/slots'),[{id:slotId,date,start,end}])
  const codes={web:secret(),phone:secret()}
  const online={slotId,contact,code:codes.web}
  const submit=()=>web('/portal/requests',online,201)
  const [submitted,replay]=await Promise.all([submit(),submit()])
  assert.deepEqual(submitted,replay)
  assert.deepEqual(submitted,{revision:1,status:'requested',slot:{date,start,end}})
  await desk2(path+'/phone',{slotId,contact:other,code:codes.phone},201)
  const board=await load()
  assert.equal(board.requests.length,2)
  assert.ok(!JSON.stringify(board).includes(codes.web))
  assert.ok(!JSON.stringify(board).includes(codes.phone))
  const raw=await pool.query("SELECT encrypted FROM extension_records WHERE feature='portal'")
  assert.equal(raw.rowCount,3)
  for(const row of raw.rows) for(const marker of [codes.web,contact.lastName,contact.phone,slot.room])
    assert.equal(row.encrypted.includes(marker),false)
  const [a,b]=board.requests
  await desk(route(a.id)+'/accept',{...identity,patientId:second.id},409)
  await desk(route(a.id)+'/accept',{...identity,patientRevision:2},409)
  await desk(route(a.id)+'/accept',{...identity,identityConfirmed:false},400)
  const input=[identity,{...identity,patientId:second.id}]
  const attempts=await Promise.all([desk,desk2].map((send,i)=>send(route(board.requests[i].id)+'/accept',input[i],[201,409])))
  assert.equal(attempts.filter(a=>a.id).length,1)
  const winner=attempts[0].id?a:b,loser=attempts[0].id?b:a
  assert.equal((await pool.query('SELECT id FROM appointments')).rowCount,1)
  assert.deepEqual(await web('/portal/slots'),[])
  const check=()=>web('/portal/status',{code:codes[winner.channel]})
  assert.deepEqual(await check(),{status:'booked',revision:2,slot:{date,start,end}})
  assert.deepEqual(await check(),await check())
  assert.equal((await web('/portal/status',{code:codes[loser.channel]})).status,'conflict')
  const remaining=await load()
  assert.equal(remaining.requests.length,1)
  assert.equal(remaining.requests[0].id,loser.id)
  assert.ok(remaining.requests[0].conflict)
  await desk(route(loser.id)+'/decline',{revision:1})
  assert.equal((await web('/portal/status',{code:codes[loser.channel]})).status,'declined')
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='portal.booked'")).rowCount,1)
})

test('Terminportal · Vorschlag braucht Antwort, neuer Abruf zeigt keine umgebuchten oder fremden Daten',pg,async t=>{
  const {desk,web,load,open,slot,identity,second}=await fixture(t)
  const first=await open()
  const next=await open({date:plusDays(slot.date,1)})
  const code=secret()
  await web('/portal/requests',{code,contact,slotId:first.id},201)
  await desk(path+'/slots/'+first.id+'/close',{revision:1},204)
  await web('/portal/requests',{code:secret(),contact,slotId:first.id},409)
  const request=route((await load()).requests[0].id)
  await desk(request+'/counter',{revision:1,slotId:next.id})
  assert.equal((await web('/portal/status',{code})).status,'offered')
  await desk(request+'/accept',{...identity,revision:2},409)
  await desk(request+'/respond',{revision:2,accept:true},409)
  await web('/portal/respond',{code,revision:1,accept:true},409)
  assert.equal((await web('/portal/respond',{code,revision:2,accept:true})).status,'agreed')
  await web('/portal/respond',{code,revision:2,accept:false},409)
  const key=randomUUID()
  const accept=()=>desk(request+'/accept',{...identity,revision:3},201,'POST',key)
  const apt=await accept()
  assert.deepEqual(await accept(),apt)
  const read=()=>web('/portal/status',{code})
  assert.equal((await read()).slot.date,next.date)
  const edit='/appointments/'+apt.id
  await desk(edit,{revision:1,date:plusDays(slot.date,3),notes:'Interne Notiz'},200,'PATCH')
  assert.deepEqual(await read(),{status:'changed',revision:4,slot:{date:next.date,start:slot.start,end:slot.end}})
  await desk(edit,{revision:2,patientId:second.id},200,'PATCH')
  assert.deepEqual(await read(),{status:'cancelled',revision:4,slot:{date:next.date,start:slot.start,end:slot.end}})
})

test('Terminportal · Kalenderkonflikte, Serie, telefonischer Gegenvorschlag und nachträgliche Absage',pg,async t=>{
  const {owner,desk,web,open,slot,identity,load}=await fixture(t)
  await owner('/modules/physiotherapy/install',{})
  await owner('/modules/physiotherapy/activate',{})
  const {id:seriesId}=await desk('/modules/physiotherapy/patients/'+identity.patientId+'/series',{
    title:'Testserie',prescribed:calendarDate(),units:6,treatment:'Krankengymnastik'},201)
  const first=await open()
  const second=await open({date:plusDays(slot.date,7)})
  const code=secret()
  await desk(path+'/phone',{contact,code,slotId:first.id},201)
  const request=route((await load()).requests[0].id)
  await desk('/appointments',{...slot,patientId:identity.patientId},201)
  await desk(request+'/accept',{...identity,seriesId},409)
  await desk(request+'/counter',{revision:1,slotId:second.id})
  await desk(request+'/respond',{revision:2,accept:true})
  const apt=await desk(request+'/accept',{...identity,revision:3,seriesId},201)
  assert.equal(apt.seriesId,seriesId)
  assert.equal(apt.date,second.date)
  await desk('/appointments/'+apt.id+'/cancel',{revision:1,reason:'Vertraulicher Grund'})
  assert.equal((await web('/portal/status',{code})).status,'cancelled')
  assert.deepEqual(await web('/portal/slots'),[])
})

test('Terminportal · Öffentliche Grenze, eingeschränkte Konten und abschaltbarer Portalbetrieb',pg,async t=>{
  const {staff,desk,web,slot,identity,open,url}=await fixture(t)
  const limited=await staff('practitioner',true)
  await limited(path,undefined,403)
  await limited(path+'/slots',slot,403)
  await web(path,undefined,401)
  await desk('/portal/slots',undefined,403)
  await web('/portal/patients/'+identity.patientId,undefined,404)
  await web('/portal/status',{code:secret()},404)
  await web('/portal/status',{code:'kurz'},400)
  await desk(path+'/slots',{...slot,date:plusDays(calendarDate(),181)},400)
  await desk(path+'/slots',{...slot,date:plusDays(calendarDate(),-1)},409)
  const {id:slotId}=await open()
  await desk(path+'/slots',slot,409)
  const request={code:secret(),contact,slotId}
  await web('/portal/requests',{...request,patientId:identity.patientId},400)
  await web('/portal/requests',{...request,contact:{...contact,diagnosis:'Nicht erlaubt'}},400)
  assert.equal((await fetch(url+'/portal/requests',{method:'POST',headers:{Origin:'https://other.invalid',
    'Content-Type':'application/json'},body:JSON.stringify(request)})).status,403)
  const previous=process.env.OPENHEALTH_DISABLED_FEATURES
  try {
    process.env.OPENHEALTH_DISABLED_FEATURES='portal'
    await web('/portal/slots',undefined,404)
    await desk(path,undefined,404)
    await desk('/appointments',{...slot,patientId:identity.patientId},201)
  } finally {
    if(previous===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=previous
  }
  assert.deepEqual(await web('/portal/slots'),[])
})

test('Terminportal · Pilotstart sperrt auch wartende Abrufe, eine Pause hält alle öffentlichen Wege gesperrt',pg,async t=>{
  const {web,desk,open,slot,load,pool}=await fixture(t)
  const {id:slotId}=await open()
  const next=await open({date:plusDays(slot.date,1)})
  const code=secret(),input={code,contact,slotId}
  await web('/portal/requests',input,201)
  await desk(route((await load()).requests[0].id)+'/counter',{revision:1,slotId:next.id})
  const before=await web('/portal/status',{code})
  assert.equal(before.status,'offered')
  const id=randomUUID(),lock=await pool.connect()
  const denied={error:'Der Zugang ist während der Pilotphase gesperrt.'}
  try {
    await lock.query('BEGIN')
    await pilotLock(lock)
    const data={plan:{site:'Test',team:[slot.userId],rehearsalId:''},register:[],events:[],days:[],incidents:[]}
    await lock.query("INSERT INTO pilot_runs(id,owner_id,phase,protected_data) VALUES ($1,$2,'active',$3)",
      [id,slot.userId,sealJson('pilot/'+id,data)])
    const waiting=Promise.all([web('/portal/slots',undefined,[200,423]),web('/portal/status',{code},[200,423])])
    let blocked=0
    for(let i=0;i<200 && blocked<2;i++) {
      blocked=(await lock.query(`SELECT DISTINCT pid FROM pg_locks WHERE locktype='advisory'
        AND NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))`)).rows.length
      if(blocked<2) await new Promise(resolve=>setTimeout(resolve,10))
    }
    await lock.query('COMMIT')
    assert.deepEqual(await waiting,[denied,denied])
    assert.equal(blocked,2)
  } finally {await lock.query('ROLLBACK');lock.release()}
  for(const phase of ['active','paused']) {
    await pool.query('UPDATE pilot_runs SET phase=$2 WHERE id=$1',[id,phase])
    assert.deepEqual(await web('/portal/slots',undefined,423),denied)
    assert.deepEqual(await web('/portal/status',{code},423),denied)
    assert.deepEqual(await web('/portal/status',{code:secret()},423),denied)
    assert.deepEqual(await web('/portal/requests',input,423),denied)
    assert.deepEqual(await web('/portal/requests',{...input,code:secret()},423),denied)
    for(const accept of [true,false])
      assert.deepEqual(await web('/portal/respond',{code,revision:2,accept},423),denied)
  }
  await pool.query("UPDATE pilot_runs SET phase='closed' WHERE id=$1",[id])
  assert.deepEqual(await web('/portal/status',{code}),before)
  assert.equal((await load()).requests.length,1)
  assert.equal((await web('/portal/respond',{code,revision:2,accept:true})).status,'agreed')
})

test('Terminportal · Standortwechsel blockiert Angebote und bereits angefragte Zeitfenster',pg,async t=>{
  const {owner,desk,web,open,slot,identity,load}=await fixture(t)
  const settings=await owner('/practice')
  await owner('/practice',{...settings,travelMinutes:30,locations:[
    {name:'Nord',address:'Nordweg 1',rooms:['Nord 1']},{name:'Süd',address:'Südweg 1',rooms:['Süd 2']},
  ]},200,'PUT')
  await desk(path+'/slots',{...slot,room:'Unbekannt'},409)
  const {id:slotId}=await open({room:'Süd 2'})
  const code=secret()
  await web('/portal/requests',{code,contact,slotId},201)
  await desk('/appointments',{...slot,patientId:identity.patientId,room:'Nord 1',start:'08:15',end:'08:45'},201)
  assert.deepEqual(await web('/portal/slots'),[])
  assert.equal((await web('/portal/status',{code})).status,'conflict')
  const [request]=(await load()).requests
  assert.ok(request.conflict)
  await desk(route(request.id)+'/accept',identity,409)
  await desk(path+'/slots/'+slotId+'/close',{revision:1},204)
  await desk(path+'/slots',{...slot,room:'Süd 2'},409)
  const later=await open({room:'Süd 2',start:'09:15',end:'09:45'})
  assert.deepEqual((await web('/portal/slots')).map((s:{id:string})=>s.id),[later.id])
})
