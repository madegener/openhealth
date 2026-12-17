// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readJson,sealJson} from './data-protection.js'
import {migrate} from './migrate.js'
import {reconcile} from './recovery.js'
import {migrations} from './schema.js'
import {testPool} from './testing.js'
import {testProvider} from './test-provider.js'

test('Schema 17 → 18 · Abbruch und Wiederanlauf erhalten Akten und Briefe, Einladungen verfallen',
  {skip:!process.env.TEST_DATABASE_URL},async t=>{
  const pool=await testPool(t)
  const start=()=>migrate(pool,testProvider,true)
  const later=migrations.splice(17)
  try {await start()} finally {migrations.push(...later)}
  const owner=(await pool.query('SELECT id FROM users WHERE oidc_sub=$1',[testProvider.adminSub])).rows[0].id
  const {rows:[slot]}=await pool.query("SELECT id,patient_id,revision FROM appointments WHERE status='planned' LIMIT 1")
  const insert=(feature:string,id:string,value:object)=>pool.query(
    'INSERT INTO extension_records(id,patient_id,feature,encrypted) VALUES ($1,$2,$3,$4)',
    [id,slot.patient_id,feature,sealJson('extension/'+id,value)])
  const existing=randomUUID()
  await insert('devices',existing,{reference:'Bestand 17'})
  const read=async(id:string)=>readJson('extension/'+id,(await pool.query('SELECT encrypted FROM extension_records WHERE id=$1',[id])).rows[0].encrypted)
  const mail=randomUUID()
  const letter={message:'Testbrief',thread:randomUUID()}
  // Force a failure after the new extension constraint was already applied.
  await pool.query('CREATE TABLE video_rooms(conflict integer)')
  await assert.rejects(start(),{code:'42P07'})
  assert.equal((await pool.query('SELECT max(version) AS n FROM schema_versions')).rows[0].n,17)
  await assert.rejects(insert('kim',mail,letter),{code:'23514'})
  await pool.query('DROP TABLE video_rooms')
  await start()
  await insert('kim',mail,letter)
  await pool.query('UPDATE video_service SET enabled=true')
  await pool.query('INSERT INTO video_rooms(appointment_id,appointment_revision,token_hash) VALUES ($1,$2,$3)',
    [slot.id,slot.revision,'synthetic'])
  await start()
  assert.equal((await pool.query('SELECT * FROM video_rooms')).rowCount,1)
  await reconcile(pool,{owner,disable:[],snapshot:'a'.repeat(64)})
  assert.equal((await pool.query('SELECT * FROM video_rooms')).rowCount,0)
  assert.equal((await pool.query('SELECT enabled FROM video_service')).rows[0].enabled,false)
  assert.deepEqual(await read(existing),{reference:'Bestand 17'})
  assert.deepEqual(await read(mail),letter)
})
