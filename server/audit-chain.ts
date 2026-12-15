import { createHmac } from 'node:crypto'
import type { PoolClient } from 'pg'
import { indexKey } from './data-protection.js'

export interface AuditRecord {
  id: string
  stamp: string
  user_id: string
  action: string
  entity_id: string
  patient_id: string | null
}

type Cursor = { position: string, digest: string }
type Sealed = AuditRecord & { chain_position: string, seal: string }
const genesis: Cursor = {position:'0',digest:'0'.repeat(64)}
const columns = 'id, extract(epoch from created_at)::text AS stamp, user_id, action, entity_id, patient_id'

// Use the exact PostgreSQL timestamp (including microseconds) and strings for
// bigint identifiers. Never rely on Date rounding, the server zone or locale.
function next(key: Buffer, previous: Cursor, row: AuditRecord): Cursor {
  const position = (BigInt(previous.position)+1n).toString()
  const digest = createHmac('sha256',key).update(JSON.stringify([
    'OpenHealth/audit/v1',position,previous.digest,row.id,row.stamp,
    row.user_id,row.action,row.entity_id,row.patient_id,
  ])).digest('hex')
  return {position,digest}
}

export async function migrateAudit(db:PoolClient) {
  await db.query(`
    ALTER TABLE audit_log
      ADD COLUMN chain_position bigint UNIQUE CHECK (chain_position > 0),
      ADD COLUMN seal text CHECK (length(seal) = 64);
    CREATE INDEX audit_unsigned ON audit_log(id) WHERE chain_position IS NULL OR seal IS NULL;
    CREATE INDEX audit_by_actor ON audit_log(user_id, chain_position DESC);
    CREATE INDEX audit_by_kind ON audit_log(action, chain_position DESC);
    CREATE INDEX audit_by_time ON audit_log(created_at);
    CREATE TABLE audit_head (
      singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
      position bigint NOT NULL CHECK (position >= 0),
      digest text NOT NULL CHECK (length(digest) = 64)
    );
    CREATE TABLE event_consumers (
      consumer text PRIMARY KEY,
      position bigint NOT NULL CHECK (position >= 0),
      digest text NOT NULL CHECK (length(digest) = 64)
    );
  `)
  await db.query('INSERT INTO audit_head (position,digest) VALUES ($1,$2)', [genesis.position,genesis.digest])
  // Legacy rows are protected from this point forward, without replaying
  // the original INSERT triggers that already produced the practice tasks.
  for (;;) {
    const {rows} = await db.query<AuditRecord>(`
      SELECT ${columns} FROM audit_log WHERE chain_position IS NULL ORDER BY id LIMIT 500`)
    if (!rows.length) break
    await appendProofs(db, rows)
  }
  await db.query(`
    CREATE FUNCTION require_audit_seal() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM audit_log WHERE id=NEW.id AND chain_position IS NOT NULL AND seal IS NOT NULL) THEN
        RAISE EXCEPTION 'Missing audit seal';
      END IF;
      RETURN NULL;
    END;
    $$;
    CREATE CONSTRAINT TRIGGER audit_must_be_sealed AFTER INSERT ON audit_log
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_audit_seal();
  `)
}

// IDs can be allocated in a different order than transactions commit. Only
// chain_position is a safe high-water mark for a resumable local consumer.
export async function appendProofs(db:PoolClient, records:AuditRecord[]) {
  const {rows:[head]} = await db.query<Cursor>('SELECT position,digest FROM audit_head WHERE singleton FOR UPDATE')
  if (!head) throw new Error('Protokollkopf fehlt.')
  let cursor = head
  const key = indexKey('audit')
  const proofs = records.map(row=>{
    cursor = next(key,cursor,row)
    return {id:row.id,...cursor}
  })
  const { rowCount } = await db.query(`
    UPDATE audit_log a SET chain_position=p.position, seal=p.digest FROM
      jsonb_to_recordset($1::jsonb) AS p(id bigint,position bigint,digest text)
      WHERE a.id=p.id AND a.chain_position IS NULL AND a.seal IS NULL`, [JSON.stringify(proofs)])
  if (rowCount !== records.length) throw new Error('Protokoll nicht vollständig geschrieben.')
  await db.query('UPDATE audit_head SET position=$1,digest=$2',[cursor.position,cursor.digest])
}

