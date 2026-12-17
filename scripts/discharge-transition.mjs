// SPDX-License-Identifier: AGPL-3.0-only
// Cross-check the two published synthetic kits, including the actual encrypted fixtures.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {openFolder,seal} from '../shared/portfolio-lock.ts'
import {canReplace,openOverview} from '../shared/discharge-personal.ts'
import {openDesk} from '../shared/discharge-storage.ts'
import {overview,pending,run} from '../shared/discharge.ts'
import {names,stations} from '../shared/discharge-exchange.ts'
import {evidenceSteps} from '../shared/discharge-evidence.ts'
import {password} from '../web/discharge-fixture.ts'

const legacy=resolve(process.env.DISCHARGE_LEGACY_KIT||'output/OpenHealth-Haushalt-8.0.0-alpha.1')
const kit=resolve(process.env.DISCHARGE_TEST_KIT||'output/OpenHealth-Entlassung-9.0.0-alpha.1')
const path=name=>resolve(kit,name)
const samples=['Lea.ohsicht','Lea-Abschluss.ohsicht','Lea-Berichtigung.ohsicht','Lea-Neupruefung.ohsicht']
const maja=resolve(legacy,'Maja.ohmappe')
const oldPassword='Maja-Testmappe-8'

test('8.0 → 9.0 · ältere Mappe separat, vier Ausgaben und erneute Prüfung mit den sechs Beständen aus dem Paket',async()=>{
  const original=await readFile(maja,'utf8')
  const {folder,lock}=await openFolder(original,oldPassword)
  assert.deepEqual((await openFolder(await seal(folder,lock),oldPassword)).folder,folder)
  await assert.rejects(openOverview(original,oldPassword))
  await assert.rejects(openFolder(await readFile(path(samples[0]),'utf8'),password))
  const views=await Promise.all(samples.map(async name=>openOverview(await readFile(path(name),'utf8'),password)))
  assert.deepEqual(views.map(v=>v.tasks.filter(task=>!task.done).length),[2,0,1,0])
  for(let i=1;i<views.length;i++){
    assert.ok(canReplace(views[i-1],views[i]))
    assert.ok(!canReplace(views[i],views[i-1]))
  }
  let net={}
  for(const role of stations){
    const file=path('Stellen/'+names[role].replaceAll(' ','-').replaceAll('ü','ue')+'.ohstelle')
    const desk=await openDesk(await readFile(file,'utf8'),password)
    assert.equal(desk.role,role)
    assert.equal(desk.caseId,views[2].caseId)
    assert.deepEqual(pending(desk),[])
    net[role]=desk
  }
  assert.deepEqual(overview(net.hospital),views[2])
  for(const {station,action} of evidenceSteps.slice(9))
    net=run(net,station,{type:'evidence',action})
  assert.deepEqual(overview(net.hospital),views[3])
  assert.equal(await readFile(maja,'utf8'),original)
})

test('8.0 → 9.0 · alle vier Ausgaben im entpackten Leser, ohne Netz und ohne Zugriff auf Majas Mappe',{timeout:60000},async t=>{
  const engine=process.env.DISCHARGE_READER_ENGINE||'chromium'
  const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await pw[engine].launch({headless:true,channel:process.env.BROWSER_CHANNEL,executablePath:process.env.DISCHARGE_READER_EXE})
  t.after(()=>browser.close())
  const p=await browser.newPage({locale:'de-DE',timezoneId:'Europe/Berlin'})
  const issues=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',err=>issues.push(err.message))
  p.on('request',req=>{if(!req.url().startsWith('file:'))issues.push(req.url())})
  await p.context().setOffline(true)
  await p.clock.install({time:new Date('2026-12-18T09:45:00+01:00')})
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  const go=name=>p.goto(pathToFileURL(path(name)).href)
  await go('unterlagen.html')
  await p.getByLabel('Verschlüsselte Mappe').setInputFiles(maja)
  await p.getByLabel('Kennwort',{exact:true}).fill(oldPassword)
  await click('Mappe öffnen')
  await p.getByText('Zugesagt · Bruder',{exact:true}).first().waitFor()
  await go('uebersicht.html')
  for(const [index,name] of samples.entries()){
    if(index)await click('Neuen Stand laden')
    await p.getByLabel('Verschlüsselte Datei').setInputFiles(path(name))
    await p.getByLabel('Kennwort',{exact:true}).fill(password)
    await click('Datei öffnen')
    if(index){
      await p.getByRole('checkbox',{name:/Person, Quelle und neuen Stand/}).check()
      await click('Stand übernehmen')
    }
    await p.getByText([2,0,1,0][index]+' von 3 offen',{exact:true}).waitFor()
    const body=await p.locator('body').innerText()
    assert.doesNotMatch(body,/Maja|Zugesagt · Bruder/)
    if(index===1)assert.match(body,/7 Testeinheiten/)
    if(index===2)assert.doesNotMatch(body,/[79] Testeinheiten/)
    if(index===3)assert.match(body,/9 Testeinheiten/)
  }
  assert.deepEqual(issues,[])
})
