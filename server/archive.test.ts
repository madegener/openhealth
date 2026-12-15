import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { test, type TestContext } from 'node:test'
import { crc32 } from 'node:zlib'
import { requestCopy, samplePdf, testServer } from './testing.js'
import type { ModuleEntry } from '../shared/modules.js'

import {calendarDate,plusDays} from '../shared/dates.js'
import type {CopyPreview} from '../shared/records.js'

const pg = {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const person = {firstName:'Klara',lastName:'Testfall',birthDate:'2000-02-29'}
const sha256 = (data:Buffer)=>createHash('sha256').update(data).digest('hex')

async function fixture(t:TestContext) {
  const {pool,url,login} = await testServer(t)
  const headers = await login()
  async function call(path:string,method='GET',body?:unknown,status=200,session=headers,key?:string) {
    const binary = Buffer.isBuffer(body)
    const result = path.endsWith('/archive') && !body ? await requestCopy(url+path,session) : await fetch(url+path,{method,headers:{
      ...session,...(key?{'Idempotency-Key':key}:{}),
      ...(binary?{'Content-Type':'application/octet-stream','X-OpenHealth-Filename':encodeURIComponent('Original ä.pdf')}:
        {'Content-Type':'application/json'}),
    },body:binary?new Uint8Array(body):JSON.stringify(body)})
    if (result.status!==status) assert.fail(method+' '+path+' '+result.status+' '+await result.text())
    if (result.status===204) return null
    if (result.headers.get('content-type')?.includes('application/zip')) {
      assert.match(result.headers.get('content-disposition')! ,/^attachment/)
      assert.equal(result.headers.get('cache-control'),'no-store')
      return Buffer.from(await result.arrayBuffer())
    }
    return result.json()
  }
  async function colleague(role:string) {
    const keycloakId = randomUUID()
    const user = await call('/users','POST',{name:role,email:role+'@example.invalid',roles:[role],keycloakId},201)
    return {user,session:await login(keycloakId)}
  }
  const patient = await call('/patients','POST',person,201)
  const path = '/patients/'+patient.id
  return {pool,call,colleague,patient,path,login}
}

// Read the ZIP central directory independently of the writer and check every
// corresponding local entry, its full size and CRC, plus the SHA-256 manifest.
function unpack(data: Buffer) {
  const end = data.length-22
  assert.equal(data.readUInt32LE(end),0x06054b50)
  let central = data.readUInt32LE(end+16)
  assert.equal(central+data.readUInt32LE(end+12),end)
  const files = new Map<string,Buffer>()
  for (let i=0;i<data.readUInt16LE(end+10);i++) {
    assert.equal(data.readUInt32LE(central),0x02014b50)
    const size = data.readUInt32LE(central+24)
    const length = data.readUInt16LE(central+28)
    const path = data.toString('utf8',central+46,central+46+length)
    const offset = data.readUInt32LE(central+42)
    assert.equal(data.readUInt32LE(offset),0x04034b50)
    assert.equal(data.toString('utf8',offset+30,offset+30+length),path)
    assert.equal(data.readUInt32LE(offset+18),size)
    const start = offset+30+length
    const bytes = data.subarray(start,start+size)
    assert.equal(crc32(bytes),data.readUInt32LE(central+16))
    assert.ok(!files.has(path))
    files.set(path,bytes)
    central+=46+length
  }
  assert.equal(central,end)
  const {counts,files:inventory,patientId} = JSON.parse(files.get('Pruefbericht.json')!.toString())
  const record = JSON.parse(files.get('Akte.json')!.toString())
  assert.equal(record.patient.id,patientId)
  assert.equal(files.size,inventory.length+2)
  for (const {path,bytes,sha256:hash} of inventory) {
    const file = files.get(path)!
    assert.equal(file.length,bytes)
    assert.equal(sha256(file),hash)
  }
  const sums = files.get('SHA256SUMS')!.toString().trim().split('\n')
  assert.equal(sums.length,files.size-1)
  for (const line of sums) {
    const [checksum,path] = line.split('  ')
    assert.equal(sha256(files.get(path)!),checksum)
  }
  return {files,counts,record}
}

test('Zwei Berichtigungen verweisen auf das unveränderte Original. Die Kopie enthält drei Originaldateien.',pg,async t=>{
  const {call,colleague,patient,path,pool} = await fixture(t)
  const {session:desk} = await colleague('reception')
  const {session:therapy} = await colleague('practitioner')
  const other = await call('/patients','POST',{...person,firstName:'Klara 2'},201)
  const otherPath = '/patients/'+other.id
  const note = {title:'Erstbefund',content:'Ursprünglicher Eintrag'}
  const original = await call(path+'/entries','POST',note,201)
  const before = (await pool.query('SELECT * FROM chart_entries WHERE id=$1',[original.id])).rows[0]
  const otherNote = await call(otherPath+'/entries','POST',{...note,content:'Fremder Eintrag'},201)
  async function upload(target:string,data:Buffer) {
    const {id} = await call(target+'/documents','POST',data,201)
    await call(target+'/documents/'+id+'/review','POST',{decision:'release',revision:1,source:'Praxis',confirmed:true})
  }
  await upload(otherPath,samplePdf('Fremdanlage'))
  const amend = {entryId:original.id,kind:'correction',reason:'Falscher Wochentag',content:'Korrigierter Tag'}
  await call(otherPath+'/amendments','POST',amend,404)
  await call(path+'/amendments','POST',{...amend,reason:' '},400)
  await call(path+'/amendments','POST',{...amend,createdAt:'2026-01-01'},400)
  await call(path+'/amendments','POST',amend,403,desk)
  const token = randomUUID()
  const save = ()=>call(path+'/amendments','POST',amend,201,therapy,token)
  const [first,retry] = await Promise.all([save(),save()])
  assert.deepEqual(first,retry)
  assert.equal(first.authorName,'practitioner')
  const second = await call(path+'/amendments','POST',{...amend,reason:'Schreibfehler',content:'Zweite Berichtigung'},201)
  const addendum = await call(otherPath+'/amendments','POST',{
    entryId:otherNote.id,kind:'addendum',reason:'Ergänzung',content:'Fremder Nachtrag',
  },201)
  assert.deepEqual(await call(path+'/amendments'),[first,second])
  assert.deepEqual(await call(path+'/entries'),[original])
  assert.deepEqual((await pool.query('SELECT * FROM chart_entries WHERE id=$1',[original.id])).rows[0],before)
  assert.ok(!(await pool.query('SELECT protected_data FROM amendments')).rows.some(row=>row.protected_data.includes(amend.reason)))
  assert.deepEqual(await call(otherPath+'/amendments'),[addendum])
  await call(path+'/amendments','GET',undefined,403,desk)
  await call(path+'/archive','GET',undefined,403,therapy)
  await call(path+'/archive','GET',undefined,403,desk)
  await call('/patients/'+randomUUID()+'/archive','GET',undefined,404)
  await call(path+'/draft','PUT',{revision:0,title:'Privater Entwurf',content:'Kein Export'})
  const originals = [0,1,2].map(n=>samplePdf('Testfall '+n))
  for (const data of originals) await upload(path,data)
  const archive = await call(path+'/archive')
  const {record,counts,files} = unpack(archive)
  assert.equal(record.patient.id,patient.id)
  assert.deepEqual(record.entries,[original])
  assert.deepEqual(record.amendments,[first,second])
  assert.deepEqual(counts,{entries:1,amendments:2,appointments:0,moduleEntries:0,documents:3})
  assert.equal(record.documents.length,3)
  for (const [i,doc] of record.documents.entries()) {
    assert.equal(doc.filename,'Original ä.pdf')
    assert.deepEqual(files.get(doc.path),originals[i])
    assert.equal(doc.sha256,sha256(originals[i]))
  }
  for (const term of ['Fremder Eintrag','Fremder Nachtrag','Fremdanlage','Privater Entwurf','Kein Export']) assert.ok(!archive.includes(term))
  assert.ok(files.get('Akte.txt')!.includes('Korrigierter Tag'))
  const log = await call('/audit')
  assert.ok(!JSON.stringify(log).includes(amend.reason))
  assert.equal(log.filter((e:{action:string})=>e.action==='chart.exported').length,1)
  assert.equal(log.filter((e:{action:string})=>e.action==='amendment.correction').length,2)
  await pool.query('UPDATE chart_documents SET bytes=0 WHERE patient_id=$1',[patient.id])
  await call(path+'/archive','GET',undefined,409)
})

test('Sechs Einheiten Physiotherapie mit Absage, Nachholtermin, Vertretung, Berichtigung und Export',pg,async t=>{
  const {call,colleague,patient,path,login} = await fixture(t)
  const {user:owner} = await call('/me')
  const {user:substitute} = await colleague('practitioner')
  const coverage = '/coverage/'+substitute.id
  await call(coverage,'PUT',{coverageOnly:true},204)
  const grant = await call(coverage+'/grants','POST',{
    patientId:patient.id,startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString(),
  },201)
  const session = await login(substitute.keycloakId)
  const mod = '/modules/physiotherapy'
  const entries = mod+path+'/entries'
  await call(mod+'/install','POST',{})
  await call(mod+'/activate','POST',{})
  const openSeries = (title:string)=>call(entries,'POST',{formId:'series',values:{
    title,prescribed:'2030-01-01',units:6,treatment:'Krankengymnastik',
  }},201)
  const series = await openSeries('Testserie A')
  const other = await openSeries('Testserie B')
  const count = async(id:string)=>(await call(entries) as ModuleEntry[]).filter(e=>e.values.series===id).length
  const booking = (date:string,userId:string,status:string)=>call('/appointments','POST',{
    date,start:'09:00',end:'09:30',type:'Behandlung',patientId:patient.id,userId,status,
  },201)
  const attend = async (date:string,bySubstitute=false)=>{
    await booking(date,bySubstitute ? substitute.id : owner.id,'completed')
    const body = {formId:'session',values:{date,series:series.id,notes:'Verlauf '+date,exercises:'Fassung A'}}
    const operation = randomUUID()
    const save = ()=>call(entries,'POST',body,201,bySubstitute ? session : undefined,operation)
    const saved = await save()
    assert.deepEqual(await save(),saved)
    return saved
  }
  assert.equal(await count(series.id),0)
  await attend('2030-01-02')
  const cancelled = await booking('2030-01-03',owner.id,'planned')
  await call('/appointments/'+cancelled.id+'?revision='+cancelled.revision,'DELETE',undefined,204)
  assert.equal(await count(series.id),1)
  const replacement = await attend('2030-01-04',true)
  assert.equal(replacement.authorId,substitute.id)
  const correction = {moduleId:'physiotherapy',entryId:replacement.id,kind:'correction',reason:'Schreibfehler',content:'Fassung B'}
  await call(path+'/amendments','POST',{...correction,moduleId:'gespraech'},409)
  const history = await call(path+'/amendments','POST',correction,201,session)
  await call(coverage+'/grants/'+grant.id,'DELETE',undefined,204)
  await call(entries,'GET',undefined,401,session)
  const newSession = await login(substitute.keycloakId)
  await call(path+'/amendments?moduleId=physiotherapy','GET',undefined,404,newSession)
  await call(path+'/amendments','POST',correction,404,newSession)
  await call(path+'/archive','GET',undefined,404,newSession)
  assert.deepEqual(await call(path+'/amendments'),[])
  assert.deepEqual(await call(path+'/amendments?moduleId=physiotherapy'),[history])
  assert.equal(await count(series.id),2)
  for (const date of ['2030-01-07','2030-01-08','2030-01-09','2030-01-10']) await attend(date)
  assert.equal(await count(series.id),6)
  assert.equal(await count(other.id),0)
  const readRole = await call('/roles','POST',{name:'Nur Serien',permissions:[
    'core.records.write','core.calendar.read','core.documents.read','core.export.run','physiotherapy.series.read',
  ]},201)
  const {session:limited} = await colleague(readRole.id)
  assert.deepEqual(await call(path+'/amendments?moduleId=physiotherapy','GET',undefined,200,limited),[])
  await call(path+'/amendments','POST',correction,403,limited)
  await call(path+'/archive','GET',undefined,403,limited)
  const {record,counts,files} = unpack(await call(path+'/archive'))
  assert.deepEqual(record.amendments,[history])
  assert.deepEqual(counts,{entries:0,amendments:1,appointments:6,moduleEntries:8,documents:0})
  assert.equal(record.moduleEntries.find((e:ModuleEntry)=>e.id===replacement.id).values.exercises,'Fassung A')
  assert.equal(record.manifests[0].id,'physiotherapy')
  assert.ok(files.get('Akte.txt')!.includes('Fassung B'))
  assert.ok((await call('/audit')).some((event:{action:string,entityId:string})=>event.action==='appointment.deleted' && event.entityId===cancelled.id))
  await call(mod+'/deactivate','POST',{})
  await call(path+'/archive','GET',undefined,409)
  await call(path+'/amendments?moduleId=physiotherapy','GET',undefined,409)
})

const approve=(token:string,omit:string[]=[])=>({token,omit,identityChecked:true,thirdPartyChecked:true,storageChecked:true})
async function substitute(ctx:Awaited<ReturnType<typeof fixture>>){
  const {call,login,patient}=ctx
  const keycloakId=randomUUID()
  const role=await call('/roles','POST',{name:'Kopie',permissions:['core.export.run']},201)
  const account=await call('/users','POST',{name:'Vertretung',keycloakId,email:keycloakId+'@example.invalid',
    roles:['practitioner',role.id],coverageOnly:true},201)
  await call('/coverage/'+account.id+'/grants','POST',{patientId:patient.id,
    startsAt:new Date(Date.now()-10000),endsAt:new Date(Date.now()+300000)},201)
  return login(keycloakId)
}

test('Aktenkopie prüft Übergabe, Aufgabe, Freigabe und Rückfrage einzeln. Offener Besuch bleibt privat',pg,async t=>{
  const ctx=await fixture(t)
  const {call,patient,path}=ctx
  const {user}=await call('/me')
  const mod='/modules/physiotherapy'
  const date=calendarDate()
  await call(mod+'/install','POST',{})
  await call(mod+'/activate','POST',{})
  const entry=(formId:string,values:object)=>call(mod+path+'/entries','POST',{formId,values},201)
  const {id:series}=await entry('series',{title:'Übungsprobe',prescribed:date,units:1,treatment:'Krankengymnastik'})
  const slot=await call('/appointments','POST',{date,type:'Behandlung',start:'10:00',end:'10:30',room:'West',
    patientId:patient.id,userId:user.id,seriesId:series},201)
  const review=(status=200,session?:Awaited<ReturnType<typeof substitute>>):Promise<CopyPreview>=>
    call(path+'/archive/review','POST',{},status,session)
  const copy=(token:string,omit:string[]=[],status=200)=>call(path+'/archive','POST',approve(token,omit),status)
  const visit=(operation:string,input:object)=>call('/visits/'+slot.id+'/'+operation,'POST',input)
  await visit('travel',{before:10,after:0,appointmentRevision:1,revision:0,confirmed:true})
  const {receipt}=await visit('prepare',{appointmentRevision:1,revision:1,include:[],confirmed:true})
  const privateText='Noch nicht übernommener Besuch'
  const draft=await visit('review',{receipt,notes:privateText,evidence:'Offen'})
  assert.doesNotMatch(JSON.stringify(await review(409)),new RegExp(privateText))
  await visit('discard',{id:draft.id,revision:draft.revision,confirmed:true})
  const {id:sessionId}=await entry('session',{date,series,notes:'Reguläre Sitzung',appointment:slot.id,appointmentRevision:1,evidence:'Bestätigt'})
  const {id:planId}=await entry('plan',{date,series,exercises:'Testblatt'})
  const base=mod+path+'/series/'+series
  const voice=(input:object)=>call(base+'/voice','POST',input)
  const task=await voice({action:'preview',text:'Aufgabe Interner Auftrag',sessionId})
  await voice({action:'confirm',ticket:task.ticket,confirmed:true})
  const exercises=(input:object)=>call(base+'/exercises','POST',{...input,confirmed:true})
  const release=await exercises({action:'release',planId,previous:null,portal:true,expires:date})
  const previous=await review()
  const operation=randomUUID()
  const question=await exercises({action:'feedback',releaseId:release.id,kind:'question',operation,text:'Rückfrage zum Plan'})
  await copy(previous.token,[],409)
  await exercises({action:'answer',releaseId:release.id,questionId:question.id,text:'Antwort zum Plan'})
  const restricted=await substitute(ctx)
  assert.ok((await review(200,restricted)).items.some(i=>i.label.startsWith('Rückfrage')))
  const report=await entry('report',{date,series,notes:'Fachbericht'})
  await entry('close',{series,kind:'Abgeschlossen',checked:1,report:report.id})
  const input={action:'send',reportId:report.id,recipient:'Praxis am See',purpose:'Abgleich am See'}
  const preview=await call(path+'/handover/preview','POST',input)
  const envelope=await call(path+'/handover/commit','POST',{input,token:preview.token,confirmed:true})
  await review(403,restricted)
  const view=await review()
  const full=await copy(view.token)
  const {files,record,counts}=unpack(full)
  assert.equal(counts.extensions,3)
  assert.deepEqual(record.extensions.map((item:{kind:string})=>item.kind),['exercises','feedback','handover'])
  for(const name of ['Rückfrage zum Plan','Antwort zum Plan','Abgleich am See','Praxis am See']) {
    assert.ok(files.get('Akte.txt')!.includes(name))
    assert.ok(JSON.stringify(view.items).includes(name))
  }
  for(const value of [privateText,'Interner Auftrag',operation,question.id,release.code,release.id,task.ticket,
    envelope.code,envelope.id,preview.token,receipt.token,sha256(Buffer.from(release.code))]){
    assert.ok(!full.includes(value))
    assert.ok(!JSON.stringify(view.items).includes(value))
  }
  const key=(label:string)=>view.items.find(i=>i.label.startsWith(label))!.key
  const limited=await copy(view.token,[key('Rückfrage'),key('Berichtsübergabe')])
  assert.equal(unpack(limited).counts.extensions,1)
  assert.doesNotMatch(limited.toString(),/Rückfrage zum Plan|Antwort zum Plan|Praxis am See/)
  const hidden=await copy(view.token,[key('Übungsfreigabe')])
  assert.doesNotMatch(hidden.toString(),/Rückfrage zum Plan|Antwort zum Plan/)
  assert.match(hidden.toString(),/Abgleich am See/)
  const moduleHidden=await copy(view.token,['module/physiotherapy'])
  assert.doesNotMatch(moduleHidden.toString(),/Testblatt|Rückfrage zum Plan|Antwort zum Plan|Praxis am See|Fachbericht/)
  assert.equal(unpack(moduleHidden).counts.extensions,0)
})

test('Bestätigte Portalbuchung enthält keinen Abrufbeleg. Abwahl des Termins entfernt die Rückrufnummer',pg,async t=>{
  const ctx=await fixture(t)
  const {call,patient,path}=ctx
  const {user}=await call('/me')
  const portal='/portal-staff'
  const {id:slotId}=await call(portal+'/slots','POST',{userId:user.id,date:plusDays(calendarDate(),7),
    start:'09:00',end:'09:30',room:'Süd',type:'Behandlung'},201)
  const code=randomBytes(24).toString('hex')
  const contact={...person,phone:'030 5550199'}
  await call(portal+'/phone','POST',{slotId,contact,code},201)
  const review=path+'/archive/review'
  const before=await call(review,'POST',{})
  assert.doesNotMatch(JSON.stringify(before),/030 5550199/)
  const [request]=(await call(portal)).requests
  const slot=await call(portal+'/requests/'+request.id+'/accept','POST',{patientId:patient.id,
    patientRevision:patient.revision,revision:1,identityConfirmed:true},201)
  await call(review,'POST',{},403,await substitute(ctx))
  const {items,token}=await call(review,'POST',{})
  const full=await call(path+'/archive','POST',approve(token))
  assert.ok(full.includes(contact.phone))
  for(const marker of [code,request.id,slotId,sha256(Buffer.from(code))]){
    assert.ok(!full.includes(marker))
    assert.ok(!JSON.stringify(items).includes(marker))
  }
  const limited=await call(path+'/archive','POST',approve(token,['appointment/'+slot.id]))
  assert.ok(!limited.includes(contact.phone))
  assert.ok(!limited.includes(slot.id))
})
