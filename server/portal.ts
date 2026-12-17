import {createHash,randomUUID,timingSafeEqual} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {appointmentFileSchema} from '../shared/household-office.js'
import {appointmentTypes} from '../shared/types.js'
import {matchesContact,portalHorizon,receiptDays,type PortalTime,type PortalBooking,type PortalBoard,type PortalContact,type PortalRequest,
  type PortalSlot,type PublicSlot,type Receipt,type RequestState} from '../shared/portal.js'
import {calendarDate,localTime,plusDays} from '../shared/dates.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,snapshotTransaction,transaction} from './helpers.js'
import {readJson,sealJson} from './data-protection.js'
import {decodePatient,newPatient} from './patients.js'
import {insertAppointment,lockBooking,updateBooking} from './appointments.js'
import {lockSchedule} from './modules/series.js'
import {practitionerSql} from './access.js'
import {writeOnce} from './operations.js'
import {day} from './calendar-day.js'
import {checkVisitTravel} from './visits.js'
import {checkSiteTravel} from './sites.js'
import {readPractice} from './practice.js'
import {livePilot,pilotLock} from './pilot-state.js'

const code=z.string().regex(/^[0-9a-f]{48}$/)
const receipt=z.strictObject({code})
const revision=z.int().positive()
const expected=z.strictObject({revision})
const checked=z.literal(true)
export const homeAppointment=z.strictObject({code,revision,status:z.enum(['booked','cancelled']),confirmed:checked})
export const moveResponse=z.strictObject({code,revision,accept:z.boolean(),confirmed:checked})
const change={revision,confirmed:checked,appointmentRevision:revision,patientRevision:revision}
export const moveCommand=z.discriminatedUnion('action',[
  z.strictObject({...change,action:z.literal('offer'),slotId:identifier}),
  z.strictObject({...change,action:z.literal('phone'),accept:z.boolean()}),
  z.strictObject({...change,action:z.literal('withdraw')}),
  z.strictObject({...change,action:z.literal('commit')}),
])
const response=expected.extend({accept:z.boolean()})
const confirm=expected.extend({patientId:identifier,patientRevision:revision,identityConfirmed:z.literal(true),seriesId:identifier.optional()})
const text=z.string().trim().min(1).max(100).regex(/^[^\p{Cc}\p{Cf}]+$/u)
const time=z.iso.time({precision:-1})
const publish=z.strictObject({userId:identifier,type:z.enum(appointmentTypes),room:text.or(z.literal('')),
  date:day,start:time,end:time}).refine(slot=>slot.start<slot.end)
const contact=z.strictObject({firstName:text,lastName:text,birthDate:newPatient.shape.birthDate,
  phone:z.string().trim().regex(/^[0-9+() /.-]{3,48}$/).refine(v=>v.replace(/\D/g,'').length>=3)})
const submit=receipt.extend({slotId:identifier,contact})
export const wishRequest=receipt.extend({contact,confirmed:checked,
  wish:z.strictObject({date:day,start:time,end:time}).refine(t=>t.start<t.end)})

type Window=z.infer<typeof publish> & {kind:'slot',state:PortalSlot['state']}
type Inquiry={
  kind:'request',channel:PortalRequest['channel'],contact:PortalContact,originalId:string,slotId:string,
  status:RequestState,hash:string,appointmentId?:string,wish?:PortalTime,
  move?:{slotId:string,agreed:boolean,actor:string,appointmentRevision:number,patientRevision:number},
}
type RecordRow={id:string,revision:number,createdAt:Date,patientId:string|null,encrypted:Buffer}
type Stored<T>=Omit<RecordRow,'encrypted'> & {value:T}
const columns='id,revision,created_at AS "createdAt",patient_id AS "patientId",encrypted'
const unavailable=()=>new ApiError(409,'Dieses Zeitfenster ist nicht mehr frei. Bitte einen anderen Termin wählen.')
const stale=()=>new ApiError(409,'Die Anfrage wurde bereits bearbeitet. Bitte neu laden.')
const invalid=()=>new ApiError(404,'Kein gültiger Abrufbeleg. Bitte bei der Praxis nachfragen.')
const pending=(state:RequestState)=>state==='requested' || state==='offered' || state==='agreed'
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')

