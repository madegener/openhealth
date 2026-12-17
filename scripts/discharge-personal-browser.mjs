// SPDX-License-Identifier: AGPL-3.0-only
// A clinic projection, a separate reader and the exact printed selection.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createNetwork,overview,run} from '../shared/discharge.ts'
import {evidenceSteps} from '../shared/discharge-evidence.ts'
import {visitTimes} from '../shared/discharge-exchange.ts'
import {openPersonalFile,sealOverview} from '../shared/discharge-personal.ts'

test('Persönliche Entlassung · Sprache, Freigabe, Offline-Auszug, Tastatur und Korrektur',{timeout:90000},async t=>{
  const engine=process.env.DISCHARGE_READER_ENGINE||'chromium'
  const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await pw[engine].launch({headless:true,channel:process.env.BROWSER_CHANNEL,executablePath:process.env.DISCHARGE_READER_EXE})
  t.after(()=>browser.close())
  t.diagnostic(engine+' '+browser.version())
  const p=await browser.newPage({locale:'de-DE',timezoneId:'America/New_York',viewport:{width:1200,height:940},hasTouch:true})
  const issues=[]
  p.setDefaultTimeout(9000)
  p.on('request',req=>{if(!req.url().startsWith('file:'))issues.push(req.url())})
  p.on('pageerror',err=>issues.push(err.message))
  await p.context().setOffline(true)
  await p.clock.install({time:new Date('2027-01-20T10:00:00Z')})
  await p.goto(pathToFileURL(resolve(process.env.DISCHARGE_TEST_KIT||'dist/client','uebersicht.html')).href)
  const button=name=>p.getByRole('button',{name,exact:true})
  const click=name=>button(name).click()
  const check=name=>p.getByRole('checkbox',{name}).check()
  const visible=text=>p.getByText(text,{exact:true}).first().waitFor()
  const body=()=>p.locator('body').innerText()
  const fit=async width=>{
    await p.setViewportSize({width,height:920})
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Breite '+width)
  }
  async function shot(selector,name){
    if(engine!=='chromium'||process.env.DISCHARGE_NO_IMAGES==='1')return
    await mkdir('output/playwright',{recursive:true})
    await p.locator(selector).screenshot({path:'output/playwright/entlassung-'+name+'.png'})
  }
  const pass='Lea-Testuebersicht-9',other='Eigener-Auszug-9'
  async function load(raw,password=pass){
    await p.getByLabel('Verschlüsselte Datei').setInputFiles({
      name:'probe.'+(password===other?'ohhilfe':'ohsicht'),mimeType:'application/octet-stream',buffer:Buffer.from(raw),
    })
    await p.getByLabel('Kennwort',{exact:true}).fill(password)
    await p.keyboard.press('Enter')
  }
  const locked=async()=>{
    await button('Datei öffnen').waitFor()
    assert.doesNotMatch(await p.locator('main').textContent(),/Lea |Hafen|1992|KLINIK-H9|Testeinheiten|PLAN-H9|Pflege Süd|pfleg[e-]|Quadrat/)
    assert.equal(await p.locator('input[type=password]').inputValue(),'')
    assert.equal(await p.locator('.dx-print').count(),0)
  }
  let net=run(createNetwork(),'hospital',{type:'start'})
  const perform=(role,command)=>{net=run(net,role,command)}
  const snapshot=()=>sealOverview(overview(net.hospital),pass)
  const old=await snapshot()
  perform('practice',{type:'accept',topic:'lab'})
  perform('practice',{type:'accept',topic:'plan'})
  perform('careA',{type:'return',topic:'visit',reason:'Keine Kapazität'})
  perform('hospital',{type:'request',topic:'visit',target:'careB'})
  perform('careB',{type:'accept',topic:'visit',at:visitTimes[0]})
  perform('hospital',{type:'confirmVisit'})
  perform('hospital',{type:'report',version:2})
  const active=await snapshot()
  for(const {station,action} of evidenceSteps.slice(0,8))perform(station,{type:'evidence',action})
  const first=await snapshot()
  perform('practice',{type:'offerShift'})
  perform('practice',{type:'takeShift'})
  perform('lab',{type:'evidence',action:evidenceSteps[8].action})
  const correction=await snapshot()
  async function replace(raw){
    await click('Neuen Stand laden')
    await load(raw)
    await check(/Person, Quelle und neuen Stand/)
    await click('Stand übernehmen')
    await visible('Nach der Entlassung')
  }
  await locked()
  await load(active,'Dies-ist-ein-falsches-Kennwort')
  await p.getByRole('alert').waitFor()
  await locked()
  await load(active)
  await visible('2 von 3 offen')
  for(const text of ['15.01.2027, 09:00','KLINIK-H9','TEST-H9-41','15.01.2027, 16:00','18.01.2027, 14:00','Pflege Süd'])
    assert.ok((await body()).includes(text),text)
  await shot('.dx>.wrap.screen:not(nav)','uebersicht')
  await button('English').press('Enter')
  await visible('After discharge')
  await visible('Translation unavailable · German original')
  assert.match(await body(),/Language pack en-1\.0\.0 · Country profile DE-Organisation 1\.0\.0/)
  for(const text of ['15.01.2027, 09:00','KLINIK-H9','TEST-H9-41','15.01.2027, 16:00','18.01.2027, 14:00','Pflege Süd'])
    assert.ok((await body()).includes(text),text)
  await button('Deutsch').tap()
  await click('Notfallübersicht')
  assert.equal(await button('Vorschau anzeigen').isDisabled(),true)
  await check(/Lea Testfall/)
  await check(/Praxis am Markt/)
  await check(/Erster Pflegebesuch/)
  await click('Vorschau anzeigen')
  await visible('Vorschau der Ausgabe')
  assert.equal(await button('Drucken oder PDF sichern').isDisabled(),true)
  await p.emulateMedia({media:'print'})
  assert.doesNotMatch(await body(),/Lea |Praxis am Markt|Hafen|Testfall|PLAN-H9/)
  await p.emulateMedia({media:'screen'})
  await shot('.dx>.wrap.screen:not(nav)','notfall')
  await check(/alle Angaben, Empfänger/)
  await p.emulateMedia({media:'print'})
  assert.match(await body(),/Widerspruch im Plan/)
  assert.match(await body(),/20\.01\.2027, 11:/)
  assert.doesNotMatch(await body(),/Pflege Süd|TEST-H9-41|Testpräparat|Quadrat|Testeinheiten|Kennwort/)
  if(engine==='chromium'){
    const pdf=await p.pdf({format:'A4',preferCSSPageSize:true,displayHeaderFooter:false})
    assert.equal(pdf.slice(0,4).toString(),'%PDF')
    if(process.env.DISCHARGE_PAPER==='1'){
      await mkdir('output/pdf',{recursive:true})
      await writeFile('output/pdf/OpenHealth-9.0-Notfallbeispiel.pdf',pdf)
    }
  }
  await p.emulateMedia({media:'screen'})
  await check(/alle Angaben, Empfänger/)
  await p.getByLabel('Kennwort für den Auszug').fill(other)
  await p.getByLabel('Kennwort wiederholen').fill(other)
  const waiting=p.waitForEvent('download')
  await click('Auszug speichern')
  const file=await waiting
  assert.equal(file.suggestedFilename(),'Auszug.ohhilfe')
  const encrypted=await readFile(await file.path(),'utf8')
  const card=await openPersonalFile(encrypted,other)
  assert.equal(card.planConflict,2)
  assert.deepEqual(card.rows.map(f=>f.kind),['identity','contact','visit'])
  assert.doesNotMatch(JSON.stringify(card),/careB|TEST-H9-41|Testpräparat|tasks|caseId|due/)
  await click('Neuen Stand laden')
  await load(old)
  await p.getByRole('alert').waitFor()
  await load(await sealOverview({...overview(net.hospital),caseId:crypto.randomUUID()},pass))
  await p.getByRole('alert').waitFor()
  await click('Übersicht')
  await replace(first)
  await visible('0 von 3 offen')
  await visible('7 Testeinheiten')
  await click('English')
  await visible('7 Testeinheiten')
  assert.match(await body(),/BEF-H9-1/)
  await click('Deutsch')
  await click('Notfallübersicht')
  await check(/Testbefund/)
  await click('Vorschau anzeigen')
  await check(/alle Angaben, Empfänger/)
  await replace(correction)
  await visible('1 von 3 offen')
  await visible('Berichtigung offen')
  assert.doesNotMatch(await body(),/7 Testeinheiten/)
  assert.match(await body(),/Spätdienst/)
  await click('Notfallübersicht')
  assert.equal(await p.locator('input:checked').count(),0)
  assert.equal(await p.getByRole('checkbox',{name:/Testbefund/}).count(),0)
  await check(/Praxis am Markt/)
  await click('Vorschau anzeigen')
  await check(/alle Angaben, Empfänger/)
  await p.clock.fastForward(302000)
  await locked()
  await load(encrypted,other)
  await visible('Erhaltener Auszug')
  await click('Große Schrift')
  for(const width of [1024,768,375])await fit(width)
  await check(/alle Angaben, Empfänger/)
  await button('Sperren').press('Enter')
  await locked()
  await load(encrypted,other)
  await visible('Erhaltener Auszug')
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})))
  await locked()
  assert.deepEqual(issues,[])
})
