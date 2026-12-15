import {isDeepStrictEqual} from 'node:util'
import type {PoolClient} from 'pg'
import type {Practice} from '../shared/practice.js'
import type {NewAppointment} from '../shared/types.js'
import {minutes} from '../shared/dates.js'
import {ApiError} from './helpers.js'
import {enabled} from './features.js'
import {practitionerSql} from './access.js'

type Plan=Pick<Practice,'travelMinutes'|'locations'>
type Slot=Pick<NewAppointment,'room'|'date'|'start'|'end'|'userId'>
function site(plan:Plan,room:string) {
  return plan.locations.find(l=>l.rooms.some(r=>r.toLowerCase()===room.toLowerCase()))
}
export function checkAssignment(plan:Plan,slot:Pick<Slot,'room'|'userId'>) {
  const branch=site(plan,slot.room)
  if(!branch) throw new ApiError(409,'Für die Standortplanung bitte einen eingerichteten Raum wählen.')
  if(branch.staffIds?.length && !branch.staffIds.includes(slot.userId))
    throw new ApiError(409,'Die Behandlungsperson ist an diesem Standort nicht eingeplant.')
  return branch
}

// Called under the same day lock as the regular exclusion check. Do not
// disclose names, rooms or times of appointments outside the current scope.
export async function checkSiteTravel(db:PoolClient,plan:Plan,input:Slot,except?:string) {
  // Turning off the editor must never invalidate a previously configured schedule.
  if(plan.travelMinutes===undefined) return
  const destination=checkAssignment(plan,input)
  if(!plan.travelMinutes) return
  const {rows}=await db.query<{room:string}>(`SELECT room FROM appointments
    WHERE day=$1 AND user_id=$2 AND cancelled_at IS NULL AND id IS DISTINCT FROM $3
    AND day+starts_at < (day+$4::time)+$6*interval '1 minute'
    AND day+ends_at > (day+$5::time)-$6*interval '1 minute'`,
    [input.date,input.userId,except,input.end,input.start,plan.travelMinutes])
  if(rows.some(r=>site(plan,r.room)!==destination))
    throw new ApiError(409,'Für den Standortwechsel sind '+plan.travelMinutes+' Minuten Wegezeit erforderlich.')
}

// Prevent a settings change from invalidating a previously confirmed schedule.
export async function checkSiteSettings(db:PoolClient,plan:Plan,previous:Plan) {
  if (!enabled('sites')) {
    if (!isDeepStrictEqual(plan.locations,previous.locations) || plan.travelMinutes!==previous.travelMinutes) {
      if (previous.travelMinutes!==undefined || plan.travelMinutes!==undefined)
        throw new ApiError(409,'Die Standortplanung ist abgeschaltet. Die bisherigen Zuordnungen bleiben erhalten.')
    }
    return
  }
  if(plan.travelMinutes===undefined) return
  if(plan.locations.length<2 || plan.locations.some(l=>!l.rooms.length))
    throw new ApiError(400,'Bitte mindestens zwei Standorte mit eigenen Räumen einrichten.')
  const ids=[...new Set(plan.locations.flatMap(l=>l.staffIds ?? []))]
  if(ids.length) {
    const {rowCount}=await db.query(`SELECT u.id FROM users u WHERE u.id=ANY($1) AND u.active AND (${practitionerSql})`,[ids])
    if(rowCount!==ids.length) throw new ApiError(400,'Bitte die aktiven Behandlungspersonen je Standort prüfen.')
  }
  const {rows}=await db.query<Slot>(`SELECT user_id AS "userId",room,day::text AS date,
    to_char(starts_at,'HH24:MI') AS start,to_char(ends_at,'HH24:MI') AS "end" FROM appointments
    WHERE cancelled_at IS NULL AND day>=(now() AT TIME ZONE 'Europe/Berlin')::date ORDER BY user_id,day,starts_at`)
  let last:Slot|undefined
  for(const slot of rows) {
    const destination=checkAssignment(plan,slot)
    if(previous.travelMinutes!==undefined && site(previous,slot.room)?.name!==destination.name)
      throw new ApiError(409,'Ein bereits gebuchter Raum würde seinen Standort wechseln. Bitte zuerst die Termine prüfen.')
    if(last && slot.userId===last.userId && slot.date===last.date && site(plan,last.room)!==destination &&
       minutes(slot.start)-minutes(last.end)<plan.travelMinutes)
      throw new ApiError(409,'Ein geplanter Standortwechsel unterschreitet die neue Wegezeit.')
    last=slot
  }
}
