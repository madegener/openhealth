import {test} from 'node:test'
import assert from 'node:assert/strict'
import {appendEvent,replay,type Route,type Action,type LabEvent} from '../shared/germany-flow'
import {blankFolder,example,inspect,points,restore,section,quarter,incidentWindows,sizeIndicators,type Point} from '../shared/germany-lab'

function filled(id:Point){
  const folder=blankFolder()
  folder.entries[id]=example(id)
  return folder
}
function issues(id:Point,patch:Partial<Record<string,string>>,day='2026-12-17'){
  const folder=filled(id)
  Object.assign(folder.entries[id].values,patch)
  folder.day=day
  return inspect(folder,id).issues
}
function run(route:Route,...steps:Action[]){
  return steps.reduce<LabEvent[]>((log,step)=>appendEvent(route,log,step),[])
}
for(const id of points) test(id+' · Vollständigkeit und Entwurf ohne vorgegebene Freigabe',()=>{
  const folder=filled(id)
  assert.deepEqual(inspect(folder,id).issues,[])
  assert.deepEqual(restore(JSON.stringify(folder)),folder)
  for(const key of Object.keys(section(id).fields)) assert.ok(issues(id,{[key]:''}).length,key)
  assert.ok(inspect(blankFolder(),id).issues.length)
  assert.ok(section(id).external.length)
})
test('A1 · Jahreswechsel, Quartale, Voraussetzungen und echte Kalendertage',()=>{
  for(const [d,q] of [['2026-12-31','2026-Q4'],['2027-01-01','2027-Q1'],['2028-02-29','2028-Q1'],
    ['2027-04-01','2027-Q2'],['2027-07-01','2027-Q3'],['2027-10-01','2027-Q4']]) assert.equal(quarter(d),q)
  assert.throws(()=>quarter('2027-02-29'))
  assert.ok(issues('A1',{},'2027-01-01').length)
  assert.ok(issues('A1',{vsdm:'Ausnahme'}).length)
  assert.deepEqual(issues('A1',{vsdm:'Ausnahme',audit:'Ausnahme',contact:'Nein'}),[])
})
test('A3 · Empfang ist keine Annahme. Berichtigung, Bezug und Dublettensperre',()=>{
  const events=run('A3','send','receipt','reject','correct','send','receipt','accept')
  assert.equal(replay('A3',events.slice(0,2)).phase,'received')
  assert.deepEqual(replay('A3',events),{phase:'accepted',document:2,reference:1,corrections:1,choices:[]})
  assert.throws(()=>run('A3','send','send'))
  assert.throws(()=>run('A3','send','accept'))
  assert.throws(()=>appendEvent('A3',events,'correct'))
  const broken=structuredClone(events)
  broken[5].receipt=broken[1].receipt
  assert.throws(()=>replay('A3',broken),/Quittung/)
  events[6].document=1
  assert.throws(()=>replay('A3',events),/Dokumentbezug/)
})
test('F2 · Ausfall, Ersatzweg, Stornoablehnung und neue Bescheinigung mit eigenem Signaturschritt',()=>{
  assert.ok(issues('F2',{start:'2026-12-23'}).length)
  assert.ok(issues('F2',{asserted:'2026-12-18'}).length)
  assert.throws(()=>run('F2','send'))
  const log=run('F2','sign','send','down','fallback','retry','receipt','accept','cancel','sign','send',
    'reject','correct','sign','send','cancelled','correct')
  const s=replay('F2',log)
  assert.equal(s.document,4)
  assert.equal(s.reference,1)
  assert.deepEqual(s.choices,['sign'])
  assert.throws(()=>run('F2','sign','send','cancel'))
  assert.throws(()=>appendEvent('F2',log,'send'))
})
test('V3 · PZN, Katalog, Indikation, Versicherung und Transport getrennt',()=>{
  for(const patch of [{selected:'00000001'},{payer:'PKV'},{diagnosis:'TEST'},{from:'2026-12-18'}])
    assert.ok(issues('V3',patch).length)
  assert.deepEqual(issues('V3',{},'2026-10-01'),[])
  assert.deepEqual(issues('V3',{},'2026-12-31'),[])
  assert.ok(issues('V3',{},'2027-01-01').length)
  assert.equal(replay('V3',run('V3','sign','send','down','retry','receipt','accept')).phase,'accepted')
  assert.throws(()=>run('V3','sign','send','down','fallback'))
})
test('R1 und R2 · unabhängige Teilnahme, Vertragswechsel und Softwarebindung',()=>{
  for(const patch of [{doctorEnd:'2026-12-16'},{patientEnd:'2026-12-16'},{previous:'2026-11-01'},
    {practice:'Andere'},{insurance:'Andere'}]) assert.ok(issues('R1',patch).length)
  assert.deepEqual(issues('R1',{},'2026-12-31'),[])
  assert.ok(issues('R1',{},'2027-01-01').length)
  for(const key of ['build','contract','hpm','module']) assert.ok(issues('R2',{[key]:'Neu'}).length)
})
test('I2 und I3 · zwei Systeme, Anzeige vor Einsatz und Fälligkeit',()=>{
  assert.ok(issues('I2',{systemA:'TEST-Aktensystem B'}).length)
  assert.ok(issues('I2',{outcomeA:'Fehler'}).length)
  assert.ok(issues('I2',{build:'anderer Build'}).length)
  assert.ok(issues('I3',{notice:'2026-12-21'}).length)
  assert.ok(issues('I3',{review:'2027-01-31'}).length)
  assert.match(inspect(filled('I3'),'I3').info!,/2026-12-02 · fällig/)
})
test('S3 und B2 · getrennte Anfragen und eindeutiger Absender',()=>{
  assert.ok(issues('S3',{hvs:'TEST-Antwort für ärztliche Variante'}).length)
  assert.ok(issues('B2',{route:'Rechenzentrum'}).length)
  assert.deepEqual(issues('B2',{route:'Rechenzentrum',sender:'000000003'}),[])
  assert.ok(issues('B2',{sender:'123'}).length)
  assert.throws(()=>run('B2','send','receipt','accept','cancel'))
})
test('M3, M4, M7 · Buildwechsel und Fristüberschreitung',()=>{
  assert.ok(issues('M3',{build:'alt'}).length)
  assert.ok(issues('M4',{next:'2026-12-16'}).length)
  assert.ok(issues('M7',{next:'2026-12-16'}).length)
})
test('D1 · Schwellen, Stunden und Jahreswechsel in UTC',()=>{
  assert.deepEqual(sizeIndicators(49,10000000,11000000),{medium:false,large:false})
  assert.equal(sizeIndicators(50,0,0).medium,true)
  assert.equal(sizeIndicators(249,50000000,43000001).large,false)
  assert.equal(sizeIndicators(249,50000001,43000001).large,true)
  assert.equal(sizeIndicators(250,0,0).large,true)
  assert.deepEqual(incidentWindows('2026-12-31T23:30:00Z'),['2027-01-01T23:30:00.000Z','2027-01-03T23:30:00.000Z'])
  assert.ok(issues('D1',{incident:'2027-02-29T01:00'}).length)
})
test('D3 · alle sechs Austauschbereiche sind einer Phase zugeordnet',()=>{
  const folder=filled('D3')
  for(const category of section('D3').fields.category.options!){
    folder.entries.D3.values.category=category
    assert.match(inspect(folder,'D3').info!,['Labor','Bildgebung','Entlassbericht'].includes(category)?/2031/:/2029/)
  }
})
test('Import · Fremdfelder, falscher Ablauf, Entscheidungsbehauptungen und Übergröße scheitern',()=>{
  const f=filled('F2')
  f.entries.F2.events=run('F2','sign','send')
  assert.deepEqual(restore(JSON.stringify(f)),f)
  assert.throws(()=>restore(JSON.stringify({...f,approved:true})))
  assert.throws(()=>restore(JSON.stringify({...f,synthetic:false})))
  assert.throws(()=>restore(JSON.stringify({...f,entries:{}})))
  assert.throws(()=>restore(' '.repeat(1000001)))
  f.entries.F2.values.export='X'
  assert.throws(()=>restore(JSON.stringify(f)))
  delete f.entries.F2.values.export
  f.entries.F2.events.reverse()
  assert.throws(()=>restore(JSON.stringify(f)))
})
