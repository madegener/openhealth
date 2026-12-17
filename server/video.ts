// SPDX-License-Identifier: AGPL-3.0-only
import {createHash, randomBytes} from 'node:crypto'
import {Router, type Request} from 'express'
import type {Pool, PoolClient} from 'pg'
import {z} from 'zod'
import {videoBilling, type VideoPhase, type VideoStatus} from '../shared/video.js'
import {calendarDate} from '../shared/dates.js'
import {allowedPatients} from './coverage.js'
import {ApiError, audit, checkReadSession, identifier, requirePermission, transaction} from './helpers.js'
import {writeOnce} from './operations.js'
import {insertEntry} from './patients.js'
import {livePilot, pilotLock} from './pilot-state.js'

type Room = {
  id:string, generation:string, state:VideoPhase, expires_at:Date, token_hash:string,
  guest_hash:string|null, host_hash:string|null, guest_ready:boolean, host_ready:boolean,
}
type Slot = {id:string, patient_id:string, revision:number, day:string}
type Exchange = {offer?:string, answer?:string}
const hash = (key:string)=>createHash('sha256').update(key).digest('hex')
const challenge = (room:Room)=>hash(room.generation+'/'+room.guest_hash).slice(0,6)
const denied = ()=>new ApiError(410,'Sitzung beendet oder Einladung nicht mehr gültig.')
const changed = ()=>new ApiError(409,'Der Termin oder Raum hat sich geändert. Bitte neu öffnen.')
const revision = z.int().positive()
const link = {room:identifier, generation:identifier}
const channel = {client:identifier}
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const description = z.string().startsWith('v=0').max(64000)
const common = [
  z.strictObject({action:z.literal('status')}),
  z.strictObject({action:z.literal('pause'), ...link}),
  z.strictObject({action:z.literal('connected'), ...link}),
] as const
const guestInput = z.strictObject({token,...channel,command:z.discriminatedUnion('action',[
  ...common, z.strictObject({action:z.literal('wait'),...link}),
  z.strictObject({action:z.literal('answer'), ...link, sdp:description}),
])})
const staffInput = z.strictObject({revision,...channel,command:z.discriminatedUnion('action',[
  ...common, z.strictObject({action:z.literal('invite')}),
  z.strictObject({action:z.literal('admit'), ...link, checked:z.literal(true), code:z.string().regex(/^[0-9a-f]{6}$/)}),
  z.strictObject({action:z.literal('offer'), ...link, sdp:description}),
  z.strictObject({action:z.enum(['revoke','callback','reschedule']), ...link}),
  z.strictObject({action:z.literal('complete'), ...link, confirmed:z.literal(true), minutes:z.int().min(1).max(480),
    billing:z.enum(videoBilling), note:z.string().trim().min(1).max(4000)}),
])})
type Command = z.infer<typeof guestInput>['command'] | z.infer<typeof staffInput>['command']

async function service(db:PoolClient, change=false) {
  if(process.env.SEED_DEMO!=='true') throw denied()
  await pilotLock(db,false)
  if(await livePilot(db)) throw new ApiError(423,'Der Videotest ist während eines Piloten gesperrt.')
  const {rows:[row]} = await db.query('SELECT enabled FROM video_service FOR '+(change?'UPDATE':'SHARE'))
  return row.enabled as boolean
}

// Offers and answers belong to one admission, never to the appointment or
// invitation itself. They stay in memory briefly, with no external ICE server.
class Negotiations {
  private calls = new Map<string, Exchange>()
  publish(id:string, side:keyof Exchange, sdp:string) {
    let pair=this.calls.get(id)
    if(!pair) {
      pair={}
      this.calls.set(id,pair)
      setTimeout(()=>this.calls.delete(id),60000).unref()
    }
    pair[side]=sdp
  }
  get(id:string) {return this.calls.get(id)}
}

async function currentRoom(db:PoolClient, slot:Slot) {
  const {rows:[room]}=await db.query<Room>(`SELECT * FROM video_rooms WHERE appointment_id=$1
    AND appointment_revision=$2 AND expires_at>clock_timestamp() FOR UPDATE`,[slot.id,slot.revision])
  return room
}

