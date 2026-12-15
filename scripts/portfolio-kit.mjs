// SPDX-License-Identifier: AGPL-3.0-only
// Build a standalone rehearsal. Never read a running installation or a real key.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {buildKit} from './reader-package.mjs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {portfolioExample} from '../web/portfolio-fixture.ts'
import {emptyFolder,addCopy,verifyCopy,addNote,prepareDelivery,register,loadReceipt,serialize} from '../shared/portfolio.ts'
import {createLock,seal,openFolder} from '../shared/portfolio-lock.ts'

await buildKit('Praxiswechsel',async({put,version,temp,root,files})=>{
  const {appointment,old,report,other,plan,correction}=portfolioExample()
  const names=['01-Termin','02-Plan','03-Bericht-Nord','04-Bericht-Sued','05-Plan-aktuell','06-Berichtigung']
  let folder=emptyFolder()
  for(const [i,c] of [appointment,old,report,other,plan,correction].entries()){
    put('Kopien/'+names[i]+'.json',c.signed)
    const v=await verifyCopy(c.signed)
    if(i<5) folder=addCopy(folder,v,c.fingerprint)
  }
  folder=addNote(folder,{id:crypto.randomUUID(),doc:report.item.id,start:report.item.body.indexOf('23.11.2026'),
    quote:'23.11.2026',kind:'Frage',text:'War der Abschlusstermin nicht einen Tag später?'})
  const recipient='Praxis West'
  const {delivery}=prepareDelivery(folder,recipient,'file',[report.item.id,plan.item.id])
  folder=register(folder,delivery)
  put('lieferung.json',delivery)
  const password='Maja-Testmappe-6'
  const {lock}=await createLock(password)
  const sealed=await seal(folder,lock)
  assert.equal(serialize((await openFolder(sealed,password)).folder),serialize(folder))
  put('Maja.ohmappe',sealed)
  const run=(...args)=>execFileSync('python3',['-B','scripts/portfolio_reader.py',...args],{encoding:'utf8'})
  const deliveryFile=join(root,'lieferung.json')
  assert.ok(run('preview',deliveryFile).includes(files['lieferung.json']))
  for(const [i,doc] of [report,plan].entries()){
    const receipt=join(temp,'beleg'+i+'.json')
    run('receive',deliveryFile,'--state',join(temp,'probe.db'),'--recipient',recipient,
      '--review',files['lieferung.json'],'--trust',report.fingerprint,'--person','maja','--accept',doc.item.id,'--receipt',receipt)
    const received=JSON.parse(readFileSync(receipt,'utf8'))
    assert.equal(received.documents.filter(d=>d.status==='accepted').length,i+1)
    folder=loadReceipt(folder,received)
    put('Empfang/Beleg-'+(i+1)+'.json',received)
  }
  put('Fingerabdruecke.txt','Übungswerte · nur synthetische Quellen\n\nPhysiotherapie Nord\n'+report.fingerprint+
    '\n\nPraxis Süd\n'+other.fingerprint+'\n\nBei der echten Herkunftsprüfung muss der Vergleichswert über einen getrennten Weg vorliegen.\n')
  put('Zuerst lesen.txt',[
    'OpenHealth '+version+'  |  Übung zum Praxiswechsel',
    'Dieses Paket enthält ausschließlich erfundene Angaben.',
    '',
    '1. ZIP entpacken und unterlagen.html in einem aktuellen Browser öffnen.',
    '2. Maja.ohmappe auswählen und als Kennwort '+password+' eingeben.',
    '   Dieses Kennwort ist öffentlich. Die Datei nur für diese Übung verwenden.',
    '3. Die aktuelle Planfassung und den Änderungsgrund in der Zeitleiste finden.',
    '4. Unter Empfang den ersten Beleg aus dem Ordner Empfang einlesen.',
    '   Nach dem Abgleich bestätigen. Der Plan bleibt noch offen.',
    '5. Kopien/06-Berichtigung.json aufnehmen. Unter Weitergeben als Empfänger',
    '   Praxis West eintragen und nur die Berichtigung nachreichen.',
    '6. Unter Empfang Beleg-2.json einlesen. Er bestätigt auch den Plan,',
    '   die separat ausgegebene Berichtigung hat ihre eigene Kennung.',
    '',
    'Die beiden Musterbelege passen ausschließlich zur bereits vermerkten',
    'Ausgabe lieferung.json. Jede neue Ausgabe benötigt ihren eigenen Beleg.',
    'In der Übung unter docs/unterlagenmappe.md können Sie den kompletten',
    'Fall mit einer neuen Mappe und dem Empfangsprogramm selbst durchführen.',
    'Den Reader und alle Beispieldateien nur lokal mit Testdaten nutzen.',
    'Ausgegebene Kopien und Belege sind unverschlüsselt. Kein automatischer Versand.',
  ].join('\n')+'\n')
  put('portfolio_reader.py',readFileSync('scripts/portfolio_reader.py'))
  for(const path of ['docs/unterlagenmappe.md','docs/mappenformat.md','docs/empfangsprogramm.md',
    'docs/mappen-ausgabe.md','docs/wechselprotokoll.md']) {
    const text=readFileSync(path,'utf8').replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,label,link)=>
      link==='../scripts/portfolio_reader.py'?'['+label+'](../portfolio_reader.py)':
      /^(unterlagenmappe|mappenformat|empfangsprogramm|mappen-ausgabe|wechselprotokoll)\.md/.test(link)?_ : label)
    put(path,text)
  }
  put('Quellen/scripts/portfolio-kit.mjs',readFileSync('scripts/portfolio-kit.mjs'))
})
