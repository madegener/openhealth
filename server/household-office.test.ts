// SPDX-License-Identifier: AGPL-3.0-only
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {fixture,contact,secret,route,path,pg} from './portal-fixture.js'
import {audit,transaction} from './helpers.js'
import {sealJson} from './data-protection.js'
import {homeAppointment,moveResponse,moveCommand,wishRequest} from './portal.js'
import {appointmentFileSchema,wishFileSchema} from '../shared/household-office.js'
import {calendarDate,plusDays} from '../shared/dates.js'
import type {PortalBooking} from '../shared/portal.js'

const list=path+'/bookings'
const later={start:'11:30',end:'12:00'}
const exportFile='/portal/appointment'
const booked=(code:string,revision:number)=>({code,revision,confirmed:true,status:'booked'})

test('Terminabgleich · strikte Übergaben und veröffentlichte API',()=>{
  const api=JSON.parse(readFileSync('server/openapi-household.json','utf8'))
  for(const [name,schema] of Object.entries({WishRequest:wishRequest,MoveCommand:moveCommand,MoveResponse:moveResponse,
    ExportRequest:homeAppointment,AppointmentFile:appointmentFileSchema,WishFile:wishFileSchema}))
    assert.deepEqual(api.components.schemas[name],z.toJSONSchema(schema),name)
  const day='2026-12-18'
  const wish={format:'openhealth-wish-v1',day,start:'10:00',end:'11:00',synthetic:true}
  assert.deepEqual(wishFileSchema.parse(wish),wish)
  for(const patch of [{member:'Fremd'},{start:wish.end},{day:'2026-02-29'},{end:'14:90'},{synthetic:false}])
    assert.equal(wishFileSchema.safeParse({...wish,...patch}).success,false)
  const file={format:'openhealth-appointment-v1',id:randomUUID(),revision:1,day,time:'10:30',status:'confirmed',synthetic:true}
  assert.deepEqual(appointmentFileSchema.parse(file),file)
  for(const patch of [{code:secret()},{revision:0},{synthetic:false},{proposal:{day,time:'14:55'}},{status:'proposed'},
    {status:'proposed',proposal:{day,time:file.time}},{status:'proposed',proposal:{day,time:'12:00',name:'privat'}}])
    assert.equal(appointmentFileSchema.safeParse({...file,...patch}).success,false)
})

test('Terminabgleich · Wunsch erst nach Bestätigung, Vorschlag und Abgleich, ohne Reservierung',pg,async t=>{
  const {web,desk,slot,open,load,pool,identity}=await fixture(t)
  const code=secret(),wish={date:slot.date,start:'11:00',end:'12:30'}
  const body={wish,contact,code,confirmed:true}
  for(const patch of [{confirmed:false},{family:[]},{wish:{...wish,driver:'privat'}},{wish:{...wish,start:wish.end}},
    {wish:{...wish,date:plusDays(calendarDate(),181)}},{wish:{...wish,date:plusDays(calendarDate(),-1)}}])
    await web('/portal/wishes',{...body,...patch},400)
  const receipt={revision:1,status:'requested',slot:wish}
  for(let n=0;n<2;n++)assert.deepEqual(await web('/portal/wishes',body,201),receipt)
  await web('/portal/wishes',{...body,wish:{...wish,end:'13:00'}},409)
  const board=await load()
  assert.equal(board.requests.length,1)
  assert.deepEqual(board.requests[0].wish,wish)
  assert.deepEqual(board.slots,[])
  const change=route(board.requests[0].id)
  await desk(change+'/accept',identity,409)
  await web(exportFile,booked(code,1),409)
  const {id:slotId}=await open(later)
  await desk(change+'/counter',{revision:1,slotId})
  await desk(change+'/accept',{...identity,revision:2},409)
  assert.equal((await web('/portal/respond',{code,revision:2,accept:true})).status,'agreed')
  assert.equal((await pool.query('SELECT id FROM appointments')).rowCount,0)
  await desk(change+'/accept',{...identity,revision:3},201)
  const file=appointmentFileSchema.parse(await web(exportFile,booked(code,4)))
  assert.equal(file.time,later.start)
  assert.equal(file.status,'confirmed')
  assert.equal((await load()).requests.length,0)
})

