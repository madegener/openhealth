// SPDX-License-Identifier: AGPL-3.0-only
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {type KimBox,type KimDraft,type KimPreview,type KimTransfer} from '../shared/kim.js'
import {kimTransport} from './kim-transfer.js'
import {testServer,servePool} from './testing.js'

const sam={firstName:'Sam',lastName:'Winter',birthDate:'1988-01-21'}
const skip=!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'
function configure(t:TestContext) {
  for(const name of ['SEED_DEMO','OPENHEALTH_DISABLED_FEATURES','OPENHEALTH_KIM_LAB_MAILBOX','OPENHEALTH_KIM_LAB_KEY']) {
    const saved=process.env[name]
    delete process.env[name]
    t.after(()=>{if(saved===undefined) delete process.env[name];else process.env[name]=saved})
  }
  process.env.SEED_DEMO='true'
}

type Server=Awaited<ReturnType<typeof testServer>>
async function connect({url,login}:Server,subject?:string) {
  const headers=await login(subject)
  async function request<T=unknown>(path:string,body?:object,status=200,method=body?'POST':'GET'):Promise<T> {
    const result=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await result.json()
    assert.equal(result.status,status,method+' '+path+' '+(data.error??''))
    assert.equal(result.headers.get('cache-control'),'no-store')
    return data
  }
  const status=()=>request<KimBox>('/kim')
  const preview=(draft:KimDraft)=>request<KimPreview>('/kim/preview',draft)
  const approve=async(input:KimDraft,token?:string)=>request<{id:string,duplicate?:boolean}>('/kim',{
    action:'approve',input,token:token??(await preview(input)).token,confirmed:true})
  const send=(id:string)=>request<KimTransfer>('/kim',{action:'send',id})
  const arrived=(file:string)=>request<KimTransfer>('/kim',{action:'receive',file})
  const receipt=(id:string)=>request<KimTransfer>('/kim',{action:'receipt',id})
  const file=(id:string,patientId:string,status=200)=>request<{entryId:string,duplicate?:boolean}>('/kim',
    {action:'file',id,patientId,confirmed:true},status)
  const patient=async(person=sam)=>(await request<{id:string}>('/patients',person,201)).id
  return {request,status,preview,approve,send,arrived,receipt,file,patient}
}
const draft=(patientId:string):KimDraft=>({kind:'letter',from:'nord',to:'sued',patientId,report:'example',attachment:'sample-sheet'})

test('KIM · Fehlende Laborkonfiguration erlaubt nur lokale Zielpostfächer',t=>{
  configure(t)
  const local=kimTransport()
  assert.equal(local.paired,false)
  assert.throws(()=>local.unpack('unbekannt'))
  process.env.OPENHEALTH_KIM_LAB_MAILBOX=''
  process.env.OPENHEALTH_KIM_LAB_KEY=''
  assert.equal(kimTransport().paired,false)
  process.env.OPENHEALTH_KIM_LAB_MAILBOX='nord'
  assert.throws(()=>kimTransport())
  process.env.OPENHEALTH_KIM_LAB_KEY=process.env.OPENHEALTH_DATA_KEY
  assert.throws(()=>kimTransport())
  process.env.OPENHEALTH_KIM_LAB_KEY=randomBytes(32).toString('hex')
  assert.deepEqual(kimTransport().boxes,['nord'])
})

