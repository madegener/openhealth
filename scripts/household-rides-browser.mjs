// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {householdExample,password} from '../web/household-fixture.ts'
import {receiveAppointment,trips} from '../shared/household.ts'
import {moved} from '../shared/household-rules.ts'
import {receiveInvitation,sendInvitation,sendReply,syncRides} from '../shared/household-rides.ts'
import {createLock,seal} from '../shared/portfolio-lock.ts'

test('Begleitung · Ersatz, Absage und freiwillige Zeitfenster zwischen zwei getrennten Offline-Lesern',{timeout:85000},async t=>{
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.close())
  const requests=[],errors=[]
  async function offline(name,width){
    const c=await browser.newContext({locale:'de-DE',timezoneId:'Europe/Berlin',viewport:{width,height:925}})
    c.on('request',req=>{if(!req.url().startsWith('file:'))requests.push(req.url())})
    c.on('weberror',err=>errors.push(err.error().message))
    c.setDefaultTimeout(7500)
    await c.setOffline(true)
    const page=await c.newPage()
    await page.goto(pathToFileURL(resolve(process.env.RIDES_TEST_BUILD||'dist/client',name+'.html')).href)
    return page
  }
  const p=await offline('unterlagen',1230)
  const q=await offline('begleitung',375)
  const button=(name,page=p)=>page.getByRole('button',{name,exact:true})
  const click=(name,page=p)=>button(name,page).click()
  const check=(name,page=p)=>page.getByRole('checkbox',{name}).check()
  const upload=(label,content,page=p,name='Probe.json')=>page.getByLabel(label).setInputFiles({
    name,mimeType:'application/octet-stream',buffer:Buffer.from(typeof content==='string'?content:JSON.stringify(content)),
  })
  async function download(trigger,name,page=p){
    const event=page.waitForEvent('download')
    await click(trigger,page)
    const result=await event
    assert.equal(result.suggestedFilename(),name)
    return JSON.parse(await readFile(await result.path(),'utf8'))
  }
  const mobile=async page=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const shot=async(name,page=p)=>{
    await mkdir('output/playwright',{recursive:true})
    await page.locator(page===p?'.ride-actions':'.wrap').screenshot({path:'output/playwright/household-'+name+'.png'})
  }
  async function ask(){
    await check(/genau diese Angaben/)
    const file=await download('Anfrage speichern','Anfrage.json')
    await click('Übergabecode anzeigen',p.locator('.ride-actions .pair'))
    const code=await p.locator('.ride-actions .pair code.key').innerText()
    await click('Code ausblenden')
    return {file,code}
  }
  async function open({file,code}){
    await upload('Datei für die Begleitung',file,q)
    await q.getByLabel('Übergabecode').fill(code)
    await click('Datei öffnen',q)
  }
  async function answer(){
    await check(/diese Antwort/,q)
    const file=await download('Antwort speichern','Antwort.json',q)
    await click('Fertig',q)
    await upload('Antwort der Begleitperson',file)
  }
  async function request(person){
    await p.getByLabel('Begleitperson').fill(person)
    await p.getByLabel('Treffpunkt').fill('Am Tor')
    await click('Anfrage prüfen')
    await p.getByText('Kannst du mich abholen?').waitFor()
  }
  const folder=householdExample()
  const first={...folder.rides.rides[0],status:'pending',via:undefined}
  const firstFile=await sendInvitation(first)
  const prior=await sendReply(await receiveInvitation(firstFile,first.code),{kind:'decision',answer:'accepted'})
  folder.household=receiveAppointment(folder.household,moved)
  folder.rides=syncRides(folder.rides,trips(folder.household))
  const raw=await seal(folder,(await createLock(password)).lock)
  await upload('Verschlüsselte Mappe',raw,p,'Test.ohmappe')
  await p.getByLabel('Kennwort',{exact:true}).fill(password)
  await click('Mappe öffnen')
  await click('Begleitung')
  await p.getByText('Alte Abholung entfällt').waitFor()
  await p.getByText('Absage für diese Abholung vorbereiten').click()
  await check(/Nur für Bruder/)
  const withdrawal=await download('Absage speichern','Absage.json')
  await open({file:withdrawal,code:first.code})
  await q.getByText('Diese Abholung entfällt.').waitFor()
  assert.equal(await button('Zusagen',q).count(),0)
  await click('Schließen',q)
  await open({file:firstFile,code:first.code})
  await q.getByText('Diese Anfrage wurde aufgehoben.').waitFor()
  await p.getByText('Absage für diese Abholung vorbereiten').click()
  await request('Bruder')
  await shot('rides')
  await click('Anfrage speichern')
  assert.ok(await p.getByRole('checkbox',{name:/genau diese Angaben/}).evaluate(el=>!el.validity.valid))
  const ride=await ask()
  assert.deepEqual((await receiveInvitation(ride.file,ride.code)).request,
    {kind:'pickup',day:'2026-12-18',time:'11:00',point:'Am Tor'})
  await upload('Antwort der Begleitperson',prior)
  await p.getByText(/anderen oder früheren Anfrage/).waitFor()
  await open(ride)
  await button('Zusagen',q).waitFor()
  await click('Große Schrift',q)
  await mobile(q)
  await shot('companion',q)
  await click('Zusagen',q)
  await answer()
  await p.getByText('Abholung zugesagt').waitFor()
  await open(ride)
  await click('Absagen',q)
  await answer()
  await p.getByText('Abgesagt',{exact:true}).waitFor()
  await request('Ersatz')
  await check(/genau diese Angaben/)
  await click('Persönlich anfragen')
  await p.getByText('Persönliche Absprache eintragen').click()
  await check(/diese Abholung mit Ersatz/)
  await click('Zusage eintragen')
  await p.getByText('Abholung zugesagt').waitFor()
  await p.getByText('Fahrt aufheben oder Ersatz anfragen').click()
  await check(/Nur diese Fahrt aufheben/)
  await click('Fahrt aufheben')
  await p.getByText('Fahrt aufgehoben',{exact:true}).first().waitFor()
  await click('Zeitfenster')
  await p.getByText('Vergleich beenden').click()
  await check(/Diese Zeitfenster/)
  await click('Vergleich entfernen')
  await p.getByLabel('Begleitperson').fill('Nachbar')
  await p.getByLabel('Von 1').fill('10:00')
  await p.getByLabel('Bis 1').fill('12:00')
  await click('Zeitvergleich prüfen')
  const times=await ask()
  assert.deepEqual((await receiveInvitation(times.file,times.code)).request,{kind:'availability',day:'2026-12-18'})
  await open(times)
  await q.getByLabel('Von 1').fill('11:00')
  await q.getByLabel('Bis 1').fill('13:00')
  await mobile(q)
  await click('Zeitfenster prüfen',q)
  await answer()
  await p.getByLabel('Wunsch ab').fill('11:15')
  await click('Terminwunsch prüfen')
  await p.getByText('Vorschau für den Empfang').waitFor()
  await shot('windows')
  await p.setViewportSize({width:375,height:812})
  await mobile(p)
  await check(/diesen Zeitraum/)
  assert.deepEqual(await download('Terminwunsch speichern','Terminwunsch.json'),{
    format:'openhealth-wish-v1',synthetic:true,day:'2026-12-18',start:'11:15',end:'12:00',
  })
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
})
