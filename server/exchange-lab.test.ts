import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {prepareExchange,profiles} from '../shared/exchange-lab.js'
import {type ImportReport} from '../shared/import.js'
import {testServer} from './testing.js'

const fixture='docs/examples/austauschlabor.json'
const text=readFileSync(fixture,'utf8')
function sample() {
  return JSON.parse(text) as {people:{key:string,firstName:string,birthDate:string,identifiers:{source:string,id:string}[]}[],
    deliveries:{source:string,profile:string,payload:string}[]}
}
const prepare=(data:unknown)=>prepareExchange(JSON.stringify(data))

test('Austauschlabor · vier Teilprofile, Quellenbezug und keine Annahme mehrdeutiger Daten',()=>{
  const {candidate,report}=prepareExchange(text)
  assert.ok(candidate)
  const {records}=candidate
  assert.equal(records.length,5)
  assert.deepEqual(report.items.map(r=>r.status),['ready','ready','ready','ready','duplicate','review'])
  assert.deepEqual(report.items.slice(0,4).map(r=>r.profile),profiles)
  for(const [i,name] of ['GDT','LDT','DICOM','FHIR'].entries()) {
    const row=records[i+1]
    assert.ok(row.kind==='entry' && row.title.startsWith(name))
    assert.ok(row.content.includes(report.items[i].sha256))
    assert.ok(row.content.includes(report.items[i].source))
    assert.equal(row.patient,records[0].key)
  }
  assert.ok(!JSON.stringify(report).includes(sample().people[0].firstName))
  assert.throws(()=>prepare({...sample(),synthetic:false}))
  assert.throws(()=>prepare({...sample(),format:'openhealth-exchange/2'}))
  assert.throws(()=>prepareExchange(text.replace('"synthetic": true','"synthetic": false, "synthetic": true')))
  const data=sample()
  const [patient]=data.people
  for(const changed of [{firstName:'Andere'},{birthDate:'2000-02-02'},
    {identifiers:patient.identifiers.map(i=>({...i,source:'Vergleich'}))}]) {
    assert.equal(prepare({...data,people:[{...patient,...changed}]}).candidate,null)
  }
  for(const extra of [{...patient,key:'F2'},{...patient,firstName:'Andere',key:'F2'},
    {...patient,key:'F2',identifiers:[{source:'Zweitquelle',id:'Andere'}]}]) {
    assert.equal(prepare({...data,people:[patient,extra]}).candidate,null)
  }
})

test('Austauschlabor · defekte und abweichende Lieferungen gehen in die Prüfliste',()=>{
  const data=sample()
  const [gdt,ldt,dicom,fhir]=data.deliveries
  const change=(input:typeof gdt,before:string,after:string)=>{
    assert.ok(input.payload.includes(before))
    return {...input,payload:input.payload.replace(before,after)}
  }
  const bad=[
    change(gdt,'0138000','0128000'),change(gdt,'6310','6301'),change(gdt,'02.10','03.00'),
    change(gdt,'152350','246100'),change(gdt,'03032026','31022026'),
    change(ldt,'20260304','20260000'),change(ldt,'8410','8411'),change(ldt,'\r\n','\n'),
    change(dicom,'"UI"','"LO"'),change(dicom,'"Archiv"','"Fremd"'),
    change(dicom,'"00100020":','"00100020":{}, "00100020":'),
    change(dicom,'"00100020":','"7FE00010":{"InlineBinary":"abc"},"00100020":'),
    change(fhir,'final','preliminary'),change(fhir,'reference":"https:','reference":"http:'),
    change(fhir,'/Observation/F428','/Observation/anderer'),
    {...fhir,profile:'FHIR-R5-full'}, {...fhir,payload:'{}'},
  ]
  for(const input of bad) {
    const {candidate,report}=prepare({...data,deliveries:[input]})
    assert.equal(candidate,null)
    assert.equal(report.items[0].status,'review')
  }
  for(const [original,changed] of [[gdt,change(gdt,'1.25','1.75')],[ldt,change(ldt,'84203','84205')],
    [dicom,change(dicom,'20260305','20260307')],[fhir,change(fhir,'eingegangen','geändert')]]) {
    const {candidate,report}=prepare({...data,deliveries:[original,changed]})
    assert.equal(candidate,null)
    assert.ok(report.items.every(i=>i.status==='review' && i.reason.includes('Befundkennung')))
  }
})

test('Austauschlabor · lokaler Prüflauf erkennt veränderte Dateien, Ziel bleibt geschützt',t=>{
  const root=mkdtempSync(join(tmpdir(),'oh-exchange-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const folder=join(root,'ausgabe')
  const run=(action:string)=>spawnSync(process.execPath,['--import','tsx','scripts/exchange-lab.ts',action,fixture,folder],{encoding:'utf8'})
  const result=run('--prepare')
  assert.equal(result.status,0,result.stderr)
  assert.ok(!result.stdout.includes('Mara'))
  const path=join(folder,'import.json')
  assert.equal(statSync(path).mode & 0o077,0)
  assert.equal(run('--check').status,0)
  writeFileSync(path,'{}')
  assert.equal(run('--check').status,1)
  assert.equal(run('--prepare').status,1)
  assert.equal(readFileSync(path,'utf8'),'{}')
})

test('Austauschlabor · Bestätigung, Wiederholung und abweichende Werte über die Import-API',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'},async t=>{
  const {url,login,pool}=await testServer(t)
  const headers=await login()
  async function send(path:string,body:object,status=200):Promise<ImportReport> {
    const response=await fetch(url+'/imports/'+path,{method:'POST',
      headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(response.status!==status) assert.fail(await response.text())
    return response.json()
  }
  const {candidate:data}=prepareExchange(text)
  const {token,items}=await send('preview',{data})
  assert.deepEqual(items.map(i=>i.status),Array(5).fill('ready'))
  await send('commit',{data,token,confirmed:false},400)
  assert.equal((await pool.query('SELECT id FROM chart_entries')).rowCount,0)
  await send('commit',{data,token,confirmed:true})
  const repeat=await send('preview',{data})
  assert.deepEqual(repeat.items.map(i=>i.status),Array(5).fill('existing'))
  await send('commit',{data,token:repeat.token,confirmed:true})
  const original=sample()
  original.deliveries[1].payload=original.deliveries[1].payload.replace('84203','84205')
  const changed=await send('preview',{data:prepare(original).candidate})
  assert.equal(changed.items[2].status,'error')
  assert.match(changed.items[2].message,/geändert/)
  assert.equal((await pool.query('SELECT id FROM patients')).rowCount,1)
  assert.equal((await pool.query('SELECT id FROM chart_entries')).rowCount,4)
})
