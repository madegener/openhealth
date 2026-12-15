import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import type {AddressInfo} from 'node:net'
import type {ReportPassage,ReportSource} from '../shared/ai-report.js'
import {samplePdf,testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const review=(source:ReportSource)=>({source,confirmed:true})
const accept=({text,token}:ReportPassage,revision=0)=>({text,token,revision,confirmed:true})
const note:ReportSource={kind:'note',text:'Heute zwei Termine.'}
const quote='Keine Absage'
const passage='Der Termin bleibt bestehen.'
const approve={revision:1,decision:'release',source:'Fiktive Quelle',confirmed:true}

async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const model={
    prompts:[] as string[],
    status:200,
    result:JSON.stringify({text:passage,quote}),
    beforeReply:async()=>{},
  }
  const local=createServer(async(req,res)=>{
    let data=''
    for await(const part of req) data+=part.toString()
    model.prompts.push(JSON.parse(data).prompt)
    await model.beforeReply()
    res.writeHead(model.status,{'content-type':'application/json'})
    res.end(JSON.stringify({response:model.result}))
  }).listen(0,'127.0.0.1')
  await once(local,'listening')
  t.after(()=>{local.closeAllConnections();local.close()})
  for (const [key,value] of Object.entries({
    OLLAMA_URL:'http://127.0.0.1:'+(local.address() as AddressInfo).port,OLLAMA_MODEL:'test-only',
  })) {
    const old=process.env[key]
    process.env[key]=value
    t.after(()=>{if(old===undefined) delete process.env[key];else process.env[key]=old})
  }
  const api=(headers:Record<string,string>)=>async(path:string,body?:object,status=200,method=body?'POST':'GET')=>{
    const file=Buffer.isBuffer(body)
    const response=await fetch(url+path,{method,headers:{...headers,...(file?
      {'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'Brief.pdf'}:{'Content-Type':'application/json'})},
      body:file ? new Uint8Array(body) : JSON.stringify(body)})
    if (response.status!==status) assert.fail(path+' · '+response.status+' · '+await response.text())
    assert.equal(response.headers.get('cache-control'),'no-store')
    if (status!==204) return response.json()
  }
  const admin=api(await login())
  const add=async(firstName:string)=>(await admin('/patients',{firstName,lastName:'Übungsprobe',birthDate:'1996-04-04'},201)).id
  const id=await add('Eva')
  const path='/patients/'+id
  const other='/patients/'+await add('Sina')
  const report=path+'/ai/report'
  const {id:entry}=await admin(path+'/entries',{title:'Befundprobe',content:quote+'. Raum 14.'},201)
  const source:ReportSource={kind:'entry',id:entry}
  const account=async(permissions:string[],coverageOnly=false)=>{
    const keycloakId=randomUUID()
    const {id:role}=await admin('/roles',{name:'Probe '+keycloakId,permissions},201)
    const {id}=await admin('/users',{name:'Probe',keycloakId,email:keycloakId+'@example.invalid',roles:[role],coverageOnly},201)
    return {role,id,login:async()=>api(await login(keycloakId))}
  }
  return {admin,pool,path,other,report,id,source,account,model,renew:async()=>api(await login())}
}

test('Bericht · genau eine Fundstelle, Nachtrag, Bestätigung und getrennte Freigabe',pg,async t=>{
  const {admin,path,report,source,model,pool,renew,other}=await setup(t)
  await admin(path+'/entries',{title:'Nicht senden',content:'Fremder Text'},201)
  await admin(path+'/amendments',{entryId:source.id,kind:'correction',reason:'Abgleich',content:'Raum 12 statt 14.'},201)
  const draft={title:'Bericht',content:'Meine Handfassung',treatedAt:'2025-03-01T10:00:00.000Z',revision:0}
  await admin(path+'/draft',draft,200,'PUT')
  await admin(report,{source},400)
  await admin(report,{...review(source),prompt:'Fremder Text'},400)
  const result:ReportPassage=await admin(report,review(source))
  assert.equal(result.quote,quote)
  assert.equal(result.text,passage)
  assert.deepEqual(model.prompts,['Befundprobe\n\nKeine Absage. Raum 14.\n\nBerichtigung · Abgleich\n\nRaum 12 statt 14.'])
  assert.equal(result.original,model.prompts[0])
  const body=accept(result,1)
  const receive=report+'/accept'
  await admin(receive,{...body,confirmed:false},400)
  await admin(receive,{...body,text:'Hinzuerfunden'},409)
  await admin(receive,{...body,token:'a'.repeat(100)},409)
  await admin(receive,accept(result),409)
  await (await renew())(receive,body,409)
  await admin(other+'/ai/report/accept',body,409)
  assert.deepEqual(await admin(path+'/draft'),{...draft,revision:1})
  assert.deepEqual(await admin(receive,body),{content:draft.content+'\n\n'+passage,revision:2})
  await admin(receive,accept(result,2),409)
  assert.deepEqual(await admin(path+'/draft'),{...draft,content:draft.content+'\n\n'+passage,revision:2})
  assert.equal((await admin(path+'/entries')).length,2)
  const events=(await pool.query("SELECT action,entity_id FROM audit_log WHERE action LIKE 'ai.report.%' ORDER BY chain_position")).rows
  assert.deepEqual(events.map(e=>e.action),['ai.report.requested','ai.report.viewed','ai.report.accepted'])
  assert.ok(!JSON.stringify(events).includes(passage))
  assert.ok(!(await pool.query('SELECT encrypted FROM chart_drafts')).rows[0].encrypted.includes(passage))
})

test('Bericht · fehlende und veraltete Quellen, ungültige Belege und Modellfehler lassen die Handfassung intakt',pg,async t=>{
  const {admin,path,report,source,other,model}=await setup(t)
  const draft={title:'Manuell',content:'Handfassung',revision:0}
  await admin(path+'/draft',draft,200,'PUT')
  assert.ok((await admin(other+'/ai/report',review(source))).gap)
  assert.ok((await admin(report,review({...source,id:randomUUID()}))).gap)
  assert.equal(model.prompts.length,0)
  const result=await admin(report,review(source))
  await admin(path+'/amendments',{entryId:source.id,kind:'addendum',reason:'Probe',content:'Neuer Stand'},201)
  await admin(report+'/accept',accept(result,1),409)
  for (const response of ['Keine Struktur',JSON.stringify({quote:'Erfundene Zeile',text:'Unbelegt'}),
      JSON.stringify({quote:note.text,text:'Mit Zusatz',action:'senden'})]) {
    model.result=response
    const missing=await admin(report,review(note))
    assert.ok(missing.gap)
    assert.equal(missing.token,undefined)
    assert.equal(missing.text,undefined)
  }
  model.status=500
  await admin(report,review(note),502)
  process.env.OLLAMA_MODEL='cloud-test'
  await admin(report,review(note),503)
  assert.deepEqual(await admin(path+'/draft'),{...draft,revision:1})
  await admin(path+'/draft',{...draft,content:'Weitergeschrieben',revision:1},200,'PUT')
  assert.equal((await admin(path+'/draft')).content,'Weitergeschrieben')
})

test('Bericht · allgemeine PDF-Fassung, gesperrte und vertrauliche Dateien sowie Rechteentzug',pg,async t=>{
  const {admin,path,report,account,model}=await setup(t)
  const docs=path+'/documents'
  const user=await account(['core.ai.use','core.documents.read'])
  const reader=await user.login()
  const {id}=await admin(docs,samplePdf(quote),201)
  const query=review({kind:'document',id,revision:2})
  assert.ok((await reader(report,query)).gap)
  await admin(docs+'/'+id+'/review',approve)
  const hidden=await admin(docs+'?scope=confidential',samplePdf('Vertraulich'),201)
  await admin(docs+'/'+hidden.id+'/review',approve)
  for (const role of [reader,admin]) {
    assert.ok((await role(report,review({kind:'document',id:hidden.id,revision:2}))).gap)
    assert.ok((await role(report,review({kind:'document',id,revision:1}))).gap)
  }
  assert.deepEqual(model.prompts,[])
  const result=await reader(report,query)
  assert.deepEqual(model.prompts,[quote])
  assert.equal(result.original,quote)
  await admin('/roles/'+user.role,{permissions:['core.ai.use']},200,'PATCH')
  await reader(report+'/accept',accept(result),401)
  const reduced=await user.login()
  await reduced(report,query,403)
  await reduced(report+'/accept',accept(result),409)
  assert.equal((await reduced(path+'/draft')).content,'')
  const manual=await (await account(['core.records.write'])).login()
  await manual(report,review(note),403)
  await manual(report+'/accept',accept(result),403)
})

test('Bericht · zeitlich begrenzte Aktenfreigabe gilt bei Abfrage, Antwort und Übernahme',pg,async t=>{
  const {admin,report,account,id,model,pool}=await setup(t)
  const user=await account(['core.ai.use'],true)
  const path='/coverage/'+user.id+'/grants'
  const grant=await admin(path,{patientId:id,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+300000)},201)
  const scoped=await user.login()
  model.result=JSON.stringify({quote:note.text,text:'Zwei Termine am heutigen Tag.'})
  const result=await scoped(report,review(note))
  assert.equal(result.original,note.text)
  model.beforeReply=async()=>{await admin(path+'/'+grant.id,undefined,204,'DELETE')}
  await scoped(report,review(note),404)
  await scoped(report+'/accept',accept(result),401)
  const revoked=await user.login()
  await revoked(report+'/accept',accept(result),404)
  assert.equal((await pool.query('SELECT 1 FROM chart_drafts')).rowCount,0)
})
