import { Router, type Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { can } from '../shared/access.js'
import { verifyAudit } from './audit-chain.js'
import { bundledRestrictedModules } from './modules/catalog.js'
import { ApiError, audit, identifier, requirePermission, snapshotTransaction, transaction } from './helpers.js'

export { migrateAudit } from './audit-chain.js'

const day = z.iso.date().refine(value=>value>='0001-01-01')
const filters = z.strictObject({
  limit:z.union([z.number(),z.string().regex(/^[1-9][0-9]{0,2}$/).transform(Number)]).pipe(z.int().min(1).max(200)).default(200),
  before:z.string().regex(/^[1-9][0-9]{0,18}$/).refine(value=>value.length<19 || value<='9223372036854775807').optional(),
  userId:identifier.optional(), patientId:identifier.optional(),
  action:z.string().regex(/^[a-z][a-z0-9._]{0,99}$/).optional(),
  from:day.optional(), to:day.optional(),
}).refine(value=>!value.from || !value.to || value.from<=value.to,'Das Enddatum liegt vor dem Beginn.')

// Verify again before returning the page or an expensive integrity result.
// Account and permission changes invalidate the session in PostgreSQL.
async function logRead(db:PoolClient, req:Request, action:string, reference:string) {
  const valid = await db.query(`SELECT 1 FROM sessions WHERE user_id=$1 AND session_id=$2
    AND least(idle_until,expires_at)>clock_timestamp() FOR SHARE`,[req.user.id,req.sessionId])
  if (!valid.rowCount) throw new ApiError(401,'Bitte erneut anmelden.')
  await audit(db,req.user.id,action,reference)
}

async function list(pool:Pool, req:Request, input:unknown) {
  const {limit,before,userId,patientId,action,from,to} = filters.parse(input)
  const directory = can(req.user,'core.patients.read')
  if (patientId && !directory) throw new ApiError(403,'Kein Zugriff auf die Patientenliste.')
  return transaction(pool, async db=>{
    // Keep chain positions and actions visible for audit. A directory grant
    // alone must not link a person to a confidential module, even by filtering
    // for the patient or by looking up a correction to an old entry.
    const hidden=directory ? (await db.query<{id:string}>(`
      SELECT id FROM module_installations m
      WHERE (manifest ? 'explicitAccess' OR manifest ? 'quotaSeries' OR manifest ? 'invoicing' OR id=ANY($1::text[]))
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(m.manifest->'forms') f
          WHERE NOT (m.id || '.' || (f->>'id') || '.read' = ANY($2::text[])))`,
      [bundledRestrictedModules,req.user.permissions ?? []])).rows.map(m=>m.id) : []
    const {rows} = await db.query(`
      SELECT a.id, a.chain_position AS position, a.created_at AS "createdAt",
        a.user_id AS "userId", u.name AS "userName", a.action,
        CASE WHEN visible.allowed OR a.patient_id IS NULL THEN a.entity_id END AS "entityId",
        CASE WHEN visible.allowed THEN a.patient_id END AS "patientId"
      FROM audit_log a JOIN users u ON u.id = a.user_id
      CROSS JOIN LATERAL (SELECT $8::boolean AND CASE
        WHEN a.action LIKE 'confidential.%' THEN $10::boolean
        WHEN cardinality($9::text[])=0 OR a.patient_id IS NULL THEN true
        WHEN a.action LIKE 'speech.%' OR a.action LIKE 'module.draft.%' OR a.action LIKE 'billing.%' OR a.action LIKE 'remedies.%'
          OR a.action IN ('module.archive.viewed','module.entries.viewed','module.waiting.viewed','module.reservations.viewed',
            'amendments.viewed','module.exported','today.opened')
          THEN NOT (split_part(a.entity_id,'.',1)=ANY($9))
        WHEN a.action='module.entry.created' THEN NOT EXISTS (
          SELECT 1 FROM module_entries e WHERE e.module_id=ANY($9)
            AND e.patient_id=a.patient_id AND e.id::text=a.entity_id)
        WHEN a.action IN ('amendment.addendum','amendment.correction') THEN NOT EXISTS (
          SELECT 1 FROM amendments n JOIN module_entries e ON e.id=n.module_entry_id
            WHERE e.module_id=ANY($9) AND n.patient_id=a.patient_id AND n.id::text=a.entity_id)
        ELSE true END AS allowed) visible
      WHERE ($1::bigint IS NULL OR a.chain_position<$1)
        AND ($2::uuid IS NULL OR a.user_id=$2)
        AND ($3::uuid IS NULL OR (a.patient_id=$3 AND visible.allowed))
        AND ($4::text IS NULL OR a.action=$4)
        AND ($5::date IS NULL OR a.created_at>=($5::date::timestamp AT TIME ZONE 'Europe/Berlin'))
        AND ($6::date IS NULL OR a.created_at<(($6::date+1)::timestamp AT TIME ZONE 'Europe/Berlin'))
      ORDER BY a.chain_position DESC LIMIT $7`, [before,userId,patientId,action,from,to,limit+1,directory,hidden,can(req.user,'core.documents.confidential.read')])
    const items = rows.slice(0,limit)
    const last = items.at(-1)?.position
    const next = rows.length>limit ? last : null
    // Record a nonclinical range, never search terms. The read itself
    // becomes visible on refresh, outside the page that caused it.
    await logRead(db,req,'audit.viewed',items.length ? 'audit.'+items[0].position+'-'+last : 'audit.empty')
    return {items,next}
  })
}

export function auditRouter(pool:Pool) {
  const router = Router()
  const read = requirePermission('core.audit.read')
  router.get('/audit', read, async (req,res)=>{
    const {items,next} = await list(pool,req,req.query)
    if (next) res.set('X-Next-Cursor',next)
    res.json(items)
  })
  router.post('/audit/search', read, async (req,res)=>{
    res.json(await list(pool,req,req.body))
  })
  router.post('/audit/check', read, async (req,res)=>{
    z.strictObject({}).parse(req.body ?? {})
    const report = await snapshotTransaction(pool,verifyAudit)
    await transaction(pool,db=>logRead(db,req,report.ok ? 'audit.verified':'audit.mismatch','audit.'+report.checked))
    res.json(report)
  })
  return router
}
