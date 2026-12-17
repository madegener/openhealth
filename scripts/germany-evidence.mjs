// SPDX-License-Identifier: AGPL-3.0-only
// Generate a reproducible technical annex for S3/M3. No credentials, patient
// records, paths outside the source tree or raw TAP diagnostics go into it.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {tsImport} from 'tsx/esm/api'

const {moduleManifest}=await tsImport('../shared/modules.ts',import.meta.url)
const files=new Map()
function read(file){
  const bytes=readFileSync(file)
  const hash=createHash('sha256').update(bytes).digest('hex')
  if(files.has(file))assert.equal(files.get(file),hash,'Während des Prüflaufs geändert · '+file)
  files.set(file,hash)
  return bytes.toString('utf8')
}
const version=JSON.parse(read('package.json')).version
const modules=['physiotherapy','general-practice','hmv'].map(id=>{
  const file='modules/'+id+'/manifest.json'
  const m=moduleManifest.parse(JSON.parse(read(file)))
  assert.equal(id,m.id)
  return {file,...m}
})
const checks=[
  ['Muster 13','Veralteter oder unpassender Datenstand','Integrität und Stichtag prüfen',
    'server/modules/hmv.ts','server/modules/hmv-catalog.test.ts','P2-01 ·'],
  ['Muster 13','Prüf- und Praxisverlauf vermischt','Verläufe je Profil getrennt lesen',
    'server/modules/hmv.ts','server/modules/hmv-catalog.test.ts','P3-02 ·'],
  ['Muster 13','Unpassende Verordnungsmenge','Einzelmenge, Summengrenzen und Zeitraum prüfen',
    'shared/hmv/rules.ts','server/modules/hmv-catalog.test.ts','P3-11 ·'],
  ['Muster 13','Nach einer Berichtigung wird eine veraltete Freigabe genutzt','Alte Bestätigung und falsche Prüfsumme zurückweisen',
    'server/modules/hmv-updates.ts','server/modules/hmv-updates.test.ts','Berichtigungen gelten sofort,'],
  ['Muster 13','Ersatz durch einen unpassenden Katalog','Bei defektem oder überlappendem Index sperren',
    'server/modules/hmv-updates.ts','server/modules/hmv-updates.test.ts','Kein Rückfall auf Prüf-'],
  ['Laborimport','Befund wird der falschen Person zugeordnet','Mehrdeutige Treffer im Austauschlabor aussondern',
    'shared/exchange-lab.ts','server/exchange-lab.test.ts','Austauschlabor · vier Teilprofile,'],
  ['Laborimport','Fehlerhafte LDT-Lieferung wird übernommen','Ungültiges Datum und Datenfeld in die Prüfliste verschieben',
    'shared/exchange-lab.ts','server/exchange-lab.test.ts','Austauschlabor · defekte und abweichende'],
  ['Physiotherapie','Ersatztermin verändert eine zweite Verordnung','Zuordnung der Behandlungsserie bei Vertretung und Nachtrag erhalten',
    'shared/series.ts','server/modules/series.test.ts','Sechs Einheiten mit Absage,'],
  ['Physiotherapie','Fremder Nachweis oder überholter Bericht','Serienbezug, Termin und Bericht vor Übernahme prüfen',
    'server/modules/series.ts','server/modules/series.test.ts','Fremde Serien, Terminänderungen,'],
]