export async function readBatch(db:PoolClient, cursor:Cursor, limit:number, through?:string, key: Buffer=indexKey('audit')) {
  const {rows} = await db.query<Sealed>(`
    SELECT ${columns}, chain_position,seal FROM audit_log
    WHERE chain_position>$1 AND ($3::bigint IS NULL OR chain_position<=$3)
    ORDER BY chain_position LIMIT $2`,[cursor.position,limit,through])
  for (const row of rows) {
    const expected = next(key,cursor,row)
    if (expected.position !== row.chain_position || expected.digest !== row.seal) {
      return {valid:false,cursor,rows:[]}
    }
    cursor = expected
  }
  return {valid:true,cursor,rows}
}

// Called inside one repeatable-read snapshot. Keep memory bounded even when
// the log is larger than the response limit or spans several years.
export async function verifyAudit(db:PoolClient, key: Buffer=indexKey('audit')) {
  const {rows:[head]} = await db.query<Cursor>('SELECT position,digest FROM audit_head')
  let cursor = genesis
  const mismatch = ()=>({ok:false,checked:cursor.position,at:(BigInt(cursor.position)+1n).toString()})
  for (;;) {
    const batch = await readBatch(db,cursor,500,undefined,key)
    cursor = batch.cursor
    if (!batch.valid) return mismatch()
    if (batch.rows.length < 500) break
  }
  const orphan = await db.query('SELECT 1 FROM audit_log WHERE chain_position IS NULL OR seal IS NULL LIMIT 1')
  if (orphan.rowCount || head?.position !== cursor.position || head.digest !== cursor.digest) return mismatch()
  return {ok:true,checked:cursor.position,digest:cursor.digest}
}

// Only called with the log, head and cursors locked in the final transaction.
// Validate the old chain and every consumer's checkpoint before replacing
// seals. Positions, event identifiers and timestamps never change.
export async function rotateAudit(db:PoolClient,newKey:Buffer) {
  const {rowCount}=await db.query(`SELECT 1 FROM event_consumers c
    LEFT JOIN audit_log a ON a.chain_position=c.position WHERE c.digest IS DISTINCT FROM
    (CASE WHEN c.position=0 THEN $1 ELSE a.seal END) LIMIT 1`,[genesis.digest])
  if (rowCount || !(await verifyAudit(db)).ok) throw new Error('Protokoll oder Leseposition beschädigt.')
  const key=indexKey('audit',newKey)
  let cursor=genesis
  for (;;) {
    const {rows}=await db.query<AuditRecord>(`SELECT ${columns} FROM audit_log
      WHERE chain_position>$1 ORDER BY chain_position LIMIT 500`,[cursor.position])
    if (!rows.length) break
    const proofs=rows.map(row=>{
      cursor=next(key,cursor,row)
      return cursor
    })
    await db.query(`UPDATE audit_log a SET seal=p.digest FROM
      jsonb_to_recordset($1::jsonb) AS p(position bigint,digest text)
      WHERE a.chain_position=p.position`,[JSON.stringify(proofs)])
  }
  await db.query('UPDATE audit_head SET digest=$1 WHERE position=$2',[cursor.digest,cursor.position])
  await db.query(`UPDATE event_consumers c SET digest=a.seal FROM audit_log a WHERE a.chain_position=c.position`)
  if (!(await verifyAudit(db,key)).ok) throw new Error('Prüfung der aktualisierten Ereigniskette fehlgeschlagen.')
}

export async function lockConsumer(db: PoolClient, name:string) {
  await db.query(`
    INSERT INTO event_consumers (consumer,position,digest) VALUES ($1,$2,$3)
    ON CONFLICT DO NOTHING`, [name,genesis.position,genesis.digest])
  const {rows:[cursor]} = await db.query<Cursor>(
    'SELECT position,digest FROM event_consumers WHERE consumer=$1 FOR UPDATE',[name])
  return cursor
}