// Separate UUID ranges let the unauthenticated list load only releases. A
// receipt is generated before the first send. Never store or log its secret.
function requestId(secret:string) {
  const h=digest('portal/request/'+secret)
  return ['b'+h.slice(1,8),h.slice(8,12),'4'+h.slice(13,16),'a'+h.slice(17,20),h.slice(20,32)].join('-')
}
function decode<T extends Window|Inquiry>({encrypted,...row}:RecordRow,kind:T['kind']):Stored<T> {
  const value=readJson<T>('extension/'+row.id,encrypted)
  if(value.kind!==kind) throw invalid()
  return {...row,value}
}
async function one<T extends Window|Inquiry>(db:PoolClient,id:string,kind:T['kind'],lock=false) {
  const {rows:[row]}=await db.query<RecordRow>(`SELECT ${columns} FROM extension_records
    WHERE feature='portal' AND id=$1`+(lock?' FOR UPDATE':''),[id])
  return row && decode<T>(row,kind)
}
async function save(db:PoolClient,row:Stored<Window|Inquiry>,patient?:string) {
  const result=await db.query(`UPDATE extension_records SET revision=revision+1,encrypted=$2,patient_id=coalesce($3,patient_id)
    WHERE id=$1 AND revision=$4 AND feature='portal'`,[row.id,sealJson('extension/'+row.id,row.value),patient,row.revision])
  if(!result.rowCount) throw stale()
  row.revision++
}
async function create<T extends Window|Inquiry>(db:PoolClient,id:string,value:T) {
  const {rows:[row]}=await db.query<RecordRow>(`INSERT INTO extension_records(id,feature,encrypted)
    VALUES($1,'portal',$2) RETURNING ${columns}`,[id,sealJson('extension/'+id,value)])
  return decode<T>(row,value.kind)
}
async function released(db:PoolClient) {
  const {rows}=await db.query<RecordRow>(`SELECT ${columns} FROM extension_records WHERE feature='portal'
    AND id>='a0000000-0000-0000-0000-000000000000' AND id<'b0000000-0000-0000-0000-000000000000'
    AND created_at>clock_timestamp()-interval '200 days'`)
  return rows.map(row=>decode<Window>(row,'slot')).sort((a,b)=>
    a.value.date.localeCompare(b.value.date)||a.value.start.localeCompare(b.value.start)||a.id.localeCompare(b.id))
}

function publicSlot({id,value:{date,start,end}}:Stored<Window>):PublicSlot {
  return {id,date,start,end}
}
function staffSlot(row:Stored<Window>,available:boolean):PortalSlot {
  const {userId,room,type,state}=row.value
  return {...publicSlot(row),userId,room,type,state,revision:row.revision,available}
}

// This projection is advisory. Only insertAppointment, under calendar locks,
// can turn a request into an actual booking.
async function free(db:PoolClient,slots:Stored<Window>[]) {
  const practice=await readPractice(db)
  const today=calendarDate(),now=localTime()
  const candidates=slots.filter(({value:s})=>{
    if(s.state!=='open'||s.date<today||(s.date===today && s.start<=now)) return false
    const hours=practice.hours[(new Date(s.date+'T12:00Z').getUTCDay()+6)%7]
    return !practice.enforceHours || hours.open && s.start>=hours.start && s.end<=hours.end
  }).map(({id,value:s})=>({id,staff:s.userId,room:s.room,day:s.date,starts:s.start,ends:s.end}))
  if(!candidates.length) return new Set<string>()
  const {rows}=await db.query<{id:string}>(`SELECT x.id FROM jsonb_to_recordset($1::jsonb)
    AS x(id uuid,staff uuid,room text,day date,starts time,ends time)
    JOIN users u ON u.id=x.staff WHERE u.active AND (${practitionerSql})
    AND NOT EXISTS (SELECT 1 FROM calendar_absences a WHERE a.user_id=x.staff AND x.day BETWEEN a.starts_on AND a.ends_on)
    AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.day=x.day AND a.cancelled_at IS NULL
      AND a.starts_at<x.ends AND a.ends_at>x.starts AND (a.user_id=x.staff OR (x.room<>'' AND lower(a.room)=lower(x.room))))`,
    [JSON.stringify(candidates)])
  const allowed=new Set(rows.map(r=>r.id))
  for(const slot of slots) {
    if(!allowed.has(slot.id)) continue
    try {
      await checkSiteTravel(db,practice,slot.value)
      await checkVisitTravel(db,slot.value)
    } catch(e) {
      if(!(e instanceof ApiError && e.status===409)) throw e
      allowed.delete(slot.id)
    }
  }
  return allowed
}
async function available(db:PoolClient,id:string) {
  const slot=await one<Window>(db,id,'slot',true)
  if(!slot || !(await free(db,[slot])).has(id)) throw unavailable()
  return slot
}

