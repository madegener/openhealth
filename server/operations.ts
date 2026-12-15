import { createHmac } from 'node:crypto'
import type { Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import { indexKey, readJson, sealJson } from './data-protection.js'
import { ApiError, identifier, transaction } from './helpers.js'

// Exactly one local commit per actor + operation ID. Only wrap a single local
// mutation, never calls to Keycloak, AI services or other external systems.
export async function writeOnce<T>(req: Request, pool: Pool, change: (db: PoolClient) => Promise<T>,
    checkReplay?: (db: PoolClient)=>Promise<unknown>): Promise<T> {
  const value = req.get('Idempotency-Key')
  // Linearize the write with logout, permission changes and grant expiry,
  // even when a prior transaction delayed us. Rejecting here rolls it all back.
  async function checkSession(db: PoolClient) {
    await req.pilotCheck?.(db,true)
    const current = await db.query(`SELECT 1 FROM sessions WHERE user_id=$1 AND session_id=$2
      AND least(idle_until,expires_at)>clock_timestamp() FOR SHARE`,[req.user.id,req.sessionId])
    if (!current.rowCount) throw new ApiError(401,'Bitte erneut anmelden.')
  }
  // Existing v1 clients have no retry token, but the same authorization rules.
  if (value === undefined) return transaction(pool,async db=>{
    await req.pilotCheck?.(db)
    const result = await change(db)
    await checkSession(db)
    return result
  })
  const operation = identifier.parse(value)
  const actor = req.user.id
  const context = 'operation/' + actor + '/' + operation + '/' + req.sessionId
  const fingerprint = createHmac('sha256',indexKey('operation'))
    .update(JSON.stringify([req.method,req.originalUrl,req.get('X-OpenHealth-Filename'),req.get('content-type')]))
    .update(Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body ?? null)).digest()

  return transaction(pool, async db => {
    await db.query('SELECT pg_advisory_xact_lock(1106,hashtext($1))',[actor+'/'+operation])
    const {rows:[old]} = await db.query(
      'SELECT session_id, fingerprint, result FROM saved_operations WHERE actor=$1 AND operation=$2',
      [actor,operation])
    if (old) {
      if (old.session_id !== req.sessionId || !fingerprint.equals(old.fingerprint)) {
        throw new ApiError(409,'Diese Vorgangskennung wurde bereits verwendet. Bitte den gespeicherten Stand prüfen.')
      }
      await checkReplay?.(db)
      await checkSession(db)
      return readJson<{result:T}>(context,old.result).result
    }
    await req.pilotCheck?.(db)
    const result = await change(db)
    await db.query(`INSERT INTO saved_operations(actor,operation,session_id,fingerprint,result)
      VALUES($1,$2,$3,$4,$5)`,[actor,operation,req.sessionId,fingerprint,sealJson(context,{result})])
    await db.query("DELETE FROM saved_operations WHERE created_at < now() - interval '24 hours'")
    await checkSession(db)
    return result
  })
}
