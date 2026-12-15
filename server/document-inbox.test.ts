import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {samplePdf,testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const person={firstName:'Eva',lastName:'Probelauf',birthDate:'1999-02-19'}
const pdf=samplePdf('Synthetische Eingangsprobe')
const input={...person,scope:'general',confirmed:true,filename:'Eingang.pdf',
  sha256:createHash('sha256').update(pdf).digest('hex')}

async function setup(t:TestContext){
  const {url,login,pool}=await testServer(t)
  const client=(session:Awaited<ReturnType<typeof login>>)=>async(path:string,body?:object,status=200,method=body?'POST':'GET')=>{
    const binary=Buffer.isBuffer(body)
    const result=await fetch(url+path,{method,headers:{...session,...(binary?
      {'Content-Type':'application/octet-stream','X-OpenHealth-Filename':input.filename}:{'Content-Type':'application/json'})},
      body:binary?new Uint8Array(body):JSON.stringify(body)})
    if(status===0) return result.status
    assert.equal(result.status,status)
    assert.equal(result.headers.get('cache-control'),'no-store')
    return result.json()
  }
  const admin=client(await login())
  const {id}=await admin('/patients',person,201)
  const path='/patients/'+id
  const account=async(roles:string[],coverageOnly=false)=>{
    const keycloakId=randomUUID()
    await admin('/users',{name:'Probe',roles,email:keycloakId+'@example.invalid',keycloakId,coverageOnly},201)
    return client(await login(keycloakId))
  }
  return {pool,admin,docs:path+'/documents',path,account,otherSession:client(await login())}
}

test('Dokumenteneingang · Namensgleichheit, Dateibindung, Rennen um Dublette und gesonderte Freigabe',pg,async t=>{
  const {admin,docs,otherSession,pool}=await setup(t)
  const other={...person,birthDate:'1981-12-29'}
  const {id}=await admin('/patients',other,201)
  const otherDocs='/patients/'+id+'/documents'
  await admin(otherDocs+'/intake',input,409)
  await admin(docs+'/intake',{...input,confirmed:false},400)
  const {token}=await admin(docs+'/intake',input)
  assert.ok(token)
  const query='?scope=general&intake='+token
  await admin(otherDocs+query,pdf,409)
  await admin(docs+query,samplePdf('B'),409)
  await admin(docs+query+'&previousId='+randomUUID(),pdf,400)
  await admin(docs+'?scope=confidential&intake='+token,pdf,409)
  await otherSession(docs+query,pdf,409)
  assert.deepEqual(await admin(docs),[])
  const uploads=await Promise.all([admin(docs+query,pdf,0),admin(docs+query,pdf,0)])
  assert.deepEqual(uploads.sort(),[201,409])
  const [doc]=await admin(docs)
  assert.equal(doc.state,'pending')
  assert.equal(doc.source,'Dokumenteneingang')
  await admin(docs+'/'+doc.id+'/preview',undefined,409)
  assert.deepEqual(await admin(docs+'/intake',{...input,filename:'Anders.pdf'}),{duplicate:true})
  await admin(docs+'/'+doc.id+'/review',{decision:'release',revision:1,source:'Probe',confirmed:true})
  assert.deepEqual(await admin(docs+'/intake',input),{duplicate:true})
  assert.deepEqual(await admin(otherDocs),[])
  const {rows}=await pool.query("SELECT * FROM audit_log WHERE action='document.intake.checked'")
  assert.ok(rows.length)
  for(const field of [person.lastName,input.sha256,input.filename,token]) assert.ok(!JSON.stringify(rows).includes(field))
})

test('Dokumenteneingang · Identität nach Änderung und bei zwei identischen Stammdatensätzen erneut prüfen',pg,async t=>{
  const {admin,docs,path}=await setup(t)
  const old=await admin(docs+'/intake',input)
  await admin(path,{revision:1,phone:'12345'},200,'PATCH')
  await admin(docs+'?scope=general&intake='+old.token,pdf,409)
  const next=await admin(docs+'/intake',input)
  const {current}=await admin('/patients',person,409)
  await admin('/patients',{...person,duplicateToken:current.token},201)
  await admin(docs+'?scope=general&intake='+next.token,pdf,409)
  await admin(docs+'/intake',input,409)
  assert.deepEqual(await admin(docs),[])
})

test('Dokumenteneingang · Vertrauliche Dubletten bleiben verborgen und Vertretung braucht Aktenzugang',pg,async t=>{
  const {admin,docs,account}=await setup(t)
  const restricted=await account(['practitioner'],true)
  const standard=await account(['practitioner'])
  const front=await account(['reception'])
  const confidential={...input,scope:'confidential'}
  await restricted(docs+'/intake',input,404)
  await front(docs+'/intake',input,403)
  await standard(docs+'/intake',confidential,403)
  const {token}=await admin(docs+'/intake',confidential)
  const {id}=await admin(docs+'?scope=confidential&intake='+token,pdf,201)
  assert.deepEqual(await admin(docs+'/intake',input),{duplicate:true})
  assert.equal((await standard(docs+'/intake',input)).duplicate,false)
  await admin(docs+'/'+id+'/review',{decision:'release',revision:1,source:'Probe',confirmed:true})
  assert.equal((await standard(docs+'/intake',input)).duplicate,false)
  assert.deepEqual(await standard(docs),[])
})
