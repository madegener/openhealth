import {Router, type Request} from 'express'
import {z} from 'zod'
import type {Pool, PoolClient} from 'pg'
import {appointmentTypes, type NewAppointment} from '../shared/types.js'
import type {Absence, WaitingRequest} from '../shared/calendar.js'
import {ApiError, audit, checkReadSession, identifier, requirePatient, requirePermission} from './helpers.js'
import {allowedPatients} from './coverage.js'
import {practitionerSql} from './access.js'
import {lockSchedule} from './modules/series.js'
import {day} from './calendar-day.js'
import {minutes} from '../shared/dates.js'
import {writeOnce} from './operations.js'

export async function migrateCalendar(db:PoolClient) {
  await db.query(`
    ALTER TABLE appointments
      ADD COLUMN series_id uuid,
      ADD COLUMN session_id uuid,
      ADD COLUMN replaces_id uuid,
      ADD COLUMN cancelled_at timestamptz,
      ADD COLUMN cancelled_by uuid REFERENCES users,
      ADD COLUMN cancellation_reason bytea,
      ADD UNIQUE(patient_id,id),
      ADD FOREIGN KEY (patient_id,replaces_id) REFERENCES appointments(patient_id,id),
      ADD FOREIGN KEY (patient_id,series_id) REFERENCES module_entries(patient_id,id),
      ADD FOREIGN KEY (patient_id,session_id) REFERENCES module_entries(patient_id,id) DEFERRABLE INITIALLY DEFERRED,
      ADD CHECK (num_nonnulls(cancelled_at,cancelled_by,cancellation_reason) IN (0,3)),
      ADD CHECK (session_id IS NULL OR (series_id IS NOT NULL AND cancelled_at IS NULL));
    CREATE UNIQUE INDEX appointment_session ON appointments(session_id) WHERE session_id IS NOT NULL;
    CREATE UNIQUE INDEX appointment_replacement ON appointments(replaces_id) WHERE replaces_id IS NOT NULL;
    CREATE INDEX appointments_for_series ON appointments(series_id,day,starts_at) WHERE series_id IS NOT NULL;
    CREATE TABLE calendar_waitlist (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      patient_id uuid NOT NULL REFERENCES patients,
      series_id uuid,
      type text NOT NULL,
      starts_on date NOT NULL,
      ends_on date NOT NULL CHECK(ends_on>=starts_on),
      starts_at time NOT NULL,
      ends_at time NOT NULL CHECK(ends_at>starts_at),
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      FOREIGN KEY (patient_id,series_id) REFERENCES module_entries(patient_id,id)
    );
    CREATE INDEX waiting_for_series ON calendar_waitlist(series_id);
    CREATE TABLE calendar_absences (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users,
      starts_on date NOT NULL,
      ends_on date NOT NULL CHECK(ends_on>=starts_on)
    );
    CREATE INDEX absent_by_staff ON calendar_absences(user_id,starts_on,ends_on);
  `)
}

// Existing requests have no restrictions beyond the original time window.
export async function migrateWaitingPreferences(db:PoolClient) {
  await db.query(`
    ALTER TABLE calendar_waitlist
      ADD COLUMN duration smallint CHECK(duration BETWEEN 1 AND 1439 AND ends_at-starts_at >= duration * interval '1 minute'),
      ADD COLUMN preferred_staff uuid REFERENCES users,
      ADD COLUMN preferred_room text CHECK(length(preferred_room) BETWEEN 1 AND 100);
    CREATE INDEX waitlist_calls ON audit_log(entity_id,id DESC) WHERE action LIKE 'waitlist.call.%';
    CREATE INDEX calendar_cancellations ON appointments(day,starts_at,id) WHERE cancelled_at IS NOT NULL;
  `)
}

const fromTo = {from:day,to:day}
const ordered = (range:{from:string,to:string})=>range.from<=range.to
const absence = z.strictObject({...fromTo,userId:identifier}).refine(ordered)
const wait = z.strictObject({...fromTo,patientId:identifier,seriesId:identifier.optional(),
  preferredStaff:identifier.optional(),preferredRoom:z.string().trim().min(1).max(100).regex(/^[^\p{Cc}]+$/u).optional(),
  duration:z.int().min(1).max(1439).optional(),
  type:z.enum(appointmentTypes),start:z.iso.time({precision:-1}),end:z.iso.time({precision:-1})})
  .refine(ordered).refine(item=>item.start<item.end)
  .refine(item=>!item.duration || item.duration<=minutes(item.end)-minutes(item.start),
    'Die gewünschte Dauer muss in das Zeitfenster passen.')
const calendarFields = `id,to_char(starts_on,'YYYY-MM-DD') AS "from",to_char(ends_on,'YYYY-MM-DD') AS "to"`
const absenceFields = calendarFields+',user_id AS "userId"'
export const waitingFields = calendarFields+`,patient_id AS "patientId",series_id AS "seriesId",type,
  to_char(starts_at,'HH24:MI') AS start,to_char(ends_at,'HH24:MI') AS "end",created_at AS "createdAt",
  duration,preferred_staff AS "preferredStaff",preferred_room AS "preferredRoom"`

export function requestView(row:WaitingRequest) {
  return {...row,seriesId:row.seriesId ?? undefined,duration:row.duration ?? undefined,
    preferredRoom:row.preferredRoom ?? undefined,preferredStaff:row.preferredStaff ?? undefined}
}

// A booking and a new absence for the same person cannot both pass their
// checks. Always take this lock before the day locks, also for repeat bookings.
export async function lockPractitioner(db:PoolClient,id:string) {
  const valid=await db.query(`SELECT u.id FROM users u WHERE u.id=$1 AND u.active AND (${practitionerSql}) FOR SHARE OF u`,[id])
  if(!valid.rowCount) throw new ApiError(400,'Bitte wählen Sie eine aktive Behandlungsperson.')
  await db.query('SELECT pg_advisory_xact_lock(1112,hashtext($1))',[id])
}