async function board(db:PoolClient):Promise<PortalBoard> {
  const slots=await released(db)
  const available=await free(db,slots)
  const {rows}=await db.query<RecordRow>(`SELECT ${columns} FROM extension_records WHERE feature='portal'
    AND id>='b0000000-0000-0000-0000-000000000000' AND id<'c0000000-0000-0000-0000-000000000000'
    AND created_at>clock_timestamp()-interval '200 days' ORDER BY created_at,id`)
  const requests:PortalRequest[]=[]
  for(const record of rows) {
    const {id,revision,createdAt,value}=decode<Inquiry>(record,'request')
    if(!pending(value.status)) continue
    const {channel,contact,originalId,slotId,status}=value
    requests.push({id,revision,createdAt:createdAt.toISOString(),channel,contact,originalId,slotId,status,
      ...(value.wish?{wish:value.wish}:{}),conflict:slotId!==id&&!available.has(slotId)})
  }
  return {slots:slots.map(s=>staffSlot(s,available.has(s.id))),requests}
}

async function identify(db:PoolClient,secret:string,lock=false) {
  const row=await one<Inquiry>(db,requestId(secret),'request',lock)
  if(!row || !timingSafeEqual(Buffer.from(row.value.hash),Buffer.from(digest(secret)))) throw invalid()
  // A restored receipt must not expose an obsolete booking decision.
  if((await db.query(`SELECT 1 FROM extension_records e WHERE e.id=$1 AND EXISTS
    (SELECT 1 FROM audit_log a WHERE a.action='recovery.reviewed' AND a.created_at>=e.created_at)`,[row.id])).rowCount) throw invalid()
  return row
}
async function status(db:PoolClient,row:Stored<Inquiry>):Promise<Receipt> {
  const {slotId,appointmentId}=row.value
  if(row.value.wish&&slotId===row.id){
    if(plusDays(row.value.wish.date,receiptDays)<calendarDate())throw invalid()
    return {status:row.value.status,revision:row.revision,slot:row.value.wish}
  }
  const slot=await one<Window>(db,slotId,'slot')
  if(!slot || plusDays(slot.value.date,receiptDays)<calendarDate()) throw invalid()
  const {date,start,end}=slot.value
  let state:Receipt['status']=row.value.status
  if(state==='booked') {
    // Match the exact patient and original appointment. Never return the
    // calendar row or a changed time, especially after reassignment.
    const {rows:[current]}=await db.query(`SELECT revision,status,cancelled_at IS NOT NULL AS cancelled,
      day=$3 AND starts_at=$4 AND ends_at=$5 AND user_id=$6 AND room=$7 AND type=$8 AS original
      FROM appointments WHERE id=$1 AND patient_id=$2 FOR SHARE`,
      [appointmentId,row.patientId,date,start,end,slot.value.userId,slot.value.room,slot.value.type])
    if(!current || current.cancelled) state='cancelled'
    else if(!current.original) state='changed'
    else if(row.value.move){
      const move=row.value.move
      const next=await one<Window>(db,move.slotId,'slot')
      const valid=await db.query('SELECT id FROM patients WHERE id=$1 AND revision=$2 FOR SHARE',
        [row.patientId,move.patientRevision])
      if(next && future(slot.value) && current.status==='planned' && current.revision===move.appointmentRevision && valid.rowCount){
        const {date:d,start:s,end:e}=next.value
        return {status:state,revision:row.revision,slot:{date,start,end},
          move:{slot:{date:d,start:s,end:e},agreed:move.agreed,available:(await free(db,[next])).has(next.id)}}
      }
      // A newer chart or calendar revision invalidates the offer. Keep
      // the original booking visible but never export two different
      // payloads for a single revision, or expose the stale proposed time.
      return {status:state,revision:row.revision,slot:{date,start,end},review:true}
    }
  } else if(pending(state) && !(await free(db,[slot])).has(slot.id)) state='conflict'
  return {status:state,revision:row.revision,slot:{date,start,end}}
}

