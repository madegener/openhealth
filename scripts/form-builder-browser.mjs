import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Baukasten · Auswahl, Verweis, Vergleich und Druck ohne Antworten',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const headers=await login()
  async function send(path,body) {
    const res=await fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok) assert.fail(await res.text())
    return res.json()
  }
  const {manifest}=await send('/ai/blueprint',{kind:'form',mode:'pattern',description:'Formular für Aufnahme mit Datum*, Anliegen* und Notizen'})
  await send('/modules/import',manifest)
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  t.after(()=>browser.close())
  const p=await browser.newPage({locale:'de-DE',viewport:{width:1360,height:1010}})
  const [name,value]=headers.cookie.split('=')
  const origin=new URL(url).origin
  await p.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin) return route.continue()
    errors.push('Externer Abruf')
    return route.abort()
  })
  mkdirSync('output/playwright',{recursive:true})
  const snap=id=>p.screenshot({path:'output/playwright/baukasten-'+id+'.png',fullPage:true})
  const btn=name=>p.getByRole('button',{name,exact:true})
  const click=name=>btn(name).click()
  const modal=p.getByRole('dialog').last()
  const fits=async()=>assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  try {
    await p.goto(origin)
    await click('Module')
    await click('Formular entwerfen')
    await modal.getByLabel('Installiertes Formular').selectOption(manifest.id)
    await click('Als Kopie bearbeiten')
    await modal.getByLabel('Bezeichnung').fill('Eingangsdatum')
    await modal.getByLabel('Gruppe').fill('Basis')
    await btn('Nach unten').press('Enter')
    assert.equal(await modal.getByLabel('Bezeichnung').inputValue(),'Eingangsdatum')
    await modal.getByLabel('Feldtyp').selectOption('select')
    await modal.getByLabel(/Auswahlwerte/).fill('Morgens\nAbends')
    await modal.getByLabel('Bezeichnung').fill('Wunschzeit')
    await click('Feld ergänzen')
    await modal.getByLabel('Bezeichnung').fill('Kürzel')
    await snap('felder')
    await click('Folgeformular')
    await modal.getByLabel('Formularname').fill('Folgetermin')
    await modal.getByLabel('Bezeichnung').fill('Erster Bogen')
    await modal.getByLabel('Feldtyp').selectOption('reference')
    assert.equal(await modal.getByLabel('Ziel des Verweises').inputValue(),'entry')
    await modal.getByRole('combobox',{name:'Formular',exact:true}).selectOption('0')
    await click('Vorschau')
    await modal.getByLabel('Wunschzeit',{exact:false}).selectOption('Abends')
    await modal.getByLabel('Kürzel').fill('Testantwort')
    await click('Druckansicht')
    await p.emulateMedia({media:'print'})
    await p.locator('.builder-print').waitFor({state:'visible'})
    const printed=await p.locator('body').innerText()
    assert.match(printed,/Wunschzeit/)
    assert.doesNotMatch(printed,/Testantwort|Modulkatalog|Zur Manifestprüfung|Erster Bogen/)
    await snap('druck')
    await p.emulateMedia({media:'screen'})
    assert.ok(await btn('Zur Manifestprüfung').isDisabled())
    await click('Änderungen prüfen')
    await modal.getByText('Nicht kompatibel ·',{exact:true}).first().waitFor()
    await modal.getByLabel(/Unterschiede geprüft/).check()
    await snap('vergleich')
    for(const width of [768,360]) {
      await p.setViewportSize({width,height:800})
      await fits()
      await click('Bearbeiten')
      await fits()
      await click('Änderungen prüfen')
    }
    const reviewed=p.waitForRequest(r=>r.method()==='POST' && r.url().includes('/modules/preview'))
    await click('Zur Manifestprüfung')
    const copy=(await reviewed).postDataJSON()
    assert.equal(copy.id,manifest.id+'-v2')
    assert.equal(copy.forms[0].fields[1].label,'Basis · Wunschzeit')
    assert.equal(copy.forms[1].fields[0].formId,'entry')
    assert.doesNotMatch(JSON.stringify(copy),/Testantwort/)
    await modal.getByText('Aufnahme · Fassung 2',{exact:true}).first().waitFor()
    await click('Abbrechen')
    const catalog=await send('/modules')
    assert.deepEqual(catalog.find(m=>m.id===manifest.id).forms,manifest.forms)
    assert.equal(catalog.some(m=>m.id===copy.id),false)

    // Exercise the runtime renderer separately from the transient preview.
    const patient=await send('/patients',{firstName:'Ava',lastName:'Bogen',birthDate:'1999-02-01'})
    const runtime={...copy,name:'Bogenprobe',forms:[
      {id:'entry',name:'Testaufnahme',fields:[
        {id:'title',type:'text',required:true,label:'Anliegen'},
        {id:'date',type:'date',required:true,label:'Eingangsdatum'},
        {id:'time',type:'select',required:true,label:'Wunschzeit',options:['Morgens','Abends']},
        {id:'units',type:'number',required:false,label:'Termine',min:0,max:5},
        {id:'notes',type:'textarea',required:false,label:'Anmerkungen'},
      ]},
      {id:'follow',name:'Testfolge',fields:[{id:'ref',type:'reference',required:true,label:'Erster Bogen',formId:'entry'}]},
    ]}
    await send('/modules/import',runtime)
    const base='/modules/'+runtime.id
    await send(base+'/activate',{})
    const path=base+'/patients/'+patient.id+'/entries'
    await p.setViewportSize({width:1360,height:1010})
    await p.reload()
    await btn('Module').waitFor()
    await p.keyboard.press('Control+k')
    await modal.locator('input').fill('Ava Bogen')
    await modal.locator('button.chosen').filter({hasText:'Ava Bogen'}).waitFor()
    await p.keyboard.press('Enter')
    await click('Bogenprobe')
    await click('Testaufnahme')
    await click('Eintrag speichern')
    const title=modal.getByLabel('Anliegen')
    await modal.locator('[aria-invalid=true]').first().waitFor()
    assert.ok(await title.evaluate(node=>node===document.activeElement && !!document.getElementById(node.getAttribute('aria-describedby'))))
    await title.fill('  Testantwort  ')
    await p.keyboard.press('Escape')
    await modal.getByText(/Eingaben verwerfen/).waitFor()
    await modal.getByLabel('Eingangsdatum').fill('2026-04-04')
    await modal.getByText(/Eingaben verwerfen/).waitFor({state:'detached'})
    await modal.getByLabel('Wunschzeit').selectOption('Abends')
    await modal.getByLabel('Termine').fill('6')
    await click('Eintrag speichern')
    await modal.getByText(/ganze Zahl/).waitFor()
    assert.deepEqual(await send(path),[])
    await modal.getByLabel('Termine').fill('')
    await modal.getByLabel('Termine').press('-')
    await click('Eintrag speichern')
    await modal.getByText(/vervollständigen/).waitFor()
    await modal.getByLabel('Termine').fill('0')
    await modal.getByLabel('Anmerkungen').fill('   ')
    await p.setViewportSize({width:360,height:800})
    await fits()
    await p.setViewportSize({width:1360,height:1010})
    await click('Eintrag speichern')
    await click('Testfolge')
    const [entry]=await send(path)
    assert.deepEqual(entry.values,{title:'Testantwort',date:'2026-04-04',time:'Abends',units:0})
    await modal.getByLabel('Erster Bogen').selectOption(entry.id)
    await click('Eintrag speichern')
    await modal.waitFor({state:'detached'})
    assert.deepEqual((await send(path)).find(e=>e.formId==='follow').values,{ref:entry.id})
    assert.deepEqual(errors,[])
  } catch(e) {
    await snap('fehler')
    throw e
  }
})
