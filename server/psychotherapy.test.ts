import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {crc32} from 'node:zlib'
import type {Amendment} from '../shared/archive.js'
import type {ModuleEntry} from '../shared/modules.js'
import {quotaSummary} from '../shared/quota.js'
import type {QuotaBoard} from '../shared/quota-board.js'
import type {CopyPreview} from '../shared/records.js'
import type {SearchResult} from '../shared/search.js'
import {verifyAudit} from './audit-chain.js'
import {snapshotTransaction} from './helpers.js'
import {samplePdf,testServer} from './testing.js'

// Inspect the actual STORE payload, including excluded attachments. Never
// extract paths from a returned archive to the developer's filesystem.
function unpack(zip:Buffer) {
  const files=new Map<string,Buffer>()
  let offset=0
  while (zip.readUInt32LE(offset)===0x04034b50) {
    assert.equal(zip.readUInt16LE(offset+8),0)
    const length=zip.readUInt16LE(offset+26)
    const name=zip.toString('utf8',offset+30,offset+30+length)
    const start=offset+30+length+zip.readUInt16LE(offset+28)
    const data=zip.subarray(start,start+zip.readUInt32LE(offset+18))
    assert.equal(crc32(data),zip.readUInt32LE(offset+14))
    assert.ok(!files.has(name))
    files.set(name,data)
    offset=start+data.length
  }
  assert.equal(zip.readUInt32LE(offset),0x02014b50)
  const record=JSON.parse(files.get('Akte.json')!.toString())
  const report=JSON.parse(files.get('Pruefbericht.json')!.toString())
  assert.equal(report.partial,record.partial)
  assert.equal(report.patientId,record.patient.id)
  return {files,record,report}
}