async function submitRequest(db:PoolClient,input:z.infer<typeof submit>|z.infer<typeof wishRequest>,channel:Inquiry['channel'],actor?:string) {
  const id=requestId(input.code)
  await db.query('SELECT pg_advisory_xact_lock(1121,hashtext($1))',[id])
  // A free wish does not create a slot or reserve a calendar resource.
  // Its own request ID denotes "waiting for a concrete alternative".
  const wish='wish' in input?input.wish:undefined
  const slotId='slotId' in input?input.slotId:id
  const prior=await one<Inquiry>(db,id,'request')
  if(prior) {
    const previous=await identify(db,input.code)
    if(previous.value.channel!==channel || slotId!==previous.value.originalId ||
        JSON.stringify(wish)!==JSON.stringify(previous.value.wish)||
        JSON.stringify(input.contact)!==JSON.stringify(previous.value.contact)) throw stale()
    return status(db,previous)
  }
  if(wish) {
    if(wish.date>plusDays(calendarDate(),portalHorizon)||wish.date<calendarDate()||
        wish.date===calendarDate()&&wish.start<=localTime())
      throw new ApiError(400,'Den Wunsch höchstens 180 Tage im Voraus und vor Beginn des Zeitraums senden.')
  }else await available(db,slotId)
  const row=await create<Inquiry>(db,id,{kind:'request',channel,contact:input.contact,slotId,wish,
    originalId:slotId,status:'requested',hash:digest(input.code)})
  if(actor) await audit(db,actor,'portal.phone',id)
  return status(db,row)
}
async function editable(db:PoolClient,req:Request,revision:number) {
  const row=await one<Inquiry>(db,identifier.parse(req.params.id),'request',true)
  if(!row || revision!==row.revision || !pending(row.value.status)) throw stale()
  return row
}
async function respond(db:PoolClient,row:Stored<Inquiry>,input:z.infer<typeof response>) {
  if(row.revision!==input.revision || row.value.status!=='offered') throw stale()
  if(input.accept) await available(db,row.value.slotId)
  row.value.status=input.accept?'agreed':'withdrawn'
  await save(db,row)
  return status(db,row)
}

