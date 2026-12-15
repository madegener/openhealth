import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test,type TestContext} from 'node:test'
import {withRequirements,type AccessOverview} from '../../shared/access.js'
import {calculateInvoice,methods,type InvoiceInput} from '../../shared/billing.js'
import {feeSections,privateVersion} from '../../shared/fees.js'
import {moduleManifest,type ModuleManifest} from '../../shared/modules.js'
import type {ImportReport} from '../../shared/import.js'
import {declaredPermissions,syncAccess} from '../access.js'
import {audit,transaction} from '../helpers.js'
import {testServer} from '../testing.js'
import {listModules,readCatalog} from './catalog.js'
import {insertModuleEntry} from './entries.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const catalog=readCatalog()
const manifest=catalog.get('billing')!
const previous=moduleManifest.parse(JSON.parse(readFileSync('modules/billing/1.0.0.json','utf8')))
const person={firstName:'Anton',lastName:'Übung',birthDate:'1999-02-01'}
const service={code:'TEST',scheme:'Sonstige',date:'2025-01-03',amount:1200,quantity:2}

test('Privatabrechnung · alle fünf OpenAPI-Operationen, Verweise und Befehle sind verfügbar',()=>{
  const load=(name:string)=>JSON.parse(readFileSync('server/'+name,'utf8'))
  const api=load('openapi-billing.json')
  const modules=load('openapi-modules.json')
  const paths=Object.keys(api.paths)
  for (const path of paths) {
    assert.equal(modules.paths[path].$ref,'openapi-billing.json#/paths/'+path.replaceAll('/','~1'))
  }
  const operations=paths.flatMap(path=>Object.keys(api.paths[path]).filter(k=>k!=='parameters')
    .map(k=>api.paths[path][k].operationId))
  assert.deepEqual(operations.sort(),['exportBilling','getBilling','listBilling','postBilling','printBilling'])
  const schemas=api.components.schemas
  assert.deepEqual(schemas.Method.enum,methods)
  assert.deepEqual(schemas.Fee.properties.section.enum,feeSections)
  assert.deepEqual(schemas.Command.oneOf.map((item:{properties:{action:{const:string}}})=>item.properties.action.const).sort(),
    ['cancel','correct','discard','draft','issue','pay','refund'])
  for (const [,file,path] of JSON.stringify(api).matchAll(/"\$ref":"([^"#]*)#\/([^"]+)"/g)) {
    const root=file ? load(file) : api
    const target=path.split('/').reduce((value,key)=>value?.[key],root)
    assert.ok(target,file+'#/'+path)
  }
})

test('Privatabrechnung · strikter Belegvertrag mit unveränderter Leistungserfassung und CSV',()=>{
  const copy=moduleManifest.parse({...manifest,id:'eigene-belege'})
  assert.equal(copy.version,'1.2.0')
  assert.deepEqual(copy.forms[0],previous.forms[0])
  assert.deepEqual(copy.invoicing,{currency:'EUR'})
  for (const change of [{permissions:['entries:write']},{permissions:['entries:read']},{kind:'wasm'},
    {invoicing:{currency:'USD'}},{invoicing:{currency:'EUR',nextNumber:1}},
    {series:catalog.get('physiotherapy')!.series},{quotaSeries:{unit:'Einheit'}}]) {
    assert.equal(moduleManifest.safeParse({...copy,...change}).success,false)
  }
  function invalid(change:(m:ModuleManifest)=>void) {
    const bad=structuredClone(copy)
    change(bad)
    assert.equal(moduleManifest.safeParse(bad).success,false)
  }
  invalid(m=>{m.forms.pop()})
  invalid(m=>{delete m.forms[0].output})
  invalid(m=>{m.forms[0].output={kind:'csv',quantity:'amount',price:'quantity'}})
  invalid(m=>{m.forms[1].output={kind:'csv',quantity:'revision',price:'total'}})
  function field(form:string,id:string,value:object) {
    invalid(m=>Object.assign(m.forms.find(f=>f.id===form)!.fields.find(f=>f.id===id)!,value))
  }
  field('service','amount',{min:-10})
  field('service','scheme',{options:['GOÄ']})
  field('invoice','draft',{formId:'service'})
  field('payment','kind',{options:['Zahlung']})
  field('payment','method',{options:['Karte']})
  field('cancellation','reason',{required:false})
  field('invoice','total',{count:{formId:'payment',fieldId:'invoice'},min:1})
})

test('Privatabrechnung · gemeinsamer Lesebereich, einzeln zuweisbare Buchungsrechte',()=>{
  const permissions=declaredPermissions([{...manifest,active:true,installed:true}])
  const base=['core.patients.read','core.records.read','billing.service.read']
  const all=[...base,'billing.draft.read','billing.invoice.read','billing.cancellation.read','billing.payment.read']
  assert.deepEqual(withRequirements(['billing.service.read'],permissions),base.sort())
  assert.deepEqual(withRequirements(['billing.service.write'],permissions),
    [...base,'core.records.write','billing.service.write'].sort())
  for(const form of ['draft','invoice','cancellation','payment']) {
    assert.deepEqual(withRequirements(['billing.'+form+'.read'],permissions),all.sort())
    const write='billing.'+form+'.write'
    assert.deepEqual(withRequirements([write],permissions),[...all,'core.records.write',write].sort())
  }
})

async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const headers=await login()
  async function send(path:string,body?:object,status=200,session=headers,method=body?'POST':'GET') {
    const res=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(res.status!==status) assert.fail(method+' '+path+' '+res.status+' '+await res.text())
    if(status!==204) return res.json()
  }
  async function account(roles:string[]) {
    const keycloakId=randomUUID()
    const {id}=await send('/users',{name:'Probe',email:keycloakId+'@example.invalid',keycloakId,roles},201)
    return {id,session:await login(keycloakId)}
  }
  const {user}=await send('/me')
  const {id}=await send('/patients',person,201)
  return {pool,send,user,id,account}
}