test('Psychotherapie · Antrag, Behandlung, Vertretung, Dokumenteinsicht und geprüfte Teilkopie',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'},async t=>{
  const {url,login,pool}=await testServer(t)
  async function connect(subject?:string) {
    const session=await login(subject)
    return async function api<T=unknown>(path:string,body?:object,status=200,method=body?'POST':'GET'):Promise<T> {
      const file=Buffer.isBuffer(body)
      const res=await fetch(url+path,{method,headers:{...session,...(file?
        {'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'Brief.pdf'}:
        {'Content-Type':'application/json'})},body:file?new Uint8Array(body):JSON.stringify(body)})
      assert.equal(res.status,status,method+' '+path+' ('+res.status+')')
      assert.equal(res.headers.get('cache-control'),'no-store')
      if (status===204) return undefined as T
      if (res.headers.get('content-type')?.startsWith('application/json')) return res.json()
      assert.equal(status,200)
      return Buffer.from(await res.arrayBuffer()) as T
    }
  }
  const owner=await connect()
  const base='/modules/psychotherapy'
  await owner(base+'/install',{})
  await owner(base+'/activate',{})
  const board=base+'/quota-board'
  async function account(name:string,permissions:string[],coverageOnly=false) {
    const {id:role}=await owner<{id:string}>('/roles',{name:'Psychotherapie · '+name,permissions},201)
    const keycloakId=randomUUID()
    const {id}=await owner<{id:string}>('/users',{name,roles:[role],coverageOnly,keycloakId,
      email:keycloakId+'@example.invalid'},201)
    return {id,call:await connect(keycloakId),renew:()=>connect(keycloakId)}
  }
  const copyRights=['core.export.run','core.calendar.read','core.documents.read']
  const office=(await account('Antragsstelle',[...copyRights,'psychotherapy.applications.write',
    'psychotherapy.decision.write','psychotherapy.quota.write'])).call
  const treatment=(await account('Behandlung',[...copyRights,'core.documents.write','psychotherapy.session.write',
    'psychotherapy.adjustment.write','psychotherapy.report.write','psychotherapy.close.write'])).call
  const reader=(await account('Dokumenteneinsicht',['core.documents.confidential.read'])).call
  const deputy=await account('Vertretung',['psychotherapy.session.write','core.documents.confidential.read'],true)
  async function patient(firstName:string) {
    const {id}=await owner<{id:string}>('/patients',{firstName,lastName:'Übungsfall',birthDate:'1994-02-04'},201)
    const path='/patients/'+id
    const entries=base+path+'/entries'
    const docs=path+'/documents'
    const archive=path+'/archive'
    return {id,path,entries,docs,archive}
  }
  const main=await patient('Kira')
  const control=await patient('Benno')
  const date='2025-02-03'
  const create=(actor:typeof owner,formId:string,values:object,path=main.entries)=>
    actor<ModuleEntry>(path,{formId,values},201)
  const application=await create(office,'applications',{date,name:'Probe',stage:'In Vorbereitung',followUp:date})
  const ref={application:application.id,date}
  await create(office,'decision',{...ref,stage:'Eingereicht',followUp:'2025-02-12'})
  assert.equal((await office<QuotaBoard>(board)).items[0].followUp,'2025-02-12')
  await create(office,'decision',{...ref,stage:'Bewilligt'})
  const quota=await create(office,'quota',{...ref,name:'Probeserie',units:2,reviewOn:'2025-02-13'})
  const other=await create(office,'applications',{date,name:'Kontrollfall',stage:'Bewilligt'},control.entries)
  await create(office,'quota',{date,application:other.id,name:'Kontrollserie',units:4},control.entries)
  const untouched=await owner<ModuleEntry[]>(control.entries)
  const target={quota:quota.id,date}
  const note={...target,report:'NurImSitzungsverlauf',goal:'Fiktives Sitzungsziel',duration:50,
    setting:'Einzelgespräch',methods:'Erfundener Gesprächsbaustein'}
  await office(main.entries,{formId:'session',values:note},403)
  await treatment(control.entries,{formId:'session',values:note},400)
  await create(treatment,'session',note)
  await create(treatment,'adjustment',{...target,delta:1,reason:'Fiktiver Nachbescheid'})
  await reader(main.entries,undefined,403)
  await office(main.archive+'/review',{},403)
  const area='all'
  const search='/record-search'
  // Even an authorized author cannot use core full-text search to retrieve module notes.
  assert.deepEqual((await treatment<SearchResult>(search,{query:note.report,area})).items,[])

  const marker='GeschuetzteAnlage'
  const pdf=samplePdf(marker)
  const review={revision:1,decision:'release',source:'Fiktive Drittquelle',confirmed:true}
  await treatment(main.docs+'?scope=confidential',pdf,403)
  const supplied=await owner<{id:string}>(main.docs+'?scope=confidential',pdf,201)
  const file=main.docs+'/'+supplied.id
  await owner(main.archive+'/review',{},409)
  assert.deepEqual(await reader(main.docs),[])
  await owner(file+'/review',review)
  const second=await owner<{id:string}>(control.docs+'?scope=confidential',samplePdf(marker+'Kontrolle'),201)
  const otherFile=control.docs+'/'+second.id
  await owner(otherFile+'/review',review)
  assert.deepEqual(await reader<Buffer>(file),pdf)
  assert.equal((await reader<{text:string}>(file+'/preview')).text,marker)
  for(const actor of [office,treatment]) {
    assert.deepEqual(await actor(main.docs),[])
    await actor(file,undefined,404)
    await actor(file+'/preview',undefined,404)
    await actor(main.archive+'/review',{},403)
    assert.equal((await actor<SearchResult>(search,{query:marker,area})).scanned,0)
  }
  assert.equal((await reader<SearchResult>(search,{query:marker,area})).items.length,2)

  const grants='/coverage/'+deputy.id+'/grants'
  await deputy.call(main.entries,undefined,404)
  const grant=await owner<{id:string}>(grants,{patientId:main.id,startsAt:new Date(Date.now()-60000).toISOString(),
    endsAt:new Date(Date.now()+600000).toISOString()},201)
  await deputy.call(main.entries,undefined,401)
  const active=await deputy.renew()
  assert.deepEqual((await active<QuotaBoard>(board)).items.map(item=>item.patient.id),[main.id])
  assert.deepEqual(await active<Buffer>(file),pdf)
  await active(otherFile,undefined,404)
  await active(control.entries,undefined,404)
  await active(main.archive+'/review',{},403)
  const scoped=await active<SearchResult>(search,{query:marker,area})
  assert.deepEqual(scoped.items.map(item=>[item.id,item.patient.id,item.scope]),[[supplied.id,main.id,'confidential']])
  const replacement=await create(active,'session',{...target,units:2,duration:90,setting:'Gruppengespräch',report:'Vertretungsnotiz'})
  assert.equal(replacement.authorId,deputy.id)
  await active(main.entries,{formId:'session',values:note},409)
  await owner(grants+'/'+grant.id,undefined,204,'DELETE')
  await active(file,undefined,401)
  const revoked=await deputy.renew()
  await revoked(file,undefined,404)
  await revoked(main.entries,undefined,404)
  await revoked(main.entries,{formId:'session',values:note},404)
  assert.equal((await revoked<SearchResult>(search,{query:marker,area})).scanned,0)
  assert.equal((await revoked<QuotaBoard>(board)).total,0)

  const archive=main.archive
  const preview=()=>owner<CopyPreview>(archive+'/review',{})
  const approval=(token:string,omit:string[]=[])=>({token,omit,identityChecked:true,thirdPartyChecked:true,storageChecked:true})
  const old=await preview()
  const addendum={moduleId:'psychotherapy',entryId:replacement.id,kind:'addendum',reason:'Fiktiver Nachtrag',
    content:'VertraulicheErgänzung'}
  const changes=main.path+'/amendments'
  await office(changes,addendum,404)
  await revoked(changes,addendum,404)
  const change=await treatment<Amendment>(changes,addendum,201)
  const history=changes+'?moduleId=psychotherapy'
  assert.deepEqual(await office(history),[])
  assert.deepEqual(await treatment(history),[change])
  await owner(archive,approval(old.token),409)
  const report=await create(treatment,'report',{...target,kind:'Abschlussbericht',notes:'Erfundener Abschluss'})
  await create(treatment,'close',{...target,kind:'Abgeschlossen',report:report.id})
  const current=await treatment<ModuleEntry[]>(main.entries)
  assert.deepEqual(quotaSummary(quota,current),{approved:3,used:3,remaining:0,sessions:2,status:'Abgeschlossen',lastDate:date})
  assert.equal(current.find(e=>e.id===replacement.id)?.values.report,'Vertretungsnotiz')
  const administrative=await office<QuotaBoard>(board)
  const summary=administrative.items.find(item=>item.quotaId===quota.id)!
  assert.equal(summary.approved,3)
  assert.equal(summary.followUp,undefined)
  assert.equal(administrative.clinical,false)
  for (const key of ['remaining','used','sessions','status','reportDue']) assert.ok(!(key in summary))
  assert.doesNotMatch(JSON.stringify(await office(main.entries)),/NurImSitzungsverlauf|Vertretungsnotiz|Erfundener Abschluss/)

  await owner(main.path+'/entries',{title:'Allgemein',content:'FreigegebeneKernnotiz'},201)
  const checked=await preview()
  const moduleKey='module/psychotherapy',fileKey='document/'+supplied.id
  assert.ok(checked.items.some(i=>i.key===moduleKey && i.detail.includes(addendum.content)))
  assert.ok(checked.items.some(i=>i.key===fileKey && i.label.includes('Vertraulich')))
  await office(archive,approval(checked.token,[moduleKey,fileKey]),403)
  await treatment(archive,approval(checked.token,[fileKey]),403)
  await owner(archive,approval(checked.token,['document/'+second.id]),400)
  const full=unpack(await owner<Buffer>(archive,approval(checked.token)))
  assert.equal(full.record.partial,false)
  assert.deepEqual(full.record.moduleEntries.map((e:ModuleEntry)=>e.id).sort(),current.map(e=>e.id).sort())
  assert.deepEqual(full.record.amendments,[change])
  assert.deepEqual(full.files.get('Anlagen/'+supplied.id+'.pdf'),pdf)
  assert.ok(!full.files.has('Anlagen/'+second.id+'.pdf'))
  assert.match(full.files.get('Akte.txt')!.toString(),/Erfundener Gesprächsbaustein/)
  const noFile=unpack(await owner<Buffer>(archive,approval(checked.token,[fileKey])))
  assert.deepEqual(noFile.record.amendments,[change])
  assert.deepEqual(noFile.record.documents,[])
  assert.ok(!noFile.files.has('Anlagen/'+supplied.id+'.pdf'))
  const noModule=unpack(await owner<Buffer>(archive,approval(checked.token,[moduleKey])))
  assert.deepEqual(noModule.record.moduleEntries,[])
  assert.deepEqual(noModule.record.amendments,[])
  assert.deepEqual(noModule.files.get('Anlagen/'+supplied.id+'.pdf'),pdf)
  const partial=await owner<Buffer>(archive,approval(checked.token,[moduleKey,fileKey]))
  const restricted=unpack(partial)
  assert.equal(restricted.record.partial,true)
  assert.equal(restricted.report.omitted,2)
  for (const key of ['manifests','moduleEntries','amendments','documents']) assert.deepEqual(restricted.record[key],[])
  assert.ok(partial.includes('FreigegebeneKernnotiz'))
  for (const secret of [supplied.id,quota.id,replacement.id,note.report,addendum.content,marker,review.source]) {
    assert.ok(!partial.includes(secret))
  }
  assert.deepEqual(await owner(control.entries),untouched)
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})
