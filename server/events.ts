import type { Pool, PoolClient } from 'pg'
import { lockConsumer, readBatch } from './audit-chain.js'
import { transaction } from './helpers.js'

export type LocalEvent = Readonly<{id:string,action:string}>

// Trusted in-process consumers only. A committed batch includes both the
// consumer's local effects and its checkpoint. On failure it is retried in
// full. Never put external I/O or non-transactional actions in the callback.
export async function deliverLocalBatch(
  pool: Pool, consumer: string, apply:(db:PoolClient,event:LocalEvent)=>Promise<void>, limit=100,
):Promise<number> {
  if (!/^[a-z][a-z0-9._-]{0,62}$/.test(consumer) || !Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new Error('Ungültiger Empfänger oder Umfang.')
  }
  return transaction(pool,async db=>{
    const saved = await lockConsumer(db,consumer)
    const {rows:[head]} = await db.query<{position:string,digest:string}>('SELECT position,digest FROM audit_head')
    if (!head || BigInt(saved.position)>BigInt(head.position)) throw new Error('Ungültiger Protokollstand.')
    if (head.position===saved.position) {
      if (saved.digest !== head.digest) throw new Error('Abweichender Protokollstand.')
      return 0
    }
    const remaining = BigInt(head.position)-BigInt(saved.position)
    const expected = remaining>BigInt(limit) ? limit : Number(remaining)
    const {valid,rows,cursor} = await readBatch(db,saved,limit,head.position)
    if (!valid || rows.length!==expected || (cursor.position===head.position && cursor.digest!==head.digest)) {
      throw new Error('Ereigniskette unvollständig.')
    }
    for (const row of rows) await apply(db,{id:row.id,action:row.action})
    await db.query('UPDATE event_consumers SET position=$1,digest=$2 WHERE consumer=$3',
      [cursor.position,cursor.digest,consumer])
    return rows.length
  })
}
