import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
const btn=(page,name)=>page.getByRole('button',{name,exact:true})
async function screen(t,width) {
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined,headless:true})
  const page=await browser.newPage({locale:'de-DE',viewport:{width,height:900}})
  page.setDefaultTimeout(6000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>{
    console.error('CSP-Verstoß · '+e.violatedDirective+' · '+e.blockedURI+' · '+e.sourceFile)
  }))
  page.on('console',m=>{
    if(m.type()==='error') errors.push(m.text())
  })
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[])})
  mkdirSync('output/playwright',{recursive:true})
  return page
}

async function download(p,name) {
  const [file]=await Promise.all([p.waitForEvent('download'),btn(p,name).click()])
  const bytes=readFileSync(await file.path())
  return {name:file.suggestedFilename(),buffer:bytes,mimeType:'application/json'}
}

test('Prüflabor · Studio, lokale Profile, Eingabeprüfung und Rückkehr zum Entwurf',async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const origin=new URL(url).origin
  const p=await screen(t,1280)
  const headers=await login()
  async function post(path,body={}) {
    const r=await fetch(url+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!r.ok) assert.fail(await r.text())
    return r
  }
  for(const id of ['general-practice','family-care']) {
    await post('/modules/'+id+'/install')
    await post('/modules/'+id+'/activate')
  }
  const person=await (await post('/patients',{firstName:'Mina',lastName:'Übungsfall',birthDate:'1996-08-03'})).json()
  await post('/modules/family-care/patients/'+person.id+'/entries',{formId:'case',
    values:{title:'Übung',date:'2026-10-10',owner:'Testteam',origin:'Beispiel',goal:'Dokumentation'}})
  const [name,value]=headers.cookie.split('=')
  await p.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  await p.goto(origin)
  await btn(p,'Module').click()
  await btn(p,'OpenHealth Studio').click()
  await btn(p,'DMP & eHKS').click()
  const file=p.getByLabel('Laborprofile öffnen',{exact:true})
  await file.setInputFiles({name:'kaputt.json',mimeType:'application/json',buffer:Buffer.from('{}')})
  await p.getByText(/geprüften Profilstand/).waitFor()
  await file.setInputFiles('output/dmp/laborprofile.json')
  await btn(p,'Beispiel einsetzen').click()
  const requests=[]
  p.on('request',req=>{if(req.method()!=='GET')requests.push(req.url())})
  await btn(p,'Übersicht & XML').click()
  assert.ok(await btn(p,'Test-XML laden').isEnabled())
  await p.getByRole('button',{name:/Anamnese- und Befunddaten · Bearbeiten/}).click()
  const field=p.getByLabel('Körpergröße (m)',{exact:true})
  await field.fill('2,51')
  await p.getByText('Wert von 0 bis 2,5 eingeben').waitFor()
  await btn(p,'Übersicht & XML').click()
  assert.ok(await btn(p,'Test-XML laden').isDisabled())
  await btn(p,'Zur offenen Angabe').click()
  await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-invalid')==='true')
  await field.fill('1,72')
  await p.screenshot({path:'output/playwright/dmp-studio.png'})
  const saved=await download(p,'Entwurf sichern')
  await p.getByRole('combobox',{name:'Dokumentart',exact:true}).selectOption('EDMP_DIABETES1_EV')
  await btn(p,'Übersicht & XML').click()
  assert.ok(await btn(p,'Test-XML laden').isDisabled())
  await p.getByLabel('Entwurf öffnen',{exact:true}).setInputFiles(saved)
  await btn(p,'Academy').click()
  await btn(p,'DMP & eHKS').click()
  await btn(p,'Übersicht & XML').click()
  const xml=await download(p,'Test-XML laden')
  assert.equal(xml.name,'SCHEMATEST-EDMP_DIABETES1_EE.xml')
  assert.match(xml.buffer.toString('latin1'),/V="1.72" U="m"/)
  await btn(p,'Leeren').click()
  await btn(p,'Behalten').click()
  assert.ok(await btn(p,'Test-XML laden').isEnabled())
  await btn(p,'Leeren').click()
  await btn(p,'Ersetzen').click()
  await btn(p,'Übersicht & XML').click()
  assert.ok(await btn(p,'Test-XML laden').isDisabled())
  assert.deepEqual(requests,[])
  await p.keyboard.press('Escape')
  await btn(p.locator('nav'),'Patienten').click()
  await p.locator('button.directory').filter({hasText:'Mina Übungsfall'}).click()
  for(const [tab,legacy] of [['Hausarztpraxis','DMP-Verlauf'],['Hausarzt · Verlauf','Programmverlauf']]) {
    await btn(p.locator('.record-tabs'),tab).click()
    await btn(p,legacy).waitFor()
    await btn(p,'DMP & eHKS · Prüflabor').click()
    const modal=p.getByRole('dialog')
    await btn(modal,'Laborprofile öffnen').waitFor()
    assert.doesNotMatch(await modal.innerText(),/Mina|Übungsfall/)
    await p.keyboard.press('Escape')
  }
})