async function appointment(t:TestContext,channel:'web'|'phone'='web',series=false) {
  const f=await fixture(t)
  const {web,desk,load,open,identity,owner}=f
  const code=secret(),{id:slotId}=await open()
  const next=await open(later)
  if(channel==='web')await web('/portal/requests',{code,slotId,contact},201)
  else await desk(path+'/phone',{code,slotId,contact},201)
  const id=(await load()).requests[0].id
  let seriesId:string|undefined
  if(series){
    await owner('/modules/physiotherapy/install',{})
    await owner('/modules/physiotherapy/activate',{})
    const s=await desk('/modules/physiotherapy/patients/'+identity.patientId+'/series',{
      title:'Private Serie',prescribed:calendarDate(),units:6,treatment:'Krankengymnastik'},201)
    seriesId=s.id
  }
  const apt=await desk(route(id)+'/accept',{...identity,seriesId},201)
  const status=()=>web('/portal/status',{code})
  const move=route(id)+'/move'
  const current=async():Promise<PortalBooking>=>(await desk(list))[0]
  const command=(revision:number,fields:object)=>({revision,confirmed:true,patientRevision:identity.patientRevision,
    appointmentRevision:1,...fields})
  const offer=command(2,{action:'offer',slotId:next.id})
  const yes={code,revision:3,accept:true,confirmed:true}
  const commit=command(4,{action:'commit'})
  return {...f,current,code,move,status,apt,seriesId,id,slotId,next,command,offer,yes,commit}
}

test('Terminabgleich · Vorschlag und Zustimmung halten die alte Zeit bis zur atomaren Umbuchung der Serie',pg,async t=>{
  const {web,desk,pool,status,slot,code,id,apt,seriesId,slotId,next,move,command,current,offer,yes,commit}=await appointment(t,'web',true)
  const first=appointmentFileSchema.parse(await web(exportFile,booked(code,2)))
  const expected={format:'openhealth-appointment-v1',synthetic:true,id:first.id,status:'confirmed',revision:2,day:slot.date,time:slot.start}
  assert.deepEqual(first,expected)
  for(const marker of [code,id,slotId,apt.id,apt.patientId,slot.room,contact.lastName,contact.phone,seriesId!])
    assert.ok(!JSON.stringify(first).includes(marker))
  assert.equal((await current()).id,id)
  await desk(move,{...offer,confirmed:false},400)
  await desk(move,{...offer,patientRevision:2},409)
  await desk(move,offer)
  await desk(move,offer,409)
  await desk(move,command(3,{action:'phone',accept:true}),409)
  await desk(move,command(3,{action:'commit'}),409)
  await web(exportFile,booked(code,2),409)
  const proposal={...expected,status:'proposed',revision:3,proposal:{day:slot.date,time:later.start}}
  assert.deepEqual(await web(exportFile,booked(code,3)),proposal)
  assert.deepEqual((await status()).move,{slot:{date:slot.date,...later},agreed:false,available:true})
  await web('/portal/move',{...yes,confirmed:false},400)
  await web('/portal/move',{...yes,code:secret()},404)
  assert.equal((await web('/portal/move',yes)).move.agreed,true)
  await web('/portal/move',yes,409)
  assert.deepEqual(await web(exportFile,booked(code,4)),{...proposal,revision:4})
  assert.equal((await current()).slotId,slotId)
  const times=()=>desk('/appointments?from='+slot.date+'&to='+slot.date)
  assert.equal((await times())[0].start,slot.start)
  const key=randomUUID()
  const update=()=>desk(move,commit,200,'POST',key)
  const results=await Promise.all([update(),update()])
  assert.deepEqual(results,[{revision:5},{revision:5}])
  assert.equal((await current()).slotId,next.id)
  assert.equal((await current()).appointmentRevision,2)
  const rows=await times()
  assert.equal(rows.length,1)
  assert.equal(rows[0].id,apt.id)
  assert.equal(rows[0].seriesId,seriesId)
  assert.equal(rows[0].start,later.start)
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='portal.move.commit'")).rowCount,1)
  assert.deepEqual(await web('/portal/slots'),[])
  const final={...expected,revision:5,time:later.start}
  assert.deepEqual(await web(exportFile,booked(code,5)),final)
  await desk('/appointments/'+apt.id+'/cancel',{revision:2,reason:'Privat'})
  assert.equal((await status()).status,'cancelled')
  await web(exportFile,booked(code,5),409)
  assert.deepEqual(await web(exportFile,{...booked(code,5),status:'cancelled'}),{...final,status:'cancelled',revision:6})
  assert.deepEqual(await desk(list),[])
})

