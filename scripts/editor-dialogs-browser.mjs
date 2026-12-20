import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calendarDate,monday} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Termin und Stammdaten schützen Eingaben nach Fehlern und Versionsvergleich', {timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const headers=await login()
  async function request(path,method='GET',body) {
    const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.ok(response.ok,path+' '+response.status)
    return response.json()
  }
  const [admin]=await request('/users')
  const patient=await request('/patients','POST',{firstName:'Nora',lastName:'Dialogprobe',birthDate:'1999-01-02'})
  const appointment=await request('/appointments','POST',{patientId:patient.id,userId:admin.id,
    date:monday(calendarDate()),start:'10:00',end:'11:00',type:'Behandlung'})
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  t.after(()=>browser.close())
  const context=await browser.newContext({locale:'de-DE',viewport:{width:1360,height:850}})
  const [name,value]=headers.cookie.split('=')
  await context.addCookies([{name,value,url:url+'/',httpOnly:true,sameSite:'Strict'}])
  const page=await context.newPage()
  page.setDefaultTimeout(7500)
  const dialog=page.getByRole('dialog')
  const click=(name,root=dialog)=>root.getByRole('button',{name,exact:true}).click()
  const warning=dialog.getByText('Eingaben verwerfen?',{exact:false})
  const closed=()=>dialog.waitFor({state:'detached'})
  const escape=()=>page.keyboard.press('Escape')

  async function check(open,path,key) {
    const field=dialog.locator('[name="'+key+'"]')
    await open()
    await escape()
    await closed()
    for (const dismiss of [escape,()=>page.mouse.click(5,5),()=>click('Abbrechen'),()=>click('Schließen')]) {
      await open()
      await field.fill('Entwurf')
      await dismiss()
      await warning.waitFor()
      assert.equal(await field.inputValue(),'Entwurf')
      await field.fill('Korrektur')
      await warning.waitFor({state:'hidden'})
      await dismiss()
      await warning.waitFor()
      await click('Abbrechen')
      await closed()
    }

    await open()
    await field.fill('Entwurf')
    await page.route(url+path,route=>route.fulfill({status:422,json:{error:'Testfehler'}}),{times:1})
    await click('Speichern')
    await dialog.getByText('Testfehler').waitFor()
    await escape()
    await warning.waitFor()
    assert.equal(await field.inputValue(),'Entwurf')

    // A concurrent edit creates a real revision conflict. Saving must disarm the previous warning.
    await request(path,'PATCH',{revision:1,[key]:'Serverwert'})
    await click('Speichern')
    await click('Zurück zur Eingabe')
    await escape()
    await warning.waitFor()
    await click('Speichern')
    await dialog.locator('.compare label').filter({hasText:'Meine Eingabe'}).click()
    await click('Auswahl übernehmen')
    assert.equal(await field.inputValue(),'Entwurf')
    await escape()
    await warning.waitFor()
    await field.fill('Serverwert')
    await warning.waitFor({state:'hidden'})
    await field.fill('Zweiter Entwurf')
    await request(path,'PATCH',{revision:2,[key]:'Aktualisiert'})
    await click('Speichern')
    await dialog.locator('.compare label').filter({hasText:'Aktueller Stand'}).click()
    await click('Auswahl übernehmen')
    assert.equal(await field.inputValue(),'Aktualisiert')
    await escape()
    await closed()
  }

  await page.goto(new URL(url).origin)
  await click('Kalender',page.getByRole('navigation',{name:'Hauptnavigation'}))
  const editAppointment=async()=>{
    await page.locator('.event').first().click()
    await dialog.locator('.selected-patient').waitFor()
  }
  await editAppointment()
  await dialog.locator('[name=room]').press('Alt+ArrowDown')
  await escape()
  await warning.waitFor()
  await click('Abbrechen')
  await closed()
  await editAppointment()
  await click('Patienten wechseln')
  await escape()
  await warning.waitFor()
  await dialog.getByRole('searchbox').fill(patient.lastName)
  await dialog.getByRole('button',{name:/Nora Dialogprobe/}).click()
  await escape()
  await closed()
  await check(editAppointment,'/appointments/'+appointment.id,'room')
  await click('Patienten',page)
  await page.locator('button.directory').filter({hasText:patient.lastName}).click()
  await check(()=>click('Stammdaten',page),'/patients/'+patient.id,'phone')
})
