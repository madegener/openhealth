import {test} from 'node:test'
import assert from 'node:assert/strict'
import {migrations} from './schema.js'
import {migrate} from './migrate.js'
import {verifyAudit} from './audit-chain.js'
import {audit,snapshotTransaction,transaction} from './helpers.js'
import {testPool} from './testing.js'
import {testProvider} from './test-provider.js'

test('Umstieg 0.9 → 1.0 · Altaufgaben, Regelstand, Wiederholung und atomarer Rückweg',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'},async t=>{
  const pool=await testPool(t)
  // Node isolates test files. Only this process and its private database schema
  // see the old migration list or the deliberately failing last statement.
  const tail=migrations.splice(12)
  assert.ok(tail.length)
  try {
    await migrate(pool,testProvider,true)
  } finally { migrations.push(...tail) }
  const owner=(await pool.query("SELECT id FROM users WHERE role='admin' LIMIT 1")).rows[0].id
  const person=(await pool.query('SELECT id FROM patients ORDER BY id LIMIT 1')).rows[0].id
  const {rows:[rule]}=await pool.query(`INSERT INTO workflow_rules(name,event,title,active,delay,assignee)
    VALUES ('Alte Regel','patient.created','Übungsaufgabe',true,1,$1) RETURNING *`,[owner])
  const trigger=()=>transaction(pool,async db=>{await audit(db,owner,'patient.created',person,person)})
  await trigger()
  const original=(await pool.query('SELECT * FROM workflow_tasks WHERE rule_id=$1',[rule.id])).rows
  assert.equal(original.length,1)
  const snapshot=async()=> (await pool.query(`SELECT max(version) AS version,
    to_regclass('workflow_versions')::text AS history FROM schema_versions`)).rows[0]
  assert.deepEqual(await snapshot(),{version:12,history:null})
  const start=()=>migrate(pool,testProvider,true)
  const sql=migrations[12]
  migrations[12]=sql+'; SELECT 1/0;'
  try {
    await assert.rejects(start(),{code:'22012'})
  } finally { migrations[12]=sql }
  assert.deepEqual(await snapshot(),{version:12,history:null})
  assert.deepEqual((await pool.query('SELECT * FROM workflow_tasks WHERE rule_id=$1',[rule.id])).rows,original)
  await start()
  await start()
  assert.deepEqual(await snapshot(),{version:migrations.length,history:'workflow_versions'})
  assert.deepEqual((await pool.query('SELECT * FROM workflow_rules WHERE id=$1',[rule.id])).rows,
    [{...rule,revision:1,only_actor:null,notify:false}])
  assert.deepEqual((await pool.query('SELECT * FROM workflow_tasks WHERE rule_id=$1',[rule.id])).rows,
    [{...original[0],version_id:null,notify:false}])
  const {rows:versions}=await pool.query('SELECT * FROM workflow_versions WHERE original_rule=$1',[rule.id])
  assert.equal(versions.length,1)
  assert.equal(versions[0].action,'migrated')
  assert.equal(versions[0].actor_id,null)
  await trigger()
  const rows=(await pool.query('SELECT version_id FROM workflow_tasks WHERE rule_id=$1 AND id<>$2',[rule.id,original[0].id])).rows
  assert.deepEqual(rows,[{version_id:versions[0].id}])
  assert.equal((await snapshotTransaction(pool,verifyAudit)).ok,true)
})