test('KIM · Freigabe, Testzustellung, Identität, verspätete Quittung und Antwort nach Neustart',{skip},async t=>{
  configure(t)
  const server=await testServer(t)
  const {request,status,preview,approve,send,receipt,file,patient}=await connect(server)
  const subject=randomUUID()
  await request('/users',{name:'Empfang',keycloakId:subject,email:'empfang@example.invalid',role:'reception'},201)
  await (await connect(server,subject)).request('/kim',undefined,403)
  const main=await patient(),other=await patient({...sam,firstName:'Leonie'})
  const input=draft(main)
  const {token,letter}=await preview(input)
  assert.equal(letter.attachment?.name,'Anlage.txt')
  assert(!JSON.stringify(letter).includes(main))
  for(const patch of [{attachment:null},{to:'west'},{patientId:other}])
    await request('/kim',{action:'approve',input:{...input,...patch},token,confirmed:true},409)
  await request('/kim',{action:'approve',input,token,confirmed:false},400)
  await request('/kim/preview',{...input,body:'Beliebige Akteninhalte'},400)
  await request('/kim/preview',{...input,to:'fremd@example.com'},400)
  const another=await connect(server)
  await another.request('/kim',{action:'approve',input,token,confirmed:true},409)
  const commits=await Promise.all([approve(input,token),approve(input,token)])
  assert.equal(commits[0].id,commits[1].id)
  const sent=commits[0].id
  process.env.OPENHEALTH_KIM_LAB_MAILBOX='nord'
  process.env.OPENHEALTH_KIM_LAB_KEY=randomBytes(32).toString('hex')
  assert.equal((await status()).items.length,0)
  await request('/kim',{action:'approve',input,token,confirmed:true},409)
  await request('/kim',{action:'send',id:sent},409)
  delete process.env.OPENHEALTH_KIM_LAB_MAILBOX
  delete process.env.OPENHEALTH_KIM_LAB_KEY
  await Promise.all([send(sent),send(sent)])
  assert.equal((await server.pool.query("SELECT 1 FROM audit_log WHERE action='kim.sent'")).rowCount,1)
  const result=await status()
  assert.equal(result.items.length,2)
  const inbox=result.items.find(i=>i.direction==='in')!
  assert.equal(inbox.patientId,main)
  assert.equal(result.items.find(i=>i.id===sent)?.receipt,undefined)
  const filed='/kim/filed/'+main
  await (await connect(server,subject)).request(filed,undefined,403)
  assert.deepEqual(await request(filed),[])
  await file(inbox.id,other,409)
  const archived=await Promise.all([file(inbox.id,main),file(inbox.id,main)])
  assert.equal(archived[0].entryId,archived[1].entryId)
  assert.deepEqual(await request(filed),[{letter}])
  assert.deepEqual(await request('/kim/filed/'+other),[])
  assert.deepEqual(await request('/patients/'+other+'/entries'),[])
  const entries=await request<{content:string}[]>('/patients/'+main+'/entries')
  assert.equal(entries.length,1)
  assert(entries[0].content.includes(letter.id))
  assert(!entries[0].content.includes(letter.body))
  const reply=await approve({kind:'reply',inbox:inbox.id,text:'Bestätigt.'})
  await send(reply.id)
  await receipt(sent)
  const next=await connect(await servePool(t,server.pool))
  const restored=await next.status()
  assert(restored.items.find(i=>i.id===sent)?.receipt)
  const response=restored.items.find(i=>i.direction==='in' && i.letter.parent?.id===letter.id)!
  assert.equal(response.patientId,main)
  assert.deepEqual(await next.request(filed),[{letter}])
  const twin=await request<{current:{token:string}}>('/patients',sam,409)
  await request('/patients',{...sam,duplicateToken:twin.current.token},201)
  assert.match((await next.status()).items.find(i=>i.id===response.id)!.blocked!,/Mehrere/)
  await next.file(response.id,main,409)
  assert((await server.pool.query("SELECT encrypted FROM extension_records WHERE feature='kim'")).rows
    .every(row=>!row.encrypted.includes('Winter')))
  process.env.SEED_DEMO='false'
  await request('/kim',undefined,403)
  process.env.SEED_DEMO='true'
  process.env.OPENHEALTH_DISABLED_FEATURES='kim'
  await request('/kim',undefined,404)
  assert.equal((await request<unknown[]>('/patients/'+main+'/entries')).length,1)
})

