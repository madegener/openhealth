import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {calendarDate} from '../shared/dates.ts'

test('Pilotbetrieb · Umfang, fehlende Nachweise, Prüfregister, frühere Fassungen und Abschluss im Browser',
  {timeout:90000},async t=>{
  const {url,login}=await testServer(t,true,testProvider,true)
  const session=await login()
  const origin=new URL(url).origin
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  t.after(()=>browser.close())
  const context=await browser.newContext({locale:'de-DE',viewport:{width:1360,height:920}})
  const [name,value]=session.cookie.split('=')
  await context.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin) return route.continue()
    errors.push('Externer Abruf')
    return route.abort()
  })
  const page=await context.newPage()
  mkdirSync('output/playwright',{recursive:true})
  const snap=id=>page.screenshot({path:'output/playwright/pilot-'+id+'.png'})
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  const btn=name=>page.getByRole('button',{name,exact:true})
  const click=name=>btn(name).click()
  const dialog=page.getByRole('dialog')
  const field=name=>dialog.locator('[name="'+name+'"]')
  const see=locator=>locator.waitFor({state:'visible'})
  const done=()=>dialog.waitFor({state:'hidden'})
  const fill=async values=>{
    for(const [k,v] of Object.entries(values)) await field(k).fill(v)
  }
  const download=async name=>{
    const ready=page.waitForEvent('download')
    await click(name)
    const file=await ready
    const text=readFileSync(await file.path(),'utf8')
    await file.delete()
    return text
  }
  const probe='Standort West · Testpraxis'
  try{
    await page.goto(origin)
    await see(btn('Pilotbetrieb'))
    await page.keyboard.press('Control+k')
    await page.keyboard.type('Pilotbetrieb')
    await page.keyboard.press('Enter')
    await see(btn('Simulation planen'))
    for(let i=0;i<80;i++){
      await page.keyboard.press('Tab')
      if(await btn('Simulation planen').evaluate(e=>e===document.activeElement)) break
    }
    assert.ok(await btn('Simulation planen').evaluate(e=>e.matches(':focus-visible') && parseInt(getComputedStyle(e).outlineWidth)>0))
    await page.keyboard.press('Enter')
    await see(field('site'))
    await fill({site:probe,purpose:'Terminvergabe im Testteam',allowedData:'Synthetische Termine',
      roles:'Praxisleitung und Behandlung',capacity:'50',existingSystem:'Terminkalender der Testpraxis',
      support:'IT · Mo bis Fr, 8–17 Uhr',fallback:'Formular für den Ersatzbetrieb'})
    await dialog.locator('input[type=checkbox][required]:not([name])').check()
    await click('Entwurf anlegen')
    await see(dialog.getByText(/Mindestens einen Prozess mit/))
    await dialog.getByLabel('Termine',{exact:true}).check()
    await fill({'place-calendar':'OpenHealth · Kalender','owner-calendar':'Praxisleitung'})
    await click('Entwurf anlegen')
    await done()
    await see(page.getByRole('heading',{name:probe}))
    await see(page.getByText('Generalprobe verknüpfen.',{exact:true}))
    assert.equal(await btn('Simulation starten').isEnabled(),false)
    await snap('entwurf')
    await click('Prüfregister')
    await click('Aufnahme, Behandlung und Suche')
    await field('decision').selectOption('verified')
    await fill({feature:'Testaufnahme',purpose:'Erprobung',source:'Fiktives Prüfblatt',version:'1',
      basis:'Synthetische Prüfung',owner:'Leitung',reviewer:'Zweites Testkonto',
      evidence:'Prüfung <img src=x> & Muster',date:calendarDate(),next:'Bei Änderung der Anmeldung'})
    await click('Nachweis speichern')
    await done()
    await see(page.getByText('1 von 7 geklärt',{exact:true}))
    await snap('register')
    await click('Übersicht')
    await click('Umfang bearbeiten')
    await see(dialog.getByText(/bisherigen Einträge bleiben/))
    await field('purpose').fill('Neuer Übungsumfang')
    await dialog.locator('input[type=checkbox][required]:not([name])').check()
    await click('Umfang speichern')
    await done()
    await see(page.getByText('Neuer Übungsumfang',{exact:true}))
    await see(page.getByText('0 von 11 Nachweisen geklärt',{exact:true}))
    await click('Beenden')
    await fill({decision:'Zurückgestellt',handover:'Bisheriger Kalender bleibt führend'})
    await click('Endgültig beenden')
    await done()
    await see(page.locator('.pilot-pill').filter({hasText:'Beendet'}))
    assert.equal(await btn('Simulation starten').count(),0)
    await click('Verlauf und Bericht')
    await page.getByText(/Stand 2 · Prüfregister aktualisiert/).click()
    await see(page.getByText(/Prüfung <img src=x> & Muster/))
    const json=JSON.parse(await download('Bericht als JSON'))
    assert.ok(json.testOnly && json.blockers.length>0)
    assert.equal(json.run.phase,'closed')
    assert.equal(json.run.events.length,4)
    assert.equal(json.run.register.length,0)
    assert.equal(json.run.plan.assignments[0].place,'OpenHealth · Kalender')
    const html=await download('Druckfassung speichern')
    assert.match(html,/Prüfung &lt;img src=x&gt; &amp; Muster/)
    const preview=await context.newPage()
    await preview.setContent(html)
    assert.equal(await preview.locator('script,img,iframe').count(),0)
    await see(preview.getByText('Entscheidungen und frühere Fassungen'))
    await preview.close()
    await click('Abschlussprüfung 1.0')
    await see(page.getByText('Tage in Folge',{exact:true}))
    await click('Wiederanlauf erneut gemessen bearbeiten')
    await field('result').selectOption('yes')
    await fill({owner:'Testbetrieb A',reviewer:'Kontrolle B',reference:'Übung 01 <script>',note:'Probe auf zweitem Gerät',
      lossMinutes:'9',restartMinutes:'241'})
    await click('Prüfvermerk speichern')
    await done()
    await see(page.getByText('Zeitziele verfehlt',{exact:true}))
    await page.locator('.pilot').evaluate(e=>e.scrollTop=0)
    await snap('abschlusspruefung')
    for(const width of [820,430]){
      await page.setViewportSize({width,height:890})
      assert.ok(await page.locator('.pilot').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    }
    await click('Verlauf und Bericht öffnen')
    const report=JSON.parse(await download('Bericht als JSON'))
    assert.equal(report.assessment.productionAllowed,false)
    assert.equal(report.assessment.evidence.find(e=>e.id==='recovery').value.restartMinutes,241)
    assert.match(await download('Druckfassung speichern'),/Übung 01 &lt;script&gt;/)
    await click('Übersicht')
    for(const width of [820,680,430]){
      await page.setViewportSize({width,height:890})
      assert.ok(await page.locator('.pilot').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
      if (width===680) await snap('kompakt')
    }
    assert.deepEqual(errors,[])
  }catch(error){await snap('entwurf-fehler').catch(()=>{});throw error}
})
