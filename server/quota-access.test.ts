import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test, type TestContext } from 'node:test'
import type { AccessOverview, AccessRole } from '../shared/access.js'
import type { ModuleEntry } from '../shared/modules.js'
import type { Patient, User } from '../shared/types.js'
import { migrate } from './migrate.js'
import { readCatalog } from './modules/catalog.js'
import { testProvider } from './test-provider.js'
import { testServer } from './testing.js'

const pg = { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt' }
const date = '2023-02-01'
const base = '/modules/psychotherapy'
const application = {formId:'applications',values:{name:'Beispiel',date,stage:'Bewilligt'}}

async function setup(t:TestContext, legacy?:'1.0.0'|'1.1.0') {
  const {url,login,pool} = await testServer(t)
  async function client(sub?:string) {
    const session = await login(sub)
    return async function call<T=unknown>(path:string, status=200, body?:object, method=body ? 'POST' : 'GET'):Promise<T> {
      const response = await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json'},
        body:JSON.stringify(body)})
      assert.equal(response.status,status,method+' '+path+' ('+response.status+')')
      return status === 204 ? undefined as T : response.json()
    }
  }
  const owner = await client()
  if (legacy) {
    const manifest = JSON.parse(readFileSync('modules/psychotherapy/'+legacy+'.json','utf8'))
    await pool.query('INSERT INTO module_installations(id,manifest,active) VALUES ($1,$2,true)', [manifest.id,manifest])
    await migrate(pool,testProvider,false)
  } else {
    await owner(base+'/install',200,{})
    await owner(base+'/activate',200,{})
  }
  const patient = await owner<Patient>('/patients',201,{firstName:'Clara',lastName:'Muster',birthDate:'1996-05-04'})
  const record = '/patients/'+patient.id
  const entries = base+record+'/entries'
  const notes = record+'/amendments'
  const amendments = notes+'?moduleId=psychotherapy'
  const role = (name:string,...permissions:string[]) => owner<AccessRole>('/roles',201,{name,permissions})
  async function member(roles:string[],coverageOnly=false) {
    const keycloakId = randomUUID()
    const user = await owner<User>('/users',201,{name:'Probe',email:keycloakId+'@example.invalid',keycloakId,roles,coverageOnly})
    return {user,call:await client(keycloakId),again:()=>client(keycloakId)}
  }
  return {owner,pool,role,member,patient,record,entries,notes,amendments}
}

test('Kontingentmodule bleiben ohne ausdrückliche Zuteilung der Leitung vorbehalten, auch beim Offline-Import',pg,async t=>{
  const {owner,member,entries,role} = await setup(t)
  await owner('/modules/import',201,{...readCatalog().get('psychotherapy'),id:'eigene-serien'})
  const {roles,permissions} = await owner<AccessOverview>('/roles')
  for (const id of ['psychotherapy','eigene-serien']) {
    const rights = permissions.filter(p=>p.id.startsWith(id+'.'))
    assert.equal(rights.length,14)
    for (const item of roles) {
      assert.ok(rights.every(p=>item.permissions.includes(p.id)===(item.id==='admin')))
    }
    const change = await role('Ändern '+id,id+'.adjustment.write')
    assert.ok(change.permissions.includes(id+'.session.read') && change.permissions.includes(id+'.report.read'))
    assert.ok(!change.permissions.includes(id+'.session.write'))
  }
  const therapist = await member(['practitioner'])
  assert.ok(therapist.user.permissions?.includes('physiotherapy.session.write'))
  await therapist.call(entries,403)
  await therapist.call(entries,403,application)
  await (await member(['reception'])).call(entries,403)
})

test('Antragsbearbeitung sieht weder Sitzung, Bericht noch Nachtrag, auch mit Exportrecht oder nach Rollenentzug',pg,async t=>{
  const {owner,role,member,entries,notes,amendments,record} = await setup(t)
  const admin = await role('Verwaltung','psychotherapy.applications.write','psychotherapy.quota.write',
    'core.documents.read','core.calendar.read','core.export.run')
  const treatment = await role('Sitzungsdokumentation','psychotherapy.session.write')
  const office = await member([admin.id])
  const therapist = await member([treatment.id])
  const request = await office.call<ModuleEntry>(entries,201,application)
  const {id:quota} = await office.call<ModuleEntry>(entries,201,{formId:'quota',
    values:{application:request.id,date,name:'Einzel',units:3}})
  const session = {formId:'session',values:{quota,date,report:'Nur für die Behandlung',
    duration:45,setting:'Einzelgespräch',goal:'Vertrauliches Sitzungsziel',methods:'Vertrauliche Intervention'}}
  const report = {formId:'report',values:{quota,date,kind:'Zwischenbericht',notes:'Vertraulicher Bericht'}}
  const {id:entryId} = await therapist.call<ModuleEntry>(entries,201,session)
  await therapist.call(entries,403,report)
  await owner(entries,201,report)
  const addendum = {entryId,moduleId:'psychotherapy',kind:'addendum',reason:'Nachtrag',content:'Vertrauliche Ergänzung'}
  await therapist.call(notes,201,addendum)
  await office.call(entries,403,session)
  await office.call(entries,403,{formId:'adjustment',values:{quota,date,delta:-2,reason:'Probe'}})
  await office.call(notes,404,addendum)
  assert.match(JSON.stringify(await therapist.call(amendments)),/Vertrauliche Ergänzung/)
  assert.deepEqual(await office.call(amendments),[])
  const forms = await office.call<ModuleEntry[]>(entries)
  assert.deepEqual(forms.map(e=>e.formId).sort(),['applications','quota'])
  assert.doesNotMatch(JSON.stringify(forms),/Vertraulich|Nur für die Behandlung|Einzelgespräch|duration|methods|goal/)
  await office.call(record+'/archive/review',403,{})
  assert.match(JSON.stringify(await owner(record+'/archive/review',200,{})),/Vertrauliche Ergänzung/)
  await owner('/roles/'+treatment.id,200,{permissions:['psychotherapy.quota.read']},'PATCH')
  await therapist.call(entries,401)
  const again = await therapist.again()
  assert.deepEqual((await again<ModuleEntry[]>(entries)).map(e=>e.formId),['quota'])
  assert.deepEqual(await again(amendments),[])
  await owner(base+'/deactivate',200,{})
  await office.call(base+record+'/archive?purpose=review',403)
})

