import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {calendarDate} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Paula · Fassung ändern, Rückmeldungen vergleichen, eine Übung drucken und Freigabe zurückziehen',{timeout:60000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  async function send(path,body) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...owner,'Content-Type':'application/json'},
      body:JSON.stringify(body)})
    if (!response.ok) assert.fail(path+' · '+await response.text())
    return response.json()
  }
  const base='/modules/speech-therapy'
  await send(base+'/install',{})
  await send(base+'/activate',{})
  const data=JSON.parse(readFileSync('docs/examples/speech-therapy.json','utf8'))
  const preview=await send('/imports/preview',{data})
  const report=await send('/imports/commit',{data,token:preview.token,confirmed:true})
  const id=report.items.find(i=>i.key==='F2').targetId
  const entries=base+'/patients/'+id+'/entries'
  const initial=await send(entries)
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({locale:'de-DE',viewport:{width:1290,height:890}})
  const [name,value]=owner.cookie.split('=')
  await page.context().addCookies([{name,value,url:new URL(url).origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(7500)
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
  const modal=page.getByRole('dialog')
  await page.goto(new URL(url).origin)
  await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
  await page.keyboard.press('Control+k')
  await modal.locator('input').fill('Paula')
  await modal.locator('button.chosen').filter({hasText:'Paula'}).waitFor()
  await page.keyboard.press('Enter')
  await button('Logopädie').click()
  const panel=page.locator('.speech-plans')
  await button('Plan ändern',panel).click()
  assert.equal(await modal.locator('[name=tasks]').inputValue(),'Testdialog anhand der Materialmappe')
  await modal.locator('[name=tasks]').fill('Karte eins\nKarte zwei')
  await button('Neue Fassung speichern',modal).click()
  await panel.getByText(/Fassung 2/).waitFor()
  assert.equal(await button('Übungen drucken',panel).count(),0)
  const [{id:plan}]=await send(entries)
  const add=async(formId,fields)=>send(entries,{formId,values:{...initial.find(e=>e.formId===formId).values,date:calendarDate(),...fields}})
  const session=await add('session',{plan,course:'Zweite Rückmeldung'})
  const summary=await add('report',{session:session.id})
  await add('request',{report:summary.id})
  await button('Neu laden',panel).click()
  await panel.getByText('Zweite Rückmeldung').waitFor()
  await panel.getByText('Die vereinbarte Sequenz wurde geübt.').waitFor()
  await page.setViewportSize({width:820,height:1100})
  await button('Übungen freigeben',panel).click()
  await modal.getByLabel('Karte zwei').check()
  await modal.locator('[name=expires]').fill(calendarDate())
  await modal.locator('[name=reason]').fill('Nur die zweite Karte.')
  await modal.getByLabel(/Person, Nachweis/).check()
  await button('Übungen freigeben',modal).click()
  await button('Übungen drucken',panel).click()
  assert.doesNotMatch(await modal.innerText(),/Karte eins/)
  await modal.getByLabel(/Person, Nachweis/).check()
  // Apply real print CSS before the authorized response arrives. Capture
  // the printable DOM without opening a native dialog or using a printer.
  await page.evaluate(()=>{window.print=()=>{window.printed=document.body.innerText}})
  await page.route('**/exercises',async route=>{
    await page.emulateMedia({media:'print'})
    await route.continue()
  },{times:1})
  await button('Übungen drucken',modal).click()
  await page.waitForFunction(()=>window.printed!==undefined)
  assert.equal((await page.evaluate(()=>window.printed)).replace(/\s+/g,' '),'Übungen für zu Hause Karte zwei')
  assert.equal(await page.locator('.speech-print').count(),0)
  await page.emulateMedia({media:'screen'})
  await button('Freigabe zurückziehen',panel).click()
  await modal.locator('[name=reason]').fill('Vollmacht zurückgezogen')
  await modal.getByLabel(/Ausgabe für diese Anfrage sperren/).check()
  await button('Freigabe zurückziehen',modal).click()
  await panel.getByText(/Anfrage abgelehnt/).waitFor()
  assert.equal(await button('Übungen drucken',panel).count(),0)
  assert.deepEqual(errors,[])
})
