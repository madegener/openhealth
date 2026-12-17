// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {buildKit} from './reader-package.mjs'
import {standalone} from '../web/portfolio/build.ts'
import {householdExample,password} from '../web/household-fixture.ts'
import {createLock,openFolder,seal} from '../shared/portfolio-lock.ts'
import {cancelled,moved,proposal,readRule} from '../shared/household-rules.ts'
import {bind,planFor,receiveAppointment} from '../shared/household.ts'

await buildKit('Haushalt',async({put,version})=>{
  const folder=householdExample()
  const raw=await seal(folder,(await createLock(password)).lock)
  assert.deepEqual((await openFolder(raw,password)).folder,folder)
  put('Maja.ohmappe',raw)
  put('01-Vorschlag.json',proposal)
  put('02-Umbuchung.json',moved)
  put('03-Absage.json',cancelled)
  const rule=readFileSync('docs/examples/abfahrtsregel.json')
  assert.deepEqual(readRule(JSON.parse(rule)),folder.household.rule)
  put('Abfahrtsregel.json',rule)
  // Second channel receives only a neutral signal. It has no access to A.
  const second=bind(receiveAppointment(folder.household,moved),{light:true,button:true})
  put('Kanal-B.json',planFor(second,[second.appointments[0].signal.id]))
  for(const [name,entry] of [['anzeige','screen'],['begleitung','companion']])
    put(name+'.html',await standalone('web',entry))
  put('Zuerst lesen.txt',[
    'OpenHealth Home · '+version+' · Nur mit erfundenen Daten üben',
    '',
    '1. ZIP entpacken und unterlagen.html in einem aktuellen Browser öffnen.',
    '   Maja.ohmappe wählen und das öffentliche Kennwort '+password+' eingeben.',
    '2. Unter Haushalt → Tagesplan die Abfahrt um 10 Uhr und die Abholung prüfen.',
    '   Regeln → Regel prüfen zeigt den Ausgang der Probe ohne Gerätezugriff.',
    '3. Im Tagesplan 01-Vorschlag.json öffnen. Zeit und Stand prüfen und übernehmen.',
    '   Die Buchung bleibt bei 10:30 Uhr. Mit 02-Umbuchung.json wiederholen.',
    '   Erst jetzt verschiebt sich die Buchung auf 11:30 Uhr und die Fahrt auf 11 Uhr.',
    '4. Unter Fahrt organisieren den Bruder erneut anfragen. Die Angaben vorab',
    '   prüfen. Für den Austausch mit einem zweiten Gerät begleitung.html verwenden.',
    '   Die Mappe und das Kennwort bleiben bei der ersten Person.',
    '5. Mappe sichern und den neuesten Stand prüfen. 03-Absage.json beendet die',
    '   Buchung. Eine reine Fahrtabsage lässt den Termin bestehen.',
    '',
    'Für die zweite Runde mit der ursprünglichen Maja.ohmappe beginnen.',
    'Den Ausfall mit anzeige.html und der Übungsuhr nach docs/haushalt.md testen.',
    'Die Übungsuhr gilt nur in der Testanzeige. Kanal-B.json ist eine optionale',
    'zweite Person. Alte Pläne vor einer Änderung anhalten und persönlich ersetzen.',
    '',
    'Alle drei HTML-Dateien funktionieren lokal ohne Netz. Keinen echten Zugang',
    'und keine echten Daten verwenden. Signale und Termindateien sind lesbar.',
    'Die Quellen im Ordner Quellen sind für den Neubau der drei Leser und die',
    'optionale Adapterprobe bestimmt. Praxisserver und SDK sind separate Pakete.',
    'Die Artikel im Ordner docs enthalten auch Anleitungen für diese Pakete.',
  ].join('\n')+'\n')
  const docs=['haushalt','haussteuerung','terminabgleich','begleitung','sdk-werkstatt','mappenformat']
  for(const name of docs){
    const path='docs/'+name+'.md'
    const text=readFileSync(path,'utf8').replace(/\[([^\]]+)\]\(([^)]+)\)/g,(link,label,target)=>
      docs.includes(target.split('.md')[0])||target.startsWith('https:')?link:label)
    put(path,text)
  }
  for(const path of ['web/home-fixture.ts','web/household-fixture.ts','web/portfolio/companion.tsx','web/portfolio/screen.tsx',
    'scripts/household-kit.mjs','scripts/household-browser.mjs','scripts/household-rides-browser.mjs',
    'scripts/household-bridge.mjs','scripts/household-bridge-test.mjs','scripts/household-bridge-ha.mjs',
    'web/household.test.ts','web/household-bridge.test.ts','web/household-rides.test.ts','docs/examples/abfahrtsregel.json'])
    put('Quellen/'+path,readFileSync(path))
})
