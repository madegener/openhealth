import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomBytes, randomUUID} from 'node:crypto'
import type {ImportReport} from '../shared/import.js'
import {verifyAudit} from './audit-chain.js'
import {readJson} from './data-protection.js'
import {snapshotTransaction} from './helpers.js'
import {rotate} from './rotation.js'
import {testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const example=()=>JSON.parse(readFileSync('docs/examples/umzug.json','utf8'))
async function setup(t:TestContext,activate=true) {
  const {pool,url,login}=await testServer(t)
  const session=await login()
  async function send(path:string,body?:object,status=200,headers:Record<string,string>=session,method=body?'POST':'GET') {
    const response=await fetch(url+path,{method,headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,status,JSON.stringify(data))
    return data
  }
  if (activate) for (const action of ['install','activate']) await send('/modules/physiotherapy/'+action,{})
  const preview=async(data:unknown):Promise<ImportReport>=>send('/imports/preview',{data})
  const commit=async(data:unknown,token:string,status=200,headers=session):Promise<ImportReport>=>
    send('/imports/commit',{data,token,confirmed:true},status,headers)
  return {pool,login,session,send,preview,commit}
}

test('Import · Vorschau reserviert den Platz der späteren Bestätigung in UTF-8-Bytes',pg,async t=>{
  const {pool,send,preview,commit}=await setup(t,false)
  const data=example()
  data.records=[data.records[0],...Array.from({length:5},(_,i)=>({
    kind:'entry',key:'A'+i,patient:'P101',title:'Übung',content:'ö'.repeat(26000),
  }))]
  const last=data.records.at(-1)
  const size=()=>Buffer.byteLength(JSON.stringify({data,token:'0'.repeat(64),confirmed:true}))
  last.content+='x'.repeat(256*1024-size()+1)
  assert.ok(Buffer.byteLength(JSON.stringify({data}))<256*1024)
  const error=await send('/imports/preview',{data},413)
  assert.match(error.error,/Bestätigung.*256 KiB/)
  assert.equal((await pool.query("SELECT * FROM audit_log WHERE action='import.previewed'")).rowCount,0)
  last.content=last.content.slice(0,-1)
  assert.equal(size(),256*1024)
  const check=await preview(data)
  const saved=await commit(data,check.token)
  assert.equal(saved.items.filter(i=>i.status==='imported').length,6)
})

test('Import · Vorschau ohne Nutzdatenänderungen, Datei und Serienbezüge, zweiter Durchgang',pg, async t=>{
  const {pool,send,preview,commit}=await setup(t)
  const source=await send('/imports/example')
  assert.deepEqual(source,example())
  const report=await preview(source)
  assert.deepEqual(report.counts.map(c=>[c.source,c.before,c.after,c.deferred]),
    [[4,0,2,2],[2,0,2,0],[1,0,1,0],[1,0,1,0],[2,0,2,0]], JSON.stringify(report.items))
  assert.deepEqual(report.items.map(i=>i.status),[...Array(8).fill('ready'),'duplicate','error'])
  assert.match(report.items[9].message,/birthDate/)
  assert.equal((await pool.query('SELECT * FROM patients')).rowCount,0)
  assert.equal((await pool.query('SELECT * FROM import_records')).rowCount,0)
  assert.equal((await pool.query("SELECT * FROM audit_log WHERE action='module.entry.created'")).rowCount,0)
  const first=await commit(source,report.token)
  assert.equal(first.committed,true)
  const [patient,other,series,plan,slot,single,,file]=first.items
  assert.equal(file.sha256,file.verifiedSha256)
  assert.equal(file.sha256,source.records[7].sha256)
  const {rows:[doc]}=await pool.query('SELECT * FROM chart_documents')
  assert.equal(doc.review_state,'pending')
  assert.equal(doc.patient_id,patient.targetId)
  assert.equal((await send('/patients/'+patient.targetId+'/documents'))[0].source,'Übernahme · Lernpraxis-Nord/D101')
  const entries=await send('/modules/physiotherapy/patients/'+patient.targetId+'/entries')
  assert.equal(entries.find((e:{id:string})=>e.id===plan.targetId).values.series,series.targetId)
  assert.equal((await pool.query('SELECT series_id FROM appointments WHERE id=$1',[slot.targetId])).rows[0].series_id,series.targetId)
  assert.equal((await pool.query('SELECT min(gdt_number) AS n FROM patients')).rows[0].n,'1')
  const ledger=await pool.query('SELECT * FROM import_records ORDER BY row_number')
  assert.equal(ledger.rowCount,10)
  assert.equal(ledger.rows[0].protected_data.includes('Lernpraxis-Nord'),false)
  const saved=readJson<{status:string,message:string}>('import/'+ledger.rows[9].id,ledger.rows[9].protected_data)
  assert.equal(saved.status,'error')
  assert.match(saved.message,/birthDate/)
  const again=await commit(source,(await preview(source)).token)
  assert.deepEqual(again.items.map(i=>i.status),[...Array(8).fill('existing'),'duplicate','error'])
  assert.ok(again.counts.every(c=>!c.added && c.before===c.after))
  assert.equal(again.items[7].verifiedSha256,file.sha256)
  assert.equal((await pool.query("SELECT * FROM audit_log WHERE action='import.repeated'")).rowCount,1)
  await send('/appointments/'+single.targetId,{revision:1,patientId:patient.targetId},409,undefined,'PATCH')
  await send('/appointments/'+single.targetId+'?revision=1',undefined,409,undefined,'DELETE')
  assert.equal((await send('/appointments/'+single.targetId+'/cancel',{revision:1,reason:'Test'})).patientId,other.targetId)
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Import · Freigabe an Vorschau, Datenstand und Sitzung gebunden, Rechte und Parallelzugriff',pg,async t=>{
  const {pool,send,login,session,preview,commit}=await setup(t)
  const data=example()
  await send('/imports/preview',{data:{...data,synthetic:false}},400)
  const {token}=await preview(data)
  await send('/imports/commit',{data,token,confirmed:false},400)
  await commit(data,token,409,await login())
  await commit({...data,source:'Andere-Quelle'},token,409)
  assert.equal((await pool.query('SELECT * FROM patients')).rowCount,0)
  assert.equal((await pool.query("SELECT * FROM audit_log WHERE action='module.entry.created'")).rowCount,0)
  const retry={...session,'Idempotency-Key':randomUUID()}
  const [a,b]=await Promise.all([commit(data,token,200,retry),commit(data,token,200,retry)])
  assert.deepEqual(a,b)
  await commit(data,token,409)
  assert.equal((await pool.query('SELECT * FROM patients')).rowCount,2)
  assert.equal((await pool.query('SELECT * FROM import_records')).rowCount,10)
  await pool.query("UPDATE user_roles SET role_id='technical' WHERE role_id='admin'")
  await send('/imports/preview',{data},403)
  await send('/imports/commit',{data,token,confirmed:true},403)
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Import · keine Übernahme beschädigter Originale, verwaister Verweise oder widersprüchlicher Schlüssel',pg,async t=>{
  const {pool,preview,commit}=await setup(t)
  const data=example()
  data.records[7].sha256='f'.repeat(64)
  data.records[3].patient='P102'
  data.records[5].staff='fehlt@example.invalid'
  data.records.push(data.records[6],{kind:'other',key:'Z999'},null)
  const review=await preview(data)
  assert.deepEqual(review.items.map(i=>i.status),['ready','ready','ready','error','ready','error','duplicate',
    'error','duplicate','error','duplicate','error','error'])
  assert.match(review.items[7].message,/Prüfsumme/)
  await commit(data,review.token)
  assert.equal((await pool.query('SELECT * FROM chart_documents')).rowCount,0)
  assert.equal((await pool.query('SELECT * FROM chart_entries')).rowCount,0)
  const repaired=example()
  const fresh=await commit(repaired,(await preview(repaired)).token)
  assert.equal(fresh.items[7].status,'imported')
  assert.equal(fresh.items[0].status,'existing')
  repaired.records[0].firstName='Geändert'
  const changed=await preview(repaired)
  assert.equal(changed.items[0].status,'error')
  assert.equal(changed.items[2].status,'error')
  assert.equal(changed.items[7].status,'error')
  assert.equal((await pool.query('SELECT * FROM patients')).rowCount,2)
})

test('Import · inaktives Modul stellt Formulare und abhängige Termine nachvollziehbar zurück',pg,async t=>{
  const {preview}=await setup(t,false)
  const result=await preview(example())
  assert.deepEqual(result.items.slice(2,5).map(i=>i.status),['error','error','error'])
  assert.match(result.items[2].message,/nicht aktiv/)
  assert.equal(result.items[5].status,'ready')
})

test('Import · Schlüsselwechsel erhält Herkunft, Zuordnungen und Prüfsummen',pg,async t=>{
  const {pool,login,send,preview,commit}=await setup(t)
  const data=example()
  const first=await commit(data,(await preview(data)).token)
  const old=process.env.OPENHEALTH_DATA_KEY!
  const next=randomBytes(32).toString('hex')
  t.after(()=>{ process.env.OPENHEALTH_DATA_KEY=old })
  const ledger=async()=>(await pool.query('SELECT id,protected_data FROM import_records ORDER BY row_number')).rows[0]
  const previous=await ledger()
  assert.equal((await rotate(pool,{next})).status,'complete')
  assert.notDeepEqual((await ledger()).protected_data,previous.protected_data)
  process.env.OPENHEALTH_DATA_KEY=next
  const session=await login()
  const check:ImportReport=await send('/imports/preview',{data},200,session)
  assert.deepEqual(check.items.map(i=>i.status),[...Array(8).fill('existing'),'duplicate','error'])
  assert.deepEqual(check.items.map(i=>i.targetId),first.items.map(i=>i.targetId))
  assert.equal(check.items[7].verifiedSha256,first.items[7].sha256)
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Import · nachträgliche Belegung verwirft den Gesamtlauf und verlangt eine neue Vorschau',pg,async t=>{
  const {pool,send,preview,commit}=await setup(t)
  const data=example()
  const {token}=await preview(data)
  const {id:patientId}=await send('/patients',{firstName:'Test',lastName:'Konflikt',birthDate:'2000-09-11'},201)
  const {rows:[owner]}=await pool.query('SELECT id FROM users WHERE active')
  await send('/appointments',{userId:owner.id,patientId,date:'2026-03-09',type:'Behandlung',start:'10:00',end:'10:30'},201)
  await commit(data,token,409)
  assert.equal((await pool.query('SELECT * FROM patients')).rowCount,1)
  assert.equal((await pool.query('SELECT * FROM module_entries')).rowCount,0)
  assert.equal((await pool.query('SELECT * FROM import_records')).rowCount,0)
  const next=await preview(data)
  assert.equal(next.items[4].status,'error')
  assert.match(next.items[4].message,/gebucht/)
})
