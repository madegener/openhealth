// SPDX-License-Identifier: AGPL-3.0-only
// Optional offline checks on the built distribution. No speaker or existing HA instance needed.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import {householdExample,password} from '../web/household-fixture.ts'
import {createLock,openFolder,seal} from '../shared/portfolio-lock.ts'
import {setRule} from '../shared/household.ts'

const browsers=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
const engine=process.env.HOUSEHOLD_BROWSER||'chromium'
const path=name=>resolve(process.env.HOUSEHOLD_TEST_KIT||'dist/client',name)
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function reader(t,voice){
  const browser=await browsers[engine].launch({headless:true,executablePath:process.env.HOUSEHOLD_EXECUTABLE})
  t.after(()=>browser.close())
  t.diagnostic(engine+' '+browser.version())
  const errors=[]
  const p=await browser.newPage({locale:'de-DE',timezoneId:'Europe/Berlin',hasTouch:true,viewport:{width:768,height:960}})
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',req=>{if(!req.url().startsWith('file:'))errors.push(req.url())})
  await p.context().setOffline(true)
  if(voice!==undefined)await p.addInitScript(local=>{
    const log=[]
    Object.defineProperty(window,'spoken',{value:log})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}}})
    Object.defineProperty(window,'speechSynthesis',{value:{
      getVoices:()=>[{lang:'de-DE',localService:false},{lang:'en-US',localService:true},...(local?[{lang:'de-AT',localService:true}]:[])],
      speak:v=>log.push([v.text,v.lang,v.voice.localService]),cancel:()=>{},
    }})
  },voice)
  const folder=householdExample()
  folder.household=setRule(folder.household,{...folder.household.rule,voice:voice!==undefined})
  const raw=await seal(folder,(await createLock(password)).lock)
  await p.clock.install({time:new Date('2026-12-18T09:59:10+01:00')})
  await p.goto(pathToFileURL(path('unterlagen.html')).href)
  await p.getByLabel('Verschlüsselte Mappe').setInputFiles({name:'Test.ohmappe',mimeType:'application/octet-stream',buffer:Buffer.from(raw)})
  await p.getByLabel('Kennwort',{exact:true}).fill(password)
  await p.keyboard.press('Enter')
  await p.getByText('Zugesagt · Bruder',{exact:true}).waitFor()
  t.after(()=>assert.deepEqual(errors,[]))
  return p
}
test('Offene Mappe · große Schrift, Touch, Tastatur und Sperre schützen auch die Haushaltsansicht',async t=>{
  const p=await reader(t)
  await button(p,'Große Schrift').tap()
  for(const w of [1024,768,375]){
    await p.setViewportSize({width:w,height:930})
    for(const tab of ['Begleitung','Regeln','Geräte','Tagesplan']){
      await button(p,tab).tap()
      if(tab==='Regeln')await button(p,'Regel prüfen').tap()
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tab+' bei '+w+' px')
    }
  }
  await p.clock.fastForward(53000)
  const active=p.getByRole('region',{name:'Persönlicher Hinweis'})
  const control=button(active,'Quittieren')
  const box=await control.boundingBox()
  assert.ok(box.height>=44&&box.width>=44)
  await active.locator('summary').focus()
  await p.keyboard.press('Enter')
  // macOS WebKit includes button controls in Option+Tab navigation.
  await p.keyboard.press(engine==='webkit'&&process.platform==='darwin'?'Alt+Tab':'Tab')
  assert.ok(await control.evaluate(el=>document.activeElement===el))
  await p.keyboard.press('Space')
  await p.getByText('Quittiert',{exact:true}).waitFor()
  const pending=p.waitForEvent('download')
  await button(p,'Mappe sichern').press('Enter')
  const content=await readFile(await (await pending).path(),'utf8')
  const saved=(await openFolder(content,password)).folder
  assert.ok(saved.household.appointments[0].signal.ack)
  await p.clock.fastForward(302000)
  await p.getByRole('heading',{name:'Mappe gesperrt'}).waitFor()
  assert.doesNotMatch(await p.locator('body').innerText(),/Maja|Bruder|Am Tor|Abholung|10:30/)
  await p.getByLabel('Kennwort',{exact:true}).fill(password)
  await p.keyboard.press('Enter')
  await p.getByText('Quittiert',{exact:true}).waitFor()
})
for(const local of [false,true])test('Simulierte Stimmen · '+(local?'nur die lokale deutsche Stimme':'kein Ausweichen auf eine entfernte Stimme'),async t=>{
  const p=await reader(t,local)
  await p.clock.fastForward(54000)
  await p.getByRole('region',{name:'Persönlicher Hinweis'}).waitFor()
  if(!local)await p.getByText(/Keine lokale deutsche Stimme/).waitFor()
  await p.clock.fastForward(20000)
  assert.deepEqual(await p.evaluate(()=>window.spoken),local?[['Ein Hinweis ist bereit.','de-AT',true]]:[])
})
