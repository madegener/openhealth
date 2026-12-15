import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { requestCopy, samplePdf, testPool, testServer } from './testing.js'
import { checkDocument, pdfExcerpt } from './document-check.js'
import { seal } from './data-protection.js'
import { transaction } from './helpers.js'
import { archiveDocuments, migrateDocuments } from './documents.js'
import type { ChartDocument, DocumentEvent } from '../shared/documents.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const png=Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c02'+
  '0000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082','hex')
const pdf=samplePdf('Synthetischer Befund')
const approve={revision:1,decision:'release',source:'Fiktiver Einsender',confirmed:true}

async function fixture(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const admin=await login()
  type Session=Awaited<ReturnType<typeof login>>
  const request=(session:Session)=>async(path:string,body?:object,status=200,key?:string,name='Test.pdf')=>{
    const binary=Buffer.isBuffer(body)
    const res=await fetch(url+path,{method:body?'POST':'GET',headers:{
      ...session,...(key?{'Idempotency-Key':key}:{}),
      ...(binary?{'Content-Type':'application/octet-stream','X-OpenHealth-Filename':encodeURIComponent(name)}
        :{'Content-Type':'application/json'}),
    },body:binary?new Uint8Array(body):JSON.stringify(body)})
    if(res.status!==status) assert.fail(path+' '+res.status+' '+await res.text())
    if (res.headers.get('content-type')?.includes('octet-stream')) {
      assert.equal(res.headers.get('content-disposition'),'attachment')
      assert.equal(res.headers.get('cache-control'),'no-store')
      return Buffer.from(await res.arrayBuffer())
    }
    return res.json()
  }
  const owner=request(admin)
  const patient=await owner('/patients',{firstName:'Lea',lastName:'Probe',birthDate:'1999-02-19'},201)
  const other=await owner('/patients',{firstName:'Tom',lastName:'Muster',birthDate:'2003-04-04'},201)
  const path='/patients/'+patient.id
  const copy=()=>requestCopy(url+path+'/archive',admin)
  const docs=path+'/documents'
  const target='/patients/'+other.id+'/documents'
  return {owner,docs,target,other,patient,pool,copy,login,request}
}

test('Dokumentprüfung begrenzt Bilder, erkennt Strukturfehler und gibt PDF-Auszüge als Text zurück',()=>{
  assert.equal(checkDocument(png,'Test.png','image/png'),null)
  const corrupt=Buffer.from(png)
  corrupt[37]^=1
  assert.ok(checkDocument(corrupt,'Test.png','image/png'))
  assert.ok(checkDocument(png,'Test.pdf','image/png'))
  assert.ok(checkDocument(png.subarray(0,12),'Test.png','image/png'))
  assert.ok(checkDocument(Buffer.from('ffd8ff','hex'),'Test.jpg','image/jpeg'))
  assert.equal(checkDocument(pdf,'Test.pdf','application/pdf'),null)
  assert.ok(checkDocument(pdf.subarray(0,18),'Test.pdf','application/pdf'))
  assert.ok(checkDocument(samplePdf('/JavaScript'),'Test.pdf','application/pdf'))
  assert.equal(pdfExcerpt(pdf),'Synthetischer Befund')
})

test('Ungeprüfte und gesperrte Dokumente sind für Original, Vorschau und Aktenkopie gesperrt',pg,async t=>{
  const {owner,docs,pool,copy}=await fixture(t)
  await owner(docs,png,400,undefined,'../x.png')
  const blocked=await owner(docs,png,201)
  const id=docs+'/'+blocked.id
  assert.equal(blocked.state,'blocked')
  await owner(id,undefined,409)
  await owner(id+'/review',approve,409)
  await owner(id+'/preview',undefined,409)
  assert.equal((await copy()).status,409)
  await owner(id+'/review',{decision:'reject',revision:1,reason:' '},400)
  await owner(id+'/review',{decision:'reject',revision:1,reason:'Ungültige Quelle'})
  assert.equal((await copy()).status,200)
  await owner(id,undefined,409)
  const incoming=await owner(docs,pdf,201)
  const path=docs+'/'+incoming.id
  assert.equal(incoming.state,'pending')
  await owner(path,undefined,409)
  await owner(path+'/preview',undefined,409)
  assert.equal((await copy()).status,409)
  await owner(path+'/review',{...approve,confirmed:false},400)
  const key=randomUUID()
  const decision=await owner(path+'/review',approve,200,key)
  assert.deepEqual(await owner(path+'/review',approve,200,key),decision)
  await owner(path+'/review',approve,409)
  assert.deepEqual(await owner(path),pdf)
  assert.deepEqual(await owner(path+'/preview'),{text:'Synthetischer Befund'})
  const doc:ChartDocument=(await owner(docs))[0]
  assert.equal(doc.source,approve.source)
  assert.equal(doc.sha256,createHash('sha256').update(pdf).digest('hex'))
  assert.equal(doc.state,'released')
  assert.ok(doc.reviewedAt && doc.reviewer)
  assert.equal((await copy()).status,200)
  const {rows:[row]}=await pool.query('SELECT protected_source FROM chart_documents WHERE id=$1',[incoming.id])
  assert.ok(!row.protected_source.includes(approve.source))
  assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='document.created'")).rowCount,1)
  await pool.query("UPDATE chart_documents SET sha256=repeat('0',64) WHERE id=$1",[incoming.id])
  await owner(path,undefined,409)
  assert.equal((await copy()).status,409)
})

