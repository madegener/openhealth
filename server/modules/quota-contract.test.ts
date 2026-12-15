import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { moduleManifest, type ModuleEntry, type ModuleManifest } from '../../shared/modules.js'
import { applicationSummary, quotaAdminForms, quotaClinicalForms, quotaReadRequirements, quotaSummary } from '../../shared/quota.js'
import { testServer } from '../testing.js'
import { listModules, readCatalog } from './catalog.js'

const catalog = readCatalog()
const manifest = catalog.get('psychotherapy')!
const previous = moduleManifest.parse(JSON.parse(readFileSync('modules/psychotherapy/1.0.0.json','utf8')))
const ledger = moduleManifest.parse(JSON.parse(readFileSync('modules/psychotherapy/1.1.0.json','utf8')))

test('Kontingentserie lässt sich für ein anderes Fachmodul verwenden und trennt die Schreibvoraussetzungen', () => {
  const copy = moduleManifest.parse({...manifest, id:'weitere-serie', quotaSeries:{unit:'Termin'}})
  const all = [...quotaAdminForms, ...quotaClinicalForms]
  assert.deepEqual(copy.forms.map(f=>f.id).sort(), [...all].sort())
  for (const id of ['applications','decision','quota']) assert.deepEqual(quotaReadRequirements(id), quotaAdminForms)
  for (const id of ['adjustment',...quotaClinicalForms]) assert.deepEqual(quotaReadRequirements(id), all)
  assert.equal(manifest.version,'1.2.0')
  assert.deepEqual(ledger.quotaSeries,manifest.quotaSeries)
  assert.deepEqual(ledger.forms.map(form=>form.id),manifest.forms.map(form=>form.id))
  for (const form of [...previous.forms,...ledger.forms]) {
    const current = copy.forms.find(f=>f.id===form.id)!
    assert.deepEqual(current.fields.slice(0,form.fields.length),form.fields)
    assert.ok(current.fields.slice(form.fields.length).every(field=>!field.required))
  }
  const field=copy.forms.find(f=>f.id==='session')!.fields.find(f=>f.id==='setting')!
  assert.ok(field.type==='select')
  assert.deepEqual(field.options,['Einzelgespräch','Gruppengespräch','Bezugspersonengespräch'])
  field.options=['Einzeltermin','Gruppentermin']
  assert.deepEqual(moduleManifest.parse(copy),copy)
})

test('Kontingentserie lehnt fremde Ausgaben, inkonsistente Bezüge, Grenzen und Zustände ab', () => {
  function invalid(change: (copy: ModuleManifest) => void) {
    const copy = structuredClone(manifest)
    change(copy)
    assert.equal(moduleManifest.safeParse(copy).success,false)
  }
  invalid(m=>{m.series=catalog.get('physiotherapy')!.series})
  invalid(m=>{m.forms.pop()})
  invalid(m=>{m.forms.find(f=>f.id==='close')!.output={kind:'mail',to:'reason',subject:'reason',body:'reason'}})
  function alter(formId:string,id:string,value:object) {
    invalid(m=>Object.assign(m.forms.find(f=>f.id===formId)!.fields.find(field=>field.id===id)!,value))
  }
  alter('quota','application',{required:true})
  alter('quota','units',{count:{formId:'report',fieldId:'quota'}})
  alter('adjustment','delta',{min:1})
  alter('session','units',{max:1000})
  alter('session','duration',{max:481})
  alter('session','duration',{min:0})
  alter('session','duration',{count:{formId:'session',fieldId:'quota'}})
  alter('session','setting',{required:true})
  alter('session','setting',{options:['Einzel','Einzel']})
  alter('session','goal',{type:'text'})
  alter('session','methods',{required:true})
  alter('applications','followUp',{required:true})
  alter('decision','followUp',{type:'text'})
  alter('quota','reviewOn',{type:'text'})
  invalid(m=>{m.forms.find(f=>f.id==='decision')!.fields.pop()})
  alter('report','quota',{formId:'applications'})
  alter('decision','stage',{options:['Eingereicht','Abgelehnt','Bewilligt']})
  alter('close','kind',{options:['Abgeschlossen']})
  alter('close','report',{formId:'session'})
})

test('Nur der aktuelle offene Antragsstand und das offene Kontingent liefern Prüfdaten',()=>{
  const date='2026-01-03'
  const start=row('a','applications',{date,stage:'In Vorbereitung',followUp:'2026-01-06'})
  const submission=row('s','decision',{application:'a',date,stage:'Eingereicht',followUp:'2026-01-07'})
  const end=row('e','decision',{application:'a',date:'2026-01-04',stage:'Bewilligt'})
  assert.equal(applicationSummary(start,[{...submission,patientId:'other'}]).followUp,'2026-01-06')
  assert.equal(applicationSummary(start,[submission]).followUp,'2026-01-07')
  assert.deepEqual(applicationSummary(start,[row('s','decision',{application:'a',date,stage:'Eingereicht'})]),
    {date,stage:'Eingereicht'})
  assert.equal(applicationSummary(start,[end,submission]).followUp,undefined)
  const quota=row('q','quota',{units:1,date,reviewOn:'2026-01-08'})
  assert.equal(quotaSummary(quota,[]).reviewOn,'2026-01-08')
  for(const kind of ['Abgeschlossen','Abgebrochen']) {
    const close=row('c','close',{quota:'q',kind,date})
    assert.equal(quotaSummary(quota,[{...close,moduleId:'other'}]).reviewOn,'2026-01-08')
    assert.equal(quotaSummary(quota,[close]).reviewOn,undefined)
  }
})

