import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { moduleManifest, type ModuleInfo } from '../../shared/modules.js'
import { transaction } from '../helpers.js'
import { testServer } from '../testing.js'
import { listModules, readCatalog, transition } from './catalog.js'

const pgTest = { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt' }

test('module lifecycle, scoped access, reference integrity, audit and data retention', pgTest, async t => {
  const { url, pool, login } = await testServer(t)
  const admin = await login()
  async function call(path: string, expected: number, headers: Record<string, string> = admin, body?: object) {
    const response = await fetch(url + path, {
      method: body ? 'POST' : 'GET',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const result = await response.json()
    assert.equal(response.status, expected, JSON.stringify({ path, result }))
    return result
  }
  async function account(role: string) {
    const email = role + '@example.invalid'
    const keycloakId = randomUUID()
    await call('/users', 201, admin, { name: role, email, keycloakId, role })
    return login(keycloakId)
  }
  const clinician = await account('practitioner')
  const desk = await account('reception')
  const patient = { firstName: 'Alex', lastName: 'Muster', birthDate: '2000-05-01' }
  const first = await call('/patients', 201, desk, patient)
  const second = await call('/patients', 201, desk, { ...patient, firstName: 'Noa' })
  const physio = '/modules/physiotherapy'
  const entries = physio + '/patients/' + first.id + '/entries'
  const other = physio + '/patients/' + second.id + '/entries'
  const series = {
    formId: 'series',
    values: { title: 'Serie 1', prescribed: '2026-05-01', treatment: 'Krankengymnastik', units: 6 },
  }
  await call('/modules', 401, {})
  const catalog: ModuleInfo[] = await call('/modules', 200, desk)
  assert.equal(catalog.find(m => m.id === 'physiotherapy')?.installed, false)
  await call(physio + '/activate', 409, admin, {})
  await call(physio + '/install', 403, clinician, {})
  assert.equal((await call(physio + '/install', 200, admin, {})).active, false)
  await call(entries, 409, admin, series)
  assert.equal((await call(physio + '/activate', 200, admin, {})).active, true)
  await call(entries, 403, desk)
  await call(entries, 403, desk, series)
  await call(entries, 400, clinician, { ...series, values: { ...series.values, units: -1 } })
  const upper = entries.replace(first.id, first.id.toUpperCase())
  const created = await call(upper, 201, clinician, series)
  assert.equal(created.patientId, first.id)
  assert.equal(created.authorName, 'practitioner')
  const session = { formId: 'session', values: { date: '2026-05-03', series: created.id.toUpperCase(), notes: 'Demo' } }
  await call(other, 400, clinician, session)
  const documented = await call(entries, 201, clinician, session)
  assert.equal(documented.values.series, created.id)
  await call(entries, 400, clinician, { ...session, values: { ...session.values, series: documented.id } })
  await call(physio + '/deactivate', 200, admin, {})
  await call(entries, 409, clinician)
  await call(entries, 409, clinician, series)
  await call(physio + '/activate', 200, admin, {})
  assert.deepEqual(await call(entries, 200, clinician), [documented, created])
  assert.deepEqual(await call(upper, 200, clinician), [documented, created])
  assert.deepEqual(await call(other, 200, clinician), [])
  const { rows } = await pool.query("SELECT action FROM audit_log WHERE action LIKE 'module.%' ORDER BY id")
  assert.deepEqual(rows.map(row => row.action), [
    'module.installed', 'module.activated', 'module.entry.created', 'module.entry.created',
    'module.deactivated', 'module.activated', 'module.entries.viewed', 'module.entries.viewed', 'module.entries.viewed',
  ])
})

test('demo startup, dependency checks and installed permission snapshots', pgTest, async t => {
  const { pool, url, login } = await testServer(t, true)
  const headers = await login()
  const catalog = readCatalog()
  const demo = catalog.get('physiotherapy')!
  const item = moduleManifest.parse({
    ...demo, id: 'readonly', permissions: ['entries:read'],
    dependencies: [{ id: demo.id, version: demo.version }],
  })
  catalog.set(item.id, item)
  const { rows: [admin] } = await pool.query("SELECT id FROM users WHERE role = 'admin'")
  const change = (id: string, action: 'install' | 'activate' | 'deactivate') =>
    transaction(pool, db => transition(db, catalog, id, action, admin.id))
  assert.equal((await listModules(pool, catalog)).find(m => m.id === demo.id)?.active, true)
  await change(item.id, 'install')
  await change(demo.id, 'deactivate')
  await assert.rejects(change(item.id, 'activate'), { status: 409 })
  await change(demo.id, 'activate')
  item.permissions.push('entries:write')
  assert.deepEqual((await change(item.id, 'activate')).permissions, ['entries:read'])
  await assert.rejects(change(demo.id, 'deactivate'), { status: 409 })
  const { rows: [patient] } = await pool.query('SELECT id FROM patients LIMIT 1')
  const denied = await fetch(url + '/modules/readonly/patients/' + patient.id + '/entries', {
    headers: { ...headers, 'content-type': 'application/json' }, method: 'POST', body: '{}',
  })
  assert.equal(denied.status, 403)
})

test('Import prüft Rechte, reservierte Präfixe und ausführbaren Code. Neue Formulare registrieren eigene Rechte.', pgTest, async t => {
  const { url,login }=await testServer(t,true)
  const headers={...await login(),'content-type':'application/json'}
  const send=async(path:string,body:unknown,status:number)=>{
    const result=await fetch(url+path,{method:'POST',headers,body:JSON.stringify(body)})
    assert.equal(result.status,status,await result.text())
  }
  const manifest={...readCatalog().get('gespraech')!,id:'mein-modul'}
  await send('/modules/import',{...manifest,id:'core'},400)
  await send('/modules/import',{...manifest,kind:'container'},409)
  await send('/modules/import',{...manifest,script:'forbidden'},400)
  await send('/modules/preview',manifest,200)
  await send('/modules/PREVIEW/',manifest,200)
  await send('/modules/import',manifest,201)
  await send('/modules/import',manifest,409)
  await send('/modules/mein-modul/activate',{},200)
  const {user}=await (await fetch(url+'/me',{headers})).json()
  assert.ok(user.permissions.includes('mein-modul.'+manifest.forms[0].id+'.write'))
  const catalog=await (await fetch(url+'/modules',{headers})).json() as ModuleInfo[]
  assert.ok(catalog.some(m=>m.id==='mein-modul' && m.active))
})

test('Lokaler Katalog unterscheidet Offline-Import, Programmpaket und abweichenden Bestand anhand des Inhalts',pgTest,async t=>{
  const {url,pool,login}=await testServer(t)
  const headers={...await login(),'Content-Type':'application/json'}
  async function send(path:string,body:object,status=200) {
    const response=await fetch(url+'/modules/'+path,{method:'POST',headers,body:JSON.stringify(body)})
    assert.equal(response.status,status,path)
    return response.json()
  }
  const get=async(id:string)=>{
    const catalog=await (await fetch(url+'/modules',{headers})).json() as ModuleInfo[]
    return catalog.find(m=>m.id===id)
  }
  const source=readCatalog().get('gespraech')!
  const old=await get(source.id)
  assert.equal(old?.inspection?.origin,'bundled')
  assert.equal(old.inspection.publication?.license,'AGPL-3.0-only')
  const preview='preview?inspection=true'
  const own={...source,id:'my-notes'}
  const candidate=await send(preview,own)
  assert.equal(candidate.inspection.origin,'offline')
  assert.match(candidate.inspection.sha256,/^[a-f0-9]{64}$/)
  assert.notEqual(candidate.inspection.sha256,old.inspection.sha256)
  assert.equal(candidate.inspection.blocked,undefined)
  assert.equal(await get(own.id),undefined)
  const dependent={...own,dependencies:[{id:source.id,version:source.version}]}
  assert.match((await send(preview,dependent)).inspection.blocked,/Abhängigkeit/)
  await send('import',dependent,409)
  await send('import',{...own,inspection:{origin:'bundled'}},400)
  await send('import',candidate.manifest,201)
  const added=await get(own.id)
  assert.deepEqual(added?.inspection,candidate.inspection)
  assert.equal(added?.active,false)
  assert.match((await send(preview,own)).inspection.blocked,/existiert/)
  await send('import',own,409)
  const {publication,...legacy}=source
  await pool.query('INSERT INTO module_installations (id,manifest) VALUES ($1,$2)',[source.id,legacy])
  const pinned=await get(source.id)
  assert.equal(pinned?.publication,undefined)
  assert.deepEqual(pinned?.inspection?.publication,publication)
  assert.equal(pinned?.inspection?.origin,'bundled')
  await pool.query('UPDATE module_installations SET manifest=$2 WHERE id=$1',[source.id,{...legacy,name:'Abweichende Kopie'}])
  const changed=await get(source.id)
  assert.equal(changed?.inspection?.origin,'pinned')
  assert.equal(changed?.inspection?.publication,undefined)
})

test('Modularchiv bleibt aktengebunden, lesend und mit Anlass protokolliert, auch für Offline-Module',pgTest,async t=>{
  const {url,pool,login}=await testServer(t)
  const owner=await login()
  async function call(path:string,expected=200,body?:object,user=owner) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...user,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,expected,path+' '+JSON.stringify(data))
    assert.equal(response.headers.get('cache-control'),'no-store')
    return data
  }
  async function staff(role:string) {
    const keycloakId=randomUUID()
    await call('/users',201,{name:role,email:role+'@example.invalid',keycloakId,role})
    return login(keycloakId)
  }
  const make=(firstName:string)=>call('/patients',201,{firstName,lastName:'Muster',birthDate:'2000-01-01'})
  const first=await make('Ada')
  const second=await make('Ben')
  const mod={...readCatalog().get('gespraech')!,id:'mein-archiv'}
  const root='/modules/'+mod.id
  const path=root+'/patients/'+first.id
  const archive=path+'/archive?purpose=review'
  const changes='/patients/'+first.id+'/amendments'
  const input={formId:'protokoll',values:{datum:'2025-01-01',text:'Fassung eins'}}
  await call('/modules/import',201,mod)
  await call(root+'/activate',200,{})
  const clinician=await staff('practitioner')
  const technician=await staff('technical')
  const entry=await call(path+'/entries',201,input,clinician)
  const amendment={moduleId:mod.id,entryId:entry.id,kind:'correction',reason:'Probe',content:'Fassung zwei'}
  const change=await call(changes,201,amendment,clinician)
  await call(root+'/patients/'+second.id+'/entries',201,{...input,values:{...input.values,text:'Nur zweite Akte'}})
  await call(archive,409)
  await call(root+'/deactivate',200,{})
  await call(path+'/archive',400)
  await call(path+'/archive?purpose=Freitext',400)
  await call(archive,403,undefined,clinician)
  await call(archive,403,undefined,technician)
  await call(root+'/history',403,undefined,clinician)
  await call(root+'/history',403,undefined,technician)
  await call(path+'/entries',409)
  await call(path+'/entries',409,input)
  await call(changes,409,amendment)
  await call(changes+'?moduleId='+mod.id,409)
  assert.deepEqual(await call(archive),{manifest:mod,entries:[entry],amendments:[change]})
  const {rows}=await pool.query("SELECT patient_id,entity_id FROM audit_log WHERE action='module.archive.viewed'")
  assert.deepEqual(rows,[{patient_id:first.id,entity_id:mod.id+'.review'}])
  const history=await call(root+'/history')
  assert.deepEqual(history.map((e:{action:string})=>e.action),['module.deactivated','module.activated','module.imported','module.installed'])
  assert.match(history[2].entityId,/^mein-archiv\.[a-f0-9]{64}$/)
  assert.doesNotMatch(JSON.stringify(history),/Fassung|patient|Nur zweite/)
  assert.equal((await pool.query('SELECT active FROM module_installations WHERE id=$1',[mod.id])).rows[0].active,false)
  await call(root+'/activate',200,{})
  await call(archive,409)
  assert.deepEqual(await call(path+'/entries'),[entry])
})
