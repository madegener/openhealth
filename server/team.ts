import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { Patient } from '../shared/types.js'
import { administrativeActor } from './access.js'
import { changeScope, requireOwner } from './coverage-admin.js'
import { assertCoverageRoles } from './coverage-policy.js'
import { readJson, sealJson } from './data-protection.js'
import { ApiError, audit, checkReadSession, identifier, requirePatient, snapshotTransaction } from './helpers.js'
import { writeOnce } from './operations.js'

export async function migrateTeam(db: PoolClient) {
  await db.query(`
    ALTER TABLE users ADD COLUMN team_only boolean NOT NULL DEFAULT false,
      ADD CONSTRAINT separate_scopes CHECK (NOT (team_only AND coverage_only));
    CREATE TABLE treatment_access (
      id uuid PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES users,
      patient_id uuid NOT NULL REFERENCES patients,
      created_by uuid NOT NULL REFERENCES users,
      created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
      ends_at timestamptz,
      reason bytea,
      revoked_at timestamptz,
      revoked_by uuid REFERENCES users,
      reviewed_at timestamptz,
      reviewed_by uuid REFERENCES users,
      review bytea,
      CHECK ((ends_at IS NULL) = (reason IS NULL)),
      CHECK (ends_at > created_at AND ends_at <= created_at + interval '120 minutes'),
      CHECK ((revoked_at IS NULL) = (revoked_by IS NULL)),
      CHECK (num_nonnulls(reviewed_at, reviewed_by, review) IN (0,3)),
      CHECK (reviewed_at IS NULL OR (ends_at IS NOT NULL AND reviewed_at >= least(ends_at, revoked_at))),
      CHECK (user_id <> created_by AND user_id <> revoked_by AND user_id <> reviewed_by)
    );
    CREATE INDEX treatment_active ON treatment_access(user_id,patient_id,ends_at) WHERE revoked_at IS NULL;
    CREATE UNIQUE INDEX treatment_assignment ON treatment_access(user_id,patient_id)
      WHERE ends_at IS NULL AND revoked_at IS NULL;
    CREATE INDEX treatment_pending ON treatment_access(user_id, ends_at)
      WHERE ends_at IS NOT NULL AND reviewed_at IS NULL;
  `)
}

const assignment = z.strictObject({patientId:identifier})
const exceptional = assignment.extend({
  minutes:z.int().min(1).max(120),
  reason:z.string().trim().min(8).max(500),
})
const review = z.strictObject({
  result:z.enum(['accepted','followup']),
  note:z.string().trim().min(3).max(500),
})
const context = (user:string,patient:string,id:string) => ['treatment',user,patient,id].join('/')

