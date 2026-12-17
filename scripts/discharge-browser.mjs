// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {names,visitTimes} from '../shared/discharge-exchange.ts'
import {openOverview} from '../shared/discharge-personal.ts'
import {openDesk} from '../shared/discharge-storage.ts'
import {password} from '../web/discharge-fixture.ts'

const kit=process.env.DISCHARGE_TEST_KIT||'dist/client'
const url=pathToFileURL(resolve(kit,'entlassung.html')).href
async function exercise(t){
  const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await pw[process.env.DISCHARGE_READER_ENGINE||'chromium'].launch({
    headless:true,channel:process.env.BROWSER_CHANNEL,executablePath:process.env.DISCHARGE_READER_EXE})
  t.after(()=>browser.close())
  const p=await browser.newPage({locale:'de-DE',timezoneId:'Europe/Berlin',viewport:{width:1250,height:980}})
  const issues=[]
  p.setDefaultTimeout(7500)
  p.on('request',req=>{if(!req.url().startsWith('file:'))issues.push(req.url())})
  p.on('pageerror',err=>issues.push(err.message))
  await p.context().setOffline(true)
  await p.goto(url)
  const region=name=>p.getByRole('region',{name,exact:true})
  const click=(name,scope=p)=>scope.getByRole('button',{name,exact:true}).click()
  const check=name=>p.getByRole('checkbox',{name}).check()
  const modal=p.getByRole('dialog')
  async function step(name,scope=p){
    await click(name,scope)
    await modal.getByRole('checkbox').check()
    await click('Bestätigen',modal)
    await modal.waitFor({state:'detached'})
  }
  async function download(name,scope=modal){
    const [item]=await Promise.all([p.waitForEvent('download'),click(name,scope)])
    const file={name:item.suggestedFilename(),mimeType:'application/octet-stream',buffer:await readFile(await item.path())}
    await item.delete()
    return file
  }
  async function save(personal){
    await click(personal?'Für Lea ausgeben':'Bestand sichern')
    await modal.getByLabel('Neues Kennwort').fill(password)
    await modal.getByLabel('Kennwort wiederholen').fill(password)
    await check(/Inhalt und Empfänger/)
    return download(personal?'Übersicht speichern':'Stellendatei speichern')
  }
  async function shot(target,name){
    if(process.env.DISCHARGE_NO_IMAGES)return
    await mkdir('output/playwright',{recursive:true})
    await target.screenshot({path:'output/playwright/entlassung-'+name+'.png'})
  }
  async function widths(){
    for(const width of [375,768,1250]){
      await p.setViewportSize({width,height:980})
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Überbreite bei '+width)
    }
  }
  return {p,issues,region,click,check,modal,step,download,save,shot,widths}
}

