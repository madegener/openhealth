import {checkSiteSettings} from './sites.js'
import {overviewRouter} from './practice-overview.js'
import { writeOnce } from './operations.js'
import { Router } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { NewAppointment } from '../shared/types.js'
import { can } from '../shared/access.js'
import { allowedPatients, coverageScopeSql, requireOwner } from './coverage.js'
import { effectivePermissionsSql } from './access.js'
import type { WorkflowVersion, WorkflowIssue, WorkflowPreview } from '../shared/practice.js'
import { taskAllowedSql, taskSourceSql, visibleEvents, visibleTaskEvents } from './desk.js'
import { bundledRestrictedModules } from './modules/catalog.js'
import { initialPractice, taskRight, triggerRight, triggers, type Practice } from '../shared/practice.js'
import { checkReadSession, ApiError, audit, identifier, requirePermission } from './helpers.js'

const name = z.string().trim().min(1).max(100).regex(/^[^\0]+$/)
const unique = (values: string[]) => new Set(values.map(v => v.toLowerCase())).size === values.length
const time = z.iso.time({precision:-1})
const practiceInput = z.strictObject({
  name, phone:z.string().trim().max(80), email:z.union([z.email(),z.literal('')]),
  revision:z.int().nonnegative(),
  travelMinutes:z.int().min(0).max(240).optional(),
  locations:z.array(z.strictObject({ staffIds:z.array(identifier).max(500).refine(unique).optional(), name, address:z.string().trim().max(400), rooms:z.array(name).max(100) })).min(1).max(30)
    .refine(rows => unique(rows.map(l => l.name)) && unique(rows.flatMap(l => l.rooms)),
      {error:'Standorte und Raumbezeichnungen müssen praxisweit eindeutig sein.'}),
  hours:z.array(z.strictObject({ open:z.boolean(), start:time, end:time })
    .refine(h => !h.open || h.end > h.start, {error:'Die Schließzeit muss nach der Öffnung liegen.'})).length(7),
  enforceHours:z.boolean(),
  templates:z.array(z.strictObject({name, text:z.string().min(1).max(8000)})).max(25)
    .refine(rows => unique(rows.map(l => l.name)), {error:'Bitte eindeutige Vorlagennamen verwenden.'}),
})
export async function readPractice(db: Pool | PoolClient): Promise<Practice> {
  const {rows:[row]} = await db.query('SELECT settings, revision FROM practice_settings')
  return row ? {...row.settings, revision:row.revision} : initialPractice
}
export async function validateSlot(db: PoolClient, input: NewAppointment) {
  const practice = await readPractice(db)
  if (!practice.enforceHours) return
  const hours = practice.hours[(new Date(input.date + 'T12:00Z').getUTCDay()+6)%7]
  if (!hours.open || input.start < hours.start || input.end > hours.end) {
    throw new ApiError(409, 'Der Termin liegt außerhalb der Öffnungszeiten.')
  }
}

const workflow = z.strictObject({
  name, event:z.enum(Object.keys(triggers) as [keyof typeof triggers]), title:name,
  delay:z.int().min(0).max(365), active:z.boolean(), assignee:identifier.nullable(),
  onlyActor:identifier.nullable().default(null),notify:z.boolean().default(false),revision:z.int().positive().optional(),
})
const fields='id,name,event,title,delay,active,assignee,only_actor AS "onlyActor",notify,revision'

async function lockRule(db:PoolClient,id:string,revision:number|undefined,events:string[]) {
  const {rows:[current]}=await db.query(`SELECT revision,only_actor,notify FROM workflow_rules
    WHERE id=$1 AND event=ANY($2) FOR UPDATE`,[id,events])
  if(!current) throw new ApiError(404,'Regel nicht gefunden.')
  // Old clients can only change a legacy rule without a condition or notice.
  if(revision===undefined ? current.only_actor || current.notify : revision!==current.revision)
    throw new ApiError(409,'Regel inzwischen geändert. Bitte neu laden.')
}

export async function saveVersion(db:PoolClient,id:string,actor:string,action:'created'|'updated'|'deleted') {
  await db.query(`INSERT INTO workflow_versions
      (original_rule,revision,event,active,delay,assignee,only_actor,notify,action,actor_id)
    SELECT id,revision+CASE WHEN $2='deleted' THEN 1 ELSE 0 END,event,active,delay,assignee,only_actor,notify,$2,$3
      FROM workflow_rules WHERE id=$1`,[id,action,actor])
  await audit(db,actor,'rule.'+action,id)
}

