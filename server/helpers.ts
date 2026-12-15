import type { Request, RequestHandler } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { can } from '../shared/access.js'
import type { User } from '../shared/types.js'
import { appendProofs, type AuditRecord } from './audit-chain.js'

declare global {
  namespace Express {
    interface Request {
      // Only available on routes mounted after the authentication middleware.
      user: User
      sessionId: string
      pilotCheck?: (db: PoolClient, final?: boolean) => Promise<void>
    }
  }
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly current?: unknown) {
    super(message)
  }
}

export const identifier = z.uuid({ error: 'Ungültige Kennung.' }).toLowerCase()

export function requirePermission(...permissions: [string, ...string[]]): RequestHandler {
  return (req, _res, next) => {
    if (!permissions.every(permission => can(req.user, permission))) {
      throw new ApiError(403, 'Keine Berechtigung für diese Aktion.')
    }
    next()
  }
}

const pending = new WeakMap<PoolClient, AuditRecord[]>()

export function transactionEvents(db:PoolClient):readonly AuditRecord[] {
  return pending.get(db) ?? []
}

// Exercise the real validation and constraint path, then discard both
// the provisional writes and their in-memory audit events.
export async function previewChanges<T>(db:PoolClient, run:()=>Promise<T>):Promise<T> {
  const events=pending.get(db)
  if (!events) throw Error('Transaktion fehlt.')
  const count=events.length
  await db.query('SAVEPOINT import_preview')
  try {
    return await run()
  } finally {
    await db.query('ROLLBACK TO import_preview')
    await db.query('RELEASE import_preview')
    events.length=count
  }
}

export async function transaction<T>(pool: Pool, run: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect()
  const events: AuditRecord[] = []
  pending.set(db, events)
  try {
    await db.query('BEGIN')
    const result = await run(db)
    // Acquire the global chain lock last, after all business row locks.
    // This serializes only the append and commit, not the whole operation.
    if (events.length) await appendProofs(db, events)
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    pending.delete(db)
    db.release()
  }
}

// Only use with repeatable local database work, never external side effects.
// A concurrent append can invalidate a REPEATABLE READ snapshot at commit.
export async function snapshotTransaction<T>(pool: Pool, run: (db: PoolClient) => Promise<T>): Promise<T> {
  for (let attempt=0;;attempt++) {
    try {
      return await transaction(pool, async db=>{
        await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
        return run(db)
      })
    } catch (error) {
      if ((error as {code?:string})?.code !== '40001') throw error
      if (attempt >= 3) throw new ApiError(409,'Parallele Änderung. Bitte erneut versuchen.')
    }
  }
}

// A slow read, audit append or local AI call may finish after a workstation
// has been locked. Scope or role changes also end this exact session.
export async function checkReadSession(pool:Pool,req:Request) {
  const valid=await pool.query(`SELECT 1 FROM sessions WHERE user_id=$1 AND session_id=$2
    AND least(idle_until,expires_at)>clock_timestamp()`,[req.user.id,req.sessionId])
  if(!valid.rowCount) throw new ApiError(401,'Bitte erneut anmelden.')
}

export async function requirePatient(db: PoolClient | Pool, id: string): Promise<void> {
  const patient = await db.query('SELECT id FROM patients WHERE id = $1', [identifier.parse(id)])
  if (!patient.rowCount) throw new ApiError(404, 'Patient nicht gefunden.')
}

/** The log and the change commit atomically. PostgreSQL delivers NOTIFY only after
 * commit. Only publish the event ID and kind, never names, chart text or tokens. */
export async function audit(
  db: PoolClient, userId: string, action: string, entityId: string, patientId?: string,
): Promise<void> {
  const events = pending.get(db)
  if (!events) throw new Error('Das Protokoll erfordert eine Transaktion.')
  if (!/^[a-z][a-z0-9._]{0,99}$/.test(action) || !/^[a-z0-9_.-]{1,150}$/i.test(entityId)) {
    throw new Error('Ungültige Protokollkennung.')
  }
  const {rows:[row]} = await db.query(`
    WITH event AS (
      INSERT INTO audit_log (user_id, action, entity_id, patient_id)
      VALUES ($1, $2, $3, $4) RETURNING *
    )
    SELECT event.*, extract(epoch from created_at)::text AS stamp,
      pg_notify('openhealth_events', json_build_object('id', id, 'action', action)::text)
    FROM event`, [userId, action, entityId, patientId ?? null])
  // During the initial demo bootstrap and upgrades from v6 the chain
  // columns do not exist yet. migrateAudit seals that initial dataset.
  if ('chain_position' in row) events.push(row)
}
