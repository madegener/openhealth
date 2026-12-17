// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {buildKit} from './reader-package.mjs'
import {standalone} from '../web/portfolio/build.ts'
import {dischargeExample,password} from '../web/discharge-fixture.ts'
import {overview} from '../shared/discharge.ts'
import {sealOverview,openOverview} from '../shared/discharge-personal.ts'
import {sealDesk,openDesk} from '../shared/discharge-storage.ts'
import {names,stations} from '../shared/discharge-exchange.ts'

await buildKit('Entlassung',async({put,version})=>{
  const lab=dischargeExample()
  assert.deepEqual(lab.counts,[3,3,2,1,0,1,0])
  for(const [suffix,net] of [['',lab.visit],['-Abschluss',lab.closed],['-Berichtigung',lab.corrected],['-Neupruefung',lab.complete]]){
    const value=overview(net.hospital)
    const file=await sealOverview(value,password)
    assert.deepEqual(await openOverview(file,password),value)
    put('Lea'+suffix+'.ohsicht',file)
  }
  for(const role of stations){
    const state=lab.corrected[role]
    const file=await sealDesk(state,password)
    // JSON leaves absent optional fields out. Compare the entire serializable projection.
    const stored=value=>JSON.parse(JSON.stringify(value))
    assert.deepEqual(stored(await openDesk(file,password)),stored(state))
    put('Stellen/'+names[role].replaceAll(' ','-').replaceAll('ü','ue')+'.ohstelle',file)
  }
  put('entlassung.html',await standalone('web','discharge'))
  put('uebersicht.html',await standalone('web','personal'))
  put('Zuerst lesen.txt',[
    'OpenHealth · Nach der Entlassung · '+version,
    'Alle Angaben sind erfunden. Nur für die lokale Übung.',
    '',
    '1. ZIP entpacken und entlassung.html öffnen. „Probe beginnen“ wählen.',
    '   Die sechs Stellen wechseln sich auf einem Gerät ab. Die Schritte',
    '   vom ersten Auftrag bis zur Berichtigung stehen in docs/entlassung.md.',
    '',
    '2. Für Leas Sicht uebersicht.html öffnen, Lea.ohsicht wählen.',
    '   Öffentliches Kennwort für alle Beispieldateien: '+password,
    '   Der Besuch ist vereinbart. Plan und Labor sind noch offen.',
    '   Über „Neuen Stand laden“ die weiteren Ausgaben nacheinander prüfen.',
    '   Lea-Abschluss.ohsicht, Lea-Berichtigung.ohsicht, Lea-Neupruefung.ohsicht.',
    '   Für die Notfallauswahl und den Druck siehe docs/notfalluebersicht.md.',
    '',
    '3. Für einzelne Geräte in entlassung.html unter „Bestand wieder öffnen“',
    '   je eine Datei aus Stellen wählen. Der korrigierte Befund ist offen.',
    '   Neue Schritte und Belege zwischen den Stellen einzeln abgleichen.',
    '   Vor dem Schließen je Stelle eine eigene Sicherung speichern.',
    '',
    'Das bisherige unterlagen.html ist für ältere persönliche Mappen enthalten.',
    'Die neuen Dateien bleiben getrennt. Es gibt keine automatische Verbindung',
    'mit dem Praxisserver oder echten Einrichtungen. Nachrichten im Klartext.',
    'Alle Austauschdateien sind unsigniert. Nie echte Daten verwenden.',
    'Die Anleitung zum Neubau der drei Seiten steht unter Quellen/README.txt.',
  ].join('\n')+'\n')
  const docs=['entlassung','plan-und-befund','notfalluebersicht']
  for(const name of docs){
    const path='docs/'+name+'.md'
    put(path,readFileSync(path,'utf8').replace(/\[([^\]]+)\]\(([^)]+)\)/g,(link,label,target)=>
      docs.includes(target.split('.md')[0])||target==='examples/family-care.json'?link:label))
  }
  put('docs/examples/family-care.json',readFileSync('docs/examples/family-care.json'))
  for(const path of [
    'shared/discharge.ts','shared/discharge-exchange.ts','shared/discharge-storage.ts',
    'shared/discharge-personal.ts','shared/discharge-evidence.ts',
    'web/portfolio/discharge.tsx','web/portfolio/personal.tsx','web/portfolio/DischargeBoards.tsx',
    'web/portfolio/DischargeEvidence.tsx','web/portfolio/DischargeFiles.tsx','web/portfolio/DischargePersonal.tsx',
    'web/portfolio/discharge.css','web/portfolio/discharge-personal.css','web/portfolio/discharge-evidence.css',
    'web/discharge-fixture.ts','web/discharge.test.ts','web/discharge-personal.test.ts','web/discharge-evidence.test.ts',
    'scripts/discharge-kit.mjs','scripts/discharge-recovery.mjs','scripts/discharge-browser.mjs',
    'scripts/discharge-personal-browser.mjs','docs/examples/family-care.json',
    ...docs.map(name=>'docs/'+name+'.md')
  ])put('Quellen/'+path,readFileSync(path))
})
