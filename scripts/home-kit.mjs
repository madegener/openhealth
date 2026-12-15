// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {buildKit} from './reader-package.mjs'
import {standalone} from '../web/portfolio/build.ts'
import {examples,invite} from '../web/home-lab.ts'
import {weekExample,password} from '../web/home-fixture.ts'
import {exampleMeasurements,exampleFitbit} from '../shared/home-diary.ts'
import {createLock,openFolder,seal} from '../shared/portfolio-lock.ts'

await buildKit('Home',async({put,version})=>{
  const folder=weekExample()
  const raw=await seal(folder,(await createLock(password)).lock)
  assert.deepEqual((await openFolder(raw,password)).folder,folder)
  put('Maja.ohmappe',raw)
  for(const name of Object.keys(examples))put('Einladung-'+name+'.json',await invite(name))
  put('Termincodes.txt',['Öffentliche Übungscodes · nur für die zwei simulierten Praxen','',
    'Praxis West · neue Praxis',examples.West.code,'','Physiotherapie Nord · frühere Praxis',examples.Nord.code,
    '','In einer eigenen Laborinstallation Einladung und Code über getrennte Wege übergeben.',''].join('\n'))
  put('Testwerte/Bewegung.json',exampleMeasurements)
  put('Testwerte/steps-2026-11-26.json',exampleFitbit)
  put('testpraxis.html',await standalone('web','practice'))
  put('Zuerst lesen.txt',[
    'OpenHealth Home · '+version+' · Ausschließlich erfundene Angaben',
    '',
    '1. ZIP entpacken und unterlagen.html in einem aktuellen Browser öffnen.',
    '   Maja.ohmappe auswählen und als Kennwort '+password+' eingeben.',
    '   Alle Kennwörter und Termincodes in dieser Übung sind öffentlich.',
    '2. Im Tagebuch die vier Übungstage, die Pause und zwei Tage ohne Eintrag finden.',
    '3. Unter Gespräch die Frage zum Arbeitstag wählen. Ohne Anlage die Druckvorschau',
    '   prüfen. Auswahl ändern setzt alle Häkchen zurück.',
    '4. Einladung-West.json auswählen. Den Code für West aus Termincodes.txt',
    '   einfügen. Einladung prüfen. Nur die Frage zum Arbeitstag ankreuzen.',
    '5. Terminfrage prüfen und bestätigen. Terminfrage.json speichern, dann die',
    '   Mappe sichern. Nur dieser neue Stand enthält die Zuordnung für den Beleg.',
    '6. testpraxis.html in einem zweiten Fenster öffnen. Nur Terminfrage.json',
    '   an Praxis West übergeben. Zum Test dieselbe Datei zweimal öffnen.',
    '   West hat eine Nachricht, Nord keine. Beleg und Antwort speichern.',
    '7. Im ersten Fenster unter Gespräch → Meine Terminfragen die Dateien',
    '   Beleg.json und Antwort.json nacheinander als verschlüsselten Beleg öffnen.',
    '   Merksatz und nächsten Schritt eintragen. Als besprochen markieren.',
    '   Privat speichern und Mappe sichern. Zwei Fragen bleiben offen.',
    '',
    'Beide HTML-Dateien laufen offline. Die Testpraxis vergisst ihre Eingänge',
    'beim Neuladen. Für eine neue Runde mit den ursprünglichen Dateien beginnen.',
    'Diese Einladungen gehören nur zur Testpraxis. Keine echten Daten eintragen.',
    'Weitere Versuche stehen unter docs/home.md und docs/gespraechsprobe.md.',
  ].join('\n')+'\n')
  for(const name of ['home','tagebuch','praxisfragen','gespraechsprobe','mappenformat']){
    const path='docs/'+name+'.md'
    const text=readFileSync(path,'utf8').replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,label,link)=>
      /^(home|tagebuch|praxisfragen|gespraechsprobe|mappenformat)\.md|^https:/.test(link)?_:label)
    put(path,text)
  }
  for(const path of ['web/home-lab.ts','web/home-fixture.ts','web/portfolio/practice.tsx',
    'scripts/home-kit.mjs','scripts/home-browser.mjs','web/home.test.ts','web/home-diary.test.ts'])
    put('Quellen/'+path,readFileSync(path))
  if(existsSync('output/pdf/OpenHealth-7.0-Papierprobe.pdf')){
    put('Papierprobe.pdf',readFileSync('output/pdf/OpenHealth-7.0-Papierprobe.pdf'))
    put('Quellen/scripts/home-paper.py',readFileSync('scripts/home-paper.py'))
  }
})
