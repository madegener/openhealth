import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {moduleManifest,type ModuleEntry} from '../../shared/modules.js'
import type {ImportReport} from '../../shared/import.js'
import type {AccessOverview} from '../../shared/access.js'
import {testServer,requestCopy} from '../testing.js'
import {readCatalog} from './catalog.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const catalog=readCatalog()
const cases=[
  ['occupational-therapy','goal','kind','Zieländerung'],
  ['speech-therapy','review','decision','Abgelehnt'],
  ['family-care','lab','flag','Auffällig'],
  ['ophthalmology','sample','quality','Verworfen'],
  ['naturopathy','visit','status','Ausgefallen'],
] as const

test('Explizite Formularrechte · eigenständiges Profil für deklarative Formulare',()=>{
  const module=catalog.get('occupational-therapy')!
  assert.equal(module.explicitAccess,true)
  for(const other of ['physiotherapy','psychotherapy','billing']) {
    assert.equal(moduleManifest.safeParse({...catalog.get(other),explicitAccess:true}).success,false)
  }
  for(const change of [{explicitAccess:false},{explicitAccess:'true'},{kind:'wasm'},{permissions:['entries:write']}]) {
    assert.equal(moduleManifest.safeParse({...module,...change}).success,false)
  }
})

async function setup(t:TestContext) {
  const {url,login}=await testServer(t)
  const admin=await login()
  async function send(path:string,body?:object,status=200,session=admin,method=body?'POST':'GET') {
    const res=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(res.status!==status) assert.fail(method+' '+path+' '+res.status+' '+await res.text())
    return res.json()
  }
  async function account(roles:string[]) {
    const keycloakId=randomUUID()
    const {id}=await send('/users',{name:'Probe',email:keycloakId+'@example.invalid',keycloakId,roles},201)
    return {id,session:await login(keycloakId)}
  }
  return {url,send,account,admin}
}

type Source={kind:'module',key:string,patient:string,form:string,values:ModuleEntry['values']}
type Person={kind:'patient',key:string}