test('Terminabgleich · Ablehnung, Rücknahme, belegter Platz und manueller Kalenderwechsel',pg,async t=>{
  const {desk,web,move,offer,yes,code,apt,current,command,slot,second,status}=await appointment(t)
  await desk(move,offer)
  await web('/portal/move',{...yes,accept:false})
  assert.equal((await current()).move,undefined)
  await desk(move,{...offer,revision:4})
  await desk(move,command(5,{action:'withdraw'}))
  assert.equal((await web(exportFile,booked(code,6))).status,'confirmed')
  await desk(move,{...offer,revision:6})
  await web('/portal/move',{...yes,revision:7})
  await desk('/appointments',{...slot,...later,patientId:second.id},201)
  assert.equal((await current()).move?.available,false)
  assert.equal((await status()).move.available,false)
  await desk(move,command(8,{action:'commit'}),409)
  await web(exportFile,booked(code,8),409)
  assert.equal((await status()).slot.start,slot.start)
  await desk(move,command(8,{action:'withdraw'}))
  await desk('/appointments/'+apt.id,{revision:1,date:plusDays(slot.date,1)},200,'PATCH')
  assert.equal((await status()).status,'changed')
  assert.deepEqual(await desk(list),[])
  await web(exportFile,booked(code,9),409)
})

test('Terminabgleich · veralteter Vorschlag bleibt bis zur erneuten Prüfung gesperrt',pg,async t=>{
  const {web,desk,code,apt,move,offer,status,current,yes,command,slot}=await appointment(t)
  await desk(move,offer)
  assert.equal((await web(exportFile,booked(code,3))).status,'proposed')
  await desk('/appointments/'+apt.id,{revision:1,notes:'Vertraulich'},200,'PATCH')
  assert.deepEqual(await status(),{revision:3,status:'booked',review:true,
    slot:{date:slot.date,start:slot.start,end:slot.end}})
  await web(exportFile,booked(code,3),409)
  await web('/portal/move',yes,409)
  assert.equal((await current()).move?.available,false)
  await desk(move,command(3,{action:'withdraw',appointmentRevision:2}))
  assert.equal((await web(exportFile,booked(code,4))).status,'confirmed')
})

test('Terminabgleich · telefonische Antwort, Zugriffsrechte, Wiederanlauf und Pilotsperre',pg,async t=>{
  const {desk,web,owner:admin,pool,staff,move,offer,command,commit,code,slot}=await appointment(t,'phone')
  const limited=await staff('practitioner',true)
  await limited(list,undefined,403)
  await limited(move,offer,403)
  await web(list,undefined,401)
  await desk(exportFile,booked(code,2),403)
  await desk(move,offer)
  await desk(move,command(3,{action:'phone',accept:true}))
  const run=randomUUID(),owner=slot.userId
  await pool.query("INSERT INTO pilot_runs(id,owner_id,phase,protected_data) VALUES ($1,$2,'paused',$3)",
    [run,owner,sealJson('pilot/'+run,{plan:{team:[owner]}})])
  await web('/portal/wishes',{wish:{date:slot.date,...later},confirmed:true,contact,code:secret()},423)
  await web(exportFile,booked(code,4),423)
  await web('/portal/move',{code,revision:4,accept:false,confirmed:true},423)
  await desk(list,undefined,403)
  await admin(list,undefined,423)
  await admin(move,commit,423)
  await pool.query("UPDATE pilot_runs SET phase='closed' WHERE id=$1",[run])
  await transaction(pool,db=>audit(db,owner,'recovery.reviewed',randomUUID()))
  await desk(move,commit,409)
  assert.deepEqual(await desk(list),[])
  await web(exportFile,booked(code,4),404)
})