function row(id:string, formId:string, values:ModuleEntry['values']):ModuleEntry {
  return {id, formId, values, patientId:'p1', moduleId:'m1', authorId:'u1', authorName:'Test',
    createdAt:'2026-01-03T10:00:00.000Z'}
}

test('Bewilligung und Ablehnung sind endgültig, der aktuelle Antrag bleibt von fremden Bezügen getrennt', () => {
  const application = row('a','applications',{date:'2026-01-01',stage:'In Vorbereitung'})
  const sent = row('s','decision',{application:'a',date:'2026-01-02',stage:'Eingereicht'})
  const approval = row('b','decision',{application:'a',date:'2026-01-03',stage:'Bewilligt'})
  const denial = row('d','decision',{application:'a',date:'2026-01-03',stage:'Abgelehnt'})
  denial.createdAt = '2026-01-03T11:00:00.000Z'
  const quota = row('q','quota',{application:'a',date:'2026-01-04',units:3})
  const mixed = [denial,{...quota,moduleId:'m2'},quota,{...quota,patientId:'p2'},sent,approval]
  const expected = {stage:'Bewilligt',date:'2026-01-03',quotaId:'q'}
  assert.deepEqual(applicationSummary(application,mixed),expected)
  assert.deepEqual(applicationSummary(application,mixed.reverse()),expected)
  assert.deepEqual(applicationSummary(application,[{...approval,patientId:'p2'},denial,{...quota,moduleId:'m2'}]),
    {stage:'Abgelehnt',date:'2026-01-03'})
  assert.deepEqual(applicationSummary(application,[sent]),{stage:'Eingereicht',date:'2026-01-02'})
})

test('Der Saldo berücksichtigt Altsitzungen, Mehrfacheinheiten und Zu- und Abschläge je Serie', () => {
  const quota = row('q','quota',{units:4,date:'2026-01-01'})
  const legacy = row('s','session',{quota:'q',date:'2026-01-02'})
  const extra = row('x','session',{quota:'q',date:'2026-01-03',units:2})
  const report = row('r','report',{quota:'q',date:'2026-01-04',kind:'Zwischenbericht'})
  const close = row('c','close',{quota:'q',date:'2026-01-05',kind:'Abgebrochen'})
  const entries = [
    report, legacy, {...extra,patientId:'p2'}, {...extra,moduleId:'m2'}, extra,
    row('a','adjustment',{quota:'q',date:'2026-01-02',delta:3}),
    row('b','adjustment',{quota:'q',date:'2026-01-03',delta:-2}),
    row('z','close',{quota:'q2',date:'2026-02-01',kind:'Abgeschlossen'}),
  ]
  const expected = {approved:5,used:3,remaining:2,sessions:2,status:'Offen',lastDate:'2026-01-04'}
  assert.deepEqual(quotaSummary(quota,entries),expected)
  assert.deepEqual(quotaSummary(quota,[close,...entries.reverse()]),{...expected,status:'Abgebrochen',lastDate:'2026-01-05'})
})

test('Updateangebot erfordert den bekannten Vorgänger mit oder ohne damalige Katalogangaben',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}, async t=>{
    const {pool} = await testServer(t)
    async function offered(variant:ModuleManifest, candidate:ModuleManifest=manifest) {
      await pool.query(`INSERT INTO module_installations (id,manifest) VALUES ($1,$2)
        ON CONFLICT (id) DO UPDATE SET manifest=excluded.manifest`,[variant.id,variant])
      return (await listModules(pool,new Map([[candidate.id,candidate]]))).find(m=>m.id===variant.id)?.upgrade?.version
    }
    for (const old of [previous,ledger]) {
      assert.equal(await offered(old),'1.2.0')
      assert.equal(await offered({...old,publication:undefined}),'1.2.0')
      assert.equal(await offered({...old,description:'Lokale Änderung',publication:undefined}),undefined)
      assert.equal(await offered({...old,publication:{...old.publication!,source:'Fremdes Paket'}}),undefined)
    }
    assert.equal(await offered(ledger,{...manifest,quotaSeries:{unit:'Minute'}}),undefined)
    assert.equal(await offered(ledger,{...manifest,quotaSeries:undefined}),undefined)
    assert.equal(await offered(ledger,{...manifest,permissions:['entries:read']}),undefined)
    assert.equal(await offered(ledger,{...manifest,dependencies:[{id:'other',version:'1.0.0'}]}),undefined)
    assert.equal(await offered(manifest),undefined)
  })