function state(room:Room|undefined, host:boolean, client:string, calls:Negotiations):VideoStatus {
  if(!room) return {phase:'empty'}
  const admitted=room.state==='admitted' && (host?room.host_hash:room.guest_hash)===client
  return {phase:room.state, room:room.id, generation:room.generation, expires:room.expires_at.toISOString(),
    ...(!host && room.state==='waiting' && room.guest_hash===client && {code:challenge(room)}),
    ...(admitted && {admitted:true, connected:room.host_ready && room.guest_ready,
      peer:calls.get(room.generation)?.[host?'answer':'offer']})}
}

async function transition(db:PoolClient, slot:Slot, room:Room, input:Command, client:string,
    calls:Negotiations, actor?:string):Promise<VideoStatus> {
  const host=!!actor
  if(!host && room.guest_hash && room.guest_hash!==client)
    throw new ApiError(409,'Der Zugang wird bereits in einem anderen Fenster genutzt.')
  if(input.action==='status') return state(room,host,client,calls)
  if(input.action==='invite' || input.room!==room.id || input.generation!==room.generation) throw changed()
  switch(input.action) {
    case 'wait':
      if(room.state!=='invited' && room.state!=='paused') throw changed()
      await db.query(`UPDATE video_rooms SET state='waiting', guest_hash=$2, generation=gen_random_uuid()
        WHERE id=$1`,[room.id,client])
      break
    case 'admit':
      if(room.state!=='waiting' || challenge(room)!==input.code)
        throw new ApiError(409,'Der Prüfcode passt nicht zum wartenden Gast.')
      await db.query(`UPDATE video_rooms SET state='admitted', host_hash=$2, generation=gen_random_uuid()
        WHERE id=$1`,[room.id,client])
      await audit(db,actor!,'video.admitted',slot.id,slot.patient_id)
      break
    case 'pause':
      if(room.state!=='admitted' && room.state!=='waiting') throw changed()
      await db.query(`UPDATE video_rooms SET state='paused', guest_hash=NULL, host_hash=NULL,
        generation=gen_random_uuid(), guest_ready=false, host_ready=false WHERE id=$1`,[room.id])
      if(actor) await audit(db,actor,'video.paused',slot.id,slot.patient_id)
      break
    case 'revoke':
    case 'callback':
    case 'reschedule':
      await db.query('DELETE FROM video_rooms WHERE id=$1',[room.id])
      await audit(db,actor!,input.action==='revoke'?'video.revoked':'video.'+input.action,slot.id,slot.patient_id)
      return {phase:'empty'}
    default: {
      if(room.state!=='admitted' || (host?room.host_hash:room.guest_hash)!==client) throw changed()
      const pair=calls.get(room.generation)
      if(input.action==='offer' || input.action==='answer') {
        if(input.action==='answer' && !pair?.offer) throw changed()
        if(pair?.[input.action] && pair[input.action]!==input.sdp) throw changed()
      } else if(input.action==='connected') {
        if(!pair?.offer || !pair.answer) throw changed()
        await db.query('UPDATE video_rooms SET '+(host?'host_ready':'guest_ready')+'=true WHERE id=$1',[room.id])
      } else if(input.action==='complete') {
        if(!room.host_ready || !room.guest_ready || slot.day>calendarDate())
          throw new ApiError(409,'Erst nach einem verbundenen Termin bis einschließlich heute abschließen.')
        const entry=await insertEntry(db,{patientId:slot.patient_id, authorId:actor!,
          title:'Videosprechstunde · Test', content:[
            'Gespräch per Video am '+slot.day.split('-').reverse().join('.')+' · '+input.minutes+' Minuten',
            'Abrechnung prüfen · '+input.billing+' · Keine Leistung gebucht.', '', input.note,
          ].join('\n')})
        // One transaction links and locks the appointment, clears the room via
        // trigger and writes the encrypted chart. No fee or quota side effects.
        await db.query(`UPDATE appointments SET video_entry_id=$1, status='completed',
          revision=revision+1 WHERE id=$2`,[entry.id,slot.id])
        await audit(db,actor!,'chart.entry.created',entry.id,slot.patient_id)
        await audit(db,actor!,'appointment.documented',slot.id,slot.patient_id)
        await audit(db,actor!,'video.completed',slot.id,slot.patient_id)
        return {phase:'completed'}
      }
    }
  }
  return state(await currentRoom(db,slot),host,client,calls)
}