// A booking remains authoritative until staff commit a proposal accepted
// by this particular receipt holder. The request keeps the original slot
// during the offer, including after the person's consent.
function future({date,start}:Window) {
  return date>calendarDate() || date===calendarDate() && start>localTime()
}
function sameWindow(s:Window,a:{date:string,start:string,end:string,room:string,userId:string,type:string}) {
  return s.date===a.date && s.start===a.start && s.end===a.end && s.room===a.room && s.userId===a.userId && s.type===a.type
}
async function bookings(db:PoolClient):Promise<PortalBooking[]> {
  const slots=await released(db)
  const open=await free(db,slots)
  const index=new Map(slots.map(slot=>[slot.id,slot.value]))
  const {rows}=await db.query<RecordRow>(`SELECT ${columns} FROM extension_records
    WHERE feature='portal' AND patient_id IS NOT NULL AND created_at>clock_timestamp()-interval '200 days'
    AND NOT EXISTS (SELECT 1 FROM audit_log a WHERE a.action='recovery.reviewed' AND a.created_at>=extension_records.created_at)
    ORDER BY created_at,id`)
  const requests=rows.map(row=>decode<Inquiry>(row,'request'))
  const {rows:times}=await db.query(`SELECT a.id,a.patient_id,a.user_id AS "userId",a.room,a.type,
      to_char(a.day,'YYYY-MM-DD') AS date,to_char(a.starts_at,'HH24:MI') AS start,to_char(a.ends_at,'HH24:MI') AS end,
      a.revision,p.revision AS person,p.protected_data FROM appointments a JOIN patients p ON p.id=a.patient_id
      WHERE a.id=ANY($1::uuid[]) AND a.status='planned' AND a.cancelled_at IS NULL AND a.session_id IS NULL`,
    [requests.map(q=>q.value.appointmentId)])
  const byId=new Map(times.map(a=>[a.id,a]))
  const result:PortalBooking[]=[]
  for(const {id,revision,patientId,value} of requests) {
    const {channel,contact,slotId,move,appointmentId}=value
    const a=byId.get(appointmentId)
    const s=index.get(slotId)
    if(!a || !s || !future(s) || value.status!=='booked' || a.patient_id!==patientId || !sameWindow(s,a))continue
    if(!matchesContact(decodePatient({id:patientId!,revision:a.person,protected_data:a.protected_data}),contact))continue
    const booking:PortalBooking={id,revision,channel,contact,slotId,patientRevision:a.person,appointmentRevision:a.revision}
    if(move)booking.move={slotId:move.slotId,agreed:move.agreed,
      available:open.has(move.slotId)&&move.appointmentRevision===a.revision&&move.patientRevision===a.person}
    result.push(booking)
  }
  return result
}
async function answerMove(db:PoolClient,row:Stored<Inquiry>,revision:number,accept:boolean,staff?:string) {
  const move=row.value.move
  if(!move || move.agreed || row.revision!==revision || (staff&&row.value.channel!=='phone'))throw stale()
  const check=await status(db,row)
  if(!check.move) throw stale()
  if(accept){
    if(!check.move.available)throw unavailable()
    await available(db,move.slotId)
    move.agreed=true
  }else delete row.value.move
  await save(db,row)
  await audit(db,staff??move.actor,accept?'portal.move.agreed':'portal.move.rejected',row.id,row.patientId!)
  return status(db,row)
}
async function moveBooking(db:PoolClient,req:Request,input:z.infer<typeof moveCommand>) {
  const id=identifier.parse(req.params.id)
  const row=await one<Inquiry>(db,id,'request',true)
  if(!row||row.revision!==input.revision||row.value.status!=='booked'||!row.patientId||!row.value.appointmentId)throw stale()
  if((await db.query(`SELECT 1 FROM audit_log WHERE action='recovery.reviewed' AND created_at>=$1`,
    [row.createdAt])).rowCount)throw stale()
  const {appointmentId,move}=row.value
  const old=await one<Window>(db,row.value.slotId,'slot')
  if(!old||!future(old.value))throw stale()
  const target=input.action==='offer'?input.slotId:move?.slotId
  if(!target)throw stale()
  const slot=input.action==='withdraw'?undefined:await one<Window>(db,target,'slot',true)
  const patch=slot?{date:slot.value.date,start:slot.value.start,end:slot.value.end,room:slot.value.room,
    userId:slot.value.userId,type:slot.value.type}:undefined
  const current=await lockBooking(db,req,appointmentId,input.appointmentRevision,row.patientId,patch)
  const {rows:[patient]}=await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1 FOR SHARE',[row.patientId])
  if(!patient||patient.revision!==input.patientRevision||!matchesContact(decodePatient(patient),row.value.contact)||
    !sameWindow(old.value,current))throw stale()
  if(input.action==='withdraw') {
    delete row.value.move
  } else if(input.action==='phone') {
    await answerMove(db,row,input.revision,input.accept,req.user.id)
    return {revision:row.revision}
  } else {
    if(!slot || !patch || slot.value.type!==old.value.type ||
        slot.value.date===old.value.date && slot.value.start===old.value.start ||
        !(await free(db,[slot])).has(slot.id)) throw unavailable()
    if(input.action==='offer') {
      if(move) throw stale()
      row.value.move={slotId:slot.id,agreed:false,actor:req.user.id,
        patientRevision:input.patientRevision,appointmentRevision:input.appointmentRevision}
    } else {
      if(!move?.agreed||move.patientRevision!==input.patientRevision||
          move.appointmentRevision!==input.appointmentRevision)throw stale()
      await updateBooking(db,req,current,patch)
      slot.value.state='booked'
      old.value.state='closed'
      await save(db,slot)
      await save(db,old)
      row.value.slotId=slot.id
      delete row.value.move
    }
  }
  await save(db,row)
  await audit(db,req.user.id,'portal.move.'+input.action,id,row.patientId)
  return {revision:row.revision}
}
async function exportAppointment(db:PoolClient,input:z.infer<typeof homeAppointment>) {
  const row=await identify(db,input.code,true)
  const current=await status(db,row)
  if(!row.value.appointmentId||current.status!==input.status||row.revision!==input.revision||
    current.review||current.move&&!current.move.available)throw stale()
  // Stable per booking across exports, updates and key rotation. This is
  // neither a database key nor a capability accepted on any server route.
  const hash=digest('openhealth-home-appointment/'+input.code+'/'+row.value.appointmentId)
  const id=[hash.slice(0,8),hash.slice(8,12),'4'+hash.slice(13,16),'a'+hash.slice(17,20),hash.slice(20,32)].join('-')
  const cancelled=current.status==='cancelled'
  const next=current.move?.slot
  return appointmentFileSchema.parse({format:'openhealth-appointment-v1',synthetic:true,id,
    revision:row.revision+Number(cancelled),status:cancelled?'cancelled':next?'proposed':'confirmed',
    day:current.slot.date,time:current.slot.start,...(next?{proposal:{day:next.date,time:next.start}}:{})})
}

