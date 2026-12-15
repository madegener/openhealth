import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { audit, snapshotTransaction, transaction } from './helpers.js'
import { verifyAudit } from './audit-chain.js'
import { migrateAudit } from './audit.js'
import { deliverLocalBatch, type LocalEvent } from './events.js'
import { migrations } from './schema.js'
import { migrate } from './migrate.js'
import { testServer, testPool } from './testing.js'
import { testProvider } from './test-provider.js'

const pg = {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}

function caller(url:string, headers:Record<string,string>) {
  return async (path:string,body?:unknown,status=200)=>{
    const response = await fetch(url+path,{method:body===undefined?'GET':'POST',
      headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data = await response.json()
    assert.equal(response.status,status,JSON.stringify(data).slice(0,200))
    return data
  }
}

test('Mehr als 200 Ereignisse stabil durchblättern, Filtern und Protokolleinsicht protokollieren',pg, async t=>{
  const {url,login,pool} = await testServer(t)
  const headers = await login()
  const call = caller(url,headers)
  const {user} = await call('/me')
  const patient = await call('/patients',{firstName:'Test',lastName:'Fall',birthDate:'1999-02-01'},201)
  await transaction(pool,async db=>{
    for (let i=0;i<215;i++) await audit(db,user.id,'chart.viewed',patient.id,patient.id)
  })
  const response = await fetch(url+'/audit',{headers})
  const first = await response.json()
  assert.equal(first.length,200)
  assert.equal(response.headers.get('x-next-cursor'),first.at(-1).position)
  const more = await call('/audit/search',{before:first.at(-1).position,limit:30})
  assert.equal(more.next,null)
  assert.equal(more.items.length,16)
  assert.equal(new Set([...first,...more.items].map(x=>x.id)).size,216)
  const reads = await call('/audit?action=audit.viewed')
  assert.equal(reads.length,2)
  assert.equal(reads[0].userId,user.id)
  const filtered = await call('/audit/search',{patientId:patient.id,userId:user.id,action:'patient.created'})
  assert.equal(filtered.items.length,1)
  assert.equal(filtered.items[0].entityId,patient.id)
  assert.deepEqual((await call('/audit/search',{patientId:randomUUID()})).items,[])
  const {rows:[day]} = await pool.query("SELECT to_char(created_at AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD') AS d FROM audit_log WHERE chain_position=1")
  const today = await call('/audit/search',{from:day.d,to:day.d,action:'patient.created'})
  assert.equal(today.items.length,1)
  assert.equal((await call('/audit/search',{to:'1999-02-01'})).items.length,0)
  for (const bad of [{from:'2028-04-04',to:'2027-01-01'},{limit:201},{limit:true},{before:'9223372036854775808'},{before:'abc'},{action:'freier Text'}]) {
    await call('/audit/search',bad,400)
  }
  const check = await call('/audit/check',{})
  assert.equal(check.ok,true)
  assert.match(check.digest,/^[0-9a-f]{64}$/)
  assert.equal((await call('/audit?limit=1'))[0].action,'audit.verified')
  await pool.query("UPDATE audit_log SET entity_id='changed' WHERE chain_position=214")
  const invalid = await call('/audit/check',{})
  assert.deepEqual(invalid,{ok:false,checked:'213',at:'214'})
  assert.equal((await call('/audit?limit=1'))[0].action,'audit.mismatch')
})

test('Protokollrollen trennen Lesezugriff, Patientenbezug und technische Administration',pg,async t=>{
  const {url,login} = await testServer(t)
  const admin = caller(url,await login())
  const {id} = await admin('/patients',{firstName:'Test',lastName:'Probe',birthDate:'1988-03-20'},201)
  const role = await admin('/roles',{name:'Protokoll',permissions:['core.audit.read']},201)
  const create = async (roleId:string)=>{
    const keycloakId = randomUUID()
    await admin('/users',{name:'Test',roles:[roleId],keycloakId,email:keycloakId+'@example.invalid'},201)
    return caller(url,await login(keycloakId))
  }
  const technical = await create('technical')
  await technical('/audit',undefined,403)
  await technical('/audit/search',{},403)
  await technical('/audit/check',{},403)
  const log = await create(role.id)
  const {items} = await log('/audit/search',{action:'patient.created'})
  assert.equal(items.length,1)
  assert.equal(items[0].patientId,null)
  assert.equal(items[0].entityId,null)
  await log('/audit/search',{patientId:id},403)
  assert.equal((await log('/audit/check',{})).ok,true)
})

test('Altbestand einschließlich Mikrosekunden sichern, Änderung und fehlendes Kettenende erkennen',pg,async t=>{
  const pool = await testPool(t)
  await pool.query(migrations[0])
  await pool.query(`
    INSERT INTO users (name,email,password_hash,role,active) VALUES ('Test','fall@example.invalid','alt','admin',true);
    INSERT INTO audit_log (user_id,action,entity_id,created_at)
      SELECT id,'session.login','test','2024-10-27T01:30:45.123456Z' FROM users;
    INSERT INTO audit_log (user_id,action,entity_id,created_at)
      SELECT id,'session.logout','test','2024-10-27T03:30:45.123456Z' FROM users;`)
  await transaction(pool,migrateAudit)
  const verified = ()=>snapshotTransaction(pool,verifyAudit)
  assert.equal((await verified()).ok,true)
  await pool.query("UPDATE audit_log SET created_at=created_at+interval '1 microsecond' WHERE chain_position=1")
  assert.equal((await verified()).ok,false)
  await pool.query("UPDATE audit_log SET created_at=created_at-interval '1 microsecond' WHERE chain_position=1")
  assert.equal((await verified()).ok,true)
  await pool.query('DELETE FROM audit_log WHERE chain_position=2')
  assert.deepEqual(await verified(),{ok:false,checked:'1',at:'2'})
  await assert.rejects(pool.query("INSERT INTO audit_log(user_id,action,entity_id) SELECT id,'unsealed','raw' FROM users"))
})

test('Lokale Zustellung übersteht Rücknahme, Neustart, laufende ältere Transaktion und zwei Empfängerinstanzen',pg,async t=>{
  const {pool} = await testServer(t)
  const {rows:[user]} = await pool.query('SELECT id FROM users')
  await pool.query('CREATE TABLE received (event bigint PRIMARY KEY, action text NOT NULL)')
  const apply = async (db:PoolClient,event:LocalEvent)=>{
    assert.deepEqual(Object.keys(event).sort(),['action','id'])
    await db.query('INSERT INTO received VALUES ($1,$2)',[event.id,event.action])
  }
  await transaction(pool,async db=>{
    await audit(db,user.id,'session.login',user.id)
    // The second INSERT receives a higher identity but commits first.
    await transaction(pool,other=>audit(other,user.id,'session.revoked',user.id))
    assert.equal(await deliverLocalBatch(pool,'reader',apply),1)
  })
  await transaction(pool,db=>audit(db,user.id,'session.logout',user.id))
  await assert.rejects(deliverLocalBatch(pool,'reader',async(db,event)=>{
    await apply(db,event)
    if (event.action==='session.logout') throw new Error('Abbruch')
  }),/Abbruch/)
  assert.deepEqual((await pool.query('SELECT action FROM received')).rows,[{action:'session.revoked'}])
  await migrate(pool,testProvider,false)
  const tally = await Promise.all([1,2].map(()=>deliverLocalBatch(pool,'reader',apply,2)))
  assert.deepEqual(tally.sort(),[0,2])
  assert.equal(await deliverLocalBatch(pool,'reader',apply),0)
  assert.equal((await pool.query('SELECT event FROM received')).rowCount,3)
  assert.equal(await deliverLocalBatch(pool,'second',async()=>{}),3)
  await transaction(pool,db=>audit(db,user.id,'session.locked',user.id))
  await pool.query("UPDATE audit_log SET action='changed' WHERE chain_position=4")
  await assert.rejects(deliverLocalBatch(pool,'reader',apply),/Ereigniskette/)
  assert.equal((await pool.query('SELECT event FROM received')).rowCount,3)
})

test('Konkurrierende Protokolleinträge verhindern keine Auskunft im konsistenten Datenstand',pg,async t=>{
  const {pool} = await testServer(t)
  const {rows:[user]} = await pool.query('SELECT id FROM users')
  let run = 0
  await snapshotTransaction(pool,async db=>{
    run++
    await db.query('SELECT 1 FROM audit_head')
    if (run===1) await transaction(pool,other=>audit(other,user.id,'session.login',user.id))
    await audit(db,user.id,'chart.exported',user.id)
  })
  assert.equal(run,2)
  const report = await snapshotTransaction(pool,verifyAudit)
  assert.equal(report.ok,true)
  assert.equal(report.checked,'2')
})

test('Protokoll · Personenbezug vertraulicher Modulereignisse auch bei gezielter Suche schützen',pg,async t=>{
  const {url,login}=await testServer(t)
  const admin=caller(url,await login())
  const {id:patientId}=await admin('/patients',{firstName:'Mina',lastName:'Probe',birthDate:'1999-03-03'},201)
  const role=await admin('/roles',{name:'Protokoll mit Stammdaten',permissions:['core.audit.read','core.patients.read']},201)
  const keycloakId=randomUUID()
  await admin('/users',{name:'Protokoll',roles:[role.id],keycloakId,email:keycloakId+'@example.invalid'},201)
  const restricted=caller(url,await login(keycloakId))
  const mod='/modules/psychotherapy'
  const record='/patients/'+patientId
  await admin(mod+'/install',{})
  await admin(mod+'/activate',{})
  const {id:entryId}=await admin(mod+record+'/entries',{formId:'applications',
    values:{date:'2024-01-01',stage:'In Vorbereitung',name:'Test'}},201)
  await admin(record+'/amendments',{entryId,moduleId:'psychotherapy',kind:'addendum',reason:'Test',content:'Ergänzung'},201)
  await admin(mod+record+'/entries')
  await admin(record+'/amendments?moduleId=psychotherapy')
  await admin(mod+'/deactivate',{})
  await admin(mod+record+'/archive?purpose=review')
  for(const action of ['module.entry.created','module.entries.viewed','amendment.addendum','amendments.viewed','module.archive.viewed']) {
    assert.equal((await admin('/audit/search',{action,patientId})).items.length,1)
    const {items}=await restricted('/audit/search',{action})
    assert.equal(items.length,1)
    assert.equal(items[0].entityId,null)
    assert.equal(items[0].patientId,null)
    assert.equal((await restricted('/audit/search',{action,patientId})).items.length,0)
  }
  assert.equal((await restricted('/audit/search',{patientId,action:'patient.created'})).items.length,1)
  assert.equal((await restricted('/audit/check',{})).ok,true)
})
