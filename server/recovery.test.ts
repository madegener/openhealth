import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {snapshotTransaction} from './helpers.js'
import {verifyAudit} from './audit-chain.js'
import {testServer} from './testing.js'
import {testProvider} from './test-provider.js'
import {readCatalog} from './modules/catalog.js'
import {contract,reconcile} from './recovery.js'
import {migrations} from './schema.js'
import {readJson,sealJson} from './data-protection.js'
import type {PilotData} from '../shared/pilot.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const snapshot=randomBytes(32).toString('hex')

test('Paketvertrag bindet Version, Schema, Katalog, Modulabhängigkeiten und Rechte reproduzierbar',()=>{
  const info=contract()
  assert.deepEqual(contract(),info)
  assert.equal(info.version,JSON.parse(readFileSync('package.json','utf8')).version)
  assert.equal(info.schema,migrations.length)
  assert.equal(info.api,1)
  const catalog=readCatalog()
  assert.equal(info.modules.length,catalog.size)
  assert.ok(catalog.has('physiotherapy'))
  for (const mod of info.modules) {
    const definition=catalog.get(mod.id)!
    assert.equal(mod.version,definition.version)
    assert.deepEqual(mod.dependencies,definition.dependencies)
    assert.equal(mod.sha256,createHash('sha256').update(JSON.stringify(definition)).digest('hex'))
  }
  const permissions=new Map(info.permissions.map(p=>[p.id,p.requires]))
  assert.equal(permissions.size,info.permissions.length)
  const guarded=info.permissions.filter(p=>p.explicitAccess).map(p=>p.id)
  for(const id of ['core.documents.confidential.read','billing.invoice.write','remedies.review.read']) {
    assert.ok(guarded.includes(id),id)
  }
  for(const id of ['core.documents.read','billing.service.read','physiotherapy.session.write']) {
    assert.ok(permissions.has(id) && !guarded.includes(id),id)
  }
  assert.deepEqual(permissions.get('physiotherapy.series.schedule'),['core.calendar.manage'])
  assert.ok(permissions.get('physiotherapy.session.write')?.includes('core.records.write'))
  for (const {requires} of info.permissions) {
    assert.deepEqual(requires,[...requires].sort())
    for (const id of requires) assert.ok(permissions.has(id))
  }
  assert.ok(!JSON.stringify(info).includes(process.env.OPENHEALTH_DATA_KEY!))
})

async function fixture(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const auth=await login()
  const owner=(await pool.query('SELECT id FROM users WHERE oidc_sub=$1',[testProvider.adminSub])).rows[0].id as string
  async function account(role:string) {
    const keycloakId=randomUUID()
    const result=await fetch(url+'/users',{method:'POST',headers:{...auth,'Content-Type':'application/json'},
      body:JSON.stringify({name:'Test '+role,email:keycloakId+'@example.invalid',keycloakId,role})})
    assert.equal(result.status,201)
    const {id}=await result.json()
    return {id:id as string,keycloakId}
  }
  const desk=await account('reception')
  const tech=await account('technical')
  const inactive=await account('admin')
  const unlinked=await account('admin')
  await pool.query('UPDATE users SET active=false WHERE id=$1',[inactive.id])
  await pool.query('UPDATE users SET oidc_sub=NULL,oidc_issuer=NULL WHERE id=$1',[unlinked.id])
  const existing=await login(desk.keycloakId)
  await pool.query(`INSERT INTO oidc_flows (token_hash,state,nonce,verifier,expires_at)
    VALUES ('test','test','test','test',now()+interval '1 minute')`)
  const active=async()=>(await pool.query('SELECT id FROM users WHERE active ORDER BY id')).rows.map(u=>u.id)
  const roles=async()=>(await pool.query('SELECT * FROM user_roles ORDER BY user_id,role_id')).rows
  const counts=async()=>(await pool.query(`SELECT (SELECT count(*)::int FROM sessions) AS sessions,
    (SELECT count(*)::int FROM oidc_flows) AS flows`)).rows[0]
  const log=async()=>(await pool.query(`SELECT user_id,action,entity_id,patient_id FROM audit_log
    WHERE action LIKE 'recovery.%' ORDER BY chain_position`)).rows
  const check=()=>snapshotTransaction(pool,verifyAudit)
  return {owner,desk,tech,inactive,unlinked,active,roles,counts,log,check,existing,pool,url}
}

