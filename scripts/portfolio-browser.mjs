// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {portfolioExample} from '../web/portfolio-fixture.ts'

test('Praxiswechsel · vom Offline-Leser zur getrennten Empfangspraxis und zurück',{timeout:85000},async t=>{
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  const tmp=await mkdtemp(join(tmpdir(),'oh-wechsel-'))
  t.after(async()=>{await browser.close();await rm(tmp,{recursive:true,force:true})})
  const page=await browser.newPage({locale:'de-DE',viewport:{width:1250,height:940}})
  page.setDefaultTimeout(5400)
  const requests=[],errors=[]
  page.on('request',req=>{if(!req.url().startsWith('file:'))requests.push(req.url())})
  page.on('pageerror',err=>errors.push(err.message))
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/client/unterlagen.html')).href)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const check=()=>page.locator('form input[type=checkbox]').check()
  const show=async name=>{
    await mkdir('output/playwright',{recursive:true})
    await page.screenshot({path:'output/playwright/portfolio-'+name+'.png',fullPage:true})
  }
  const download=async name=>{
    const event=page.waitForEvent('download')
    await click(name)
    const result=await event
    const text=await readFile(await result.path(),'utf8')
    return {text,name:result.suggestedFilename()}
  }
  const {appointment,old,report,other,plan,correction}=portfolioExample()
  const add=async c=>{
    await click('Kopie hinzufügen')
    await page.getByLabel('Kopie der Praxis').setInputFiles({name:'Kopie.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(c.signed))})
    await page.getByText('Signatur technisch geprüft').waitFor()
    if(c===appointment||c===other) await page.getByLabel('Fingerabdruck der Praxis').fill(c.fingerprint)
    await check()
    await click('In die Mappe aufnehmen')
    await page.getByRole('article').getByRole('heading',{name:c.item.title,exact:true}).waitFor()
  }
  await click('Neue Mappe')
  const pass='durchgehende Laborprüfung'
  await page.getByLabel('Kennwort',{exact:true}).fill(pass)
  await page.getByLabel('Kennwort wiederholen').fill(pass)
  await click('Verschlüsselung einrichten')
  const recovery=await page.locator('.key').innerText()
  await check();await click('Zur Mappe')
  for(const copy of [appointment,old,report,other,plan])await add(copy)
  await show('timeline')
  await page.getByRole('button',{name:/Abschlussbericht Physiotherapie Nord/}).click()
  await page.locator('summary').filter({hasText:'Frage oder Hinweis'}).click()
  await page.getByLabel('Oder eine Zeile auswählen').selectOption('1')
  await page.getByLabel('Meine Angabe').fill('Meine private Frage zum falschen Datum.')
  await click('Privat ablegen')
  await click('Rückfrage vorbereiten')
  await check()
  const question=await download('Rückfrage speichern')
  assert.match(question.text,/23\.11\.2026/)
  assert.match(question.text,/Meine private Frage/)
  await page.emulateMedia({media:'print'})
  const print=await page.locator('body').innerText()
  assert.match(print,/Aktueller Plan/)
  assert.match(print,/Übungskarte für zu Hause/)
  assert.doesNotMatch(print,/Meine private Frage/)
  await page.emulateMedia({media:'screen'})
  const saved=await download('Mappe sichern')
  assert.doesNotMatch(saved.text,/Testfall|Nord|private Frage/)
  await click('Sperren')
  await page.getByLabel('Kennwort',{exact:true}).fill(pass)
  await click('Mappe öffnen')
  await page.getByText('Meine Zeitleiste',{exact:true}).waitFor()
  await page.reload()
  await click('Wiederherstellen')
  await page.getByLabel('Verschlüsselte Mappe').setInputFiles({name:saved.name,mimeType:'application/octet-stream',buffer:Buffer.from(saved.text)})
  await page.getByLabel('Wiederherstellungsschlüssel').fill(recovery)
  await click('Mappe öffnen')
  await page.getByText('Meine Zeitleiste',{exact:true}).waitFor()
  await page.setViewportSize({width:375,height:820})
  await click('Große Schrift')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await click('Große Schrift')
  await page.setViewportSize({width:1250,height:940})
  const preview=async(later=false,paper=false)=>{
    await click('Weitergeben')
    await page.getByLabel('Empfänger',{exact:true}).fill('Praxis West')
    if(paper)await page.getByLabel('Ausgabeweg').selectOption('paper')
    if(later)await page.getByRole('checkbox',{name:/Separat nachreichen/}).check()
    else {
      await page.getByRole('checkbox',{name:/Abschlussbericht Physiotherapie Nord/}).check()
      await page.getByRole('checkbox',{name:/Übungsplan Physiotherapie Nord.*Fassung 2/}).check()
    }
    await click('Vorschau prüfen')
  }
  await preview()
  await page.getByText('2 Unterlagen für Praxis West').waitFor()
  await show('preview')
  await check()
  await page.getByLabel('Empfänger',{exact:true}).fill('Geänderte Auswahl')
  assert.equal(await page.getByText('Übergabe herunterladen').count(),0)
  await preview()
  await check()
  const batch=await download('Übergabe herunterladen')
  const readable=await download('Lesefassung speichern')
  const docs=JSON.parse(batch.text).documents
  assert.deepEqual(docs,[report.signed,plan.signed])
  for(const data of [readable.text,batch.name,readable.name,batch.text,...docs.map(d=>Buffer.from(d.data,'base64').toString())])
    assert.doesNotMatch(data,/private Frage|Interner Vergleich|Süd|Übungskarte A|Gruppenmitglied/)
  const cli=(...args)=>execFileSync('python3',['-B','scripts/portfolio_reader.py',...args],{encoding:'utf8'})
  const state=['--state',join(tmp,'praxis.db')]
  let sequence=0
  async function send(batch,accepted) {
    const file=join(tmp,'out-'+(++sequence)+'.json'),receipt=join(tmp,'beleg-'+sequence+'.json')
    await writeFile(file,batch.text)
    const review=createHash('sha256').update(batch.text).digest('hex')
    assert.ok(cli('preview',file).includes(review))
    cli('receive',file,...state,'--review',review,'--trust',report.fingerprint,'--recipient','Praxis West',
      '--person','maja',...accepted.flatMap(d=>['--accept',d.item.id]),'--receipt',receipt)
    return receipt
  }
  async function confirm(file){
    await click('Empfang')
    await page.getByLabel('Beleg einlesen').setInputFiles(file)
    await check();await click('Beleg bestätigen')
  }
  await click('Empfang')
  await page.getByText('Empfang unbestätigt').waitFor()
  const receipt=await send(batch,[report])
  await confirm(receipt)
  await page.getByText('2 eingegangen · 1 übernommen · 1 offen').waitFor()
  await page.getByLabel('Beleg einlesen').setInputFiles(receipt)
  await page.getByText(/bereits erfasst oder älter/).waitFor()
  await add(correction)
  await preview(true)
  await check()
  const supplement=await download('Übergabe herunterladen')
  assert.deepEqual(JSON.parse(supplement.text).documents,[correction.signed])
  await confirm(await send(supplement,[correction]))
  await confirm(await send(batch,[plan]))
  await page.getByText('2 eingegangen · 2 übernommen · 0 offen').waitFor()
  await show('receipts')
  assert.match(cli('show',...state,'--person','maja'),/2 Unterlagen · 1 Berichtigung/)
  await preview(false,true)
  await page.emulateMedia({media:'print'})
  assert.doesNotMatch(await page.locator('body').innerText(),/Testfall/)
  await page.emulateMedia({media:'screen'})
  await check();await click('Übergabe drucken')
  await page.emulateMedia({media:'print'})
  const paper=await page.locator('body').innerText()
  assert.match(paper,/Papierempfang/)
  assert.doesNotMatch(paper,/Süd|private Frage/)
  const pdf=await page.pdf({format:'A4',margin:{top:'16mm',bottom:'16mm',left:'20mm',right:'20mm'}})
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,1,'Der Musterfall soll auf einem Blatt Platz finden.')
  const ref=paper.match(/Ausgabe ([\da-f-]{36})/)[1]
  assert.notEqual(ref,JSON.parse(batch.text).id)
  const paperFile=join(tmp,'papier.json')
  cli('paper',...state,'--recipient','Praxis West','--delivery',ref,
    ...[report,plan,correction].flatMap(d=>['--document',d.item.id]),'--paper-confirmed','--receipt',paperFile,'--confirmation',join(tmp,'papier.txt'))
  await page.emulateMedia({media:'screen'})
  await confirm(paperFile)
  await page.getByText('3 eingegangen · 0 übernommen · 3 offen').waitFor()
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
})
