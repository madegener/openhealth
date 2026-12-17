// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {householdExample,password} from '../web/household-fixture.ts'
import {proposal,moved} from '../shared/household-rules.ts'
import {createLock,openFolder,seal} from '../shared/portfolio-lock.ts'

test('Haushalt · Termin, erneute Fahrtzusage und Ausfall mit und ohne gemeinsame Anzeige',{timeout:95000},async t=>{
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.close())
  const kit=process.env.HOUSEHOLD_TEST_KIT
  const path=name=>resolve(kit||'dist/client',name)
  const fixture=async(name,value)=>kit?JSON.parse(await readFile(path(name),'utf8')):value
  const raw=kit?await readFile(path('Maja.ohmappe')):await seal(householdExample(),(await createLock(password)).lock)
  const issues=[]
  const at=time=>new Date('2026-12-18T'+time+'+01:00')
  const role=(p,name)=>p.getByRole('region',{name,exact:true})
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
  const check=(p,name)=>p.getByRole('checkbox',{name}).check()
  const see=(p,text)=>p.getByText(text,{exact:true}).first().waitFor()
  async function upload(p,label,value){
    await p.getByLabel(label,{exact:true}).setInputFiles({name:'Test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))})
  }
  async function download(p,button,scope=p){
    const waiting=p.waitForEvent('download')
    await click(scope,button)
    return readFile(await (await waiting).path(),'utf8')
  }
  async function width(p,w){
    await p.setViewportSize({width:w,height:960})
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Überbreite bei '+w+' px')
  }
  const shot=async(element,name)=>element.screenshot({path:'output/playwright/haushalt-'+name+'.png'})
  await mkdir('output/playwright',{recursive:true})
  async function page(file,time='09:45:00'){
    const c=await browser.newContext({locale:'de-DE',timezoneId:'Europe/Berlin',viewport:{width:1250,height:960}})
    c.setDefaultTimeout(7500)
    c.on('request',r=>{if(!r.url().startsWith('file:'))issues.push(r.url())})
    c.on('weberror',e=>issues.push(e.error().message))
    await c.setOffline(true)
    const p=await c.newPage()
    await p.clock.install({time:at(time)})
    await p.goto(pathToFileURL(path(file)).href)
    return p
  }
  async function open(time){
    const p=await page('unterlagen.html',time)
    await p.getByLabel('Verschlüsselte Mappe').setInputFiles({name:'Maja.ohmappe',mimeType:'application/octet-stream',buffer:Buffer.from(raw)})
    await p.getByLabel('Kennwort',{exact:true}).fill(password)
    await click(p,'Mappe öffnen')
    await see(p,'Zugesagt · Bruder')
    return p
  }
  async function update(p){
    for(const [name,file] of [['01-Vorschlag.json',proposal],['02-Umbuchung.json',moved]]){
      await upload(p,'Termindatei',await fixture(name,file))
      await check(p,/Quelle, Kennung/)
      await click(p,'Termin übernehmen')
      if(file===proposal){
        await see(p,'Vorschlag offen')
        await see(p,'10:00')
        await see(p,'Zugesagt · Bruder')
      }else{
        await see(p,'11:00')
        await see(p,'Neu anfragen')
      }
    }
    await upload(p,'Termindatei',moved)
    await see(p,'Diese oder eine neuere Fassung liegt bereits vor.')
    await click(p,'Fahrt organisieren')
    await p.getByLabel('Begleitperson').fill('Bruder')
    await p.getByLabel('Treffpunkt').fill('Am Tor')
    await click(p,'Anfrage prüfen')
    await check(p,/genau diese Angaben/)
    await click(p,'Persönlich anfragen')
    await p.getByText('Persönliche Absprache eintragen').click()
    await check(p,/diese Abholung mit Bruder/)
    await click(p,'Zusage eintragen')
    await see(p,'Abholung zugesagt')
    await click(p,'Tagesplan')
    await see(p,'Zugesagt · Bruder')
  }
  const p=await open()
  const home=role(p,'Mein Haushalt')
  await click(home,'Regeln')
  await click(home,'Regel prüfen')
  await see(home,'1 Hinweis bleibt')
  await shot(home,'regel')
  const rule=JSON.parse(await download(p,'Regel exportieren'))
  assert.deepEqual(rule,householdExample().household.rule)
  await width(p,375)
  await width(p,1250)
  async function plan(time){
    await check(home,new RegExp('18.12.2026 · '+time))
    await click(home,'Signalplan prüfen')
    await check(home,/Diese Signale/)
    const data=JSON.parse(await download(p,'Signalplan speichern'))
    assert.equal(data.signals.length,1)
    assert.equal(Date.parse(data.signals[0].at),+at(time+':00'))
    assert.doesNotMatch(JSON.stringify(data),/Maja|Praxis|Bruder|Am Tor|appointment|diary/i)
    return data
  }
  await click(home,'Geräte')
  for(const name of [/Testlampe/,/Eigener Taster/,/Nur diese Ausgaben/])await check(home,name)
  await click(home,'Zuordnung speichern')
  const old=await plan('10:00')
  const q=await page('anzeige.html')
  const a=role(q,'Kanal A'),b=role(q,'Kanal B')
  await click(q,'Übungsuhr starten')
  async function load(key,data){
    const slot=key==='A'?a:b
    await upload(slot,'Signalplan '+key,data)
    await check(slot,/Aktuelle Fassung/)
    await click(slot,'Plan übernehmen')
  }
  await load('A',old)
  await click(a,'Steuerung ausschalten')
  await click(home,'Tagesplan')
  await update(p)
  await see(home,'Alten Signalplan ersetzen')
  await click(home,'Geräte')
  const current=await plan('11:00')
  await click(home,'Tagesplan')
  await width(p,375)
  await width(p,1250)
  await shot(home,'termin')
  await click(q,'10:15')
  await load('A',current)
  await load('A',current)
  await see(a,'Fassung 2 · 1 geplant · 0 ausgelöst')
  const other=await fixture('Kanal-B.json',{...current,channel:crypto.randomUUID(),signals:[{...current.signals[0],id:crypto.randomUUID()}]})
  await load('B',other)
  await click(q,'11:00')
  await see(a,'Fassung 2 · 1 geplant · 1 ausgelöst')
  await see(b,'Quittieren')
  await width(q,375)
  await width(q,1250)
  await shot(q.locator('.wrap'),'anzeige')
  await click(a,'Quittieren')
  const reply=JSON.parse(await download(q,'Rückmeldung speichern',a))
  assert.equal(reply.actions.length,1)
  await see(b,'Quittieren')
  await click(q,'Gastansicht öffnen')
  await see(q,'Hinweis')
  assert.equal(await q.getByRole('button').count(),0)
  assert.doesNotMatch(await q.locator('body').innerText(),/Maja|Bruder|Praxis|Abholung|Termin|Kanal|\d{2}:\d{2}/i)
  await p.clock.setFixedTime(at('11:00:10'))
  await click(home,'Geräte')
  await check(home,/18.12.2026 · 11:00/)
  await click(home,'Signalplan prüfen')
  await see(home,'Ausgabe prüfen')
  await upload(home,'Tasterrückmeldung',reply)
  await check(home,/Meine Eingabe stimmt/)
  await click(home,'Rückmeldung übernehmen')
  await see(home,'18.12.2026 · 11:00 Uhr · Quittiert')
  await click(home,'Signalplan prüfen')
  await see(home,'Leeren Ersatzplan prüfen')
  await click(home,'Tagesplan')
  await see(home,'Quittiert')
  await see(home,'Zugesagt · Bruder')
  const saved=(await openFolder(await download(p,'Mappe sichern'),password)).folder
  assert.equal(saved.household.appointments.length,1)
  assert.equal(saved.household.appointments[0].signal.ack,at('11:00:00').toISOString())
  assert.equal(saved.rides.rides[0].status,'accepted')
  await click(home,'Regeln')
  await upload(home,'Regelvorlage einlesen',{...rule,voice:true})
  await check(home,/Zeiten und Auswirkungen/)
  await click(home,'Regel übernehmen')
  await click(home,'Geräte')
  assert.equal(await home.getByRole('checkbox',{name:/Testlampe/}).isChecked(),false)

  const personal=await open('10:58:00')
  await update(personal)
  await personal.clock.fastForward(125000)
  const alert=role(personal,'Persönlicher Hinweis')
  await alert.waitFor()
  await width(personal,375)
  await click(alert,'5 Minuten später')
  assert.equal(await alert.count(),0)
  await see(personal,'Zugesagt · Bruder')
  await personal.clock.fastForward(165000)
  await click(personal,'Tagesplan')
  await personal.clock.fastForward(140000)
  await click(alert,'Quittieren')
  await see(personal,'Quittiert')
  await see(personal,'11:30')
  await click(personal,'Termin selbst eintragen')
  await personal.getByLabel('Termindatum').fill('2026-12-19')
  await personal.getByLabel('Terminzeit').fill('14:30')
  await check(personal,/Diese Angabe ist bestätigt/)
  await click(personal,'Eintrag übernehmen')
  await see(personal,'14:30')
  await click(personal.locator('.trip-sheet').filter({hasText:'11:30'}),'Fahrt organisieren')
  assert.match(await personal.locator('select option:checked').first().innerText(),/18.12.2026 · 11:00/)
  await see(personal,'Abholung zugesagt')
  assert.deepEqual(issues,[])
})