const sources=[...new Set(checks.flatMap(row=>[row[3],row[4]]))]
const tests=[...new Set(checks.map(row=>row[4]))]
for(const path of sources)read(path)
const cases=checks.map(([feature,hazard,measure,source,test,prefix])=>{
  const names=[...read(test).matchAll(/^\s*test\('([^']+)'/gm)].map(m=>m[1]).filter(n=>n.startsWith(prefix))
  assert.equal(names.length,1,'Kein eindeutiger Test · '+prefix)
  return {feature,hazard,measure,source,test,title:names[0]}
})

if(!process.env.TEST_DATABASE_URL?.trim())throw Error('Eine isolierte TEST_DATABASE_URL ist erforderlich.')
const run=spawnSync(process.execPath,['--import','tsx','--test','--test-concurrency=1','--test-reporter=tap',...tests],{
  encoding:'utf8',maxBuffer:8*1024*1024,
})
if(run.error)throw run.error
const output=run.stdout
const count=key=>Number(output.match(new RegExp('^# '+key+' (\\d+)$','m'))?.[1])
assert.ok(run.status===0&&count('tests')>0&&count('tests')===count('pass')&&
  ['fail','skipped','todo','cancelled'].every(k=>count(k)===0),'Unvollständiger Prüflauf. Testdatenbank und HMV-Prüfbestand kontrollieren.')
const passed=output.split('\n').filter(l=>/^ok \d+ - /.test(l)).map(l=>l.replace(/^ok \d+ - /,''))
for(const c of cases)assert.equal(passed.filter(name=>name===c.title).length,1,'Test nicht ausgeführt · '+c.title)
for(const file of files.keys())read(file)

const report=[
  '# Technischer Anhang zu S3 und M3',
  '',
  'OpenHealth '+version+' · Lokaler Lauf vom '+new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin'}).format(new Date()),
  '',
  'Nur interne Tests mit synthetischen Daten. Keine Aussage über die ausgelieferte Installation, medizinische Eignung oder Rechtskonformität.',
  '',
  '## S3 · Referenzmodule',
  '',
  'Therapie umfasst hier Physiotherapie. Die ärztliche Variante umfasst Hausarztpraxis und Heilmittel verordnen. Die Auswahl ist ein Vergleich der Quellmodule. Den tatsächlichen Lieferumfang separat protokollieren.',
  '',
  ...modules.flatMap(m=>['### '+m.name+' '+m.version,'',m.description,'',
    '- Dateipfad und SHA-256 · '+m.file+' · '+files.get(m.file),
    '- Formularnamen · '+m.forms.map(f=>f.name).join(', '),
    '- Deklarierte Rechte · '+m.permissions.join(', '),
    '- Abhängigkeiten laut Manifest · '+(m.dependencies.map(d=>d.id+' '+d.version).join(', ')||'keine'),'']),
  '## M3 · Ausgewählte technische Risiken',
  '',
  count('pass')+' Einzeltests in vier Testdateien bestanden. Neun Tests sind unten einzelnen Risiken zugeordnet. Die Auswahl deckt nur die genannten Szenarien ab. Der Laborimport bezieht sich auf synthetische Teilprofile.',
  '',
  ...cases.flatMap((c,i)=>['### T0'+(i+1)+' · '+c.feature+' · '+c.hazard,'',
    '- Maßnahme im Test · '+c.measure,
    '- Bezug im Quellcode · '+c.source,
    '- Einzeltest · '+c.test+' · '+c.title,
    '- Ergebnis · Bestanden',
    '- Offen · Schweregrad, Eintrittswahrscheinlichkeit, Restrisiko, fachliche Bewertung, Verantwortliche und Datum','']),
  '## Reproduktion und Dateistand','',
  'Mit geladener HMV-Prüfgrundlage und eigener TEST_DATABASE_URL im Projekt node scripts/germany-evidence.mjs ausführen. Die folgenden Prüfsummen erfassen die genannten Dateien. Die vollständige Lieferkette und externe Freigaben sind gesondert nachzuweisen.','',
  ...[...files].map(([file,hash])=>'- '+file+' · '+hash),'',
].join('\n')
mkdirSync('output/deutschland',{recursive:true})
const dest='output/deutschland/Technischer-Anhang.md'
writeFileSync(dest,report)
console.log(dest+' · '+count('pass')+' bestandene Tests · '+cases.length+' technische Risiken')