export async function bookWaiting(db:PoolClient,req:Request,id:string,input:NewAppointment) {
  // Removal is part of the booking transaction. On a conflict the request
  // stays on the list and cannot be consumed twice by two workplaces.
  const taken=await db.query(`DELETE FROM calendar_waitlist
    WHERE id=$1 AND patient_id=$2 AND series_id IS NOT DISTINCT FROM $3::uuid AND type=$4
    AND $5 BETWEEN starts_on AND ends_on AND $6::time>=starts_at AND $7::time<=ends_at
    AND (duration IS NULL OR $7::time-$6::time=duration*interval '1 minute')
    AND (preferred_staff IS NULL OR preferred_staff=$8)
    AND (preferred_room IS NULL OR lower(preferred_room)=lower($9))`,
    [id,input.patientId,input.seriesId,input.type,input.date,input.start,input.end,input.userId,input.room])
  if (!taken.rowCount) throw new ApiError(409,'Wunsch nicht mehr verfügbar oder Zeitfenster, Dauer, Raum oder Behandlungsperson passen nicht.')
  await audit(db,req.user.id,'waitlist.booked',id,input.patientId)
}

export function calendarRouter(pool:Pool) {
  const router=Router()
  const read=requirePermission('core.patients.read','core.calendar.read')
  const manage=requirePermission('core.patients.read','core.calendar.read','core.calendar.manage')
  router.get('/waitlist',manage,async(req,res)=>{
    const {rows}=await pool.query<WaitingRequest>(`SELECT ${waitingFields} FROM calendar_waitlist
      WHERE ($1::uuid[] IS NULL OR patient_id=ANY($1)) ORDER BY ends_on,created_at,id`,[allowedPatients(req)])
    await checkReadSession(pool,req)
    res.json(rows.map(requestView))
  })
  router.post('/waitlist',manage,async(req,res)=>{
    const {patientId,seriesId,type,from,to,start,end,duration,preferredRoom,preferredStaff}=wait.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      await requirePatient(db,patientId)
      if(seriesId) await lockSchedule(db,req.user,patientId,seriesId,type)
      if(preferredStaff) await lockPractitioner(db,preferredStaff)
      const {rows:[row]}=await db.query<WaitingRequest>(`INSERT INTO calendar_waitlist
        (patient_id,series_id,type,starts_on,ends_on,starts_at,ends_at,duration,preferred_room,preferred_staff)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${waitingFields}`,
        [patientId,seriesId,type,from,to,start,end,duration,preferredRoom,preferredStaff])
      await audit(db,req.user.id,'waitlist.added',row.id,patientId)
      return requestView(row)
    })
    res.status(201).json(result)
  })
  router.delete('/waitlist/:id',manage,async(req,res)=>{
    const id=identifier.parse(req.params.id)
    await writeOnce(req,pool,async db=>{
      const {rows:[row]}=await db.query(`DELETE FROM calendar_waitlist WHERE id=$1
        AND ($2::uuid[] IS NULL OR patient_id=ANY($2)) RETURNING patient_id`,[id,allowedPatients(req)])
      if(!row) throw new ApiError(404,'Wunsch nicht gefunden.')
      await audit(db,req.user.id,'waitlist.removed',id,row.patient_id)
    })
    res.status(204).end()
  })
  router.get('/absences',read,async(req,res)=>{
    const {rows}=await pool.query<Absence>(`SELECT ${absenceFields} FROM calendar_absences ORDER BY starts_on,ends_on,id`)
    await checkReadSession(pool,req)
    res.json(rows)
  })
  function requireGlobalCalendar(req:Request) {
    if (allowedPatients(req)) throw new ApiError(403,'Nur mit praxisweitem Kalenderzugriff möglich.')
  }
  router.post('/absences',manage,async(req,res)=>{
    requireGlobalCalendar(req)
    const {userId,from,to}=absence.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      await lockPractitioner(db,userId)
      const appointments=await db.query(`SELECT 1 FROM appointments
        WHERE user_id=$1 AND day BETWEEN $2 AND $3 AND cancelled_at IS NULL LIMIT 1`,[userId,from,to])
      if (appointments.rowCount) throw new ApiError(409,'Bitte zuerst die bestehenden Termine in diesem Zeitraum verschieben oder absagen.')
      const overlap=await db.query(`SELECT 1 FROM calendar_absences
        WHERE user_id=$1 AND starts_on<=$3 AND ends_on>=$2 LIMIT 1`,[userId,from,to])
      if(overlap.rowCount) throw new ApiError(409,'Für diesen Zeitraum besteht bereits eine Abwesenheit.')
      const {rows:[row]}=await db.query<Absence>(`INSERT INTO calendar_absences
        (user_id,starts_on,ends_on) VALUES ($1,$2,$3) RETURNING ${absenceFields}`,[userId,from,to])
      await audit(db,req.user.id,'absence.created',row.id)
      return row
    })
    res.status(201).json(result)
  })
  router.delete('/absences/:id',manage,async(req,res)=>{
    requireGlobalCalendar(req)
    const id=identifier.parse(req.params.id)
    await writeOnce(req,pool,async db=>{
      const removed=await db.query('DELETE FROM calendar_absences WHERE id=$1',[id])
      if(!removed.rowCount) throw new ApiError(404,'Abwesenheit nicht gefunden.')
      await audit(db,req.user.id,'absence.removed',id)
    })
    res.status(204).end()
  })
  return router
}