test('Privatabrechnung · nur den bekannten Vorgänger nach ausdrücklicher Bestätigung aktualisieren',pg,async t=>{
  const {pool,id,send}=await setup(t)
  async function offer(version:ModuleManifest) {
    await pool.query(`INSERT INTO module_installations (id,manifest,active) VALUES ($1,$2,true)
      ON CONFLICT (id) DO UPDATE SET manifest=excluded.manifest`,[version.id,version])
    await transaction(pool,db=>syncAccess(db,false))
    return (await listModules(pool,catalog)).find(m=>m.id===version.id)?.upgrade?.version
  }
  const upgrade={from:previous.version,version:manifest.version,confirmed:true}
  assert.equal(await offer({...previous,description:'Eigene Fassung'}),undefined)
  await send('/modules/billing/upgrade',upgrade,409)
  assert.equal(await offer(previous),manifest.version)
  assert.equal(await offer({...previous,publication:undefined}),manifest.version)
  const path='/modules/billing/patients/'+id
  await send(path+'/entries',{formId:'service',values:service},201)
  const before=await send(path+'/entries')
  await send('/modules/billing/upgrade',{...upgrade,confirmed:false},400)
  await send('/modules/billing/upgrade',upgrade,204)
  await send('/modules/billing/upgrade',upgrade,409)
  assert.deepEqual(await send(path+'/entries'),before)
  assert.match((await send(path+'/forms/service/export')).text,/2400/)
  const {roles}:AccessOverview=await send('/roles')
  for (const role of roles) {
    const grants=role.permissions.filter(p=>p.startsWith('billing.'))
    if (role.id==='admin') assert.equal(grants.length,10)
    else assert.deepEqual(grants,role.id==='practitioner' ? ['billing.service.read','billing.service.write'] : [])
  }
})

