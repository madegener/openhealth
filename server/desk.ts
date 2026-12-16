import { Router, type Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { can } from '../shared/access.js'
import { calendarDate } from '../shared/dates.js'
import {
  deadlines, handoverLimit, initialFilter, type Desk, type DeskOverview, type DeskSettings, type DeskTask,
  type OverviewAppointment, type OverviewTask, type Workspace,
} from '../shared/desk.js'
import { taskEvents, taskRight, triggers, type TaskEvent } from '../shared/practice.js'
import type { User } from '../shared/types.js'
import { effectivePermissionsSql } from './access.js'
import { allowedPatients, coverageEndSql, coverageScopeSql } from './coverage.js'
import { ApiError, audit, checkReadSession, identifier, requirePermission, snapshotTransaction } from './helpers.js'
import { bundledRestrictedModules } from './modules/catalog.js'
import { writeOnce } from './operations.js'

const filter = z.strictObject({
  deadline:z.enum(Object.keys(deadlines) as [keyof typeof deadlines]),
  event:z.enum(['all',...Object.keys(taskEvents) as TaskEvent[]]),
  incoming:z.boolean(),
})
const preference = z.strictObject({
  workspace:z.enum(['reception','treatment']),
  filter,
  revision:z.int().nonnegative(),
})
const handover = z.strictObject({
  ownerId:identifier,
  targetId:identifier,
  tasks:z.array(z.strictObject({id:identifier,revision:z.int().positive()})).min(1).max(handoverLimit)
    .refine(rows=>new Set(rows.map(t=>t.id)).size===rows.length,'Die Auswahl enthält dieselbe Aufgabe mehrfach.'),
}).refine(data=>data.ownerId!==data.targetId,'Bitte eine andere Person auswählen.')

export const visibleTaskEvents = (user:User) => Object.keys(taskEvents)
  .filter(key=>can(user,taskRight[key as TaskEvent]))
export const visibleEvents = (user:User) => visibleTaskEvents(user).filter(key=>Object.hasOwn(triggers,key))

// A generic trigger does not grant access to the underlying form. Resolve the
// original entry at read time, including imported entries and tasks predating
// the update. Only metadata is needed. A missing link never grants access.
type Parameter = `$${number}`
export function taskSourceSql(bundled:Parameter) {
  return `LEFT JOIN LATERAL (
    SELECT CASE WHEN m.manifest ? 'explicitAccess' OR m.manifest ? 'quotaSeries' OR m.manifest ? 'invoicing' OR e.module_id=ANY(${bundled}::text[])
      THEN e.module_id||'.'||e.form_id||'.read' ELSE 'core.records.read' END AS required
    FROM module_entries e JOIN module_installations m ON m.id=e.module_id
    WHERE e.patient_id=a.patient_id AND e.id=CASE WHEN a.action='module.entry.created'
      AND pg_input_is_valid(a.entity_id,'uuid') THEN a.entity_id::uuid END
  ) task_source ON true`
}

export function taskAllowedSql(permissions:Parameter|'o.rights') {
  return `(a.action<>'module.entry.created' OR coalesce(task_source.required=ANY(${permissions}::text[]),false))`
}

function checkOwner(req:Request,owner:string) {
  if (owner!==req.user.id && (req.user.teamOnly || req.user.coverageOnly || !req.user.roles?.includes('admin'))) {
    throw new ApiError(403,'Nur die Praxisleitung kann offene Aufgaben anderer Personen übergeben.')
  }
}

async function settings(db:PoolClient,user:User):Promise<DeskSettings> {
  const {rows:[row]} = await db.query('SELECT settings,revision FROM desk_settings WHERE user_id=$1',[user.id])
  const treatment = can(user,'core.records.read')
  const workspace:Workspace = treatment && (row ? row.settings.workspace==='treatment' : user.role==='practitioner')
    ? 'treatment':'reception'
  // A role change can make earlier filters unavailable.
  const available=(key:Workspace)=>{
    const value=filter.parse(row?.settings.filters[key] ?? initialFilter)
    if (value.event!=='all' && !can(user,taskRight[value.event])) value.event='all'
    return value
  }
  return {workspace,revision:row?.revision ?? 0,filters:{reception:available('reception'),treatment:available('treatment')}}
}

// Both views use the same event, module and patient restrictions. The start
// page only selects outstanding tasks and never joins the handover history.
const taskColumns=`t.id,t.title,to_char(t.due,'YYYY-MM-DD') AS due,t.patient_id AS "patientId",t.revision`
const taskTables=`FROM workflow_tasks t JOIN audit_log a ON a.id=t.event_id ${taskSourceSql('$5')}`
const taskScope=`WHERE t.owner_id=$1 AND a.action=ANY($2) AND ($3::uuid[] IS NULL OR t.patient_id=ANY($3))
  AND ${taskAllowedSql('$6')} AND ($4 OR NOT t.done) ORDER BY t.done,t.due,t.id`
function taskParams(req:Request,owner:string,includeDone:boolean) {
  return [owner,visibleTaskEvents(req.user),allowedPatients(req),includeDone,bundledRestrictedModules,req.user.permissions]
}

// Neither view needs appointment notes or cancellation reasons.
const slotColumns=`id,patient_id AS "patientId",user_id AS "userId",status,
  to_char(starts_at,'HH24:MI') AS start,to_char(ends_at,'HH24:MI') AS end,room`
const slotScope=`FROM appointments WHERE day=$1 AND cancelled_at IS NULL
  AND ($2::uuid[] IS NULL OR patient_id=ANY($2))`

async function readOverview(db:PoolClient,req:Request):Promise<DeskOverview> {
  const day=calendarDate()
  const {rows:tasks}=await db.query<OverviewTask>(`SELECT ${taskColumns} ${taskTables} ${taskScope}`,
    taskParams(req,req.user.id,false))
  const appointments=can(req.user,'core.calendar.read') ? (await db.query<OverviewAppointment>(
    `SELECT ${slotColumns},type ${slotScope} ORDER BY starts_at,id`,[day,allowedPatients(req)])).rows : []
  return {day,appointments,tasks,workspace:(await settings(db,req.user)).workspace}
}

async function readDesk(db:PoolClient,req:Request,owner:string):Promise<Desk> {
  const {rows:tasks} = await db.query<DeskTask>(`
    SELECT ${taskColumns},t.source,t.done,t.notify,a.action AS event,h."handedFrom",h."handedAt"
    ${taskTables}
    LEFT JOIN LATERAL (
      SELECT u.name AS "handedFrom",l.created_at AS "handedAt"
      FROM task_handovers l JOIN users u ON u.id=l.previous_owner
      WHERE l.task_id=t.id ORDER BY l.revision DESC LIMIT 1
    ) h ON true
    ${taskScope}`,taskParams(req,owner,owner===req.user.id))
  const day=calendarDate()
  const appointments = owner===req.user.id && can(req.user,'core.calendar.read') ? (await db.query(`
    SELECT ${slotColumns} ${slotScope} AND status<>'completed' ORDER BY starts_at,id`,[day,allowedPatients(req)])).rows : []
  return {tasks,appointments,day,settings:await settings(db,req.user)}
}

async function handOver(db:PoolClient,req:Request,{ownerId,targetId,tasks}:z.infer<typeof handover>) {
  // Serialize against account, role, team and coverage changes. Lock the
  // selected tasks in stable order before checking their displayed versions.
  await db.query('SELECT pg_advisory_xact_lock(1102, 1)')
  const expected=new Map(tasks.map(t=>[t.id,t.revision]))
  type Selected=Pick<DeskTask,'id'|'revision'|'event'|'patientId'> & {required:string|null}
  const {rows}=await db.query<Selected>(`
    SELECT t.id,t.revision,a.action AS event,t.patient_id AS "patientId",task_source.required
    FROM workflow_tasks t JOIN audit_log a ON a.id=t.event_id
    ${taskSourceSql('$5')}
    WHERE t.owner_id=$1 AND a.action=ANY($2) AND ($3::uuid[] IS NULL OR t.patient_id=ANY($3))
      AND ${taskAllowedSql('$6')} AND t.id=ANY($4) AND NOT t.done ORDER BY t.id FOR UPDATE OF t`,
    [ownerId,visibleTaskEvents(req.user),allowedPatients(req),[...expected.keys()],bundledRestrictedModules,req.user.permissions])
  if (rows.length!==tasks.length || rows.some(t=>expected.get(t.id)!==t.revision)) {
    throw new ApiError(409,'Mindestens eine Aufgabe ist nicht mehr verfügbar. Bitte aktualisieren und neu auswählen.')
  }
  // Existing access is mandatory. Like a scoped session, refuse this snapshot
  // if any grant it relied on expired while waiting for the task locks.
  const {rows:[target]}=await db.query<{permissions:string[],scope:string[]|null}>(`
    SELECT ${effectivePermissionsSql} AS permissions,${coverageScopeSql} AS scope
    FROM users u WHERE u.id=$1 AND u.active AND u.oidc_sub IS NOT NULL
      AND coalesce(${coverageEndSql} > clock_timestamp(),true) FOR SHARE`,[targetId])
  if (!target?.permissions.includes('core.patients.read') || rows.some(t=>
      !target.permissions.includes(taskRight[t.event]) || (t.required && !target.permissions.includes(t.required)) ||
      (target.scope!==null && !target.scope.includes(t.patientId)))) {
    throw new ApiError(409,'Das Zielkonto ist nicht einsatzbereit oder hat keinen Zugriff auf alle ausgewählten Aufgaben.')
  }
  const {rows:changes}=await db.query(`
    WITH moved AS (
      UPDATE workflow_tasks SET owner_id=$1,revision=revision+1 WHERE id=ANY($2)
      RETURNING id,revision,patient_id
    ), history AS (
      INSERT INTO task_handovers(task_id,previous_owner,next_owner,actor_id,revision)
      SELECT id,$3,$1,$4,revision FROM moved RETURNING id,task_id
    )
    SELECT history.id,moved.patient_id FROM history JOIN moved ON moved.id=history.task_id`,
    [targetId,[...expected.keys()],ownerId,req.user.id])
  for (const change of changes) await audit(db,req.user.id,'task.handed_over',change.id,change.patient_id)
  return {transferred:changes.length}
}

export function deskRouter(pool:Pool) {
  const router=Router()
  const read=requirePermission('core.patients.read')
  router.get('/desk/overview',read,async(req,res)=>{
    z.strictObject({}).parse(req.query)
    const data=await snapshotTransaction(pool,db=>readOverview(db,req))
    await checkReadSession(pool,req)
    res.json(data)
  })
  router.get('/desk',read,async(req,res)=>{
    const {ownerId}=z.strictObject({ownerId:identifier.optional()}).parse(req.query)
    const owner=ownerId ?? req.user.id
    checkOwner(req,owner)
    const data=await snapshotTransaction(pool,db=>readDesk(db,req,owner))
    await checkReadSession(pool,req)
    res.json(data)
  })
  router.put('/desk/settings',read,async(req,res)=>{
    const {workspace,filter,revision}=preference.parse(req.body)
    if ((workspace==='treatment' && !can(req.user,'core.records.read')) ||
        (filter.event!=='all' && !can(req.user,taskRight[filter.event]))) {
      throw new ApiError(403,'Keine Berechtigung für diesen Arbeitsbereich oder Filter.')
    }
    const result=await writeOnce(req,pool,async db=>{
      await db.query('SELECT pg_advisory_xact_lock(1112,hashtext($1))',[req.user.id])
      const current=await settings(db,req.user)
      if (current.revision!==revision) throw new ApiError(409,'Der Arbeitsbereich wurde inzwischen geändert. Bitte aktualisieren.')
      const values={workspace,filters:{...current.filters,[workspace]:filter}}
      await db.query(`INSERT INTO desk_settings(user_id,settings,revision) VALUES($1,$2,$3)
        ON CONFLICT (user_id) DO UPDATE SET settings=excluded.settings,revision=excluded.revision`,
        [req.user.id,values,revision+1])
      await audit(db,req.user.id,'desk.updated',req.user.id)
      return {...values,revision:revision+1}
    })
    res.json(result)
  })
  router.post('/desk/handover',read,async(req,res)=>{
    const selection=handover.parse(req.body)
    checkOwner(req,selection.ownerId)
    res.json(await writeOnce(req,pool,db=>handOver(db,req,selection)))
  })
  return router
}
