// SPDX-License-Identifier: AGPL-3.0-only
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import {envelopeSchema,issueTicket,readLetter,responseSchema,sealAnswer,
  type Envelope,type Letter,type ResponseBody} from '../shared/home-network.js'
import type {NetworkSlot,NetworkThread,NetworkView} from '../shared/home-network-staff.js'
import {verifyCopy} from '../shared/portfolio-copy.js'
import {administrativeActor,effectivePermissionsSql} from './access.js'
import {requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,transaction} from './helpers.js'
import {insert,invitation,save,withdraw,type Invitation,type Row} from './home-network-store.js'
import {writeOnce} from './operations.js'
import {decodePatient,insertEntry} from './patients.js'
import {livePilot,pilotLock} from './pilot-state.js'
import {readPractice} from './practice.js'
import {identityCheck} from './record-identity.js'

const rights=['core.patients.read','core.records.read','core.records.write','core.calendar.read'] as const
const confirmed=z.literal(true)
const version=z.int().positive()
const selected={id:identifier,revision:version}
const answer=responseSchema.shape.answer.unwrap().omit({at:true})
const file=envelopeSchema.extend({format:z.literal('openhealth-question-v1')})
export const networkUpload=z.strictObject({file})
export const networkCommand=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('invite'),...selected,patientRevision:version,practice:z.string(),confirmed}),
  z.strictObject({action:z.literal('import'),id:identifier,file,confirmed}),
  z.strictObject({action:z.literal('withdraw'),...selected,confirmed}),
  z.strictObject({action:z.literal('answer'),...selected,answer,confirmed}),
  z.strictObject({action:z.literal('note'),...selected,content:z.string().trim().min(1).max(30000),reviewed:confirmed}),
  z.strictObject({action:z.literal('download'),...selected}),
])
const unavailable=()=>new ApiError(410,'Einladung oder Datei nicht verfügbar. Bitte bei der Praxis nachfragen.')
const conflict=()=>new ApiError(409,'Einladung, Termin oder Zuordnung geändert. Bitte aktualisieren und erneut prüfen.')
type Slot=Omit<NetworkSlot,'expires'> & {end:string,practitioner:string,expires:Date,eligible:boolean}
type Stored={item:Invitation,revision:number,recovered:boolean}

async function staff(db:PoolClient,req:Request) {
  await pilotLock(db,false)
  if(await livePilot(db)) throw new ApiError(423,'Terminfragen sind während der Pilotsimulation gesperrt.')
  const actor=await administrativeActor(db,req,'core.records.write')
  if(!rights.every(p=>can(actor,p))) throw new ApiError(403,'Rechte für Terminfragen fehlen.')
}