for(const [id,specialForm,field,value] of cases) {
  test(id+' · drei Fälle mit Ausnahme, Zugriffsgrenzen, Abgleich, Berichtigung und Stilllegung',pg,async t=>{
    const {send,account,url,admin}=await setup(t)
    const manifest=catalog.get(id)!
    assert.equal(manifest.explicitAccess,true)
    const base='/modules/'+id
    await send(base+'/install',{})
    await send(base+'/activate',{})
    const {roles}:AccessOverview=await send('/roles')
    for(const role of roles) {
      const grants=role.permissions.filter(p=>p.startsWith(id+'.'))
      assert.equal(grants.length,role.id==='admin'?manifest.forms.length*2:0)
    }
    const first=manifest.forms[0].id
    const subset=await send('/roles',{name:'Teileinsicht',permissions:[id+'.'+first+'.read','core.export.run']},201)
    const reader=(await account(['practitioner',subset.id])).session
    const staff=(await account(['practitioner'])).session
    const role=await send('/roles',{name:'Fachteam',permissions:manifest.forms.map(f=>id+'.'+f.id+'.write')},201)
    const writer=(await account([role.id])).session

    const data:{records:(Person|Source)[]}=JSON.parse(readFileSync('docs/examples/'+id+'.json','utf8'))
    const records=data.records.filter((row):row is Source=>row.kind==='module')
    assert.deepEqual(new Set(records.map(r=>r.form)),new Set(manifest.forms.map(f=>f.id)))
    const preview:ImportReport=await send('/imports/preview',{data})
    assert.deepEqual(preview.items.filter(i=>i.status!=='ready'),[])
    const report:ImportReport=await send('/imports/commit',{data,token:preview.token,confirmed:true})
    assert.deepEqual(report.items.filter(i=>i.status!=='imported'),[])
    const identifiers=new Map(report.items.map(r=>[r.key,r.targetId!]))
    const repeat:ImportReport=await send('/imports/preview',{data})
    assert.deepEqual(repeat.items.filter(i=>i.status!=='existing'),[])
    const people=report.items.filter(i=>i.kind==='patient')
    assert.equal(people.length,3)
    const snapshots=new Map<string,ModuleEntry[]>()
    for(const person of people) {
      const path='/patients/'+person.targetId
      const entries=base+path+'/entries'
      const rows:ModuleEntry[]=await send(entries,undefined,200,writer)
      const imported=records.filter(r=>r.patient===person.key)
      assert.equal(rows.length,imported.length)
      for(const row of imported) {
        const saved=rows.find(e=>e.id===identifiers.get(row.key))!
        const expected={...row.values}
        for(const f of manifest.forms.find(f=>f.id===row.form)!.fields) {
          if(f.type==='reference' && row.values[f.id]!==undefined) expected[f.id]=identifiers.get(String(row.values[f.id]))!
        }
        assert.equal(saved.formId,row.form)
        assert.deepEqual(saved.values,expected)
      }
      if(person.key==='F3') assert.ok(rows.some(e=>e.formId===specialForm && e.values[field]===value))
      snapshots.set(path,rows)
      await send(entries,undefined,403,staff)
      const firstRows=rows.filter(e=>e.formId===first)
      assert.deepEqual(await send(entries,undefined,200,reader),firstRows)
      await send(entries,{formId:first,values:firstRows[0].values},403,reader)
      const note={kind:'correction',moduleId:id,entryId:rows[0].id,reason:'Quellenabgleich',content:'Testkorrektur '+person.key}
      await send(path+'/amendments',note,201,writer)
      assert.deepEqual(await send(entries),rows)
      await send(path+'/archive/review',{},403,reader)
      const copy=await requestCopy(url+path+'/archive',admin)
      assert.equal(copy.status,200)
      const bytes=Buffer.from(await copy.arrayBuffer())
      assert.ok(bytes.includes(note.content))
      assert.ok(rows.every(row=>bytes.includes(row.id)))
    }
    const [one,two]=[...snapshots.keys()]
    const linked=snapshots.get(one)!.find(e=>e.formId===manifest.forms[1].id)!
    await send(base+two+'/entries',{formId:linked.formId,values:linked.values},400,writer)
    await send(base+'/deactivate',{})
    for(const [path,rows] of snapshots) {
      await send(base+path+'/entries',undefined,409,writer)
      const archive=base+path+'/archive?purpose=review'
      await send(archive,undefined,403,writer)
      const result=await send(archive)
      assert.deepEqual(result.entries,rows)
      assert.equal(result.amendments.length,1)
      assert.equal(result.amendments[0].entryId,rows[0].id)
    }
    await send(base+'/activate',{})
    for(const [path,rows] of snapshots) assert.deepEqual(await send(base+path+'/entries'),rows)
    await send('/roles/'+role.id,{permissions:['core.records.read']},200,admin,'PATCH')
    await send(base+one+'/entries',undefined,401,writer)
  })
}

test('Explizite Formularrechte · Offline-Import, Protokoll und Aufgaben prüfen den Zugriff',pg,async t=>{
  const {send,account,admin}=await setup(t)
  const id='fachprobe'
  const source=catalog.get('speech-therapy')!
  await send('/modules/import',{...source,id},201)
  await send('/modules/'+id+'/activate',{})
  const {id:role}=await send('/roles',{name:'Protokoll',permissions:['core.audit.read']},201)
  const staff=await account(['practitioner',role])
  const {id:patient}=await send('/patients',{firstName:'Anton',lastName:'Übung',birthDate:'1999-02-01'},201)
  const {user}=await send('/me')
  await send('/workflows/new',{name:'Abgleich',event:'module.entry.created',title:'Vorgang prüfen',active:true,
    delay:1,notify:true,onlyActor:user.id,assignee:staff.id},201,admin,'PUT')
  const entries='/modules/'+id+'/patients/'+patient+'/entries'
  const {values}=JSON.parse(readFileSync('docs/examples/speech-therapy.json','utf8')).records[1]
  await send(entries,{formId:'goal',values},201)
  await send(entries,undefined,403,staff.session)
  assert.deepEqual((await send('/desk',undefined,200,staff.session)).tasks,[])
  assert.deepEqual(await send('/tasks',undefined,200,staff.session),[])
  assert.equal((await send('/workflows/issues'))[0].issue,'permission')
  const action='module.entry.created'
  const {items}=await send('/audit/search',{action},200,staff.session)
  assert.equal(items.length,1)
  assert.equal(items[0].patientId,null)
  assert.equal(items[0].entityId,null)
  assert.equal((await send('/audit/search',{action,patientId:patient},200,staff.session)).items.length,0)
})
