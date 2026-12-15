import {checkVisitTravel} from './visits.js'
import {migrations} from './schema.js'
import {checkSiteTravel} from './sites.js'
import {readPractice as readSitePlan} from './practice.js'
import {createHash} from 'node:crypto'
import {Router,type Request} from 'express'
import {z} from 'zod'
import type {Pool,PoolClient} from 'pg'
import type {Appointment,NewAppointment} from '../shared/types.js'
import type {Opening,WaitingRequest,WaitingSuggestion} from '../shared/calendar.js'
import {asDate} from '../shared/dates.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,snapshotTransaction} from './helpers.js'
import {bookWaiting,requestView,waitingFields} from './calendar.js'
import {practitionerSql} from './access.js'
import {allowedPatients} from './coverage.js'
import {lockSchedule} from './modules/series.js'
import {day} from './calendar-day.js'
import {writeOnce} from './operations.js'
import {validateSlot} from './practice.js'

const range=z.strictObject({from:day,to:day}).refine(({from,to})=>from<=to && +asDate(to)- +asDate(from)<=30*86400000)
const revision=z.string().regex(/^[1-9]\d{0,19}$/)
const callback=z.strictObject({waitlistId:identifier,previous:revision.nullable(),outcome:z.enum(['accepted','declined','missed','later'])})
const booking=z.strictObject({waitlistId:identifier,previous:revision,confirmed:z.literal(true)})

const available=`SELECT a.id,a.user_id AS "userId",to_char(a.day,'YYYY-MM-DD') AS date,
  to_char(a.starts_at,'HH24:MI') AS start,to_char(a.ends_at,'HH24:MI') AS "end",a.room
  FROM appointments a JOIN users u ON u.id=a.user_id
  WHERE a.cancelled_at IS NOT NULL AND ($1::uuid[] IS NULL OR a.patient_id=ANY($1))
    AND u.active AND (${practitionerSql})
    AND a.day+a.starts_at>clock_timestamp() AT TIME ZONE 'Europe/Berlin'
    AND NOT EXISTS (SELECT 1 FROM calendar_absences x WHERE x.user_id=a.user_id AND a.day BETWEEN starts_on AND ends_on)
    AND NOT EXISTS (SELECT 1 FROM appointments b WHERE b.cancelled_at IS NULL AND b.day=a.day
      AND b.starts_at<a.ends_at AND b.ends_at>a.starts_at AND
      (a.user_id=b.user_id OR (a.room<>'' AND lower(a.room)=lower(b.room))))`

function appointment(o:Opening,{wish,start,end}:WaitingSuggestion):NewAppointment {
  return {patientId:wish.patientId,seriesId:wish.seriesId,type:wish.type,userId:o.userId,date:o.date,
    room:o.room,start,end,notes:'',status:'planned'}
}

// The patient's audit entry should never contain another patient's appointment ID.
function callId(wish:string,opening:string) {
  return wish+'.'+createHash('sha256').update(wish+'/'+opening).digest('hex')
}
function stale() {
  return new ApiError(409,'Lücke, Wunsch oder Rückruf inzwischen geändert. Bitte neu laden.')
}

