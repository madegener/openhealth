import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {suggestions,type SearchResult} from '../shared/search.js'
import {samplePdf,testServer} from './testing.js'
import {verifyAudit} from './audit-chain.js'
import {snapshotTransaction} from './helpers.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const path='/record-search'
const query='Probetermin'
const approve={revision:1,decision:'release',source:'Fiktive Quelle',confirmed:true}

async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const owner=await login()
  type Session=Awaited<ReturnType<typeof login>>
  const api=(session:Session)=>async(route:string,body?:object,status=200,method=body?'POST':'GET')=>{
    const pdf=Buffer.isBuffer(body)
    const result=await fetch(url+route,{method,headers:{...session,...(pdf?
      {'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'Brief.pdf'}:{'Content-Type':'application/json'})},
      body:pdf?new Uint8Array(body):JSON.stringify(body)})
    if(result.status!==status) assert.fail(route+' '+result.status+' '+await result.text())
    assert.equal(result.headers.get('cache-control'),'no-store')
    if(status!==204)return result.json()
  }
  const admin=api(owner)
  const add=async(firstName:string)=>(await admin('/patients',{firstName,lastName:'Übung',birthDate:'1999-02-19'},201)).id
  const person=await add('Anna')
  const other=await add('Rudi')
  const patient='/patients/'+person
  const docs=patient+'/documents'
  const chart=patient+'/entries'
  const account=async(roles:string[],coverageOnly=false)=>{
    const keycloakId=randomUUID()
    const {id}=await admin('/users',{name:'Probe',roles,email:keycloakId+'@example.invalid',keycloakId,coverageOnly},201)
    return {id,login:async()=>api(await login(keycloakId))}
  }
  const search=(args:object={}):Promise<SearchResult>=>admin(path,{query,...args})
  return {pool,person,admin,patient,docs,chart,account,other,search}
}

test('Aktensuche · Feldvorschläge benötigen eine ausdrückliche Quelle',()=>{
  assert.deepEqual(suggestions('Text\nBetreff: Probetermin Labor\nDatum unbekannt\nDatum: 01.01.2000\n'),[
    {field:'Betreff',value:'Probetermin Labor',line:2},{field:'Datum',value:'01.01.2000',line:4}])
  assert.deepEqual(suggestions('Ungesichert · Verordnung 15.01.2000'),[])
})

test('Aktensuche · Quellen, Nachträge, private Entwürfe, Quarantäne, Zuordnungswechsel und Protokoll',pg,async t=>{
  const {pool,admin,person,patient,docs,chart,other,search}=await setup(t)
  const {id}=await admin(chart,{title:'Verlauf',content:'Probetermin\n übermorgen'},201)
  const note=await admin(patient+'/amendments',{entryId:id,kind:'correction',content:'Probetermin heute',reason:'Datum'},201)
  await admin(patient+'/draft',{revision:0,title:'Privat',content:'Probetermin später'},200,'PUT')
  const pdf=await admin(docs,samplePdf('Probetermin dazu'),201)
  const item=docs+'/'+pdf.id
  const first=await search()
  assert.equal(first.scanned,2)
  assert.deepEqual(first.items.map(i=>i.id),[note.id,id])
  assert.equal(first.items[0].entryId,id)
  assert.equal(first.items[0].label,'Berichtigung')
  assert.equal(first.items[0].patient.id,person)
  assert.deepEqual(Object.keys(first.items[0].patient).sort(),['birthDate','firstName','id','lastName'])
  assert.equal((await search({query:'PROBETErmin   ÜBERMORGEN'})).items.length,1)
  assert.equal((await search({query:'später'})).items.length,0)
  assert.equal((await search({query:'Brief'})).items.length,0)
  await admin(item+'/review',approve)
  const files=await search({area:'documents'})
  assert.equal(files.items.length,1)
  assert.equal(files.items[0].id,pdf.id)
  assert.equal(files.items[0].line,1)
  assert.equal(files.items[0].revision,2)
  assert.equal((await search({query:'Quelle'})).items.length,1)
  assert.equal((await search({query:'Brief'})).items.length,1)
  assert.equal((await search({area:'chart'})).items.length,2)
  await admin(item+'/reassign',{patientId:other,revision:2,confirmed:true,reason:'Test'})
  assert.equal((await search({area:'documents'})).scanned,0)
  await admin('/patients/'+other+'/documents/'+pdf.id+'/review',{...approve,revision:3})
  assert.equal((await search({area:'documents'})).items[0].patient.id,other)
  const {rows}=await pool.query("SELECT action,entity_id,patient_id FROM audit_log WHERE action LIKE 'search.%'")
  assert.ok(rows.some(r=>r.action==='search.matched' && r.patient_id===person))
  assert.doesNotMatch(JSON.stringify(rows),/Probetermin|Brief|Quelle|Übung/i)
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Aktensuche · zehn parallele Trefferseiten werden vollständig protokolliert',pg,async t=>{
  const {pool,admin,chart,search}=await setup(t)
  await admin(chart,{title:'Verlauf',content:query},201)
  const pages=await Promise.all(Array.from({length:10},()=>search()))
  assert.ok(pages.every(page=>page.items.length===1))
  assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='search.matched'")).rowCount,10)
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Aktensuche · Vertretung, Rechteentzug und gesondertes Dokumentenrecht',pg,async t=>{
  const {admin,docs,person,chart,account,other}=await setup(t)
  const {id}=await admin(docs,samplePdf(query),201)
  await admin(docs+'/'+id+'/review',approve)
  const title='Kontrolle'
  await admin(chart,{title,content:query},201)
  await admin('/patients/'+other+'/entries',{title,content:query},201)
  const reception=await (await account(['reception'])).login()
  await reception(path,{query},403)
  const {id:role}=await admin('/roles',{name:'Aktenleser',permissions:['core.records.read']},201)
  const reader=await (await account([role])).login()
  assert.equal((await reader(path,{query})).scanned,2)
  await reader(path,{query,area:'documents'},403)
  const actor=await account(['practitioner'],true)
  const grantPath='/coverage/'+actor.id+'/grants'
  const before=await actor.login()
  assert.equal((await before(path,{query})).scanned,0)
  const grant=await admin(grantPath,{patientId:person,startsAt:new Date(Date.now()-60000).toISOString(),
    endsAt:new Date(Date.now()+3600000).toISOString()},201)
  const scoped=await actor.login()
  const found:SearchResult=await scoped(path,{query})
  assert.equal(found.scanned,2)
  assert.ok(found.items.every(item=>item.patient.id===person))
  await admin(grantPath+'/'+grant.id,undefined,204,'DELETE')
  await scoped(path,{query},401)
  const accountAfter=await actor.login()
  assert.equal((await accountAfter(path,{query})).scanned,0)
})

test('Aktensuche · Blättern bindet Sitzung und Suchbegriff, fehlerhafte Eingaben bleiben gesperrt',pg,async t=>{
  const {admin,search,chart,account}=await setup(t)
  for(const body of [{query:'x'},{query:'   '},{query,area:'private'},{query,patientId:randomUUID()}]) {
    await admin(path,body,400)
  }
  for(let i=0;i<27;i++) await admin(chart,{title:'Termin '+i,content:query},201)
  const {items,next}=await search()
  assert.equal(items.length,25)
  assert.ok(next)
  await admin(path,{query:'Probe',cursor:next},400)
  const other=await (await account(['practitioner'])).login()
  await other(path,{query,cursor:next},400)
  const end=await search({cursor:next})
  assert.equal(end.items.length,2)
  assert.equal(new Set([...items,...end.items].map(i=>i.id)).size,27)
  assert.equal(end.next,undefined)
})

test('Texterkennung · Dokument und Auftrag brauchen eigene Freigaben vor dem lokalen Dienstaufruf',pg,async t=>{
  const {admin,patient,docs,other,account,pool}=await setup(t)
  const {id}=await admin(docs,samplePdf(query),201)
  const cmd={id,page:1,confirmed:true,revision:2}
  const route=patient+'/ai/ocr'
  await admin(route,cmd,404)
  await admin(docs+'/'+id+'/review',approve)
  await admin(route,{...cmd,confirmed:false},400)
  await admin(route,{...cmd,page:0},400)
  await admin(route,{...cmd,revision:1},409)
  await admin('/patients/'+other+'/ai/ocr',cmd,404)
  const {id:role}=await admin('/roles',{name:'Leser',permissions:['core.documents.read']},201)
  const reader=await (await account([role])).login()
  await reader(route,cmd,403)
  const prior=process.env.OPENHEALTH_OCR
  try {
    process.env.OPENHEALTH_OCR='https://invalid.example'
    await admin(route,cmd,503)
  } finally {if(prior===undefined)delete process.env.OPENHEALTH_OCR;else process.env.OPENHEALTH_OCR=prior}
  await pool.query("UPDATE chart_documents SET sha256=repeat('0',64)")
  await admin(path,{query},409)
  await admin(route,cmd,409)
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='document.ocr.requested'")).rowCount,0)
})