export function practiceRouter(pool: Pool) {
  const router = Router()
  router.use(overviewRouter(pool,readPractice))
  router.get('/practice', async (_req,res) => { res.json(await readPractice(pool)) })
  router.put('/practice',requirePermission('core.practice.manage'),async (req,res) => {
    const {revision,...settings} = practiceInput.parse(req.body)
    const result = await writeOnce(req,pool, async db => {
      await db.query('SELECT pg_advisory_xact_lock(1103,1)')
      const previous=await readPractice(db)
      if (previous.revision !== revision) throw new ApiError(409,'Die Praxis wurde inzwischen geändert. Bitte neu laden.')
      await checkSiteSettings(db,settings,previous)
      await db.query(`INSERT INTO practice_settings(settings,revision) VALUES ($1,$2)
        ON CONFLICT (id) DO UPDATE SET settings=excluded.settings,revision=excluded.revision`,[settings,revision+1])
      await audit(db,req.user.id,'practice.updated','practice')
      return {...settings,revision: revision+1}
    })
    res.json(result)
  })

  const manage = requirePermission('core.workflows.manage')
  router.get('/workflows', manage, async (req,res) => {
    const {rows}=await pool.query(`SELECT ${fields} FROM workflow_rules
      WHERE event=ANY($1) ORDER BY name,id`,[visibleEvents(req.user)])
    await checkReadSession(pool,req)
    res.json(rows)
  })
  router.post('/workflows/preview',manage,async(req,res)=>{
    const {rule,actorId}=z.strictObject({rule:workflow,actorId:identifier}).parse(req.body)
    if(!can(req.user,triggerRight[rule.event])) throw new ApiError(403,'Kein Zugriff auf den ausgewählten Auslöser.')
    // No synthetic event is written, even provisionally. The selected actor
    // and Berlin date are the only inputs needed to simulate this one rule.
    const {rows:[result]}=await pool.query<WorkflowPreview>(`
      SELECT $1::boolean AND ($2::uuid IS NULL OR $2=actor.id) AS matches,
        u.id AS "ownerId",to_char((now() AT TIME ZONE 'Europe/Berlin')::date + $3::integer,'YYYY-MM-DD') AS due,
        CASE WHEN NOT u.active OR u.oidc_sub IS NULL THEN 'inactive'
          WHEN NOT ($4=ANY(${effectivePermissionsSql})) THEN 'permission'
          WHEN u.coverage_only OR u.team_only THEN 'scope' END AS issue
      FROM users actor JOIN users u ON u.id=coalesce($5::uuid,actor.id)
      WHERE actor.active AND actor.id=$6`,
    [rule.active,rule.onlyActor,rule.delay,triggerRight[rule.event],rule.assignee,actorId])
    if (!result) throw new ApiError(400,'Bitte gültige Beispielkonten auswählen.')
    await checkReadSession(pool,req)
    res.json({...result,issue:result.matches ? result.issue : null,
      notify:rule.notify && result.matches && (!result.issue || result.issue==='scope')})
  })
  router.get('/workflows/issues',manage,async(req,res)=>{
    requireOwner(req.user)
    // Resolve against current accounts and access windows, including tasks
    // created before a role change. A successful handover clears the issue.
    const {rows}=await pool.query<WorkflowIssue>(`
      WITH owners AS MATERIALIZED (
        SELECT u.id, u.active AND u.oidc_sub IS NOT NULL AS ready,
          ${effectivePermissionsSql} AS rights,${coverageScopeSql} AS scope
        FROM users u WHERE EXISTS (SELECT 1 FROM workflow_tasks t WHERE t.owner_id=u.id AND NOT t.done)
      ), problems AS (
        SELECT t.id,t.owner_id AS "ownerId",t.revision,a.action AS event,to_char(t.due,'YYYY-MM-DD') AS due,
          CASE WHEN NOT o.ready THEN 'inactive'
            WHEN NOT (($1::jsonb->>a.action)=ANY(o.rights)) OR NOT ${taskAllowedSql('o.rights')} THEN 'permission'
            WHEN o.scope IS NOT NULL AND NOT t.patient_id=ANY(o.scope) THEN 'scope' END AS issue
        FROM workflow_tasks t JOIN owners o ON t.owner_id=o.id JOIN audit_log a ON a.id=t.event_id
        ${taskSourceSql('$3')}
        WHERE NOT t.done AND a.action=ANY($2)
      ) SELECT * FROM problems WHERE issue IS NOT NULL ORDER BY due,id`,[taskRight,visibleTaskEvents(req.user),bundledRestrictedModules])
    await checkReadSession(pool,req)
    res.json(rows)
  })
  router.get('/workflows/:id/history',manage,async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const {rows}=await pool.query<WorkflowVersion>(`
      SELECT revision,event,active,delay,assignee,only_actor AS "onlyActor",notify,action,
        created_at AS "createdAt",actor_id AS "actorId" FROM workflow_versions
      WHERE original_rule=$1 AND event=ANY($2) ORDER BY revision DESC`,[id,visibleEvents(req.user)])
    if (!rows.length) throw new ApiError(404,'Regel nicht gefunden.')
    await checkReadSession(pool,req)
    res.json(rows)
  })
  router.put('/workflows/:id',manage,async(req,res) => {
    const id = req.params.id === 'new' ? null : identifier.parse(req.params.id)
    const {name,event,title,delay,active,assignee,onlyActor,notify,revision}=workflow.parse(req.body)
    if (!can(req.user,triggerRight[event])) throw new ApiError(403,'Kein Zugriff auf den ausgewählten Auslöser.')
    const rule = await writeOnce(req,pool,async db => {
      if (id && revision===undefined && ('onlyActor' in req.body || 'notify' in req.body))
        throw new ApiError(409,'Bitte die gelesene Regelversion mitsenden.')
      if (id) await lockRule(db,id,revision,visibleEvents(req.user))
      const accounts=[...new Set([onlyActor,assignee].filter(Boolean))]
      if (accounts.length && (await db.query(`SELECT u.id FROM users u WHERE u.id=ANY($1)
        AND (NOT $2::boolean OR (u.active AND u.oidc_sub IS NOT NULL AND $3=ANY(${effectivePermissionsSql})))`,
        [accounts,active,triggerRight[event]])).rowCount!==accounts.length) {
        throw new ApiError(400,'Das Teammitglied ist inaktiv, nicht verbunden oder hat keinen Zugriff auf den Auslöser.')
      }
      const values = [name,event,title,delay,active,assignee,onlyActor,notify]
      const {rows:[row]} = id
        ? await db.query(`UPDATE workflow_rules SET name=$1,event=$2,title=$3,delay=$4,active=$5,assignee=$6,
            only_actor=$7,notify=$8,revision=revision+1 WHERE id=$9 RETURNING ${fields}`,[...values,id])
        : await db.query(`INSERT INTO workflow_rules(name,event,title,delay,active,assignee,only_actor,notify)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${fields}`,values)
      await saveVersion(db,row.id,req.user.id,id?'updated':'created')
      return row
    })
    res.status(id ? 200 : 201).json(rule)
  })
  router.delete('/workflows/:id',manage,async(req,res) => {
    const id = identifier.parse(req.params.id)
    const {revision}=z.strictObject({revision:z.coerce.number().int().positive().optional()}).parse(req.query)
    await writeOnce(req,pool,async db => {
      await lockRule(db,id,revision,visibleEvents(req.user))
      await saveVersion(db,id,req.user.id,'deleted')
      await db.query('DELETE FROM workflow_rules WHERE id=$1',[id])
    })
    res.status(204).end()
  })
  router.get('/tasks', requirePermission('core.patients.read'), async(req,res) => {
    const tasks=(await pool.query(`SELECT t.id,t.title,to_char(t.due,'YYYY-MM-DD') AS due,t.source,t.done,t.notify,t.patient_id AS "patientId"
      FROM workflow_tasks t JOIN audit_log a ON a.id=t.event_id ${taskSourceSql('$4')}
      WHERE t.owner_id=$1 AND a.action=ANY($2) AND ${taskAllowedSql('$5')}
      AND ($3::uuid[] IS NULL OR t.patient_id=ANY($3)) ORDER BY t.done,t.due,t.id`,
      [req.user.id,visibleTaskEvents(req.user),allowedPatients(req),bundledRestrictedModules,req.user.permissions])).rows
    await checkReadSession(pool,req)
    res.json(tasks)
  })
  router.patch('/tasks/:id',requirePermission('core.patients.read'),async(req,res) => {
    const {done,revision} = z.strictObject({done:z.boolean(),revision:z.int().positive().optional()}).parse(req.body)
    const id = identifier.parse(req.params.id)
    await writeOnce(req,pool,async db => {
      const {rows:[row]} = await db.query(`UPDATE workflow_tasks SET done=$1,revision=revision+1 WHERE id=$2 AND owner_id=$3
        AND EXISTS (SELECT 1 FROM audit_log a ${taskSourceSql('$7')}
          WHERE a.id=workflow_tasks.event_id AND a.action=ANY($4) AND ${taskAllowedSql('$8')})
        AND ($5::uuid[] IS NULL OR patient_id=ANY($5)) AND ($6::int IS NULL OR revision=$6) RETURNING patient_id`,
        [done,id,req.user.id,visibleTaskEvents(req.user),allowedPatients(req),revision ?? null,bundledRestrictedModules,req.user.permissions])
      if (!row && revision!==undefined) throw new ApiError(409,'Die Aufgabe wurde inzwischen geändert oder übergeben. Bitte aktualisieren.')
      if (!row) throw new ApiError(404,'Aufgabe nicht gefunden.')
      await audit(db,req.user.id,done?'task.completed':'task.reopened',id,row.patient_id)
    })
    res.status(204).end()
  })
  return router
}
