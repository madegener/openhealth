import { Router, type Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { Patient } from '../shared/types.js'
import { changeScope, requireOwner } from './coverage-admin.js'
import { assertCoverageRoles } from './coverage-policy.js'
import { readJson } from './data-protection.js'
import { ApiError, audit, checkReadSession, identifier, requirePatient } from './helpers.js'
import { teamRouter } from './team.js'

export { requireOwner }

declare global {
  namespace Express {
    interface Request { patientScope: string[] | null }
  }
}

export async function migrateCoverage(db: PoolClient) {
  await db.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS coverage_only boolean NOT NULL DEFAULT false;
    CREATE TABLE IF NOT EXISTS coverage_grants (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users,
      patient_id uuid NOT NULL REFERENCES patients,
      starts_at timestamptz NOT NULL,
      ends_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      created_by uuid NOT NULL REFERENCES users,
      revoked_at timestamptz,
      revoked_by uuid REFERENCES users,
      CHECK (starts_at < ends_at AND isfinite(starts_at) AND isfinite(ends_at)),
      CHECK ((revoked_by IS NULL) = (revoked_at IS NULL))
    );
    CREATE INDEX IF NOT EXISTS coverage_active ON coverage_grants(user_id, ends_at, patient_id)
      WHERE revoked_at IS NULL;
  `)
}

// Null is reserved for ordinary accounts. An empty set grants no patient access.
export function allowedPatients(req: Request): string[] | null {
  return req.user.coverageOnly || req.user.teamOnly ? req.patientScope ?? [] : null
}

// The session query reads grants and roles from one database snapshot.
// Never return the patient list in /me or put it in a Keycloak token.
export const coverageScopeSql = `CASE WHEN u.coverage_only THEN ARRAY(
  SELECT patient_id FROM coverage_grants
  WHERE user_id = u.id AND revoked_at IS NULL AND starts_at <= now() AND ends_at > now()
) WHEN u.team_only THEN ARRAY(
  SELECT patient_id FROM treatment_access WHERE user_id = u.id AND revoked_at IS NULL
    AND (ends_at IS NULL OR ends_at > now())
) END`

export const coverageEndSql = `CASE WHEN u.coverage_only THEN (
  SELECT min(ends_at) FROM coverage_grants WHERE user_id = u.id AND revoked_at IS NULL AND ends_at > now()
) WHEN u.team_only THEN (
  SELECT min(ends_at) FROM treatment_access WHERE user_id = u.id AND revoked_at IS NULL AND ends_at > now()
) END`

const grant = z.strictObject({
  patientId: identifier, startsAt: z.iso.datetime({ offset: true }), endsAt: z.iso.datetime({ offset: true }),
}).refine(value => Date.parse(value.startsAt) < Date.parse(value.endsAt) && Date.parse(value.endsAt) > Date.now(),
  'Das Ende muss nach dem Beginn und in der Zukunft liegen.')

export function coverageRouter(pool: Pool) {
  const router = Router()
  // Route parameters have already been decoded by Express. Mount on the
  // parent paths so new nested chart, export and module routes inherit this.
  router.use(['/patients/:patientId','/modules/:moduleId/patients/:patientId'], (req,_res,next) => {
    const scope = allowedPatients(req)
    const id = req.params.patientId
    if (scope && (typeof id !== 'string' || (!['lookup','search','import'].includes(id.toLowerCase()) && !scope.includes(identifier.parse(id))))) {
      throw new ApiError(404,'Patient nicht gefunden.')
    }
    next()
  })
  router.use('/appointments', (req,_res,next) => {
    const scope = allowedPatients(req)
    if (scope && req.body?.patientId !== undefined && !scope.includes(identifier.parse(req.body.patientId))) {
      throw new ApiError(404,'Patient nicht gefunden.')
    }
    next()
  })
  router.use('/treatment', teamRouter(pool))
  router.use('/coverage', (req,_res,next) => {
    requireOwner(req.user)
    next()
  })

  router.get('/coverage/:userId', async (req,res) => {
    const id = identifier.parse(req.params.userId)
    const {rows:[account]} = await pool.query('SELECT coverage_only AS "coverageOnly" FROM users WHERE id=$1',[id])
    if (!account) throw new ApiError(404,'Teammitglied nicht gefunden.')
    const {rows} = await pool.query(`
      SELECT g.id, g.patient_id AS "patientId", g.starts_at AS "startsAt", g.ends_at AS "endsAt",
        g.revoked_at AS "revokedAt", p.protected_data
      FROM coverage_grants g JOIN patients p ON p.id = g.patient_id WHERE g.user_id = $1
      ORDER BY (g.revoked_at IS NULL AND g.ends_at > now()) DESC, g.ends_at DESC, g.id`,[id])
    const grants = rows.map(({protected_data,...entry}) => {
      const {firstName, lastName, birthDate} = readJson<Patient>('patient/'+entry.patientId,protected_data)
      return {...entry, firstName, lastName, birthDate}
    })
    await checkReadSession(pool,req)
    res.json({...account, grants})
  })

  router.put('/coverage/:userId', async (req,res) => {
    const {coverageOnly} = z.strictObject({coverageOnly:z.boolean()}).parse(req.body)
    await changeScope(pool, req, async (db,user) => {
      if (user.teamOnly) throw new ApiError(409,'Dieses Konto ist auf das Behandlungsteam beschränkt.')
      if (coverageOnly === user.coverageOnly) throw new ApiError(409,'Der Zugriffsmodus wurde bereits geändert. Bitte neu laden.')
      if (coverageOnly) assertCoverageRoles(user.permissions!)
      // Switching back requires a separate explicit decision after every
      // current or future grant was individually withdrawn or expired.
      if (!coverageOnly && (await db.query(`SELECT 1 FROM coverage_grants
        WHERE user_id=$1 AND revoked_at IS NULL AND ends_at > now()`,[user.id])).rowCount) {
        throw new ApiError(409,'Bitte zuerst alle aktiven und geplanten Freigaben entziehen.')
      }
      await db.query('UPDATE users SET coverage_only = $1 WHERE id = $2',[coverageOnly,user.id])
      await audit(db, req.user.id, coverageOnly ? 'coverage.restricted' : 'coverage.unrestricted', user.id)
    })
    res.status(204).end()
  })

  router.post('/coverage/:userId/grants', async (req,res) => {
    const result = await changeScope(pool, req, async (db,user) => {
      const {patientId, startsAt, endsAt} = grant.parse(req.body)
      if (!user.coverageOnly || !user.active || !user.permissions?.includes('core.patients.read')) {
        throw new ApiError(409,'Aktive Vertretung mit Leserecht für Stammdaten erforderlich.')
      }
      assertCoverageRoles(user.permissions)
      await requirePatient(db, patientId)
      const { rows: [added] } = await db.query(`
        INSERT INTO coverage_grants(user_id, patient_id, starts_at, ends_at, created_by)
        SELECT $1,$2,$3,$4,$5 WHERE $4::timestamptz > now() AND NOT EXISTS (
          SELECT 1 FROM coverage_grants WHERE user_id=$1 AND patient_id=$2 AND revoked_at IS NULL
          AND starts_at < $4 AND ends_at > $3)
        RETURNING id`,[user.id,patientId,startsAt,endsAt,req.user.id])
      if (!added) throw new ApiError(409,'Die Freigabe ist abgelaufen oder überschneidet sich mit einer anderen Freigabe.')
      await audit(db,req.user.id,'coverage.granted',added.id,patientId)
      return {id:added.id}
    })
    res.status(201).json(result)
  })

  router.delete('/coverage/:userId/grants/:id', async (req,res) => {
    const id = identifier.parse(req.params.id)
    await changeScope(pool, req, async (db,user) => {
      const {rows:[row]} = await db.query(`
        UPDATE coverage_grants SET revoked_at=now(),revoked_by=$3
        WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL AND ends_at>now() RETURNING patient_id`,
      [id,user.id,req.user.id])
      if (!row) throw new ApiError(404,'Keine aktive oder geplante Freigabe gefunden.')
      await audit(db,req.user.id,'coverage.revoked',id,row.patient_id)
    })
    res.status(204).end()
  })
  return router
}
