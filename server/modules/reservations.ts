// SPDX-License-Identifier: AGPL-3.0-only
import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../../shared/access.js'
import {formPermission,type ModuleManifest} from '../../shared/modules.js'
import {bookingStates,reserve,SeatError,type SeatAction,type SeatState,type Slot} from '../../shared/reservations.js'
import type {User} from '../../shared/types.js'
import {readJson} from '../data-protection.js'
import {ApiError,audit,checkReadSession,identifier,requirePatient,requirePermission,transaction} from '../helpers.js'
import {writeOnce} from '../operations.js'
import {decodePatient} from '../patients.js'
import {activeModule,insertModuleEntry} from './entries.js'

// One resource per module and local wall-clock minute, with no free-text
// spelling variants or client-supplied capacity, owner, position or result.
const slotTime=z.iso.datetime({local:true,precision:-1}).length(16)
const booking=z.strictObject({slot:slotTime,capacity:z.int().min(1).max(100),status:z.enum(bookingStates)})
export const reservationRequest=z.discriminatedUnion('action',[
  z.strictObject({slot:slotTime,action:z.enum(['book','wait'])}),
  z.strictObject({slot:slotTime,action:z.enum(['cancel','promote']),previous:identifier}),
])
type Rules=NonNullable<ModuleManifest['reservations']>
type Ledger={state:SeatState,current:Map<string,NonNullable<Slot['own']>>}
const empty=():Ledger=>({state:{booked:[],waiting:[]},current:new Map()})
const invalid=()=>new ApiError(409,'Die Platzvergabe ist widersprüchlich. Bitte den Verlauf prüfen.')

function access(user:User,manifest:ModuleManifest,write:boolean) {
  if (!manifest.reservations) throw new ApiError(409,'Dieses Modul bietet keine Platzvergabe an.')
  if (!can(user,formPermission(manifest.id,'booking','read')) ||
      (write && !can(user,formPermission(manifest.id,'booking','write'))))
    throw new ApiError(403,'Kein Zugriff auf die Platzvergabe.')
  return manifest.reservations
}

async function lock(db:PoolClient,id:string,slot:string) {
  // At READ COMMITTED, a *subsequent* SELECT sees the previous writer's
  // commit, even for an empty slot. Deactivation waits on activeModule.
  await db.query('SELECT pg_advisory_xact_lock(1160,hashtext(current_schema()||$1))',[id+'/'+slot])
}

type Row={id:string,patient_id:string,author_id:string,protected_data:Buffer,chain_position:string|null}
async function ledger(db:PoolClient,id:string,rules:Rules) {
  // Only decrypt the booking form. Use the signed event order rather than
  // timestamps, which can run backwards during a clock correction or restore.
  const {rows}=await db.query<Row>(`SELECT e.id,e.patient_id,e.author_id,e.protected_data,a.chain_position
    FROM module_entries e LEFT JOIN audit_log a ON a.action='module.entry.created'
      AND a.entity_id=e.id::text AND a.patient_id=e.patient_id AND a.user_id=e.author_id
    WHERE e.module_id=$1 AND e.form_id='booking' ORDER BY a.chain_position`,[id])
  const slots=new Map<string,Ledger>()
  const actions:Record<typeof bookingStates[number],SeatAction>={
    'Gebucht':'book','Warteliste':'wait','Abgesagt':'cancel','Nachgerückt':'promote',
  }
  for(const row of rows) {
    const person=row.patient_id
    const values=booking.safeParse(readJson(['module',person,row.author_id,id,'booking',row.id].join('/'),row.protected_data))
    if(!row.chain_position || !values.success || values.data.capacity!==rules.capacity) throw invalid()
    const {slot,status}=values.data
    const item=slots.get(slot)??empty()
    const result=advance(item.state,actions[status],person,rules)
    if(result.status!==status) throw invalid()
    item.state=result.state
    if(status==='Abgesagt') item.current.delete(person)
    else item.current.set(person,{id:row.id,status})
    slots.set(slot,item)
  }
  return slots
}

function advance(state:SeatState,action:SeatAction,person:string,rules:Rules) {
  try {return reserve(state,action,person,rules.capacity,rules.waitlist)}
  catch(e) {
    if(e instanceof SeatError) throw new ApiError(409,e.message)
    throw e
  }
}

