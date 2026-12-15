import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, type TestContext } from 'node:test'
import { initialPractice } from '../shared/practice.js'
import { samplePdf, testServer } from './testing.js'
import { readCatalog } from './modules/catalog.js'
import { asDraft, asCsv } from './modules/export.js'

const pg = {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const person = {firstName:'Emma',lastName:'Test',birthDate:'2001-04-04'}
const pdf = samplePdf('Demo-Beleg')
const fakeKey = randomBytes(32).toString('hex')
function override(t:TestContext, name:string, value:string) {
  const prior = process.env[name]
  process.env[name] = value
  t.after(()=>{if(prior===undefined) delete process.env[name];else process.env[name]=prior})
}
async function fixture(t:TestContext) {
  override(t,'OPENHEALTH_DATA_KEY',fakeKey)
  const {url,login,pool} = await testServer(t)
  const admin = await login()
  async function call(path:string, method='GET', data?:unknown, expected=200, session=admin) {
    const binary=Buffer.isBuffer(data)
    const result = await fetch(url+path,{
      method,headers:{...session,'X-OpenHealth-Filename':'privat.pdf','content-type':binary?'application/octet-stream':'application/json'},
      body:binary?new Uint8Array(data):JSON.stringify(data),
    })
    if (result.status!==expected) assert.fail(method+' '+path+' '+result.status+' '+await result.text())
    if (expected===204) return null
    if (result.headers.get('content-type')?.includes('octet-stream')) return Buffer.from(await result.arrayBuffer())
    return result.json()
  }
  async function staff(role:string){
    const keycloakId=randomUUID()
    const user=await call('/users','POST',{name:role,email:role+'@example.invalid',roles:[role],keycloakId},201)
    return {user,session:await login(keycloakId)}
  }
  const patient = await call('/patients','POST',person,201)
  const path = '/patients/'+patient.id
  return {pool,call,staff,path,patient}
}

test('Praxisregeln, veraltete Bearbeitungen und Öffnungszeiten',pg,async t=>{
  const {call,staff,patient}=await fixture(t)
  const {session}=await staff('reception')
  assert.deepEqual(await call('/practice'),initialPractice)
  const settings={...initialPractice,name:'Praxis am Markt',enforceHours:true}
  await call('/practice','PUT',settings,403,session)
  await call('/practice','PUT',{...settings,locations:[...settings.locations,...settings.locations]},400)
  const saved=await call('/practice','PUT',settings)
  assert.equal(saved.revision,1)
  await call('/practice','PUT',settings,409)
  const {user}=await call('/me')
  const apt={patientId:patient.id,userId:user.id,date:'2027-01-04',start:'08:00',end:'08:30',type:'Sprechstunde'}
  await call('/appointments','POST',{...apt,date:'2027-01-03'},409)
  await call('/appointments','POST',{...apt,start:'07:00'},409)
  await call('/appointments','POST',apt,201)
})

test('Workflows erzeugen zugeordnete Aufgaben genau einmal im selben Commit',pg,async t=>{
  const {call,staff}=await fixture(t)
  const {user,session}=await staff('reception')
  const rule = {event:'patient.created',title:'Unterlagen prüfen',name:'Aufnahme',active:true,delay:1,assignee:user.id}
  await call('/workflows/new','PUT',{...rule,event:'unknown'},400)
  await call('/workflows/new','PUT',rule,403,session)
  const created=await call('/workflows/new','PUT',rule,201)
  const added=await call('/patients','POST',{...person,firstName:'Nora'},201)
  const get=()=>call('/tasks','GET',undefined,200,session)
  assert.deepEqual(await call('/tasks'),[])
  const [task]=await get()
  assert.equal(task.patientId,added.id)
  await call('/tasks/'+task.id,'PATCH',{done:true},404)
  await call('/tasks/'+task.id,'PATCH',{done:true},204,session)
  await call('/workflows/'+created.id,'PUT',{...rule,active:false})
  await call('/patients','POST',{...person,firstName:'Karl'},201)
  await call('/workflows/'+created.id,'DELETE',undefined,204)
  assert.deepEqual(await get(),[{...task,done:true}])
})

test('Entwürfe sind privat, verschlüsselt und gegen verspätetes Speichern geschützt',pg,async t=>{
  const {call,staff,path,pool}=await fixture(t)
  const {session}=await staff('practitioner')
  const draft={title:'Termin',content:'Vertraulicher Entwurf',revision:0}
  const attempts = await Promise.allSettled([call(path+'/draft','PUT',draft),call(path+'/draft','PUT',draft)])
  assert.equal(attempts.filter(item=>item.status==='fulfilled').length,1)
  assert.deepEqual(await call(path+'/draft'),{...draft,revision:1})
  assert.equal((await call(path+'/draft','GET',undefined,200,session)).content,'')
  const stored = (await pool.query('SELECT encrypted FROM chart_drafts')).rows[0].encrypted
  assert.ok(!stored.includes(draft.content))
  const entry={title:draft.title,content:draft.content}
  await call(path+'/entries','POST',{...entry,draftRevision:0},409)
  assert.equal((await call(path+'/entries')).length,0)
  await call(path+'/entries','POST',{...entry,draftRevision:1},201)
  await call(path+'/draft','PUT',{...draft,revision:1},409)
  assert.equal((await call(path+'/draft')).content,'')
  assert.equal((await call(path+'/entries')).length,1)
})

test('Dateizugriff prüft Rechte, Typ und Patientenbezug, auch der Dateiname ist verschlüsselt',pg,async t=>{
  const {call,staff,path,pool}=await fixture(t)
  const {session}=await staff('reception')
  const docs = path+'/documents'
  const upload = docs
  await call(upload,'POST',pdf,403,session)
  await call(upload,'POST',Buffer.from('No document'),415)
  const {id} = await call(upload,'POST',pdf,201)
  const [info] = await call(docs)
  assert.equal(info.filename,'privat.pdf')
  const {encrypted}=(await pool.query('SELECT encrypted FROM chart_documents')).rows[0]
  assert.ok(!encrypted.includes('privat.pdf') && !encrypted.includes('Demo-Beleg'))
  await call(docs+'/'+id,'GET',undefined,403,session)
  const second=await call('/patients','POST',{...person,firstName:'Ida'},201)
  await call('/patients/'+second.id+'/documents/'+id,'GET',undefined,404)
  await call(docs+'/'+id,'GET',undefined,409)
  await call(docs+'/'+id+'/review','POST',{decision:'release',revision:1,source:'Intern',confirmed:true})
  assert.deepEqual(await call(docs+'/'+id),pdf)
})

test('Lokale KI sendet nur den ausgewählten Text oder das Diktat und legt keinen Eintrag an',pg,async t=>{
  const {call,path,staff}=await fixture(t)
  const {session}=await staff('reception')
  const requests:string[]=[]
  const local=createServer(async(req,res)=>{
    let body=''
    for await(const part of req) body+=part.toString()
    requests.push(body)
    res.setHeader('content-type','application/json')
    res.end(JSON.stringify(req.url==='/api/generate'?{response:'Entwurf'}:{text:'Diktat'}))
  }).listen(0,'127.0.0.1')
  await once(local,'listening')
  t.after(()=>{local.close()})
  const url = 'http://127.0.0.1:'+(local.address() as AddressInfo).port
  override(t,'OLLAMA_URL',url)
  override(t,'WHISPER_URL',url)
  override(t,'OLLAMA_MODEL','test')
  await call(path+'/ai/draft','POST',{text:'Notiz'},403,session)
  assert.deepEqual(await call(path+'/ai/draft','POST',{text:'Notiz'}),{text:'Entwurf'})
  assert.deepEqual(await call(path+'/ai/transcribe','POST',Buffer.from('RIFF0000WAVE')),{text:'Diktat'})
  assert.equal(JSON.parse(requests[0]).prompt,'Notiz')
  assert.ok(!requests.some(r=>r.includes(person.firstName)))
  assert.equal(requests.length,2)
  assert.deepEqual(await call(path+'/entries'),[])
})

test('Modulausgabe prüft Zahlen, neutralisiert Tabellenformeln und erzeugt lokale Nachrichtenentwürfe',()=>{
  const catalog=readCatalog()
  const csv=asCsv(catalog.get('billing')!.forms[0],[{code:'=1+1',quantity:3,amount:1234}])
  assert.match(csv,/'=1\+1/)
  assert.match(csv,/"3702"/)
  const mail=catalog.get('kim')!.forms[0]
  const data={subject:'Überweisung',recipient:'test@example.invalid',body:'Entwurf'}
  assert.match(asDraft(mail,data),/^X-Unsent: 1\r\nTo: test@example.invalid/)
  assert.throws(()=>asDraft(mail,{...data,recipient:'abc@example.invalid\r\nCC: other@example.invalid'}))
})