test('Privatabrechnung · Offline-Modul schützt Buchungen vor Import, Nachtrag und unbefugter Einsicht',pg,async t=>{
  const {pool,send,user,id,account}=await setup(t)
  const mod='belegprobe'
  const prefix='/modules/'+mod
  const path='/patients/'+id
  const entries=prefix+path+'/entries'
  await send('/modules/import',{...manifest,id:mod},201)
  await send(prefix+'/activate',{})
  const {id:role}=await send('/roles',{name:'Protokoll',permissions:['core.audit.read','core.export.run']},201)
  const staff=await account(['practitioner',role])
  const saved=await send(entries,{formId:'service',values:service},201,staff.session)
  await send('/workflows/new',{name:'Prüfung',event:'module.entry.created',title:'Vorgang prüfen',active:true,
    delay:1,notify:true,onlyActor:user.id,assignee:staff.id},201,undefined,'PUT')
  const draft=await transaction(pool,async db=>{
    const input:InvoiceInput={
      issuer:'Testpraxis',issuerAddress:'Testweg 1',taxId:'00/000/00000',
      recipient:'Anton Übung',recipientAddress:'Musterweg 1',terms:'Überweisung',
      due:'2027-01-03',taxRate:0,exemption:'Testbefreiung',
      items:[{...service,serviceId:saved.id,scheme:'Privat',description:'Vertrauliche Leistung',version:privateVersion}],
    }
    const data={...input,...calculateInvoice(input),patientName:input.recipient,birthDate:person.birthDate}
    const row=await insertModuleEntry(db,user,mod,id,'draft',{
      root:randomUUID(),revision:1,status:'Entwurf',data:JSON.stringify(data),total:data.total,
    })
    await audit(db,user.id,'billing.drafted',mod+'.'+row.id,id)
    return row
  })
  for (const formId of ['draft','invoice','cancellation','payment']) {
    await send(entries,{formId,values:draft.values},403)
  }
  const note={kind:'addendum',reason:'Test',content:'Zusatz',moduleId:mod}
  await send(path+'/amendments',{...note,entryId:saved.id},201,staff.session)
  await send(path+'/amendments',{...note,entryId:draft.id},404)
  assert.deepEqual(await send(entries,undefined,200,staff.session),[saved])
  assert.deepEqual((await send('/desk',undefined,200,staff.session)).tasks,[])
  assert.deepEqual(await send('/tasks',undefined,200,staff.session),[])
  assert.equal((await send('/workflows/issues'))[0].issue,'permission')
  for (const action of ['billing.drafted','module.entries.viewed']) {
    const view=await send('/audit/search',{action},200,staff.session)
    assert.ok(view.items.length)
    for (const event of view.items) {
      assert.equal(event.patientId,null)
      assert.equal(event.entityId,null)
    }
    assert.equal((await send('/audit/search',{action,patientId:id},200,staff.session)).items.length,0)
    assert.ok((await send('/audit/search',{action,patientId:id})).items.length)
  }
  const source={kind:'module',module:mod,patient:'P',version:manifest.version}
  const data={format:'openhealth-lab/1',source:'Belegtest',synthetic:true,records:[
    {...person,firstName:'Weitere',kind:'patient',key:'P'},
    {...source,form:'service',key:'S',values:service},
    ...['draft','invoice','cancellation','payment'].map(form=>({...source,key:form,form,values:draft.values})),
  ]}
  const preview:ImportReport=await send('/imports/preview',{data})
  assert.deepEqual(preview.items.map(i=>i.status),['ready','ready','error','error','error','error'])
  assert.ok(preview.items.slice(2).every(i=>i.message.includes('Privatabrechnung')))
  const final:ImportReport=await send('/imports/commit',{data,token:preview.token,confirmed:true})
  assert.deepEqual(final.items.map(i=>i.status),['imported','imported','error','error','error','error'])
  assert.equal((await pool.query("SELECT id FROM module_entries WHERE form_id<>'service'")).rowCount,1)
  await send(path+'/archive/review',{},403,staff.session)
  assert.match(JSON.stringify(await send(path+'/archive/review',{})),/Vertrauliche Leistung/)
  await send(prefix+'/deactivate',{})
  const archive=prefix+path+'/archive?purpose=review'
  await send(archive,undefined,403,staff.session)
  assert.equal((await send(archive)).entries.length,2)
  for (const action of ['billing.drafted','module.archive.viewed']) {
    const filter={action,patientId:id}
    assert.equal((await send('/audit/search',filter,200,staff.session)).items.length,0)
    assert.equal((await send('/audit/search',filter)).items.length,1)
  }
})
