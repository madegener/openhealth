import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {testServer} from './testing.js'
import {authoringRequest,blueprint} from './authoring.js'
import type {User} from '../shared/types.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const form={kind:'form',mode:'pattern',description:'Formular für Erstgespräch mit Datum*, Anliegen*, Anzahl Termine und Notizen'}
const rule={kind:'rule',mode:'pattern',description:'Wenn Termin abgesagt, nach 2 Tagen Ersatztermin prüfen'}
const ai={mode:'model',description:'Für ein Erstgespräch'}
const generated={name:'Erstgespräch',fields:[{label:'Termin',type:'date',required:true}]}
const actor={active:true,permissions:['core.calendar.read']} as User

test('Entwurfsassistent · Vorgaben für Rechte und Aktionen in Anfragen und Modellantworten abweisen',()=>{
  const req=authoringRequest.parse({...form,...ai})
  for(const payload of [{...generated,permissions:['entries:write']},{...generated,series:{}},
    {...generated,fields:[...generated.fields,...generated.fields]},{...generated,fields:[{type:'reference',label:'Name',required:true}]},
    {...generated,script:'x'},null]) {
    assert.throws(()=>blueprint(actor,req,JSON.stringify(payload)))
  }
  assert.throws(()=>blueprint(actor,req,'Freitext'))
  assert.throws(()=>authoringRequest.parse({...form,patientId:randomUUID()}))
  const suggestion={name:'Rückfrage',event:'appointment.cancelled',title:'Rückfrage',delay:3}
  for(const change of [{delay:-1},{active:true},{event:'document.created'},{assignee:randomUUID()}]) {
    assert.throws(()=>blueprint(actor,{...req,kind:'rule'},JSON.stringify({...suggestion,...change})))
  }
})

test('Entwurfsassistent · lokale Simulation, getrennter Modulimport, keine automatische Veröffentlichung oder Speicherung von Prompts',pg,async t=>{
  const {url,login,pool}=await testServer(t)
  const admin=await login()
  async function send(path:string,body:object,status=200,session=admin) {
    const res=await fetch(url+path,{method:'POST',headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(res.status!==status) assert.fail(await res.text())
    return res.json()
  }
  const path='/ai/blueprint'
  const {manifest}=await send(path,form)
  assert.equal(manifest.id,'praxis-erstgesprach')
  assert.equal(manifest.explicitAccess,true)
  assert.deepEqual(manifest.forms[0].fields.map((f:{type:string})=>f.type),['date','text','number','textarea'])
  await send('/modules/preview?inspection=true',manifest)
  const {rule:proposal}=await send(path,rule)
  assert.equal(proposal.active,false)
  assert.equal(proposal.delay,2)
  assert.equal(proposal.event,'appointment.cancelled')
  const {user}=await (await fetch(url+'/me',{headers:admin})).json()
  const plan=await send('/workflows/preview',{rule:{...proposal,active:true},actorId:user.id})
  assert.equal(plan.matches,true)
  const keycloakId=randomUUID()
  await send('/users',{roles:['practitioner'],name:'Test',email:keycloakId+'@example.invalid',keycloakId},201)
  await send(path,form,403,await login(keycloakId))
  await send(path,{...form,description:'Unbekannt'},400)
  const prior={url:process.env.OLLAMA_URL,model:process.env.OLLAMA_MODEL}
  let answer:object=generated
  let request
  const local=createServer(async(req,res)=>{
    let bytes=''
    for await(const chunk of req) bytes+=chunk
    request=JSON.parse(bytes)
    res.setHeader('content-type','application/json')
    res.end(JSON.stringify({response:JSON.stringify(answer)}))
  })
  local.listen(0,'127.0.0.1')
  await once(local,'listening')
  t.after(()=>{
    local.close()
    if(prior.url) process.env.OLLAMA_URL=prior.url
    else delete process.env.OLLAMA_URL
    if(prior.model) process.env.OLLAMA_MODEL=prior.model
    else delete process.env.OLLAMA_MODEL
  })
  process.env.OLLAMA_URL='http://127.0.0.1:'+(local.address() as {port:number}).port
  process.env.OLLAMA_MODEL='test'
  const model=await send(path,{kind:'form',...ai})
  assert.ok(request)
  assert.deepEqual(Object.keys(request).sort(),['format','model','options','prompt','stream','system'])
  assert.equal(model.manifest.forms[0].fields.length,1)
  answer={...generated,active:true}
  await send(path,{kind:'form',...ai},502)
  process.env.OLLAMA_URL='https://example.invalid'
  await send(path,{kind:'form',...ai},503)
  assert.equal((await pool.query('SELECT id FROM module_installations')).rowCount,0)
  assert.equal((await pool.query('SELECT id FROM workflow_rules')).rowCount,0)
  assert.doesNotMatch(JSON.stringify((await pool.query('SELECT * FROM audit_log')).rows),/Erstgespräch|Ersatztermin/)
})
