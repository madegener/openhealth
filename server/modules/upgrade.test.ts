import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test, type TestContext } from 'node:test'
import { stringify } from 'yaml'
import { moduleManifest, type ModuleInfo } from '../../shared/modules.js'
import { syncAccess } from '../access.js'
import { transaction } from '../helpers.js'
import { testServer } from '../testing.js'
import { readYaml } from './catalog.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const shipped=moduleManifest.parse(JSON.parse(readFileSync('modules/physiotherapy/1.0.0.json','utf8')))
const example=moduleManifest.parse(JSON.parse(readFileSync('docs/examples/ergotherapie.json','utf8')))
const base='/modules/physiotherapy'
const upgrade={from:shipped.version,version:'1.1.0',confirmed:true}

async function setup(t:TestContext,old?:typeof shipped) {
  const {url,login,pool}=await testServer(t)
  if (old) await transaction(pool,async db=>{
    await db.query('INSERT INTO module_installations(id,manifest,active) VALUES ($1,$2,true)',[old.id,old])
    await syncAccess(db,false)
  })
  async function client(sub?:string) {
    const headers=await login(sub)
    return async (path:string,body?:object,status=body ? 201 : 200)=>{
      const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify(body)})
      const data=response.status===204 ? undefined : await response.json()
      assert.equal(response.status,status,path+' '+JSON.stringify(data))
      return data
    }
  }
  const api=await client()
  async function staff(role:string) {
    const keycloakId=randomUUID()
    await api('/users',{name:role,email:keycloakId+'@example.invalid',keycloakId,roles:[role]})
    return client(keycloakId)
  }
  const catalog=async()=>((await api('/modules')) as ModuleInfo[]).find(m=>m.id===shipped.id)!
  const patient=await api('/patients',{firstName:'Elli',lastName:'Muster',birthDate:'1979-01-15'})
  return {api,pool,staff,catalog,patient}
}

test('Update der Originalversion bewahrt Altdaten, schützt Titel und benötigt eine Entscheidung der Leitung',pg, async t=>{
  const {api,pool,staff,catalog,patient}=await setup(t,shipped)
  const path=base+'/patients/'+patient.id
  const order=await api(path+'/entries',{formId:'series',values:{title:'Vertraulicher Titel',prescribed:'2020-03-01',
    treatment:'Krankengymnastik',units:3,goal:'Vertrauliches Ziel'}})
  const date='2020-03-04'
  const original=await api(path+'/entries',{formId:'session',values:{series:order.id,date,notes:'Vertrauliche Notizen'}})
  const rows=async()=>(await pool.query('SELECT * FROM module_entries ORDER BY id')).rows
  const before=await rows()
  assert.equal((await catalog()).upgrade?.version,upgrade.version)
  await api(base+'/upgrade',{...upgrade,confirmed:false},400)
  await api(base+'/upgrade',{...upgrade,version:'3.0.0'},409)
  await (await staff('technical'))(base+'/upgrade',upgrade,403)
  assert.equal((await catalog()).version,shipped.version)
  await api(base+'/upgrade',upgrade,204)
  await api(base+'/upgrade',upgrade,409)
  const info=await catalog()
  assert.ok(info.active && info.installed && !info.upgrade)
  assert.equal(info.version,upgrade.version)
  assert.deepEqual(await rows(),before)
  assert.equal((await api(path+'/entries'))[0].values.notes,'Vertrauliche Notizen')
  const desk=await staff('reception')
  const view=await desk(path+'/series')
  assert.equal(view.clinical,false)
  assert.doesNotMatch(JSON.stringify(view),/Vertraulich|goal|notes/)
  assert.equal(view.entries[0].values.units,3)
  assert.equal((await api(base+'/worklist'))[0].confirmed,0)
  const apt=await desk('/appointments',{patientId:patient.id,userId:(await api('/me')).user.id,
    type:'Behandlung',seriesId:order.id,date,start:'10:00',end:'10:30'})
  await api(path+'/entries',{formId:'proof',values:{series:order.id,session:original.id,
    appointment:apt.id,appointmentRevision:apt.revision,notes:'Geprüft'}})
  assert.equal((await api(base+'/worklist'))[0].confirmed,1)
})

test('Unbekannte Vorgängerversionen werden auch bei gleicher Versionsnummer nicht überschrieben',pg,async t=>{
  const {catalog,api}=await setup(t,{...shipped,description:'Eigene Variante'})
  assert.equal((await catalog()).upgrade,undefined)
  await api(base+'/upgrade',upgrade,409)
})

test('Installierte Abhängigkeiten blockieren den Versionswechsel',pg,async t=>{
  const {catalog,api}=await setup(t,shipped)
  await api('/modules/import',{...example,dependencies:[{id:shipped.id,version:shipped.version}]})
  await api(base+'/upgrade',upgrade,409)
  assert.equal((await catalog()).version,shipped.version)
})

test('YAML-Vorschau und Serienvertrag für ein zweites Modul ohne Änderungen am Core',pg,async t=>{
  const {api,patient}=await setup(t)
  const body={format:'yaml',source:stringify(example)}
  const manifest=await api('/modules/preview',body,200)
  assert.deepEqual(manifest,example)
  const imported=await api('/modules/import',manifest)
  assert.equal(imported.active,false)
  const root='/modules/'+example.id
  await api(root+'/activate',{},200)
  const path=root+'/patients/'+patient.id
  const order=await api(path+'/series',{title:'Übungsserie',treatment:'Alltagstraining',units:2,prescribed:'2020-03-01'})
  const date='2020-03-03'
  const apt=await api('/appointments',{patientId:patient.id,userId:(await api('/me')).user.id,
    type:'Behandlung',seriesId:order.id,date,start:'10:00',end:'10:30'})
  await api(path+'/entries',{formId:'session',values:{series:order.id,appointment:apt.id,appointmentRevision:apt.revision,
    date,evidence:'Bestätigt',notes:'Beispiel'}})
  assert.equal((await api(root+'/worklist'))[0].confirmed,1)
  await api('/modules/preview',{...body,source:'key: value\nkey: value'},400)
})

test('Kein YAML mit Aliasen, unbekannten Tags, mehreren Dokumenten oder über 128 KiB',()=>{
  for (const text of ['a: &x [1,2]\nb: *x','a: !unbekannt Test','a: 1\n---\na: 2','ä'.repeat(65537)]) {
    assert.throws(()=>readYaml(text))
  }
})

test('Der Serienvertrag duldet keine geänderten Grenzen oder umbenannten Nachweisoptionen',()=>{
  const replace=(find:string,value:string)=>JSON.parse(JSON.stringify(example).replace(find,value))
  assert.equal(moduleManifest.safeParse(replace('"max":999','"max":1000')).success,false)
  assert.equal(moduleManifest.safeParse(replace('"Bestätigt","Offen"','"Bestätigt/Offen"')).success,false)
})