test('KIM · Zwei Testsysteme, getrennte Schlüssel, Rückweg in umgekehrter Reihenfolge und geänderte Anlage',{skip},async t=>{
  configure(t)
  const nordKey=process.env.OPENHEALTH_DATA_KEY!
  const suedKey=randomBytes(32).toString('hex')
  t.after(()=>{process.env.OPENHEALTH_DATA_KEY=nordKey})
  process.env.OPENHEALTH_KIM_LAB_KEY=randomBytes(32).toString('hex')
  function office(name:'nord'|'sued') {
    process.env.OPENHEALTH_KIM_LAB_MAILBOX=name
    process.env.OPENHEALTH_DATA_KEY=name==='nord'?nordKey:suedKey
  }
  office('nord')
  const nord=await connect(await testServer(t))
  const people=[sam,{...sam,firstName:'Valentin'},{...sam,firstName:'Hanna'}]
  const outgoing:{patient:string,id:string,file:string}[]=[]
  for(const person of people) {
    const patient=await nord.patient(person)
    const {id}=await nord.approve(draft(patient))
    const {file}=await nord.send(id)
    assert(file && !file.includes('Winter'))
    await nord.request('/kim',{action:'receive',file},400)
    outgoing.push({patient,id,file})
  }
  const last=outgoing[2]
  const adapter=kimTransport()
  const original=(await nord.status()).items.find(i=>i.id===last.id)!.letter
  const altered=adapter.pack({type:'letter',letter:{...original,attachment:{name:'Anlage.txt',text:'Fremdinhalt'}}})
  office('sued')
  const sued=await connect(await testServer(t))
  const file=last.file
  await sued.request('/kim',{action:'receive',file:file.slice(1)},400)
  await sued.arrived(file)
  assert.match((await sued.status()).items[0].blocked!,/Keine passende/)
  assert.equal((await sued.arrived(file)).duplicate,true)
  assert.equal((await sued.arrived(altered)).conflict,true)
  const disputed=await sued.status()
  assert.equal(disputed.items.length,1)
  assert(disputed.items[0].conflict)
  assert.equal(disputed.items[0].letter.attachment?.text,original.attachment?.text)
  await sued.file(disputed.items[0].id,await sued.patient(people[2]),409)
  const answers:{i:number,reply:string,receipt:string}[]=[]
  for(const i of [1,0]) {
    const person=people[i]
    const patient=await sued.patient(person)
    await sued.arrived(outgoing[i].file)
    const incoming=(await sued.status()).items.find(r=>r.patientId===patient)!
    const receipt=(await sued.receipt(incoming.id)).file!
    await sued.file(incoming.id,patient)
    const approved=await sued.approve({kind:'reply',inbox:incoming.id,text:'Geprüft '+i})
    const reply=(await sued.send(approved.id)).file!
    answers.push({i,reply,receipt})
  }
  office('nord')
  for(const {i,reply,receipt} of answers) {
    const {patient,id}=outgoing[i]
    await nord.arrived(reply)
    const state=await nord.status()
    const out=state.items.find(row=>row.id===id)!
    assert(!out.receipt)
    const incoming=state.items.find(row=>row.letter.parent?.id===out.letter.id)!
    assert.equal(incoming.patientId,patient)
    assert.equal(incoming.letter.body,'Geprüft '+i)
    assert.equal(incoming.letter.subject,'eArztbrief · Testfall')
    await nord.file(incoming.id,patient)
    await nord.arrived(receipt)
    assert((await nord.status()).items.find(row=>row.id===id)?.receipt)
    assert((await nord.arrived(receipt)).duplicate)
  }
})

test('KIM · Psychotherapiebericht ohne Sitzungsnotiz, Sperre nach Berichtigung',{skip},async t=>{
  configure(t)
  const {request,patient,approve,preview}=await connect(await testServer(t))
  const base='/modules/psychotherapy'
  await request(base+'/install',{})
  await request(base+'/activate',{})
  const person=await patient()
  const path=base+'/patients/'+person+'/entries'
  const date='2025-08-03'
  const create=async(formId:string,values:object)=>
    (await request<{id:string}>(path,{formId,values:{date,...values}},201)).id
  const application=await create('applications',{name:'Probe',stage:'Bewilligt'})
  const quota=await create('quota',{name:'Test',application,units:2})
  const session=await create('session',{quota,report:'Vertrauliche Sitzungsnotiz',duration:50,setting:'Einzelgespräch'})
  const report=await create('report',{quota,kind:'Zwischenbericht',notes:'Erfundener Bericht'})
  const options=await request<{id:string}[]>('/kim/reports/'+person)
  assert(options.some(i=>i.id===report))
  assert(!options.some(i=>i.id===session))
  const baseDraft=draft(person)
  assert(baseDraft.kind==='letter')
  const input={...baseDraft,report}
  await request('/kim/preview',{...input,attachment:session},409)
  await request('/kim/preview',{...input,report:session},409)
  const view=await preview(input)
  assert.match(view.letter.body,/Erfundener Bericht/)
  assert(!JSON.stringify(view.letter).includes('Sitzungsnotiz'))
  const {id}=await approve(input,view.token)
  await request('/patients/'+person+'/amendments',{moduleId:'psychotherapy',entryId:report,kind:'correction',
    reason:'Fehler im Bericht',content:'Korrigierter Bericht'},201)
  await request('/kim',{action:'approve',input,token:view.token,confirmed:true},409)
  await request('/kim',{action:'send',id},409)
  assert.match((await preview(input)).letter.body,/Korrigierter Bericht/)
})