async function assigned(db:PoolClient,req:Request,id:string,version:number) {
  const {rows:[slot]}=await db.query<Slot>(`SELECT id, patient_id, revision, to_char(day,'YYYY-MM-DD') AS day
    FROM appointments WHERE id=$1 AND user_id=$2 AND ($3::uuid[] IS NULL OR patient_id=ANY($3))
    AND series_id IS NULL AND session_id IS NULL AND cancelled_at IS NULL AND status<>'completed'
    FOR UPDATE`,[id,req.user.id,allowedPatients(req)])
  if(!slot) throw new ApiError(404,'Kein eigener offener Einzeltermin gefunden.')
  if(slot.revision!==version) throw changed()
  return slot
}

export function videoRouters(pool:Pool) {
  const guest=Router(), staff=Router(), calls=new Negotiations()
  guest.post('/video/guest',async(req,res)=>{
    const data=guestInput.parse(req.body)
    const result=await transaction(pool,async db=>{
      if(!await service(db)) throw denied()
      // Always lock the appointment first, matching calendar updates.
      const {rows:[slot]}=await db.query<Slot>(`SELECT a.id,a.patient_id,a.revision FROM appointments a
        JOIN video_rooms v ON v.appointment_id=a.id AND v.appointment_revision=a.revision
        WHERE v.token_hash=$1 AND a.cancelled_at IS NULL AND a.status<>'completed' FOR SHARE OF a`,[hash(data.token)])
      if(!slot) throw denied()
      const room=await currentRoom(db,slot)
      if(!room || room.token_hash!==hash(data.token)) throw denied()
      return transition(db,slot,room,data.command,hash(data.client),calls)
    })
    if(data.command.action==='answer') calls.publish(data.command.generation,'answer',data.command.sdp)
    res.json(result)
  })
  staff.use('/video',requirePermission('core.patients.read','core.calendar.read','core.calendar.manage','core.records.read','core.records.write'),
    (req,_res,next)=>{
      // Invitation secrets and temporary SDP must never enter saved_operations.
      if(req.get('Idempotency-Key')!==undefined) throw new ApiError(400,'Videozugänge werden nicht wiedergegeben.')
      next()
    })
  staff.get('/video/service',async(req,res)=>{
    const enabled=await transaction(pool,db=>service(db))
    await checkReadSession(pool,req)
    res.json({enabled})
  })
  staff.put('/video/service',requirePermission('core.practice.manage'),async(req,res)=>{
    const {enabled}=z.strictObject({enabled:z.boolean()}).parse(req.body)
    await writeOnce(req,pool,async db=>{
      if(await service(db,true)===enabled) return
      await db.query('UPDATE video_service SET enabled=$1',[enabled])
      if(!enabled) await db.query('DELETE FROM video_rooms')
      await audit(db,req.user.id,enabled?'video.enabled':'video.disabled','video')
    })
    res.json({enabled})
  })
  staff.post('/video/rooms/:id',async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const data=staffInput.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      if(!await service(db)) throw denied()
      const slot=await assigned(db,req,id,data.revision)
      const room=await currentRoom(db,slot)
      const client=hash(req.sessionId+'/'+data.client)
      if(data.command.action==='invite') {
        if(room) return state(room,true,client,calls)
        const invitation=randomBytes(32).toString('base64url')
        await db.query('DELETE FROM video_rooms WHERE appointment_id=$1',[id])
        await db.query('INSERT INTO video_rooms(appointment_id,appointment_revision,token_hash) VALUES ($1,$2,$3)',
          [id,slot.revision,hash(invitation)])
        await audit(db,req.user.id,'video.invited',id,slot.patient_id)
        return {...state(await currentRoom(db,slot),true,client,calls),invitation}
      }
      if(!room && data.command.action==='status') return {phase:'empty'}
      if(!room) throw changed()
      return transition(db,slot,room,data.command,client,calls,req.user.id)
    })
    // Publish only after writeOnce has rechecked the staff session and pilot.
    if(data.command.action==='offer') calls.publish(data.command.generation,'offer',data.command.sdp)
    res.json(result)
  })
  return {guest,staff}
}