export function teamRouter(pool:Pool) {
  const router = Router()
  router.use((req,_res,next)=>{
    requireOwner(req.user)
    next()
  })

  // Include inactive accounts, so an outstanding review cannot disappear on suspension.
  router.get('/', async (req,res)=>{
    const {rows} = await pool.query(`
      SELECT user_id AS "userId", count(*) FILTER (WHERE reviewed_at IS NULL
        AND ends_at IS NOT NULL AND (revoked_at IS NOT NULL OR ends_at<=now()))::int AS pending
      FROM treatment_access GROUP BY user_id`)
    await checkReadSession(pool,req)
    res.json(rows)
  })

  router.get('/:userId', async (req,res)=>{
    const userId = identifier.parse(req.params.userId)
    const access=await snapshotTransaction(pool, async db=>{
      const {rows:[account]} = await db.query('SELECT team_only AS "teamOnly", now() AS "serverNow" FROM users WHERE id=$1',[userId])
      if (!account) throw new ApiError(404,'Teammitglied nicht gefunden.')
      const {rows} = await db.query(`
        SELECT a.id, a.patient_id AS "patientId", p.protected_data, a.reason, a.review,
          a.created_at AS "createdAt", a.ends_at AS "endsAt", a.revoked_at AS "revokedAt",
          a.reviewed_at AS "reviewedAt", creator.name AS "createdBy", revoker.name AS "revokedBy",
          reviewer.name AS "reviewedBy", a.created_by, a.reviewed_by,
          CASE WHEN a.ends_at IS NOT NULL THEN (
            SELECT count(*)::int FROM audit_log l WHERE l.user_id=a.user_id AND l.patient_id=a.patient_id
              AND l.created_at>=a.created_at AND l.created_at<least(a.ends_at,a.revoked_at)
          ) END AS "eventCount"
        FROM treatment_access a JOIN patients p ON p.id=a.patient_id
          JOIN users creator ON creator.id=a.created_by LEFT JOIN users revoker ON revoker.id=a.revoked_by
          LEFT JOIN users reviewer ON reviewer.id=a.reviewed_by
        WHERE a.user_id=$1 ORDER BY a.created_at DESC, a.id`,[userId])
      const items = rows.map(({protected_data,reason,review:sealed,created_by,reviewed_by,...data})=>{
        const {firstName,lastName,birthDate} = readJson<Patient>('patient/'+data.patientId,protected_data)
        const key = context(userId,data.patientId,data.id)
        return {...data,firstName,lastName,birthDate,
          reason: reason && readJson<string>(key+'/reason/'+created_by,reason),
          review: sealed && readJson<z.infer<typeof review>>(key+'/review/'+reviewed_by,sealed)}
      })
      const active=await db.query(`SELECT 1 FROM sessions WHERE user_id=$1 AND session_id=$2
        AND least(idle_until,expires_at)>clock_timestamp() FOR SHARE`,[req.user.id,req.sessionId])
      if (!active.rowCount) throw new ApiError(401,'Bitte erneut anmelden.')
      await audit(db,req.user.id,'team.viewed',userId)
      return {...account, assignments:items.filter(i=>!i.endsAt), exceptions:items.filter(i=>i.endsAt)}
    })
    await checkReadSession(pool,req)
    res.json(access)
  })

  router.put('/:userId', async (req,res)=>{
    const {teamOnly} = z.strictObject({teamOnly:z.boolean()}).parse(req.body)
    await changeScope(pool,req,async (db,user)=>{
      if (user.coverageOnly || user.teamOnly === teamOnly) throw new ApiError(409,'Zugriffsmodus prüfen und neu laden.')
      if (teamOnly) {
        assertCoverageRoles(user.permissions!)
        if (!user.permissions?.includes('core.patients.read')) throw new ApiError(409,'Leserecht für Stammdaten erforderlich.')
      } else if ((await db.query(`SELECT 1 FROM treatment_access WHERE user_id=$1 AND
        ((ends_at IS NULL AND revoked_at IS NULL) OR (ends_at IS NOT NULL AND reviewed_at IS NULL)) LIMIT 1`,[user.id])).rowCount) {
        throw new ApiError(409,'Bitte zuerst Zuordnungen entfernen und alle Ausnahmen beenden und prüfen.')
      }
      await db.query('UPDATE users SET team_only=$2 WHERE id=$1',[user.id,teamOnly])
      await audit(db,req.user.id,teamOnly?'team.restricted':'team.unrestricted',user.id)
    })
    res.status(204).end()
  })

  for (const kind of ['assignments','exceptions']) {
    const temporary = kind==='exceptions'
    router.post('/:userId/'+kind, async (req,res)=>{
      const input = temporary ? exceptional.parse(req.body) : assignment.parse(req.body)
      const {patientId} = input
      const result = await changeScope(pool,req,async (db,user)=>{
        if (!user.teamOnly || !user.active || !user.permissions?.includes('core.patients.read')) {
          throw new ApiError(409,'Aktives, auf das Behandlungsteam beschränktes Konto mit Leserecht erforderlich.')
        }
        assertCoverageRoles(user.permissions)
        await requirePatient(db,patientId)
        // changeScope locks the target account across assignment and exception writes.
        if ((await db.query(`SELECT 1 FROM treatment_access WHERE user_id=$1 AND patient_id=$2
          AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at>clock_timestamp())`,[user.id,patientId])).rowCount) {
          throw new ApiError(409,'Für diese Person besteht bereits eine aktive Zuordnung oder Ausnahme.')
        }
        const id = randomUUID()
        const text = 'reason' in input ? sealJson(context(user.id,patientId,id)+'/reason/'+req.user.id,input.reason) : null
        const {rows:[row]} = await db.query(`
          INSERT INTO treatment_access(id,user_id,patient_id,created_by,ends_at,reason)
          VALUES ($1,$2,$3,$4,statement_timestamp()+$5::integer * interval '1 minute',$6)
          RETURNING id,created_at AS "createdAt",ends_at AS "endsAt"`,
        [id,user.id,patientId,req.user.id,'minutes' in input?input.minutes:null,text])
        await audit(db,req.user.id,temporary?'exception.granted':'team.assigned',id,patientId)
        return row
      })
      res.status(201).json(result)
    })

    router.delete('/:userId/'+kind+'/:id', async (req,res)=>{
      const id = identifier.parse(req.params.id)
      await changeScope(pool,req,async (db,user)=>{
        const {rows:[row]} = await db.query(`UPDATE treatment_access
          SET revoked_at=clock_timestamp(),revoked_by=$3 WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL
            AND (ends_at IS NOT NULL)=$4 AND (ends_at IS NULL OR ends_at>clock_timestamp())
          RETURNING patient_id`,[id,user.id,req.user.id,temporary])
        if (!row) throw new ApiError(404,'Aktiver Zugriff nicht gefunden.')
        await audit(db,req.user.id,temporary?'exception.revoked':'team.removed',id,row.patient_id)
      })
      res.status(204).end()
    })
  }

  router.put('/:userId/exceptions/:id/review', async (req,res)=>{
    const userId=identifier.parse(req.params.userId)
    const id=identifier.parse(req.params.id)
    const input=review.parse(req.body)
    // This follow-up records a decision. It does not change rights or terminate sessions.
    await writeOnce(req,pool,async db=>{
      const actor=await administrativeActor(db,req,'core.users.manage')
      requireOwner(actor)
      const {rows:[item]} = await db.query(`SELECT patient_id, reviewed_at,
        revoked_at IS NOT NULL OR ends_at<=clock_timestamp() AS ended FROM treatment_access
        WHERE id=$1 AND user_id=$2 AND ends_at IS NOT NULL FOR UPDATE`,[id,userId])
      if (!item) throw new ApiError(404,'Ausnahme nicht gefunden.')
      if (!item.ended || item.reviewed_at || actor.id===userId) throw new ApiError(409,'Nur beendete, ungeprüfte Ausnahmen eines anderen Kontos können geprüft werden.')
      const sealed = sealJson(context(userId,item.patient_id,id)+'/review/'+actor.id,input)
      await db.query('UPDATE treatment_access SET reviewed_at=clock_timestamp(),reviewed_by=$2,review=$3 WHERE id=$1',[id,actor.id,sealed])
      await audit(db,actor.id,'exception.reviewed',id,item.patient_id)
    })
    res.status(204).end()
  })
  return router
}