test('Vertretung braucht gleichzeitig eine aktive Zuordnung und das konkrete Formularleserecht',pg,async t=>{
  const {owner,role,member,entries,patient,amendments} = await setup(t)
  await owner(entries,201,application)
  const intake = await role('Antragsprüfung','psychotherapy.applications.read')
  const limited = await member([intake.id],true)
  const other = await owner<Patient>('/patients',201,{firstName:'Clara',lastName:'Muster',birthDate:'2000-06-14'})
  const path = '/coverage/'+limited.user.id+'/grants'
  await limited.call(entries,404)
  const grant = await owner<{id:string}>(path,201,{patientId:patient.id,
    startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString()})
  const active = await limited.again()
  assert.deepEqual((await active<ModuleEntry[]>(entries)).map(e=>e.formId),['applications'])
  await active(entries.replace(patient.id,other.id),404)
  await active(amendments.replace(patient.id,other.id),404)
  await owner(path+'/'+grant.id,204,undefined,'DELETE')
  await active(entries,401)
  await (await limited.again())(entries,404)
})

test('Neustart entfernt alte Standardrechte, das bestätigte Update entzieht nur unvollständige Schreibrechte',pg,async t=>{
  const {owner,pool,role,member,entries} = await setup(t,'1.0.0')
  const previous = await role('Altbestand','psychotherapy.session.write')
  const readOnly = await role('Einzelnes Formular','psychotherapy.applications.read')
  const writer = await member([previous.id])
  const reader = await member([readOnly.id])
  // Simulate the former treatment role on a running 1.0.0 installation.
  await pool.query("UPDATE access_roles SET permissions = array_append(permissions,'psychotherapy.session.read') WHERE id='practitioner'")
  const automatic = await member(['practitioner'])
  const explicit = await member(['practitioner',previous.id])
  await automatic.call(entries)
  await migrate(pool,testProvider,false)
  await automatic.call(entries,401)
  await (await automatic.again())(entries,403)
  await explicit.call(entries)
  await writer.call(entries)
  await owner(base+'/upgrade',204,{from:'1.0.0',version:'1.2.0',confirmed:true})
  await writer.call(entries,401)
  await explicit.call(entries,401)
  await reader.call(entries)
  const {roles} = await owner<AccessOverview>('/roles')
  assert.deepEqual(roles.find(r=>r.id===previous.id)?.permissions,previous.permissions.filter(p=>p!=='psychotherapy.session.write'))
  assert.deepEqual(roles.find(r=>r.id===readOnly.id)?.permissions,readOnly.permissions)
  const audit = await pool.query("SELECT entity_id FROM audit_log WHERE action='role.updated'")
  assert.deepEqual(audit.rows,[{entity_id:previous.id}])
  const renamed = await owner<AccessRole>('/roles/'+previous.id,200,{name:'Altbestand lesen'},'PATCH')
  assert.ok(!renamed.permissions.includes('psychotherapy.report.read'))
  await (await writer.again())(entries,403,{formId:'session',values:{}})
})

test('Kontingent · optionale Felder erweitern beim Update von 1.1 weder Rollen noch freigegebene Formulare',pg,async t=>{
  const {owner,role,member,entries} = await setup(t,'1.1.0')
  const admin=await role('Antragsstelle','psychotherapy.applications.read')
  const treatment=await role('Dokumentation','psychotherapy.session.write')
  const office=await member([admin.id])
  const therapist=await member([treatment.id])
  const {id:approved}=await owner<ModuleEntry>(entries,201,application)
  const {id:quota}=await owner<ModuleEntry>(entries,201,{formId:'quota',values:{application:approved,date,name:'Probe',units:3}})
  const before=await owner<AccessOverview>('/roles')
  await owner(base+'/upgrade',204,{from:'1.1.0',version:'1.2.0',confirmed:true})
  const after=await owner<AccessOverview>('/roles')
  assert.deepEqual(after.permissions,before.permissions)
  assert.deepEqual(after.roles,before.roles)
  const values={quota,date,report:'Fiktive Notiz',goal:'Geheim',setting:'Gruppengespräch',duration:30}
  await therapist.call(entries,201,{formId:'session',values})
  const visible=await office.call<ModuleEntry[]>(entries)
  assert.deepEqual(visible.map(e=>e.id),[approved])
  await office.call(entries,403,{formId:'session',values})
})