test('Entlassung · Ablehnung, Ersatzweg, Planabgleich, Befund und Korrektur nach dem Schichtwechsel',{timeout:90000},async t=>{
  const {p,issues,region,click,check,modal,step,save,shot,widths}=await exercise(t)
  const count=async n=>assert.equal(await p.locator('.oh-counter strong').innerText(),String(n))
  const plan=region('Planstände klären')
  const lab=region('Laborvorgang')
  await widths()
  await click('Probe beginnen')
  await step('Drei Aufträge vorbereiten')
  await count(3)
  await click(names.practice)
  await plan.getByText('Rückfrage stellen',{exact:true}).click()
  await plan.getByLabel('Berichtsquelle').selectOption('1')
  await step('Rückfrage an die Klinik',plan)
  await click(names.hospital)
  await step('Endbericht ausgeben')
  await step('Verspätete Kopie simulieren')
  await step('Rückfrage beantworten',plan)
  await click(names.practice)
  await p.getByText('Aktuell · Fassung 2').waitFor()
  await step('Auftrag annehmen',plan)
  await step('Auftrag annehmen',region('Ausstehender Befund'))
  await click(names.careA)
  await p.getByText('Mit Begründung zurückgeben').click()
  await p.getByLabel('Rückgabegrund').selectOption('Keine Kapazität')
  await step('Auftrag zurückgeben')
  await click(names.hospital)
  await count(3)
  await step('Pflege Süd anfragen')
  await click(names.careB)
  await p.getByLabel('Besuchszeit').selectOption(visitTimes[0])
  await step('Besuch zusagen')
  await click(names.hospital)
  await count(3)
  await step('Besuch bestätigen')
  await count(2)
  await widths()
  await shot(p.locator('.oh-grid'),'klinik')
  const out=await save(true)
  assert.equal(out.name,'Lea.ohsicht')
  const view=await openOverview(out.buffer.toString(),password)
  assert.equal(view.visitAt,visitTimes[0])
  assert.deepEqual(view.tasks.map(t=>t.done),[true,false,false])
  await click(names.practice)
  await p.getByLabel('Planausschnitt').selectOption('2')
  await step('Ausschnitt anfragen')
  await click(names.pharmacy)
  await step('Antwort vorbereiten')
  await click(names.practice)
  await check(/Antwort und beide Quellen geprüft/)
  await step('Klärung dokumentieren')
  await click(names.hospital)
  await count(1)
  await click(names.practice)
  await step('Befund anfordern')
  await click(names.lab)
  await click('Verbindung unterbrechen')
  await step('Befund vorbereiten')
  await click('Postfach')
  await click('Ausgabe prüfen',region('Ausgang'))
  await check(/Fall und Empfänger/)
  await click('Ersatzweg simulieren',modal)
  await click('Wieder verbinden')
  await click(names.practice)
  await lab.getByLabel('Lokaler Datensatz').selectOption('H9-14')
  await click('Befund zuordnen',lab)
  assert.match(await modal.getByRole('alert').innerText(),/Namensgleichheit/)
  await click('Abbrechen',modal)
  async function clear(){
    await lab.getByLabel('Lokaler Datensatz').selectOption('H9-41')
    await step('Befund zuordnen',lab)
    await check(/Ich habe diese Fassung fachlich geprüft/)
    await step('Kenntnisnahme dokumentieren',lab)
    await lab.getByLabel('Weg der Rückmeldung').selectOption('phone')
    await check(/Rückmeldung zu dieser Fassung erfolgt/)
    await step('Rückmeldung dokumentieren',lab)
    await click(names.hospital)
    await count(0)
  }
  await clear()
  await click(names.practice)
  await step('Schichtwechsel vorbereiten')
  await step('Als Team Abend übernehmen')
  await click(names.lab)
  await step('Berichtigung vorbereiten')
  await click(names.hospital)
  await count(1)
  await click(names.practice)
  await widths()
  await shot(lab,'labor')
  await clear()
  assert.deepEqual(issues,[])
})

test('Einzelplatz · unbestätigte Übergabe, verschlüsselter Neustart und Abgleich per Datei',{timeout:60000},async t=>{
  const {p,issues,region,click,check,modal,step,save,download}=await exercise(t)
  const end=async()=>{await click('Probe beenden');await click('Bestände schließen',modal)}
  await click('Einzelplatz starten')
  await step('Drei Aufträge vorbereiten')
  await click('Postfach')
  const id=await p.locator('code').first().innerText()
  const hospital=await save(false)
  const desk=await openDesk(hospital.buffer.toString(),password)
  assert.equal(desk.caseId,id)
  const care=region('Ausgang').getByRole('article').filter({hasText:names.careA})
  await click('Ausgabe prüfen',care)
  await check(/Fall und Empfänger/)
  const msg=await download('Nachricht speichern')
  await end()
  await p.getByLabel('Eigene Stelle').selectOption('careA')
  await p.getByLabel('Fallkennung').fill(id)
  await click('Einzelplatz starten')
  await click('Postfach')
  const upload=file=>p.getByLabel('Übergabe oder Beleg').setInputFiles(file)
  await upload(msg)
  await check(/Quelle und Zuordnung geprüft/)
  const receipt=await download('Eingang übernehmen',p)
  await upload(msg)
  await check(/Quelle und Zuordnung geprüft/)
  await download('Eingang übernehmen',p)
  assert.equal(await region('Eingang').locator(':scope > details > summary').count(),1)
  await end()
  await p.getByLabel('Stellendatei',{exact:true}).setInputFiles(hospital)
  await p.getByLabel('Kennwort',{exact:true}).fill(password)
  await click('Bestand öffnen')
  await click('Postfach')
  await upload(receipt)
  await p.getByLabel('Ziel des Eingangs').selectOption('H9-41')
  await check(/Quelle und Zuordnung geprüft/)
  await click('Eingang übernehmen')
  await care.getByText(/Beleg erhalten/).waitFor()
  await click('Aufgaben')
  assert.equal(await p.locator('.oh-counter strong').innerText(),'3')
  assert.deepEqual(issues,[])
})
