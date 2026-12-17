import {isRemedies} from '../shared/remedies.js'
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { can } from '../shared/access.js'
import type { Amendment } from '../shared/archive.js'
import {activeModule} from './modules/entries.js'
import { formPermission } from '../shared/modules.js'
import { hasQuotaContext } from './modules/quota.js'
import { hasGoalContext } from './modules/goals.js'
import type { User } from '../shared/types.js'
import { readJson, sealJson } from './data-protection.js'
import { checkReadSession, ApiError, audit, identifier, requirePatient, requirePermission, transaction, snapshotTransaction } from './helpers.js'
import { prepareCopy } from './record-copy.js'
import { writeOnce } from './operations.js'

export async function migrateArchive(db: PoolClient) {
  // Composite keys keep both kinds of link inside the same patient's record.
  await db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS chart_patient_entry ON chart_entries(patient_id, id);
    CREATE UNIQUE INDEX IF NOT EXISTS module_patient_entry ON module_entries(patient_id, id);
    CREATE TABLE IF NOT EXISTS amendments (
      id uuid PRIMARY KEY,
      patient_id uuid NOT NULL REFERENCES patients,
      chart_id uuid,
      module_entry_id uuid,
      author_id uuid NOT NULL REFERENCES users,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      protected_data bytea NOT NULL,
      CHECK (num_nonnulls(chart_id, module_entry_id) = 1),
      FOREIGN KEY (patient_id, chart_id) REFERENCES chart_entries(patient_id, id),
      FOREIGN KEY (patient_id, module_entry_id) REFERENCES module_entries(patient_id, id)
    );
    CREATE INDEX IF NOT EXISTS amendments_by_patient ON amendments(patient_id,created_at,id);
  `)
}

const moduleId = z.string().regex(/^[a-z][a-z0-9-]{0,62}$/)
const input = z.strictObject({
  entryId: identifier, moduleId: moduleId.optional(),
  kind: z.enum(['correction', 'addendum']),
  reason: z.string().trim().min(1).max(500),
  content: z.string().trim().min(1).max(30_000),
})

export async function insertAmendment(db:PoolClient,user:User,patientId:string,entryId:string,
    mod:string|undefined,payload:Pick<Amendment,'kind'|'reason'|'content'>) {
  const link={id:randomUUID(),patientId,entryId,moduleId:mod ?? null,authorId:user.id}
  const {rows:[row]}=await db.query(`INSERT INTO amendments(id,patient_id,chart_id,module_entry_id,author_id,protected_data)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING created_at AS "createdAt"`,
    [link.id,patientId,mod ? null : entryId,mod ? entryId : null,user.id,sealJson(context(link),payload)])
  await audit(db,user.id,'amendment.'+payload.kind,link.id,patientId)
  return {...link,...payload,authorName:user.name,createdAt:row.createdAt}
}

function context(item: Pick<Amendment,'patientId'|'authorId'|'moduleId'|'entryId'|'id'>) {
  return ['amendment',item.patientId,item.authorId,item.moduleId ?? 'core',item.entryId,item.id].join('/')
}

async function allowedForms(db: PoolClient, user: User, id: string, write: boolean) {
  const manifest=await activeModule(db,id,write?'entries:write':'entries:read')
  const modes = write ? ['read','write'] as const : ['read'] as const
  // A correction to an invoice or payment needs a dedicated counter-entry.
  const allowed = manifest.forms.filter(form => {
    if (write && (manifest.id==='hmv' || isRemedies(manifest))) return false
    if (write && manifest.reservations && form.id==='booking') return false
    if (write && manifest.invoicing && form.id!=='service') return false
    if (write && !hasQuotaContext(user,manifest,form.id)) return false
    if (write && !hasGoalContext(user,manifest,form.id)) return false
    return modes.every(mode =>
      manifest.permissions.includes(mode === 'read' ? 'entries:read' : 'entries:write') &&
      can(user,formPermission(id,form.id,mode)))
  })
  if (!allowed.length) throw new ApiError(403,'Kein Zugriff auf die Formulare dieses Moduls.')
  return allowed.map(form => form.id)
}

type Stored = Omit<Amendment,'kind'|'reason'|'content'> & {protected_data: Buffer}

// A null filter is reserved for a complete copy, after checking all module rights.
async function readAmendments(db: PoolClient, patient: string, filter: {moduleId?: string,forms?: string[]} | null) {
  const { rows } = await db.query<Stored>(`
    SELECT a.id, a.patient_id AS "patientId", coalesce(a.chart_id,a.module_entry_id) AS "entryId",
      e.module_id AS "moduleId", a.author_id AS "authorId", u.name AS "authorName", a.created_at AS "createdAt",
      a.protected_data
    FROM amendments a JOIN users u ON a.author_id=u.id
    LEFT JOIN module_entries e ON e.id=a.module_entry_id AND e.patient_id=a.patient_id
    WHERE a.patient_id=$1 AND ($2::boolean OR ($3::text IS NULL AND a.chart_id IS NOT NULL)
      OR (e.module_id=$3 AND e.form_id = ANY($4::text[])))
    ORDER BY a.created_at, a.id`, [patient,filter === null,filter?.moduleId,filter?.forms])
  return rows.map(({protected_data,...entry}) => ({
    ...entry,...readJson<Pick<Amendment,'kind'|'reason'|'content'>>(context(entry),protected_data),
  }))
}

export function readModuleAmendments(db:PoolClient,patient:string,moduleId:string,forms:string[]) {
  return readAmendments(db,patient,{moduleId,forms})
}

export function archiveRouter(pool: Pool) {
  const router = Router()
  const records = requirePermission('core.patients.read','core.records.read')
  const base = '/patients/:id'

  router.get(base+'/amendments',records,async(req,res)=>{
    const patientId = identifier.parse(req.params.id)
    const {moduleId: mod} = z.strictObject({moduleId:moduleId.optional()}).parse(req.query)
    const result = await transaction(pool,async db=>{
      await requirePatient(db,patientId)
      const forms = mod ? await allowedForms(db,req.user,mod,false) : undefined
      const items = await readAmendments(db,patientId,{moduleId:mod,forms})
      if (items.length) await audit(db,req.user.id,'amendments.viewed',mod ?? patientId,patientId)
      return items
    })
    await checkReadSession(pool,req)
    res.json(result)
  })

  router.post(base+'/amendments',records,requirePermission('core.records.write'),async(req,res)=>{
    const patientId = identifier.parse(req.params.id)
    const {entryId,moduleId:mod,...payload} = input.parse(req.body)
    async function checkTarget(db:PoolClient) {
      await requirePatient(db,patientId)
      const target = mod
        ? await db.query(`SELECT id FROM module_entries WHERE patient_id=$1 AND id=$2 AND module_id=$3
            AND form_id=ANY($4::text[])`,[patientId,entryId,mod,await allowedForms(db,req.user,mod,true)])
        : await db.query('SELECT id FROM chart_entries WHERE patient_id=$1 AND id=$2',[patientId,entryId])
      if (!target.rowCount) throw new ApiError(404,'Ursprünglicher Eintrag nicht gefunden.')
    }
    const result = await writeOnce(req,pool,async db=>{
      await checkTarget(db)
      return insertAmendment(db,req.user,patientId,entryId,mod,payload)
    },checkTarget)
    res.status(201).json(result)
  })

  const copyRights=requirePermission('core.export.run','core.documents.read','core.calendar.read')
  const approval=z.strictObject({token:z.string().regex(/^[0-9a-f]{64}$/),
    omit:z.array(z.string().min(1).max(85)).max(5000),identityChecked:z.literal(true),
    thirdPartyChecked:z.literal(true),storageChecked:z.literal(true)})
  router.post([base+'/archive/review',base+'/archive'],records,copyRights,async(req,res)=>{
    const patientId=identifier.parse(req.params.id)
    const reviewing=req.path.toLowerCase().replace(/\/$/,'').endsWith('/review')
    const release=reviewing ? undefined : approval.parse(req.body)
    if (reviewing) z.strictObject({}).parse(req.body)
    const data=await snapshotTransaction(pool,async db=>{
      const copy=await prepareCopy(db,patientId,req.user,req.sessionId,()=>readAmendments(db,patientId,null))
      const result=release ? copy.render(release.token,release.omit) : copy.preview
      const valid=await db.query(`SELECT 1 FROM sessions WHERE user_id=$1 AND session_id=$2
        AND least(idle_until,expires_at)>clock_timestamp() FOR SHARE`,[req.user.id,req.sessionId])
      if(!valid.rowCount) throw new ApiError(401,'Bitte erneut anmelden.')
      await audit(db,req.user.id,!release?'chart.export.reviewed':release.omit.length?'chart.export.partial':'chart.exported',patientId,patientId)
      return result
    })
    await checkReadSession(pool,req)
    if (!Buffer.isBuffer(data)) { res.json(data); return }
    const filename=release?.omit.length?'OpenHealth-Teilkopie.zip':'OpenHealth-Aktenkopie.zip'
    res.set({'Content-Type':'application/zip','Content-Disposition':'attachment; filename="'+filename+'"',
      'Content-Security-Policy':"sandbox; default-src 'none'"}).send(data)
  })
  return router
}
