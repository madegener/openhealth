// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {assignProof,blankFolder,example,preflight,restore,scenario as setup,type Folder} from '../shared/germany-lab'
import {extraFields,formats302,lockedBy,reviewPoints,rule11,type ReviewPoint} from '../shared/germany-review'
import {requests} from './src/germany-requests'

function change(folder:Folder,id:ReviewPoint,patch:Record<string,string>){
  Object.assign(folder.entries[id].review!.fields,patch)
  return preflight(folder,id)
}
const digest=(key:string)=>createHash('sha256').update('TEST-'+key).digest('hex')
const reload=(data:Folder)=>restore(JSON.stringify(data))

for(const id of reviewPoints){
  test(id+' · Vorprüfung, Pflichtfelder, getrennte Belege und Entwurf',()=>{
    const f=setup()
    assert.deepEqual(preflight(f,id).issues,[])
    for(const key of Object.keys(extraFields[id])){
      assert.ok(change(structuredClone(f),id,{[key]:''}).issues.length,key)
    }
    const {roles}=preflight(f,id)
    for(const key of Object.keys(roles)) f.entries[id]=assignProof(f,id,key,digest(key))
    assert.deepEqual(preflight(f,id).missing,[])
    assert.deepEqual(reload(f),f)
    assert.equal(lockedBy(f,id),id)
    assert.equal(requests(f,id).length,id==='S3'?2:1)
    for(const {text} of requests(f,id)){
      assert.match(text,/Keine Einreichung/)
      assert.ok(text.includes(f.build))
    }
    for(const k of ['build','day'] as const){
      const changed=structuredClone(f)
      changed[k]=k==='day'?'2026-12-18':'TEST-ANDERS'
      assert.throws(()=>reload(changed))
    }
    f.entries[id].values[Object.keys(f.entries[id].values)[0]]+=' neu'
    assert.throws(()=>reload(f))
  })
}
test('R2 · R1-Übernahme, Vertragswechsel, Prüfergebnis und Quartalswechsel',()=>{
  const f=setup()
  f.entries.R1.values.fund='TEST-B'
  assert.ok(preflight(f,'R2').issues.length)
  f.entries.R1=example('R1')
  assert.ok(change(f,'R2',{outcome:'Fehler'}).issues.length)
  f.day='2027-01-01'
  for(const {values} of [f.entries.R1,f.entries.R2]){
    values.until='2027-03-31'
    values.doctorEnd&&=values.until
    values.patientEnd&&=values.until
  }
  assert.ok(change(f,'R2',{outcome:'Bestanden',aka:'2027-Q1'}).issues.length)
  assert.deepEqual(change(f,'R2',{hpmQuarter:'2027-Q1',tested:f.day}).issues,[])
  f.entries.R2=assignProof(f,'R2','partner',digest('partner'))
  assert.equal(lockedBy(f,'R1'),'R2')
  f.entries.R1.values.practice='TEST-2'
  assert.throws(()=>reload(f))
})
test('I2 · Überschneidung, auslaufende Suite, Upload, Aktualitätsabgleich und Zertifikat',()=>{
  const f=setup()
  const v=f.entries.I2.values
  v.suite='2.0.4'
  assert.deepEqual(change(f,'I2',{testedA:'2026-11-10',testedB:'2026-11-23',upload:'2026-11-30'}).issues,[])
  assert.ok(change(f,'I2',{upload:'2026-12-01'}).issues.length)
  v.suite='2.0.5'
  assert.ok(preflight(f,'I2').issues.length)
  assert.deepEqual(change(f,'I2',{testedA:'2026-11-23'}).issues,[])
  assert.match(preflight(f,'I2').notes.join(' '),/Kein Enddatum/)
  assert.ok(change(f,'I2',{checked:'2026-11-30'}).issues.length)
  v.suite='2.0.6'
  assert.ok(change(f,'I2',{testedA:'2026-12-06',testedB:'2026-12-07',upload:'2026-12-08',checked:'2026-12-08'}).issues.length)
  assert.deepEqual(change(f,'I2',{testedA:'2026-12-07'}).issues,[])
  assert.ok(change(f,'I2',{buildA:'TEST-ANDERS'}).issues.length)
  assert.ok(change(f,'I2',{buildA:f.build,upload:'2026-12-06'}).issues.length)
  v.suite='9.9.9'
  assert.ok(change(f,'I2',{upload:'2026-12-08'}).issues.length)
  v.suite='2.0.6'
  v.until='2028-07-01'
  f.day='2028-06-15'
  assert.ok(preflight(f,'I2').issues.length)
})
test('S3 · getrennte Textdateien aus Modulmanifesten und keine fremden Vorgänge',()=>{
  const f=setup()
  const [therapy,medical]=requests(f,'S3')
  assert.match(therapy.text,/Physiotherapie 1\.1\.0/)
  assert.doesNotMatch(therapy.text,/TEST-P-01|Heilmittel verordnen|TEST-PVS-01/)
  assert.match(medical.text,/Heilmittel verordnen 1\.0\.0/)
  assert.doesNotMatch(medical.text,/TEST-H-01|Physiotherapie|TEST-HVS-01/)
  assert.ok(change(f,'S3',{therapyRef:'test-p-01'}).issues.length)
  assert.ok(change(f,'S3',{therapyRef:'TEST-H',therapyScope:'Auch ausstellen'}).issues.length)
})
test('B2 · TA 1 und 3, Übergang bis einschließlich 30. April und beide Wege',()=>{
  for(const [date,expected] of Object.entries({
    '2025-12-31':[],'2026-01-01':['21'],'2027-01-31':['21'],'2027-02-01':['21','22'],
    '2027-04-30':['21','22'],'2027-05-01':['22'],
  })) assert.deepEqual(formats302(date),expected,date)
  assert.throws(()=>formats302('2027-02-29'))
  const f=setup()
  Object.assign(f.entries.B2.values,{route:'Rechenzentrum',sender:'000000003',until:'2027-05-31'})
  f.day='2027-05-01'
  assert.ok(change(f,'B2',{received:f.day}).issues.length)
  assert.ok(change(f,'B2',{mandate:'Abgabe durch Rechenzentrum',format:'22'}).issues.length)
  assert.deepEqual(change(f,'B2',{keys:'22'}).issues,[])
  f.entries.B2.events.pop()
  assert.ok(preflight(f,'B2').issues.length)
})
test('M2 · beide Zweige der Regel 11, höhere Klasse und IVDR-Abgrenzung',()=>{
  assert.equal(rule11('Keine solche Entscheidung','Keine physiologische Überwachung'),'I')
  assert.equal(rule11('Keine solche Entscheidung','Physiologische Prozesse'),'IIa')
  assert.equal(rule11('Übrige diagnostische oder therapeutische Entscheidung','Vitale Parameter mit unmittelbarer Gefahr bei Änderung'),'IIb')
  assert.equal(rule11('Schwerwiegende Verschlechterung oder chirurgischer Eingriff','Physiologische Prozesse'),'IIb')
  assert.equal(rule11('Tod oder irreversible Verschlechterung','Physiologische Prozesse'),'III')
  const f=setup()
  assert.ok(change(f,'M2',{grade:'IIb'}).issues.length)
  assert.deepEqual(change(f,'M2',{other:'Höhere Klasse begründet'}).issues,[])
  f.entries.M2.values.regime='IVDR'
  assert.ok(change(f,'M2',{product:'In-vitro-Diagnostikum',grade:'C'}).issues.length)
  assert.deepEqual(change(f,'M2',{effect:'Nicht anwendbar',monitor:'Nicht anwendbar',other:'Geprüft, kein höheres Ergebnis'}).issues,[])
  assert.ok(preflight(f,'M3').issues.length)
  assert.deepEqual(change(f,'M3',{report:'Leistungsbewertung'}).issues,[])
  assert.ok(preflight(f,'M4').issues.length)
})
test('M3 · jeder Risikokette einen eigenen Wirksamkeitstest zuordnen',()=>{
  const f=setup()
  const risks=f.entries.M3.review!.risks
  risks.push({...risks[0]})
  assert.ok(preflight(f,'M3').issues.length)
  risks[1].test='TEST-02'
  risks[1].result='Fehler'
  assert.ok(preflight(f,'M4').issues.length)
  risks[1].result='Bestanden'
  assert.deepEqual(preflight(f,'M3').issues,[])
  assert.ok(change(f,'M3',{route:'Ausschluss begründet'}).issues.length)
  assert.ok(change(f,'M3',{route:'Benannte Stelle vorgesehen',feature:'Laborimport'}).issues.length)
})
test('M4 · Meldeübung zum Jahreswechsel und Überwachungsintervall',()=>{
  const f=setup()
  f.day='2027-01-18'
  f.entries.M4.values.next='2027-11-01'
  for(const [i,sent] of ['2027-01-02','2027-01-10','2027-01-15'].entries()){
    const incident=extraFields.M4.incident.options![i]
    assert.deepEqual(change(f,'M4',{incident,known:'2026-12-31',sent}).issues,[])
    assert.ok(change(f,'M4',{sent:'2027-01-16'}).issues.length)
  }
  assert.ok(change(f,'M4',{sent:'2026-12-30'}).issues.length)
  change(f,'M2',{grade:'IIb',other:'Höhere Klasse begründet'})
  assert.ok(change(f,'M4',{sent:'2027-01-01'}).issues.length)
  assert.deepEqual(change(f,'M4',{previous:'2026-12-01'}).issues,[])
})
test('M7 · Veröffentlichung, Schaltjahr, Schutzgründe und auslaufender Nachweis',()=>{
  const f=setup()
  assert.ok(change(f,'M7',{published:'2027-01-01'}).issues.length)
  assert.ok(change(f,'M7',{published:'2026-12-31',privacyUntil:'2026-12-30'}).issues.length)
  assert.ok(change(f,'M7',{privacyUntil:'2026-12-31',publication:'Schutzgründe prüfen'}).issues.length)
  assert.ok(change(f,'M7',{publication:'Veröffentlicht'}).issues.length)
  const result=change(f,'M7',{start:'2023-01-01',end:'2024-02-29',published:'2025-02-28'})
  assert.deepEqual(result.issues,[])
  assert.match(result.notes.join(' '),/2025-02-28/)
})
test('Import · kein Rollenwechsel, doppelte Datei, fremde Freigabe oder veränderte Risikoakte',()=>{
  const f=setup()
  f.entries.I2=assignProof(f,'I2','systemA',digest('A'))
  for(const role of ['systemA','systemB','other'])assert.throws(()=>assignProof(f,'I2',role,digest('A')))
  const swapped=structuredClone(f)
  swapped.entries.I2.review!.proofs[0].role='systemB'
  assert.throws(()=>reload(swapped))
  f.entries.I2=assignProof(f,'I2','systemA')
  assert.equal(lockedBy(f,'I2'),undefined)
  f.entries.M4=assignProof(f,'M4','vigilance',digest('V'))
  assert.equal(lockedBy(f,'M2'),'M4')
  assert.equal(lockedBy(f,'M3'),'M4')
  const fake=structuredClone(f)
  Object.assign(fake.entries.M4.review!,{approved:true})
  assert.throws(()=>reload(fake))
  f.entries.M3.review!.risks[0].owner='TEST-NEU'
  assert.throws(()=>reload(f))
  const other=setup()
  other.entries.I2.review!.fields.secret='X'
  assert.throws(()=>reload(other))
  const legacy=blankFolder()
  legacy.entries.R2=example('R2')
  assert.deepEqual(reload(legacy),legacy)
  assert.ok(preflight(legacy,'R2').issues.length)
})
