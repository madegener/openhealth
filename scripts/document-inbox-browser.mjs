import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {samplePdf,testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Dokumenteneingang · lokale Sichtung, Namensgleichheit, Quarantäne und Prüfung',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  async function send(path,body) {
    const result=await fetch(url+path,{method:body?'POST':'GET',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!result.ok) assert.fail(path+' '+await result.text())
    return result.json()
  }
  const add=birthDate=>send('/patients',{firstName:'Eva',lastName:'Probelauf',birthDate})
  const correct=await add('1999-02-19')
  const other=await add('1981-12-29')
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const origin=new URL(url).origin
  const p=await browser.newPage({locale:'de-DE',viewport:{width:1366,height:900}})
  const [name,value]=owner.cookie.split('=')
  await p.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  const sent=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',req=>{
    if(req.method()==='POST' && req.url().includes('/documents')) sent.push(new URL(req.url()).pathname)
  })
  p.setDefaultTimeout(7500)
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  const file=(name,text)=>({name,mimeType:'application/pdf',buffer:samplePdf(text)})
  const sample='Eva Probelauf 19.02.1999'
  await p.goto(origin)
  await click('Dokumenteneingang')
  await p.getByLabel('Dateien auswählen').setInputFiles([
    file('Testbrief.pdf',sample),file('Doppel.pdf',sample),file('Seite.pdf','???'),
  ])
  await p.locator('.intake-preview').getByText(sample).waitFor()
  await p.getByRole('button',{name:/Doppel.pdf/}).click()
  await p.getByText(/Der Inhalt ist identisch/).waitFor()
  assert.equal(await p.getByLabel('Akte suchen').count(),0)
  await p.getByRole('button',{name:/Seite.pdf/}).click()
  await click('Unklar')
  await click('Erneut prüfen')
  await click('Unleserlich')
  await p.getByRole('button',{name:/Testbrief.pdf/}).click()
  await p.getByLabel('Akte suchen').fill('Probelauf')
  await click('Eva Probelauf · 29.12.1981')
  const birthday=p.getByLabel('Geburtsdatum laut Original')
  await birthday.fill(correct.birthDate)
  await p.getByText(/Geburtsdatum passt nicht/).waitFor()
  const upload=p.getByRole('button',{name:'In Quarantäne aufnehmen'})
  assert.ok(await upload.isDisabled())
  await click('Akte ändern')
  await click('Eva Probelauf · 19.02.1999')
  assert.equal(await birthday.inputValue(),'')
  await birthday.fill(correct.birthDate)
  await p.getByLabel('Dokumentbereich').selectOption('confidential')
  assert.ok(await upload.isDisabled())
  await p.getByRole('checkbox',{name:/Alle Seiten/}).check()
  assert.deepEqual(sent,[])
  mkdirSync('output/playwright',{recursive:true})
  await p.screenshot({path:'output/playwright/dokumenteneingang.png'})
  await p.setViewportSize({width:820,height:1100})
  await upload.click()
  await click('Zur Prüfung')
  await p.locator('.document-row').getByText('Vertraulich').waitFor()
  const path='/patients/'+correct.id+'/documents'
  assert.deepEqual(sent,['/api/v1'+path+'/intake','/api/v1'+path])
  assert.deepEqual(await send('/patients/'+other.id+'/documents'),[])
  assert.deepEqual((await send(path)).map(d=>d.state),['pending'])
  await click('Prüfen')
  const dialog=p.getByRole('dialog')
  await dialog.locator('[name=source]').fill('Laborprobe')
  await dialog.getByRole('checkbox').check()
  await click('Freigeben')
  await p.getByRole('button',{name:'Vorschau'}).waitFor()
  assert.deepEqual((await send(path)).map(d=>d.state),['released'])
  await browser.close()
  assert.deepEqual(errors,[])
})
