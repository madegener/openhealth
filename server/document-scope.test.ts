import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {rotate} from './rotation.js'
import {requestCopy,samplePdf,testServer} from './testing.js'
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
    if(result.headers.get('content-type')?.startsWith('application/octet-stream')) return Buffer.from(await result.arrayBuffer())
    if(status!==204)return result.json()
  }
  const admin=api(owner)
  const add=async(firstName:string)=>(await admin('/patients',{firstName,lastName:'Übung',birthDate:'1999-02-19'},201)).id
  const person=await add('Anna')
  const other=await add('Rudi')
  const patient='/patients/'+person
  const docs=patient+'/documents'
  const account=async(roles:string[],coverageOnly=false)=>{
    const keycloakId=randomUUID()
    const {id}=await admin('/users',{name:'Probe',roles,email:keycloakId+'@example.invalid',keycloakId,coverageOnly},201)
    return {id,login:async()=>api(await login(keycloakId))}
  }
  return {pool,person,admin,patient,docs,account,other,owner,url,renew:async()=>api(await login())}
}

const confidential='core.documents.confidential.read'
const writing='core.documents.confidential.write'
const pdf=samplePdf(query)

test('Vertraulich · Suche, Kopie, Aufgaben, Rollenwechsel und Leserechte',pg,async t=>{
  const {pool,person,admin,patient,docs,account,url,owner}=await setup(t)
  const {user}=await admin('/me')
  const {id:staff}=await admin('/roles',{name:'Kopien',permissions:['core.audit.read','core.export.run']},201)
  const general=await account(['practitioner',staff])
  const standard=await general.login()
  const {id:role}=await admin('/roles',{name:'Geschützte Lektüre',permissions:[confidential]},201)
  const authorized=await account(['practitioner',role])
  const reader=await authorized.login()
  await admin('/workflows/new',{name:'Dokument',event:'document.created',title:'Unterlagen lesen',active:true,
    delay:1,notify:true,onlyActor:user.id,assignee:general.id},201,'PUT')
  await standard(docs+'?scope=confidential',pdf,403)
  await reader(docs+'?scope=confidential',pdf,403)
  const {id}=await admin(docs+'?scope=confidential',pdf,201)
  const item=docs+'/'+id
  assert.deepEqual(await reader(docs),[])
  await reader(item+'/review',approve,404)
  await admin(item+'/review',approve)
  assert.deepEqual(await standard('/tasks'),[])
  assert.deepEqual(await standard(docs),[])
  assert.equal((await standard(path,{query})).scanned,0)
  assert.equal((await reader(path,{query})).items[0].scope,'confidential')
  assert.equal((await reader(docs))[0].scope,'confidential')
  assert.deepEqual(await reader(item),pdf)
  assert.equal((await reader(item+'/preview')).text,query)
  await standard(item,undefined,404)
  await standard(item+'/preview',undefined,404)
  await standard(item+'/history',undefined,403)
  await standard(patient+'/ai/ocr',{id,revision:2,page:1,confirmed:true},404)
  await standard(patient+'/amendments',{entryId:id,kind:'addendum',reason:'Probe',content:'Probe'},404)
  await standard(docs+'?previousId='+id,pdf,404)
  await reader(docs+'?previousId='+id,pdf,403)
  await standard(patient+'/archive/review',{},403)
  const copy=await admin(patient+'/archive/review',{})
  assert.match(JSON.stringify(copy),/Vertraulich/)
  const zip=await requestCopy(url+patient+'/archive',owner)
  assert.equal(zip.status,200)
  assert.ok(Buffer.from(await zip.arrayBuffer()).includes('confidential'))
  const filter={action:'confidential.created'}
  const audit=(await standard('/audit/search',filter)).items[0]
  assert.equal(audit.patientId,null)
  assert.equal(audit.entityId,null)
  assert.deepEqual((await standard('/audit/search',{...filter,patientId:person})).items,[])
  assert.equal((await admin('/audit/search',filter)).items[0].entityId,id)
  await admin('/roles/'+role,{permissions:['core.documents.read']},200,'PATCH')
  await reader(item,undefined,401)
  const revoked=await authorized.login()
  await revoked(item,undefined,404)
  assert.equal((await revoked(path,{query})).scanned,0)
  const ordinary=await admin(docs,pdf,201)
  await admin(docs+'/'+ordinary.id+'/review',approve)
  assert.equal((await standard('/tasks')).length,1)
  assert.equal((await standard(docs)).length,1)
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Vertraulich · Versionen und Neuzuordnung behalten den Bereich, Quarantäne und Prüfverlauf',pg,async t=>{
  const {admin,docs,account,other}=await setup(t)
  const {id:role}=await admin('/roles',{name:'Geschützte Ablage',permissions:[writing]},201)
  const writer=await (await account([role])).login()
  const standard=await (await account(['practitioner'])).login()
  const {id}=await writer(docs+'?scope=confidential',pdf,201)
  await writer(docs+'/'+id+'/review',approve)
  await admin(docs+'?scope=general&previousId='+id,pdf,409)
  const second=await writer(docs+'?previousId='+id,pdf,201)
  const item=docs+'/'+second.id
  await writer(item+'/review',approve)
  const [current,previous]=await writer(docs)
  assert.equal(current.scope,'confidential')
  assert.equal(current.seriesId,previous.seriesId)
  assert.equal(current.version,2)
  assert.deepEqual(await standard(docs),[])
  const transfer={confirmed:true,patientId:other,revision:2,reason:'Test'}
  await writer(item+'/reassign',transfer,403)
  await admin(item+'/reassign',transfer)
  const next='/patients/'+other+'/documents'
  const [pending]=await writer(next)
  assert.equal(pending.scope,'confidential')
  assert.equal(pending.state,'pending')
  assert.equal(pending.version,1)
  assert.notEqual(pending.seriesId,current.seriesId)
  assert.deepEqual(await standard(next),[])
  await writer(next+'/'+second.id+'/review',{...approve,revision:3})
  assert.deepEqual(await standard(next),[])
  assert.equal((await writer(path,{query})).items.length,2)
  assert.equal((await admin(next+'/'+second.id+'/history'))[1].source,approve.source)
  const general=await admin(docs,pdf,201)
  await admin(docs+'/'+general.id+'/review',approve)
  await admin(docs+'?scope=confidential&previousId='+general.id,pdf,409)
})