test('Neue Version bleibt getrennt, Zuordnung erfordert Leitung, Grund und erneute Freigabe',pg,async t=>{
  const {owner,docs,target,patient,other,pool,request,login}=await fixture(t)
  const first=await owner(docs,pdf,201)
  const upload=docs+'?previousId='+first.id
  await owner(upload,pdf,409)
  await owner(docs+'/'+first.id+'/review',approve)
  const key=randomUUID()
  const second=await owner(upload,png,201,key,'Bild.png')
  assert.deepEqual(await owner(upload,png,201,key,'Bild.png'),second)
  await owner(upload,pdf,409)
  await owner(target+'?previousId='+first.id,pdf,404)
  const current=docs+'/'+second.id
  await owner(current+'/review',approve)
  assert.deepEqual(await owner(current+'/preview'),png)
  const list:ChartDocument[]=await owner(docs)
  assert.deepEqual(list.map(d=>d.version),[2,1])
  assert.equal(list[0].seriesId,list[1].seriesId)
  const user=randomUUID()
  await owner('/users',{name:'Team',email:'team@example.invalid',keycloakId:user,roles:['practitioner']},201)
  const therapist=request(await login(user))
  const move={revision:2,patientId:other.id,reason:'Korrektur der Zuordnung',confirmed:true}
  await therapist(current+'/reassign',move,403)
  await therapist(current+'/history',undefined,403)
  await owner(current+'/reassign',{...move,confirmed:false},400)
  await owner(current+'/reassign',{...move,revision:1},409)
  await owner(current+'/reassign',{...move,patientId:patient.id},400)
  const old=(await pool.query('SELECT encrypted FROM chart_documents WHERE id=$1',[second.id])).rows[0].encrypted
  const moved=await owner(current+'/reassign',move)
  assert.equal(moved.state,'pending')
  const next=target+'/'+second.id
  await owner(current,undefined,404)
  await owner(next,undefined,409)
  await owner(next+'/review',{...approve,revision:3})
  assert.deepEqual(await owner(next),png)
  assert.deepEqual(await owner(docs+'/'+first.id),pdf)
  const history:DocumentEvent[]=await owner(next+'/history')
  assert.deepEqual(history.map(e=>e.action),['release','reassign','release'])
  assert.equal(history[1].reason,move.reason)
  const encrypted=(await pool.query('SELECT encrypted FROM chart_documents WHERE id=$1',[second.id])).rows[0].encrypted
  assert.ok(!old.equals(encrypted))
  assert.equal((await pool.query('SELECT protected_data FROM document_decisions')).rows.some(row=>row.protected_data.includes(move.reason)),false)
  const events=(await pool.query("SELECT patient_id FROM audit_log WHERE action LIKE 'document.reassigned.%' ORDER BY id")).rows
  assert.deepEqual(events.map(row=>row.patient_id),[patient.id,other.id])
})

test('Vorhandene Dateien bleiben beim Umstieg erhalten und erfordern eine erste Prüfung',pg,async t=>{
  const pool=await testPool(t)
  const patient=randomUUID(),id=randomUUID(),author=randomUUID()
  const header=Buffer.alloc(256)
  header.write('Alt.pdf')
  const data=Buffer.concat([seal('filename/'+patient+'/'+id,header),seal('document/'+patient+'/'+id,pdf)])
  await transaction(pool,async db=>{
    await db.query(`CREATE TABLE patients(id uuid PRIMARY KEY);
      CREATE TABLE users(id uuid PRIMARY KEY,name text);
      CREATE TABLE chart_documents(id uuid PRIMARY KEY,patient_id uuid,author_id uuid,
        encrypted bytea,bytes int,mime text,created_at timestamptz DEFAULT now())`)
    await db.query("INSERT INTO chart_documents(id,patient_id,author_id,encrypted,bytes,mime) VALUES ($1,$2,$3,$4,$5,'application/pdf')",
      [id,patient,author,data,pdf.length])
    await migrateDocuments(db)
    const {rows:[doc]}=await db.query('SELECT * FROM chart_documents')
    assert.deepEqual(doc.encrypted,data)
    assert.equal(doc.review_state,'pending')
    assert.equal(doc.sha256,createHash('sha256').update(pdf).digest('hex'))
    await assert.rejects(archiveDocuments(db,patient),/Quarantäne/)
  })
})