export function portalRouters(pool:Pool) {
  const portal=Router(),staff=Router()
  // Use READ COMMITTED even for reads. A snapshot taken before waiting for
  // a concurrent pilot start would miss that start after the lock is granted.
  function publicAccess<T>(run:(db:PoolClient)=>Promise<T>) {
    return transaction(pool,async db=>{
      await pilotLock(db,false)
      if(await livePilot(db)) throw new ApiError(423,'Der Zugang ist während der Pilotphase gesperrt.')
      return run(db)
    })
  }
  // Bound anonymous work on this single local test server. No IP addresses
  // are persisted. Public calls never renew a workstation session.
  let minute=0,reads=0,submissions=0
  portal.use((req,_res,next)=>{
    if(req.cookies?.openhealth_session || req.get('X-OpenHealth-Session') || req.get('Authorization'))
      throw new ApiError(403,'Bitte einen getrennten Browser ohne Praxisanmeldung verwenden.')
    const now=Math.floor(Date.now()/60000)
    if(now!==minute) {minute=now;reads=0;submissions=0}
    if(++reads>300 || ((req.path==='/requests'||req.path==='/wishes') && ++submissions>30)) throw new ApiError(429,'Bitte in einer Minute erneut versuchen.')
    next()
  })
  portal.get('/slots',async(_req,res)=>{
    res.json(await publicAccess(async db=>{
      const list=await released(db)
      const open=await free(db,list)
      return list.filter(s=>open.has(s.id)).map(publicSlot)
    }))
  })
  portal.post('/requests',async(req,res)=>{
    const input=submit.parse(req.body)
    res.status(201).json(await publicAccess(db=>submitRequest(db,input,'web')))
  })
  portal.post('/wishes',async(req,res)=>{
    const input=wishRequest.parse(req.body)
    res.status(201).json(await publicAccess(db=>submitRequest(db,input,'web')))
  })
  portal.post('/status',async(req,res)=>{
    const {code}=receipt.parse(req.body)
    res.json(await publicAccess(async db=>status(db,await identify(db,code,true))))
  })
  portal.post('/respond',async(req,res)=>{
    const input=response.extend({code}).parse(req.body)
    res.json(await publicAccess(async db=>respond(db,await identify(db,input.code,true),input)))
  })
  portal.post('/move',async(req,res)=>{
    const input=moveResponse.parse(req.body)
    res.json(await publicAccess(async db=>answerMove(db,await identify(db,input.code,true),input.revision,input.accept)))
  })
  portal.post('/appointment',async(req,res)=>{
    const input=homeAppointment.parse(req.body)
    res.json(await publicAccess(db=>exportAppointment(db,input)))
  })
  portal.use((_req,res)=>{res.status(404).json({error:'Unbekannte Portalaktion.'})})

  staff.use(requirePermission('core.patients.read','core.calendar.read','core.calendar.manage'),(req,_res,next)=>{
    if(req.user.teamOnly || req.user.coverageOnly) throw new ApiError(403,'Das Terminportal erfordert praxisweiten Zugriff.')
    next()
  })
  staff.get('/',async(req,res)=>{
    const result=await snapshotTransaction(pool,board)
    await checkReadSession(pool,req)
    res.json(result)
  })
  staff.get('/bookings',async(req,res)=>{
    const result=await publicAccess(bookings)
    await checkReadSession(pool,req)
    res.json(result)
  })
  staff.post('/requests/:id/move',async(req,res)=>{
    const input=moveCommand.parse(req.body)
    const check=async(db:PoolClient)=>{
      await pilotLock(db,false)
      if(await livePilot(db))throw new ApiError(423,'Umbuchungen sind während der Pilotphase gesperrt.')
    }
    res.json(await writeOnce(req,pool,async db=>{
      await check(db)
      return moveBooking(db,req,input)
    },check))
  })
  staff.post('/slots',async(req,res)=>{
    const input=publish.parse(req.body)
    if(input.date>plusDays(calendarDate(),portalHorizon)) throw new ApiError(400,'Zeitfenster höchstens 180 Tage im Voraus freigeben.')
    const result=await writeOnce(req,pool,async db=>{
      await db.query('SELECT pg_advisory_xact_lock(1122,1)')
      const existing=await released(db)
      if(existing.some(({value:s})=>s.state==='open' && s.date===input.date && s.start<input.end && s.end>input.start &&
         (s.userId===input.userId || input.room && s.room.toLowerCase()===input.room.toLowerCase())))
        throw new ApiError(409,'Eine andere Freigabe überschneidet sich mit diesem Zeitfenster.')
      const slot=await create<Window>(db,randomUUID().replace(/^./,'a'),{...input,kind:'slot',state:'open'})
      if(!(await free(db,[slot])).has(slot.id)) throw unavailable()
      await audit(db,req.user.id,'portal.published',slot.id)
      return staffSlot(slot,true)
    })
    res.status(201).json(result)
  })
  staff.post('/slots/:id/close',async(req,res)=>{
    const input=expected.parse(req.body)
    await writeOnce(req,pool,async db=>{
      const row=await one<Window>(db,identifier.parse(req.params.id),'slot',true)
      if(!row || row.value.state!=='open' || row.revision!==input.revision) throw unavailable()
      row.value.state='closed'
      await save(db,row)
      await audit(db,req.user.id,'portal.closed',row.id)
    })
    res.status(204).end()
  })
  staff.post('/phone',async(req,res)=>{
    const input=submit.parse(req.body)
    res.status(201).json(await writeOnce(req,pool,db=>submitRequest(db,input,'phone',req.user.id)))
  })
  const path='/requests/:id/'
  staff.post(path+'respond',async(req,res)=>{
    const input=response.parse(req.body)
    res.json(await writeOnce(req,pool,async db=>{
      const row=await editable(db,req,input.revision)
      if(row.value.channel!=='phone') throw stale()
      const answer=await respond(db,row,input)
      await audit(db,req.user.id,'portal.responded',row.id)
      return answer
    }))
  })
  for(const action of ['decline','counter']) {
    staff.post(path+action,async(req,res)=>{
      const input:{revision:number,slotId?:string}=(action==='counter'?expected.extend({slotId:identifier}):expected).parse(req.body)
      res.json(await writeOnce(req,pool,async db=>{
        const row=await editable(db,req,input.revision)
        if(input.slotId) {
          if(row.value.slotId===input.slotId) throw unavailable()
          await available(db,input.slotId)
          row.value.slotId=input.slotId
          row.value.status='offered'
        } else row.value.status='declined'
        await save(db,row)
        await audit(db,req.user.id,action==='counter'?'portal.counter':'portal.declined',row.id)
        return {revision:row.revision,status:row.value.status}
      }))
    })
  }
  staff.post(path+'accept',async(req,res)=>{
    const input=confirm.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      const row=await editable(db,req,input.revision)
      if(row.value.status==='offered'||row.id===row.value.slotId) throw new ApiError(409,'Zuerst die Antwort auf den Vorschlag abwarten.')
      const slot=await available(db,row.value.slotId)
      const {date,start,end,room,userId,type}=slot.value
      const {patientId,seriesId}=input
      if(seriesId) await lockSchedule(db,req.user,patientId,seriesId,type,date)
      const {rows:[person]}=await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1 FOR SHARE',[patientId])
      if(!person || person.revision!==input.patientRevision || !matchesContact(decodePatient(person),row.value.contact))
        throw new ApiError(409,'Zuordnung, Geburtsdatum oder Aktenstand stimmen nicht überein. Bitte erneut prüfen.')
      const apt=await insertAppointment(db,{patientId,seriesId,userId,date,start,end,room,type,status:'planned',notes:''})
      await audit(db,req.user.id,'appointment.created',apt.id,patientId)
      slot.value.state='booked'
      row.value.status='booked'
      row.value.appointmentId=apt.id
      await save(db,slot)
      await save(db,row,patientId)
      await audit(db,req.user.id,'portal.booked',row.id,patientId)
      return apt
    })
    res.status(201).json(result)
  })
  return {portal,staff}
}
