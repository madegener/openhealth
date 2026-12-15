import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {copyFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import type {MarketplaceReview} from '../shared/marketplace.js'
import {marketClient,marketplaceFixture} from './marketplace-fixture.js'
import {sha256} from './modules/community-format.js'
import {testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}

test('Marktplatz · fehlende Quelle, Rückruf aus zweiter Kopie, Stilllegung und lesbares Archiv',pg,async t=>{
  const market=marketplaceFixture(t)
  const {url,login,pool}=await testServer(t)
  const headers=await login()
  const send=marketClient(url,headers)
  const patient=await send('/patients',{firstName:'Klara',lastName:'Übung',birthDate:'1999-02-01'},201)
  await market.prepare(url,headers,patient.id)
  market.recall()
  const pending:MarketplaceReview=await send('/marketplace')
  const original=market.main.pin.recovery
  market.main.pin.recovery='a'.repeat(64)
  market.configure()
  assert.match((await send('/marketplace')).sources[0].recoveryError,/verändert/)
  const input={source:'praxis',revision:pending.revision,digest:original,confirmed:true}
  await send('/marketplace/reconcile',input,409)
  await send('/modules/sprachwerkstatt/activate',{},409)
  market.main.pin.recovery=original
  market.configure()
  await market.restore(url,headers,patient.id)
  await send('/marketplace/reconcile',input,409)
  const {rows:[row]}=await pool.query("SELECT encrypted,patient_id FROM extension_records WHERE feature='marketplace'")
  assert.equal(row.patient_id,null)
  assert.ok(!row.encrypted.includes('sprachwerkstatt'))
  // The old publisher returns with its pre-recall mirror.
  mkdirSync(market.main.store)
  writeFileSync(market.main.path,market.original)
  copyFileSync(join(process.env.OPENHEALTH_MARKETPLACE_RECOVERY_DIR!,'praxis','publisher.pub'),join(market.main.store,'publisher.pub'))
  const check:MarketplaceReview=await send('/marketplace')
  assert.match(check.sources[0].error!,/Älterer/)
  assert.deepEqual(check.sources[0].local?.blocks,['spielset@1.0.0'])
  assert.deepEqual(check.sources[0].local?.recalls,['sprachwerkstatt@1.0.0'])
  await send('/marketplace/sync',{...input,digest:sha256(market.original),revision:check.revision},409)
  await market.checkArchive(url,headers,patient.id)
  assert.equal((await pool.query("SELECT count(*) FROM audit_log WHERE action='marketplace.reconciled'")).rows[0].count,'1')
})

test('Marktplatz · Signatur, Bestätigung, Profil und Herausgeberkonflikt trotz ausgefallener Quelle',pg,async t=>{
  const market=marketplaceFixture(t)
  const {url,login}=await testServer(t)
  const headers=await login()
  const send=marketClient(url,headers)
  const keycloakId=randomUUID()
  await send('/users',{keycloakId,name:'Technik',email:'technik@example.invalid',role:'technical'},201)
  const other=marketClient(url,await login(keycloakId))
  await other('/marketplace',undefined,403)
  const sync={source:'praxis',revision:0,confirmed:true,digest:market.main.pin.digest}
  await other('/marketplace/sync',sync,403)
  await send('/marketplace/sync',{...sync,confirmed:false},400)
  await send('/marketplace/sync',{...sync,source:'../test'},400)
  await send('/marketplace/sync',{...sync,digest:'a'.repeat(64)},409)
  market.tamper()
  assert.match((await send('/marketplace')).sources[0].error,/Signatur/)
  await send('/marketplace/sync',{...sync,digest:market.main.pin.digest},409)
  market.reset()
  const patient=await send('/patients',{firstName:'Klara',lastName:'Übung',birthDate:'1999-02-01'},201)
  await market.prepare(url,headers,patient.id)
  const review:MarketplaceReview=await send('/marketplace')
  const items=review.sources[0].offers
  assert.deepEqual(items.map(i=>i.kind),['module','form','profile','profile','profile'])
  assert.equal(items.find(i=>i.id==='veraltet')?.profile,undefined)
  assert.equal(items.find(i=>i.id==='fremd')?.profile,undefined)
  const pick=(id:string)=>({...sync,id,revision:review.revision,sha256:items.find(i=>i.id===id)!.sha256})
  assert.deepEqual(await send('/marketplace/download',pick('uebung')),market.profile)
  assert.match((await send('/marketplace/download',pick('veraltet'),409)).error,/Pflege/)
  assert.match((await send('/marketplace/download',pick('fremd'),409)).error,/kompatibel/)
  await send('/marketplace/install',pick('uebung'),409)
  await send('/marketplace/download',pick('spielset'),409)
  await send('/modules/import',items[1].manifest,409)
  const second=market.conflict()
  market.disconnect()
  const conflict:MarketplaceReview=await send('/marketplace')
  assert.ok(conflict.sources[0].error)
  assert.deepEqual(conflict.sources[0].offers[0].conflicts,['partner'])
  assert.deepEqual(conflict.sources[1].offers[0].conflicts,['praxis'])
  const secondSync={source:'partner',revision:review.revision,digest:second.pin.digest,confirmed:true}
  await send('/marketplace/sync',secondSync)
  const replacement={...secondSync,revision:review.revision+1,id:'sprachwerkstatt',sha256:items[0].sha256}
  assert.match((await send('/marketplace/install',replacement,409)).error,/Herausgeberkonflikt/)
  await send('/marketplace/pause',{source:'praxis',revision:review.revision,confirmed:true},409)
  const stopped=await send('/marketplace/pause',{source:'praxis',revision:review.revision+1,confirmed:true})
  assert.deepEqual(stopped.stopped,['sprachwerkstatt'])
  await send('/modules/sprachwerkstatt/activate',{},409)
  const archive=await send('/modules/sprachwerkstatt/patients/'+patient.id+'/archive?purpose=review')
  assert.equal(archive.entries[0].values.titel,'Marktplatzprobe')
  const prior=process.env.OPENHEALTH_DISABLED_FEATURES
  process.env.OPENHEALTH_DISABLED_FEATURES='marketplace'
  try {
    await send('/marketplace',undefined,404)
    await send('/modules/sprachwerkstatt/activate',{},409)
  } finally {
    if(prior===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=prior
  }
})