test('Sperren nach altem Sicherungsstand werden protokolliert. Alle Sitzungen und Anmeldevorgänge verfallen, Rollen bleiben erhalten',pg, async t=>{
  const {owner,desk,tech,inactive,unlinked,roles,counts,log,check,existing,pool,url,active}=await fixture(t)
  const baseline=await check()
  const assignments=await roles()
  assert.deepEqual(await counts(),{sessions:2,flows:1})
  assert.deepEqual(await active(),[owner,desk.id,tech.id,unlinked.id].sort())
  const review={owner,disable:[desk.id],snapshot}
  const applied=await reconcile(pool,review)
  assert.equal(applied.blocked,1)
  assert.equal(applied.pilotPaused,false)
  assert.equal(applied.checked,baseline.checked)
  assert.deepEqual(await counts(),{sessions:0,flows:0})
  assert.deepEqual(await roles(),assignments)
  const ids=await active()
  assert.ok(ids.includes(owner) && ids.includes(tech.id) && !ids.includes(inactive.id) && !ids.includes(desk.id))
  const result=await fetch(url+'/me',{headers:existing})
  assert.equal((await result.json()).user,null)
  assert.deepEqual(await log(),[
    {user_id:owner,action:'recovery.blocked',entity_id:desk.id,patient_id:null},
    {user_id:owner,action:'recovery.reviewed',entity_id:snapshot,patient_id:null},
  ])
  assert.equal((await check()).ok,true)
  await assert.rejects(reconcile(pool,review))
  assert.equal((await log()).filter(r=>r.action==='recovery.blocked').length,1)
})

test('Wiederanlauf hält einen laufenden Pilot an. Ein beschädigter Pilotstand verhindert die gesamte Freigabe.',pg,async t=>{
  const {owner,desk,active,counts,log,check,pool}=await fixture(t)
  const id=randomUUID()
  const context='pilot/'+id
  const plan={site:'Testinstallationsort',team:[owner],rehearsalId:''}
  const data={plan,register:[],events:[],days:[],incidents:[]}
  const review={owner,disable:[desk.id],snapshot}
  const current=async()=>(await pool.query('SELECT phase,revision,protected_data FROM pilot_runs WHERE id=$1',[id])).rows[0]
  await pool.query("INSERT INTO pilot_runs(id,owner_id,phase,protected_data) VALUES ($1,$2,'active',$3)",
    [id,owner,sealJson('pilot/'+randomUUID(),data)])
  await assert.rejects(reconcile(pool,review))
  assert.deepEqual(await counts(),{sessions:2,flows:1})
  assert.ok((await active()).includes(desk.id))
  assert.deepEqual(await log(),[])
  assert.equal((await current()).phase,'active')
  await pool.query('UPDATE pilot_runs SET protected_data=$1 WHERE id=$2',[sealJson(context,data),id])
  assert.equal((await reconcile(pool,review)).pilotPaused,true)
  const row=await current()
  assert.equal(row.phase,'paused')
  assert.equal(row.revision,2)
  const protocol=readJson<PilotData>(context,row.protected_data)
  assert.deepEqual(protocol.plan,plan)
  assert.equal(protocol.incidents[0].kind,'recovery')
  assert.equal(protocol.incidents[0].actor,owner)
  assert.equal(protocol.events[0].action,'stop')
  assert.equal(protocol.events[0].actor,owner)
  assert.ok(!(await active()).includes(desk.id))
  assert.deepEqual(await counts(),{sessions:0,flows:0})
  assert.equal((await check()).ok,true)
})

test('Ungeeignete Praxisleitung, Selbstsperre, ungültige Freigabe und beschädigter Stand bleiben ohne Seiteneffekte',pg,async t=>{
  const {owner,desk,tech,inactive,unlinked,active,counts,log,pool}=await fixture(t)
  const before=await active()
  const review={owner,disable:[desk.id],snapshot}
  for (const wrong of [tech.id,inactive.id,unlinked.id,randomUUID()]) {
    await assert.rejects(reconcile(pool,{...review,owner:wrong}))
  }
  await assert.rejects(reconcile(pool,{...review,disable:[owner.toUpperCase()]}))
  for (const id of [desk.id,inactive.id,randomUUID()]) {
    await assert.rejects(reconcile(pool,{...review,disable:[desk.id,id]}))
  }
  await assert.rejects(reconcile(pool,{...review,snapshot:'ungültig'}))
  await assert.rejects(reconcile(pool,{...review,owner:undefined}))
  const key=process.env.OPENHEALTH_DATA_KEY!
  try {
    process.env.OPENHEALTH_DATA_KEY=randomBytes(32).toString('hex')
    await assert.rejects(reconcile(pool,review))
  } finally {process.env.OPENHEALTH_DATA_KEY=key}
  await pool.query("UPDATE audit_log SET action='invalid'")
  await assert.rejects(reconcile(pool,review))
  assert.deepEqual(await counts(),{sessions:2,flows:1})
  assert.deepEqual(await active(),before)
  assert.deepEqual(await log(),[])
})