test('Prüflabor · alle 30 Varianten auf dem Smartphone, ohne Netzwerk',async t=>{
  const p=await screen(t,375)
  const requests=[]
  p.on('request',req=>{if(!req.url().startsWith('file:'))requests.push(req.url())})
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(resolve('output/dmp/Prueflabor.html')).href)
  const docs=JSON.parse(readFileSync('output/dmp/laborprofile.json'))
  for(const doc of docs) {
    await p.getByRole('combobox',{name:'Programm',exact:true}).selectOption(doc.id)
    await p.getByRole('combobox',{name:'Dokumentart',exact:true}).selectOption(doc.code)
    await btn(p,'Beispiel einsetzen').click()
    await btn(p,'Übersicht & XML').click()
    assert.ok(await btn(p,'Test-XML laden').isEnabled())
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),doc.code)
    assert.ok(await p.locator('.dmp-main nav button').evaluateAll(nodes=>
      nodes.every(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1)),doc.code)
  }
  assert.match(await p.getByRole('combobox',{name:'Dokumentart',exact:true}).locator('option:checked').innerText(),/Ergänzende Verträge/)
  const file=await download(p,'Test-XML laden')
  assert.equal(file.name,'SCHEMATEST-EHKS_D_EV.xml')
  assert.match(file.buffer.toString('latin1'),/Tumordurchmesser/)
  const saved=await download(p,'Entwurf sichern')
  await btn(p,'Leeren').click()
  await btn(p,'Ersetzen').click()
  await p.getByLabel('Entwurf öffnen',{exact:true}).setInputFiles(saved)
  await btn(p,'Ersetzen').click()
  await btn(p,'Übersicht & XML').click()
  assert.ok(await btn(p,'Test-XML laden').isEnabled())
  await btn(p,'Befunde 8007').click()
  await btn(p,'Ersetzen').click()
  await p.getByRole('button',{name:/Biopsie\/Exzision/}).click()
  const amount=p.getByLabel(/Anzahl der entnommenen/)
  assert.equal(await amount.inputValue(),'2')
  await amount.fill('100')
  await p.getByText('Wert von 0 bis 99 eingeben').waitFor()
  await amount.evaluate(element=>element.scrollIntoView({block:'center'}))
  await p.screenshot({path:'output/playwright/dmp-ehks-grenzwert.png'})
  const invalid=await download(p,'Entwurf sichern')
  await amount.fill('3')
  await p.getByLabel('Entwurf öffnen',{exact:true}).setInputFiles(invalid)
  await btn(p,'Ersetzen').click()
  await btn(p,'Zur offenen Angabe').click()
  assert.equal(await amount.inputValue(),'100')
  await amount.evaluate(element=>element.scrollIntoView({block:'center'}))
  await p.screenshot({path:'output/playwright/dmp-ehks-wiederaufnahme.png'})
  await amount.fill('2')
  await p.getByLabel(/^Biopsie zu/).selectOption('Nein')
  await btn(p,'Ersetzen').click()
  assert.equal(await amount.count(),0)
  await btn(p,'Übersicht & XML').click()
  assert.doesNotMatch((await download(p,'Test-XML laden')).buffer.toString('latin1'),/Histopathologie/)
  await p.evaluate(()=>window.scrollTo(0,0))
  await p.screenshot({path:'output/playwright/dmp-mobil.png'})
  assert.deepEqual(requests,[])
})