// Acquire locks in the same order as scheduling, with the invitation lock
// last. The public caller can address just one grant, never enumerate records.
async function context(db:PoolClient,patientId:string,only?:string) {
  await db.query('SELECT pg_advisory_xact_lock_shared(1103,1)')
  const practice=(await readPractice(db)).name
  const {rows:[row]}=await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1 FOR SHARE',[patientId])
  if(!row) throw new ApiError(404,'Akte nicht gefunden.')
  const person=decodePatient(row)
  const {rows:slots}=await db.query<Slot>(`SELECT id,revision,user_id AS practitioner,
      to_char(day,'YYYY-MM-DD') AS day,to_char(starts_at,'HH24:MI') AS time,to_char(ends_at,'HH24:MI') AS end,
      (day+8)::timestamp AT TIME ZONE 'Europe/Berlin' AS expires,
      status<>'completed' AND day BETWEEN today AND today+21 AS eligible
    FROM appointments CROSS JOIN (SELECT (clock_timestamp() AT TIME ZONE 'Europe/Berlin')::date AS today) d
    WHERE patient_id=$1 AND cancelled_at IS NULL AND day>=today-7 ORDER BY day,starts_at,id FOR SHARE OF appointments`,[patientId])
  const {rows}=await db.query<Row & {recovered:boolean}>(`SELECT e.id,e.patient_id,e.encrypted,e.revision,
    NOT EXISTS (SELECT 1 FROM audit_log a WHERE a.action='network.invited' AND a.entity_id=e.id::text
      AND a.chain_position>coalesce((SELECT max(chain_position) FROM audit_log WHERE action='recovery.reviewed'),0)) AS recovered
    FROM extension_records e WHERE feature='proxy' AND patient_id=$1 AND ($2::uuid IS NULL OR e.id=$2)
    ORDER BY e.id FOR UPDATE OF e`,[patientId,only])
  const records:Stored[]=[]
  for(const r of rows) {
    const item=invitation(r)
    if(item) records.push({item,revision:r.revision,recovered:r.recovered})
  }
  const {rows:active}=await db.query<{id:string}>(`SELECT id FROM users u WHERE id=ANY($1)
    AND active AND oidc_sub IS NOT NULL AND NOT (team_only OR coverage_only)
    AND $2::text[] <@ ${effectivePermissionsSql}`,[records.map(r=>r.item.issuer),rights])
  const issuers=new Set(active.map(a=>a.id))
  const {rows:[{now}]}=await db.query<{now:Date}>('SELECT clock_timestamp() AS now')
  const status=({item,recovered}:Stored):NetworkThread['status']=>{
    if(item.withdrawn || !item.code) return 'withdrawn'
    if(recovered) return 'recovered'
    const t=item.ticket
    if(Date.parse(t.expires)<=now.getTime()) return 'expired'
    if(!issuers.has(item.issuer) || practice!==t.practice || item.patientRevision!==person.revision ||
       !slots.some(s=>s.id===item.appointmentId && s.day===t.day && s.time===t.time &&
         s.practitioner===item.practitioner && s.end===item.end)) return 'changed'
    return 'active'
  }
  const pending=new Set(records.filter(r=>!r.item.incoming && status(r)==='active').map(r=>r.item.appointmentId))
  return {person,practice,slots:slots.filter(s=>s.eligible && !pending.has(s.id)),records,status,now:now.toISOString()}
}
type Context=Awaited<ReturnType<typeof context>>

async function listing(c:Context):Promise<NetworkView> {
  const threads:NetworkThread[]=[]
  for(const r of c.records) {
    const {id,ticket:{day,time,expires},incoming}=r.item
    const thread:NetworkThread={id,revision:r.revision,day,time,expires,status:c.status(r)}
    if(incoming) {
      const {letter,via,body,entryId}=incoming
      thread.incoming={question:letter.question,receivedAt:body.receivedAt,via,answer:body.answer,recorded:!!entryId}
      if(letter.attachment) {
        const {item,fingerprint}=await verifyCopy(letter.attachment)
        thread.incoming.attachment={item,fingerprint}
      }
    }
    threads.push(thread)
  }
  threads.sort((a,b)=>(b.day+b.time).localeCompare(a.day+a.time))
  return {practice:c.practice,patientRevision:c.person.revision,threads,
    slots:c.slots.map(({id,revision,day,time,expires})=>({id,revision,day,time,expires:expires.toISOString()}))}
}

// One immutable question per invitation. Replaying the same encrypted file
// returns the current encrypted receipt, even if the original HTTP reply was
// lost. Another payload, including a re-encryption, needs a fresh invitation.
async function receive(db:PoolClient,c:Context,file:Envelope,staffId?:string) {
  const r=c.records.find(r=>r.item.id===file.ticketId)
  if(!r || c.status(r)!=='active') throw unavailable()
  const item=r.item
  const digest=createHash('sha256').update(JSON.stringify(file)).digest('hex')
  const actor=staffId ?? item.issuer
  if(item.incoming) {
    if(item.incoming.digest!==digest) throw unavailable()
    await audit(db,actor,'network.retrieved',item.id,item.patientId)
    return {file:item.incoming.receipt}
  }
  let letter:Letter
  try {
    letter=await readLetter(item.ticket,item.code!,file)
    if(letter.attachment) {
      const {item:{subject}}=await verifyCopy(letter.attachment)
      if(subject.name!==c.person.firstName+' '+c.person.lastName || subject.birthDate!==c.person.birthDate)
        throw unavailable()
    }
  } catch {throw unavailable()}
  const body:ResponseBody={letterId:letter.id,receivedAt:c.now}
  const receipt=await sealAnswer(item.ticket,item.code!,body)
  item.incoming={via:staffId?'manual':'portal',digest,letter,body,receipt}
  await save(db,item,actor,staffId?'imported':'received')
  return {file:receipt}
}