// Called after the ordinary form parser and same-chart reference checks.
// Feedback races with cancellations under the same lock as bookings.
export async function validateFeedback(db:PoolClient,manifest:ModuleManifest,patient:string,entryId:string) {
  const {rows:[row]}=await db.query<Row>(`SELECT id,author_id,protected_data FROM module_entries
    WHERE module_id=$1 AND patient_id=$2 AND form_id='booking' AND id=$3`,[manifest.id,patient,entryId])
  if(!row || !manifest.reservations) throw invalid()
  const {slot}=booking.parse(readJson(['module',patient,row.author_id,manifest.id,'booking',row.id].join('/'),row.protected_data))
  await lock(db,manifest.id,slot)
  const current=(await ledger(db,manifest.id,manifest.reservations)).get(slot)?.current.get(patient)
  if(current?.id!==entryId || current.status==='Warteliste')
    throw new ApiError(409,'Rückmeldungen sind nur für eine bestätigte, aktuelle Buchung möglich.')
}

export function reservationRouter(pool:Pool) {
  const router=Router()
  const base='/:id/patients/:patientId/reservations'
  const patients=requirePermission('core.patients.read')
  router.get(base,patients,async(req,res)=>{
    const {id}=req.params
    const patient=identifier.parse(req.params.patientId)
    const slots=await transaction(pool,async db=>{
      const rules=access(req.user,await activeModule(db,id,'entries:read'),false)
      await requirePatient(db,patient)
      const records=await ledger(db,id,rules)
      await audit(db,req.user.id,'module.reservations.viewed',id,patient)
      return Array.from(records,([slot,{state,current}]):Slot=>{
        const own=current.get(patient)
        const position=state.waiting.indexOf(patient)+1
        return {slot,capacity:rules.capacity,booked:state.booked.length,waiting:state.waiting.length,
          ...(own && {own:{...own,...(position && {position})}})}
      }).sort((a,b)=>a.slot.localeCompare(b.slot))
    })
    await checkReadSession(pool,req)
    res.json({slots})
  })
  // A separate, audited lookup instead of including other people in the chart.
  router.get('/:id/reservations/openings',patients,async(req,res)=>{
    const {id}=req.params
    if(req.user.teamOnly || req.user.coverageOnly) throw new ApiError(403,'Praxisweiter Zugang erforderlich.')
    const result=await transaction(pool,async db=>{
      const rules=access(req.user,await activeModule(db,id,'entries:read'),true)
      const next=[]
      for(const [slot,{state}] of await ledger(db,id,rules)) {
        if(state.booked.length>=rules.capacity || !state.waiting.length) continue
        const {rows:[row]}=await db.query('SELECT id,protected_data FROM patients WHERE id=$1',[state.waiting[0]])
        const {id:patientId,firstName,lastName,birthDate}=decodePatient(row)
        await audit(db,req.user.id,'module.waiting.viewed',id,patientId)
        next.push({slot,patient:{id:patientId,firstName,lastName,birthDate}})
      }
      return next.sort((a,b)=>a.slot.localeCompare(b.slot))
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post(base,patients,async(req,res)=>{
    const {id}=req.params
    const patient=identifier.parse(req.params.patientId)
    const input=reservationRequest.parse(req.body)
    const check=async(db:PoolClient)=>{
      const rules=access(req.user,await activeModule(db,id,'entries:write'),true)
      await requirePatient(db,patient)
      return rules
    }
    const result=await writeOnce(req,pool,async db=>{
      const rules=await check(db)
      await lock(db,id,input.slot)
      const item=(await ledger(db,id,rules)).get(input.slot)??empty()
      if('previous' in input && item.current.get(patient)?.id!==input.previous)
        throw new ApiError(409,'Die Anmeldung hat sich geändert. Bitte neu laden.')
      const {status}=advance(item.state,input.action,patient,rules)
      return insertModuleEntry(db,req.user,id,patient,'booking',{slot:input.slot,capacity:rules.capacity,status})
    },check)
    res.status(201).json(result)
  })
  return router
}