async function detail(db:PoolClient,req:Request,id:string,wishId?:string) {
  const scope=allowedPatients(req)
  const {rows:[opening]}=await db.query<Opening>(available+' AND a.id=$2',[scope,id])
  if(!opening) throw stale()
  const {date,userId,room,start,end}=opening
  type Match=WaitingRequest & {proposed:string,finish:string}
  const {rows}=await db.query<Match>(`WITH candidates AS (
    SELECT *,greatest(starts_at,$6::time) AS proposed_start,
      greatest(starts_at,$6::time)+coalesce(duration*interval '1 minute',$7::time-$6::time) AS proposed_end
    FROM calendar_waitlist WHERE ($1::uuid[] IS NULL OR patient_id=ANY($1))
      AND $2::date BETWEEN starts_on AND ends_on AND (preferred_staff IS NULL OR preferred_staff=$3)
      AND (preferred_room IS NULL OR lower(preferred_room)=lower($4)) AND ($5::uuid IS NULL OR id=$5)
  )
  SELECT ${waitingFields},to_char(proposed_start,'HH24:MI') AS proposed,to_char(proposed_end,'HH24:MI') AS finish
    FROM candidates c WHERE proposed_end>proposed_start AND proposed_end<=least(ends_at,$7::time)
      AND NOT EXISTS(SELECT 1 FROM appointments b WHERE b.patient_id=c.patient_id AND b.day=$2 AND b.cancelled_at IS NULL
        AND b.ends_at>c.proposed_start AND b.starts_at<c.proposed_end)
    ORDER BY ends_on,created_at,id`,[scope,date,userId,room,wishId,start,end])
  const sitePlan=await readSitePlan(db)
  const suggestions:WaitingSuggestion[]=[]
  for(const {proposed,finish,...row} of rows) {
    const wish=requestView(row)
    const match={wish,start:proposed,end:finish}
    try {
      if(wish.seriesId) await lockSchedule(db,req.user,wish.patientId,wish.seriesId,wish.type,date)
      await validateSlot(db,appointment(opening,match))
      await checkSiteTravel(db,sitePlan,appointment(opening,match))
      if(migrations.length>=16) await checkVisitTravel(db,appointment(opening,match))
    } catch(e) {
      if(e instanceof ApiError && [400,403,404,409].includes(e.status)) continue
      throw e
    }
    suggestions.push(match)
  }
  if(wishId) {
    if(!suggestions.length) throw stale()
    const locked=await db.query('SELECT id FROM calendar_waitlist WHERE id=$1 FOR UPDATE',[wishId])
    if(!locked.rowCount) throw stale()
  }
  const ids=suggestions.map(s=>callId(s.wish.id,id))
  const calls=await db.query(`SELECT DISTINCT ON(entity_id) entity_id,id::text AS id,split_part(action,'.',3) AS outcome,
    created_at AS "createdAt" FROM audit_log WHERE entity_id=ANY($1) AND action LIKE 'waitlist.call.%'
    ORDER BY entity_id,audit_log.id DESC`,[ids])
  const byId=new Map(calls.rows.map(({entity_id,...call})=>[entity_id,call as WaitingSuggestion['lastCall']]))
  suggestions.forEach((s,i)=>{s.lastCall=byId.get(ids[i])})
  return {opening,suggestions}
}

export function waitingRouter(pool:Pool,insert:(db:PoolClient,input:NewAppointment)=>Promise<Appointment>) {
  const router=Router()
  const manage=requirePermission('core.patients.read','core.calendar.read','core.calendar.manage')
  const path='/waitlist/openings'
  router.get(path,manage,async(req,res)=>{
    const {from,to}=range.parse(req.query)
    const {rows}=await pool.query(available+' AND a.day BETWEEN $2 AND $3 ORDER BY a.day,a.starts_at,a.id',
      [allowedPatients(req),from,to])
    await checkReadSession(pool,req)
    res.json(rows)
  })
  router.get(path+'/:id',manage,async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const result=await snapshotTransaction(pool,db=>detail(db,req,id))
    await checkReadSession(pool,req)
    res.json(result)
  })
  for(const action of ['callback','book']) {
    router.post(path+'/:id/'+action,manage,async(req,res)=>{
      const id=identifier.parse(req.params.id)
      const input=(action==='callback'?callback:booking).parse(req.body)
      const result=await writeOnce(req,pool,async db=>{
        // Serialize the entire released slot even if two wishes fit different parts.
        await db.query('SELECT pg_advisory_xact_lock(1113,hashtext($1))',[id])
        const {opening,suggestions:[match]}=await detail(db,req,id,input.waitlistId)
        if((match.lastCall?.id ?? null)!==input.previous) throw stale()
        if('outcome' in input) {
          await audit(db,req.user.id,'waitlist.call.'+input.outcome,callId(match.wish.id,id),match.wish.patientId)
          return {ok:true}
        }
        if(match.lastCall?.outcome!=='accepted') throw stale()
        const data=appointment(opening,match)
        await bookWaiting(db,req,match.wish.id,data)
        const saved=await insert(db,data)
        await audit(db,req.user.id,'appointment.created',saved.id,saved.patientId)
        return saved
      })
      res.status(action==='book'?201:200).json(result)
    })
  }
  return router
}