export async function patientQuestion(db:PoolClient,value:unknown) {
  const {file}=networkUpload.parse(value)
  const {rows:[row]}=await db.query("SELECT patient_id FROM extension_records WHERE feature='proxy' AND id=$1",[file.ticketId])
  if(!row?.patient_id) throw unavailable()
  await db.query('SELECT pg_advisory_xact_lock_shared(1102,1)')
  return receive(db,await context(db,row.patient_id,file.ticketId),file)
}

async function apply(db:PoolClient,req:Request,patientId:string,input:z.infer<typeof networkCommand>) {
  await staff(db,req)
  const c=await context(db,patientId)
  const actor=req.user.id
  if(input.action==='invite') {
    const slot=c.slots.find(s=>s.id===input.id && s.revision===input.revision)
    if(!slot || c.person.revision!==input.patientRevision || c.practice!==input.practice) throw conflict()
    await identityCheck(db,req,c.person,undefined,patientId)
    const id=randomUUID(),code=randomBytes(32).toString('hex')
    const ticket=await issueTicket({id,practice:c.practice,day:slot.day,time:slot.time,expires:slot.expires.toISOString()},code)
    await insert(db,{kind:'network',id,patientId,patientRevision:c.person.revision,issuer:actor,
      appointmentId:slot.id,practitioner:slot.practitioner,end:slot.end,code,ticket})
    return {ticket,code}
  }
  if(input.action==='import') {
    if(input.id!==input.file.ticketId) throw unavailable()
    return receive(db,c,input.file,actor)
  }
  const r=c.records.find(r=>r.item.id===input.id)
  if(!r || r.revision!==input.revision) throw conflict()
  const item=r.item
  if(input.action==='withdraw') {
    if(item.withdrawn) throw conflict()
    await withdraw(db,item,actor)
    return {ok:true}
  }
  const record=item.incoming
  if(!record || c.status(r)!=='active') throw conflict()
  if(input.action==='download') {
    await audit(db,actor,'network.downloaded',item.id,patientId)
    return {file:record.receipt}
  }
  if(input.action==='answer') {
    if(record.body.answer) throw conflict()
    if(Date.parse(c.now)<Date.parse(record.body.receivedAt))
      throw new ApiError(409,'Systemzeit liegt vor dem Eingang. Bitte die Uhrzeit prüfen.')
    record.body.answer={...input.answer,at:c.now}
    record.receipt=await sealAnswer(item.ticket,item.code!,record.body)
    record.answeredBy=actor
    await save(db,item,actor,'answered')
    return {ok:true}
  }
  if(!record.body.answer || record.entryId) throw conflict()
  // Explicit clinical authorship only. Never copy the incoming text, attached
  // document, answer or agreed step into the chart or an exercise plan.
  const entry=await insertEntry(db,{patientId,authorId:actor,title:'Gesprächsnotiz zur Terminfrage',content:input.content})
  await audit(db,actor,'chart.entry.created',entry.id,patientId)
  record.entryId=entry.id
  await save(db,item,actor,'recorded')
  return {ok:true}
}

export function homeNetworkRouter(pool:Pool) {
  const router=Router()
  const path='/patients/:patientId/network'
  router.use(path,requireFeature('patientApp'),requirePermission(...rights))
  router.get(path,async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    const result=await transaction(pool,async db=>{
      await staff(db,req)
      const result=await listing(await context(db,patient))
      await audit(db,req.user.id,'network.viewed',patient,patient)
      return result
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post(path,async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    const input=networkCommand.parse(req.body)
    const run=(db:PoolClient)=>apply(db,req,patient,input)
    // Never cache secrets, receipts or invitations in the operation ledger.
    const ephemeral=['invite','import','download'].includes(input.action)
    const result=ephemeral?await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      return run(db)
    }):await writeOnce(req,pool,run,db=>staff(db,req))
    await checkReadSession(pool,req)
    res.json(result)
  })
  return router
}