test('Vertraulich · Übernahme, Wiederholung, Schlüsselrotation und manipulierte Bereichskennung',pg,async t=>{
  const {pool,admin,account,renew}=await setup(t)
  const data=await admin('/imports/example')
  data.records=[data.records[0],{...data.records[7],scope:'confidential'}]
  const {token}=await admin('/imports/preview',{data})
  const [person,file]=(await admin('/imports/commit',{data,token,confirmed:true})).items
  assert.equal(file.status,'imported')
  const docs='/patients/'+person.targetId+'/documents'
  const item=docs+'/'+file.targetId
  assert.equal((await admin(docs))[0].scope,'confidential')
  const standard=await account(['practitioner'])
  assert.deepEqual(await (await standard.login())(docs),[])
  await admin(item+'/review',approve)
  assert.equal((await admin('/imports/preview',{data})).items[1].status,'existing')
  const prior=process.env.OPENHEALTH_DATA_KEY!
  t.after(()=>{process.env.OPENHEALTH_DATA_KEY=prior})
  const next=randomBytes(32).toString('hex')
  assert.equal((await rotate(pool,{next})).status,'complete')
  process.env.OPENHEALTH_DATA_KEY=next
  const after=await renew()
  assert.equal((await after(docs))[0].source,approve.source)
  assert.equal((await after(docs))[0].scope,'confidential')
  assert.equal((await after(item+'/history'))[0].source,approve.source)
  const ordinary=await standard.login()
  await ordinary(item,undefined,404)
  await pool.query('UPDATE chart_documents SET protected_source=substring(protected_source from 17) WHERE id=$1',[file.targetId])
  await ordinary(item,undefined,409)
})
