import { allowedPatients } from './coverage.js'
import { writeOnce } from './operations.js'
import { randomUUID } from 'node:crypto'
import { Router, type Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { appointmentTypes, type Appointment, type NewAppointment } from '../shared/types.js'
import { maxBookings, maxInterval, repeatDates } from '../shared/calendar.js'
import { readJson, sealJson } from './data-protection.js'
import { bookWaiting, calendarRouter, lockPractitioner } from './calendar.js'
import {waitingRouter} from './waiting.js'
import { day } from './calendar-day.js'
import { lockSchedule } from './modules/series.js'
import {migrations} from './schema.js'
import {checkVisitTravel} from './visits.js'
import { checkSiteTravel,checkAssignment } from './sites.js'
import { requireFeature } from './features.js'
import {withdrawForAppointment} from './home-network-store.js'
import { clock,minutes } from '../shared/dates.js'
import { readPractice,validateSlot } from './practice.js'
import { transaction, checkReadSession, ApiError, audit, identifier, requirePatient, requirePermission } from './helpers.js'

const time = z.iso.time({ precision: -1 })
const period = z.object({ from: day, to: day }).refine(range => range.from <= range.to, {
  error: 'Das Ende des Zeitraums liegt vor dem Beginn.',
})
const appointmentInput = z.strictObject({
  patientId: identifier,
  userId: identifier,
  date: day,
  start: time,
  end: time,
  type: z.enum(appointmentTypes),
  room: z.string().trim().max(100).regex(/^[^\0]*$/),
  notes: z.string().trim().max(2000),
  status: z.enum(['planned', 'arrived', 'completed']),
})
const newAppointment = appointmentInput.extend({
  room: appointmentInput.shape.room.default(''),
  notes: appointmentInput.shape.notes.default(''),
  status: appointmentInput.shape.status.default('planned'),
  seriesId: identifier.optional(),
})
const single = newAppointment.extend({replacesId:identifier.optional(),waitlistId:identifier.optional()})
const repeat = newAppointment.extend({
  count:z.int().min(2).max(maxBookings), intervalWeeks:z.int().min(1).max(maxInterval),
})
const version = z.int().positive()
const appointmentPatch = appointmentInput.partial().extend({revision:version}).refine(fields => Object.keys(fields).length > 1)
const cancel = z.strictObject({revision:version,reason:z.string().trim().min(1).max(500)})

const appointmentFields = (video: boolean) => `id, revision, patient_id AS "patientId", user_id AS "userId", to_char(day, 'YYYY-MM-DD') AS date,
  to_char(starts_at, 'HH24:MI') AS start, to_char(ends_at, 'HH24:MI') AS "end", type, room, protected_data, status,
  series_id AS "seriesId",replaces_id AS "replacesId",(session_id IS NOT NULL${video ? ' OR video_entry_id IS NOT NULL' : ''}) AS locked,
  cancelled_at AS "cancelledAt",cancelled_by AS "cancelledBy",cancellation_reason`
export const fields = appointmentFields(true)

export type StoredAppointment = Omit<Appointment,'notes'|'seriesId'|'replacesId'|'locked'|'cancelledAt'|'cancelledBy'|'cancellationReason'> & {
  protected_data:Buffer,seriesId:string|null,replacesId:string|null,locked:boolean,
  cancelledAt:Date|null,cancelledBy:string|null,cancellation_reason:Buffer|null,
}
export function decode({protected_data,seriesId,replacesId,locked,cancelledAt,cancelledBy,cancellation_reason,...row}:StoredAppointment):Appointment {
  return {...row,notes:readJson<string>('appointment/'+row.patientId+'/'+row.id,protected_data),
    ...(seriesId && {seriesId}),...(replacesId && {replacesId}),...(locked && {locked:true as const}),
    ...(cancelledAt && {cancelledAt:cancelledAt.toISOString(),cancelledBy:cancelledBy!,
      cancellationReason:readJson<string>('cancellation/'+row.patientId+'/'+row.id,cancellation_reason!)}),
  }
}

export async function seriesAppointments(db:PoolClient,seriesId:string):Promise<Appointment[]> {
  const {rows}=await db.query<StoredAppointment>(`SELECT ${fields} FROM appointments WHERE series_id=$1 ORDER BY day,starts_at,id`,[seriesId])
  return rows.map(decode)
}

async function checkAvailability(db: PoolClient, input: NewAppointment, id: string) {
  const { patientId, userId, date, start, end, room } = input
  if (end <= start) throw new ApiError(400, 'Das Ende muss nach dem Beginn liegen.')
  await requirePatient(db, patientId)
  await lockPractitioner(db,userId)
  await db.query('SELECT pg_advisory_xact_lock_shared(1103,1)')
  await validateSlot(db, input)
  const absence = await db.query(`SELECT 1 FROM calendar_absences
    WHERE user_id=$1 AND $2 BETWEEN starts_on AND ends_on LIMIT 1`,[userId,date])
  if (absence.rowCount) throw new ApiError(409,'Die Behandlungsperson ist an diesem Tag abwesend.')

  // Serialize writes to one day so concurrent bookings cannot both pass the
  // conflict check. The next statement observes the preceding commit.
  await db.query('SELECT pg_advisory_xact_lock(1101, hashtext($1))', [date])
  const { rows: [conflict] } = await db.query(`
    SELECT user_id = $1 AS staff, patient_id = $2 AS patient FROM appointments
    WHERE day = $3 AND starts_at < $4 AND ends_at > $5 AND id <> $6 AND cancelled_at IS NULL
      AND (user_id = $1 OR patient_id = $2 OR ($7 <> '' AND lower(room) = lower($7)))
    LIMIT 1`, [userId, patientId, date, end, start, id, room])
  if (conflict?.patient) throw new ApiError(409, 'Für diesen Patienten besteht bereits ein Termin in diesem Zeitraum.')
  if (conflict?.staff) throw new ApiError(409, 'Die Behandlungsperson ist in diesem Zeitraum bereits gebucht.')
  if (conflict) throw new ApiError(409, 'Der Raum ist in diesem Zeitraum bereits belegt.')
  // Historical migrations can seed appointments before the visits table exists.
  if(migrations.length>=16) await checkVisitTravel(db,input,id)
  await checkSiteTravel(db,await readPractice(db),input,id)
}

export async function insertAppointment(db: PoolClient, input: NewAppointment, id: string = randomUUID()) {
  await checkAvailability(db, input, id)
  const { patientId, userId, date, start, end, type, room, notes, status, seriesId, replacesId } = input
  const { rows } = await db.query<StoredAppointment>(`
    INSERT INTO appointments (id, patient_id, user_id, day, starts_at, ends_at, type, room, protected_data, status, series_id, replaces_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING ${appointmentFields(migrations.length >= 18)}`,
  [id, patientId, userId, date, start, end, type, room, sealJson('appointment/'+patientId+'/'+id,notes), status, seriesId, replacesId])
  return decode(rows[0])
}

// The module takes its series lock before the appointment lock when signing
// documentation. Match that order on every edit. Links cannot be reassigned.
async function editable(db:PoolClient,req:Request,id:string,revision:number,patch?:Partial<NewAppointment>) {
  const values=[id,allowedPatients(req)]
  const scope='WHERE id=$1 AND ($2::uuid[] IS NULL OR patient_id=ANY($2))'
  const {rows:[link]}=await db.query('SELECT series_id,patient_id FROM appointments '+scope,values)
  if (link?.series_id) await lockSchedule(db,req.user,link.patient_id,link.series_id,patch?.type,patch?.date)
  const {rows:[current]}=await db.query<StoredAppointment>(`SELECT ${fields} FROM appointments ${scope} FOR UPDATE`,values)
  if (!current) throw new ApiError(404,'Termin nicht gefunden.')
  if (current.cancelledAt) throw new ApiError(409,'Dieser Termin wurde bereits abgesagt.')
  if (current.locked) throw new ApiError(409,'Eine Dokumentation ist bereits zugeordnet. Der Termin bleibt erhalten.')
  if (current.revision !== revision) throw new ApiError(409,'Der Termin wurde inzwischen geändert.',decode(current))
  if (patch?.patientId && patch.patientId!==current.patientId && await imported(db,id)) {
    throw new ApiError(409,'Bei übernommenen Terminen ist die Zuordnung unveränderlich. Bitte absagen und neu planen.')
  }
  return decode(current)
}

// Portal moves use the same series lock, conflict checks, audit and
// invitation withdrawal as edits in the calendar. No second booking.
export async function lockBooking(db:PoolClient,req:Request,id:string,revision:number,patientId:string,
    patch?:Partial<NewAppointment>) {
  const current=await editable(db,req,id,revision,patch)
  if(current.patientId!==patientId || current.status!=='planned')
    throw new ApiError(409,'Der Termin kann nicht umgebucht werden.')
  return current
}

export async function updateBooking(db:PoolClient,req:Request,current:Appointment,patch:Partial<NewAppointment>) {
  const id=current.id
  const input = { ...current, ...patch }
  if ((current.seriesId || current.replacesId) && input.patientId!==current.patientId) {
    throw new ApiError(409,'Die Person eines verknüpften Termins kann nicht gewechselt werden.')
  }
  await checkAvailability(db, input, id)
  const { patientId, userId, date, start, end, type, room, notes, status } = input
  const { rows: [updated] } = await db.query<StoredAppointment>(`
    UPDATE appointments SET patient_id = $2, user_id = $3, day = $4, starts_at = $5, ends_at = $6,
      type = $7, room = $8, protected_data = $9, status = $10, revision = revision + 1 WHERE id = $1 RETURNING ${fields}`,
  [id, patientId, userId, date, start, end, type, room, sealJson('appointment/'+patientId+'/'+id,notes), status])
  await audit(db, req.user.id, 'appointment.updated', id, updated.patientId)
  if(patientId!==current.patientId || userId!==current.userId || date!==current.date ||
     start!==current.start || end!==current.end)
    await withdrawForAppointment(db,current.patientId,id,req.user.id)
  return decode(updated)
}

async function imported(db:PoolClient,id:string) {
  return (await db.query("SELECT 1 FROM import_records WHERE kind='appointment' AND target_id=$1 LIMIT 1",[id])).rowCount
}

async function checkReplacement(db:PoolClient,{patientId,seriesId,replacesId}:NewAppointment) {
  const result=await db.query(`SELECT id FROM appointments WHERE id=$1 AND patient_id=$2
    AND series_id IS NOT DISTINCT FROM $3::uuid AND cancelled_at IS NOT NULL FOR UPDATE`,[replacesId,patientId,seriesId])
  if(!result.rowCount) throw new ApiError(400,'Der Ersatztermin muss zur selben Person und Serie wie die Absage gehören.')
  const existing=await db.query('SELECT 1 FROM appointments WHERE replaces_id=$1',[replacesId])
  if(existing.rowCount) throw new ApiError(409,'Zu dieser Absage ist bereits ein Ersatztermin eingetragen.')
}

export function appointmentRouter(pool: Pool) {
  const router = Router()
  const manage = requirePermission('core.patients.read', 'core.calendar.read', 'core.calendar.manage')
  router.use('/appointments', calendarRouter(pool),waitingRouter(pool,insertAppointment))
  router.post('/appointments/suggest',manage,requireFeature('sites'),async(req,res)=>{
    const input=appointmentInput.pick({patientId:true,userId:true,room:true,date:true,start:true,end:true}).parse(req.body)
    const duration=minutes(input.end)-minutes(input.start)
    if(duration<=0) throw new ApiError(400,'Bitte die Termindauer prüfen.')
    const result=await transaction(pool,async db=>{
      const plan=await readPractice(db)
      if(plan.travelMinutes===undefined) throw new ApiError(409,'Standortplanung zuerst einrichten.')
      const branch=checkAssignment(plan,input)
      await requirePatient(db,input.patientId)
      await lockPractitioner(db,input.userId)
      const hours=plan.hours[(new Date(input.date+'T12:00Z').getUTCDay()+6)%7]
      if(plan.enforceHours && !hours.open) throw new ApiError(409,'An diesem Tag ist geschlossen.')
      const until=plan.enforceHours?minutes(hours.end):1439
      const start=Math.max(minutes(input.start),plan.enforceHours?minutes(hours.start):0)
      const {rows}=await db.query<{start:string,end:string,room:string,staff:boolean}>(`
        SELECT to_char(starts_at,'HH24:MI') AS start,to_char(ends_at,'HH24:MI') AS "end",room,user_id=$1 AS staff
        FROM appointments WHERE day=$2 AND cancelled_at IS NULL
          AND (user_id=$1 OR patient_id=$3 OR lower(room)=lower($4)) ORDER BY starts_at`,
        [input.userId,input.date,input.patientId,input.room])
      const busy=rows.map(r=>{
        const gap=r.staff && !branch.rooms.some(room=>r.room.toLowerCase()===room.toLowerCase()) ? plan.travelMinutes! : 0
        return {start:minutes(r.start)-gap,end:minutes(r.end)+gap}
      })
      if((await db.query('SELECT 1 FROM calendar_absences WHERE user_id=$1 AND $2 BETWEEN starts_on AND ends_on',[input.userId,input.date])).rowCount)
        throw new ApiError(409,'Die Behandlungsperson ist an diesem Tag abwesend.')
      for(let at=start;at+duration<=until;at+=5){
        if(busy.some(b=>at<b.end && at+duration>b.start)) continue
        const slot={...input,start:clock(at),end:clock(at+duration)}
        try {await checkVisitTravel(db,slot)} catch(e) {if(e instanceof ApiError && e.status===409) continue;throw e}
        // A suggestion is provisional. The actual booking always rechecks the day.
        return {start:slot.start,end:slot.end,location:branch.name}
      }
      throw new ApiError(409,'An diesem Tag ist kein passender Zeitraum mehr frei.')
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.get('/patients/:id/appointments', requirePermission('core.patients.read', 'core.calendar.read'), async (req, res) => {
    const patientId = identifier.parse(req.params.id)
    await requirePatient(pool, patientId)
    const { rows } = await pool.query<StoredAppointment>(`
      SELECT ${fields} FROM appointments WHERE patient_id = $1 ORDER BY day DESC, starts_at DESC, id`, [patientId])
    await checkReadSession(pool,req)
    res.json(rows.map(decode))
  })

  router.get('/appointments', requirePermission('core.patients.read', 'core.calendar.read'), async (req, res) => {
    const { from, to } = period.parse(req.query)
    const { rows } = await pool.query<StoredAppointment>(`
      SELECT ${fields} FROM appointments WHERE day BETWEEN $1 AND $2 AND cancelled_at IS NULL
      AND ($3::uuid[] IS NULL OR patient_id=ANY($3)) ORDER BY day, starts_at, id`, [from, to, allowedPatients(req)])
    await checkReadSession(pool,req)
    res.json(rows.map(decode))
  })

  router.post('/appointments', manage, async (req, res) => {
    const {waitlistId,...input} = single.parse(req.body)
    if(input.status!=='planned' && (input.seriesId || input.replacesId || waitlistId)) throw new ApiError(400,'Bitte zunächst als geplant eintragen.')
    const result = await writeOnce(req,pool, async db => {
      if(input.seriesId) await lockSchedule(db,req.user,input.patientId,input.seriesId,input.type,input.date)
      if(input.replacesId) await checkReplacement(db,input)
      if(waitlistId) await bookWaiting(db,req,waitlistId,input)
      const appointment = await insertAppointment(db, input)
      await audit(db, req.user.id, 'appointment.created', appointment.id, appointment.patientId)
      return appointment
    })
    res.status(201).json(result)
  })

  router.post('/appointments/repeat',manage,async(req,res)=>{
    const {count,intervalWeeks,...input}=repeat.parse(req.body)
    if (input.status!=='planned') throw new ApiError(400,'Wiederholungen müssen als geplant eingetragen werden.')
    const dates=repeatDates(input.date,count,intervalWeeks)
    if (dates.some(d=>!day.safeParse(d).success)) throw new ApiError(400,'Die Terminfolge liegt außerhalb des gültigen Datumsbereichs.')
    const result=await writeOnce(req,pool,async db=>{
      if(input.seriesId) await lockSchedule(db,req.user,input.patientId,input.seriesId,input.type,input.date)
      const appointments:Appointment[]=[]
      for (const date of dates) {
        try {
          const apt=await insertAppointment(db,{...input,date})
          await audit(db,req.user.id,'appointment.created',apt.id,input.patientId)
          appointments.push(apt)
        } catch(e) {
          if (e instanceof ApiError && e.status===409) {
            throw new ApiError(409,date.split('-').reverse().join('.')+' · '+e.message+' Kein Termin der Folge wurde angelegt.')
          }
          throw e
        }
      }
      return appointments
    })
    res.status(201).json(result)
  })

  router.post('/appointments/:id/cancel',manage,async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const {revision,reason}=cancel.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      const current=await editable(db,req,id,revision)
      const protectedReason=sealJson('cancellation/'+current.patientId+'/'+id,reason)
      const {rows:[row]}=await db.query<StoredAppointment>(`UPDATE appointments SET revision=revision+1,
        cancelled_at=clock_timestamp(),cancelled_by=$2,cancellation_reason=$3 WHERE id=$1 RETURNING ${fields}`,
        [id,req.user.id,protectedReason])
      await audit(db,req.user.id,'appointment.cancelled',id,current.patientId)
      await withdrawForAppointment(db,current.patientId,id,req.user.id)
      return decode(row)
    })
    res.json(result)
  })

  router.patch('/appointments/:id', manage, async (req, res) => {
    const id = identifier.parse(req.params.id)
    const {revision,...patch} = appointmentPatch.parse(req.body)
    const result = await writeOnce(req,pool, async db => {
      const current=await editable(db,req,id,revision,patch)
      return updateBooking(db,req,current,patch)
    })
    res.json(result)
  })

  router.delete('/appointments/:id', manage, async (req, res) => {
    const id = identifier.parse(req.params.id)
    const revision = z.coerce.number().int().positive().parse(req.query.revision)
    await writeOnce(req,pool, async db => {
      const current=await editable(db,req,id,revision)
      if (await imported(db,id)) throw new ApiError(409,'Übernommene Termine können nur abgesagt werden.')
      if (current.seriesId || current.replacesId) throw new ApiError(409,'Verknüpfte Termine können nur abgesagt werden.')
      await db.query('DELETE FROM appointments WHERE id=$1',[id])
      await audit(db, req.user.id, 'appointment.deleted', id, current.patientId)
      await withdrawForAppointment(db,current.patientId,id,req.user.id)
    })
    res.status(204).end()
  })
  return router
}
