// SPDX-License-Identifier: AGPL-3.0-only
// Drive two separate browser contexts with offline networking. Only the
// reviewed comparison file crosses the desk boundary.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {catalogue} from '../web/country-data.ts'
import {compareReceipts,issueReceipt,receiptDifferences,referenceSeries} from '../shared/country-lab.ts'

test('Landesmodule · zwei Praxen, Sprachwechsel, Gegenprobe, Übergabe und Wiederanlauf ohne Netz',{timeout:120000},async t=>{
  const engine=process.env.COUNTRY_ENGINE||'chromium'
  const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await pw[engine].launch({headless:true,channel:process.env.BROWSER_CHANNEL,executablePath:process.env.COUNTRY_READER_EXE})
  t.after(()=>browser.close())
  t.diagnostic(engine+' '+browser.version())
  const kit=process.env.COUNTRY_TEST_KIT
  const url=pathToFileURL(resolve(kit||'dist/client','landesmodule.html')).href
  const all=await catalogue(),issues=[]
  async function desk(timezoneId){
    const p=await browser.newPage({locale:'de-DE',timezoneId,viewport:{width:1250,height:940},hasTouch:true})
    p.setDefaultTimeout(7500)
    await p.context().setOffline(true)
    p.on('request',req=>{if(!req.url().startsWith('file:'))issues.push(req.url())})
    p.on('pageerror',err=>issues.push(err.message))
    await p.goto(url)
    return p
  }
  const a=await desk('America/New_York'),b=await desk('Asia/Tokyo')
  const button=(p,name)=>p.getByRole('button',{name,exact:true})
  const click=(p,name)=>button(p,name).click()
  const check=(p,name)=>p.getByRole('checkbox',{name}).check()
  const text=p=>p.locator('body').innerText()
  const visible=(p,value)=>p.getByText(value,{exact:true}).first().waitFor()
  async function shot(p,selector,title){
    if(process.env.COUNTRY_NO_IMAGES||engine!=='chromium')return
    await mkdir('output/playwright',{recursive:true})
    await p.locator(selector).screenshot({path:'output/playwright/landesmodule-'+title+'.png'})
  }
  async function widths(p){
    for(const width of [320,375,768,1024,1250]){
      await p.setViewportSize({width,height:940})
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Überbreite bei '+width)
    }
  }
  async function download(p,name){
    const [item]=await Promise.all([p.waitForEvent('download'),click(p,name)])
    const file={name:item.suggestedFilename(),mimeType:'application/json',buffer:await readFile(await item.path())}
    await item.delete()
    return file
  }
  const value=file=>JSON.parse(file.buffer.toString())
  const file=(name,object)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(object))})
  const upload=(p,label,input)=>p.getByLabel(label).setInputFiles(input)
  async function approve(p,transfer=false){
    const submit=button(p,'Freigeben')
    assert.ok(await submit.isDisabled())
    await check(p,/Regeln, Kontakt/)
    if(transfer){
      assert.ok(await submit.isDisabled())
      await check(p,/Zuständiges Team/)
    }
    await submit.click()
  }
  async function work(p,c){
    const region=all[c][0].profile.name
    await button(p,region).press('Enter')
    await click(p,'Serie planen')
    assert.equal(await p.locator('.line').count(),6)
    await click(p,'Termin absagen')
    await click(p,'Ersatz einplanen')
    assert.equal(await p.locator('.line').count(),7)
    assert.equal(await p.locator('.cancelled').count(),1)
    for(let i=0;i<3;i++)await click(p,'Sitzung bestätigen')
    assert.equal(await p.locator('.confirmed').count(),3)
    const snapshot=await p.locator('.line b').allTextContents()
    const before=value(await download(p,'Stand sichern'))
    await button(p,'English').tap()
    await visible(p,'Review rule change')
    assert.deepEqual(await p.locator('.line b').allTextContents(),snapshot)
    assert.deepEqual(value(await download(p,'Save session')),before)
    const english=await text(p)
    assert.ok(english.includes(c+'-0042'))
    assert.match(english,c==='DE'?/10:00/:/09:00/)
    assert.match(english,c==='DE'?/1,50 h/:/1\.50 h/)
    await click(p,'Deutsch')
    await widths(p)
    await click(p,'Regelwechsel prüfen')
    if(c==='XZ'){
      await p.getByText(/Statt der eingebauten Fassung/).click()
      await upload(p,'Landespaket auswählen',file('falsch.ohland',all.DE[1].data))
      await p.getByRole('alert').waitFor()
      await check(p,/Regeln, Kontakt/)
      assert.ok(await button(p,'Freigeben').isDisabled())
      await click(p,'Abbrechen')
      await click(p,'Regelwechsel prüfen')
      await p.getByText(/Statt der eingebauten Fassung/).click()
      await upload(p,'Landespaket auswählen',kit?join(kit,'Module','XZ-1.1.0.ohland'):file('XZ-1.1.0.ohland',all.XZ[1].data))
      await visible(p,'Datei entspricht der geprüften Fassung')
    }
    await approve(p)
    for(let i=0;i<3;i++)await click(p,'Sitzung bestätigen')
    await visible(p,'Beleg erstellen')
    assert.equal(await p.locator('.confirmed').count(),6)
    if(c==='DE')await shot(p,'.content','serie')
    await click(p,'Beleg erstellen')
    await widths(p)
    const receipt=value(await download(p,'Testbeleg speichern'))
    assert.deepEqual(receipt,issueReceipt(all[c][1].profile,referenceSeries()))
    await p.emulateMedia({media:'print'})
    assert.doesNotMatch(await text(p),/Stand sichern|Nora Testfall|Prüfergebnis/)
    assert.match(await text(p),/180 min/)
    await p.emulateMedia({media:'screen'})
    await click(p,'Vergleich')
    const result=await download(p,'Prüfergebnis speichern')
    assert.doesNotMatch(result.buffer.toString(),/Nora|Testfall|Probeweg|0042|\.invalid|Team/)
    if(kit)assert.deepEqual(value(result),JSON.parse(await readFile(join(kit,'Ergebnisse',c+'.ohvergleich'),'utf8')))
    return {result,receipt}
  }
  await widths(a)
  const de=await work(a,'DE'),xz=await work(b,'XZ')
  assert.deepEqual(compareReceipts(de.receipt,xz.receipt),receiptDifferences)
  await upload(a,/Prüfergebnis einlesen/,de.result)
  await a.getByRole('alert').waitFor()
  await upload(a,/Prüfergebnis einlesen/,xz.result)
  await a.getByText(/Nur erwartete Unterschiede/).waitFor()
  await widths(a)
  await shot(a,'.compare','vergleich')
  await upload(b,/Prüfergebnis einlesen/,de.result)
  await b.getByText(/Nur erwartete Unterschiede/).waitFor()
  await upload(b,/Prüfergebnis einlesen/,file('falsch.ohvergleich',{...value(de.result),totalMinutes:181}))
  await b.getByRole('alert').waitFor()
  assert.equal(await b.getByText(/Nur erwartete Unterschiede/).count(),0)
  await click(b,'Pflegewechsel')
  await click(b,'Korrektur prüfen')
  await widths(b)
  await shot(b,'.review','wechsel')
  await approve(b,true)
  await visible(b,'Team C · Insel Auen 1.1.1')
  await click(b,'Beleg')
  assert.deepEqual(value(await download(b,'Testbeleg speichern')),xz.receipt)
  await click(b,'Vorschau 1.1.1')
  assert.match(await text(b),/Inselkennung XZ-0042/)
  assert.deepEqual(value(await download(b,'Testbeleg speichern')),issueReceipt(all.XZ[2].profile,referenceSeries()))
  const backup=await download(b,'Stand sichern')
  await click(b,'Schließen')
  await click(b,'Übung schließen')
  await upload(b,'Gespeicherten Stand öffnen',backup)
  await click(b,'Pflegewechsel')
  await visible(b,'Team C · Insel Auen 1.1.1')
  await click(b,'Rückwechsel prüfen')
  await check(b,/Regeln, Kontakt/)
  await check(b,/Zuständiges Team/)
  await click(b,'Vorversion wiederherstellen')
  await visible(b,'Team B · Insel Auen 1.1.0')
  await click(b,'Beleg')
  assert.deepEqual(value(await download(b,'Testbeleg speichern')),xz.receipt)
  await click(a,'Beleg')
  assert.deepEqual(value(await download(a,'Testbeleg speichern')),de.receipt)
  assert.deepEqual(issues,[])
})
