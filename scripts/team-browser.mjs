// Isolated treatment-team trial for two browser contexts. Only testServer creates sessions.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { test } from 'node:test'
import { testServer } from '../server/testing.ts'
import { testProvider } from '../server/test-provider.ts'

const button = (page,name) => page.getByRole('button',{name,exact:true})
const visible = locator => locator.waitFor({state:'visible'})
const dest = 'output/playwright'

test('Behandlungsteam auf Desktop und Tablet, Ausnahmeentzug und dokumentierte Prüfung', {timeout:90_000}, async t=>{
  const {url,login} = await testServer(t,false,testProvider,true)
  const owner = await login()
  const sub = randomUUID()
  const post = async (path,body) => {
    const response = await fetch(url+path,{method:'POST',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(response.status,201,path)
    return response.json()
  }
  await post('/patients',{firstName:'Lina',lastName:'Testfall',birthDate:'1992-03-19'})
  const other=await post('/patients',{firstName:'Lina',lastName:'Testfall',birthDate:'1998-06-30'})
  await post('/patients/'+other.id+'/entries',{title:'Übergabe',content:'Zusätzlicher Termin am Dienstag'})

  const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL || undefined})
  t.after(()=>browser.close())
  const errors = []
  mkdirSync(dest,{recursive:true})
  async function workstation(headers,tablet=false) {
    const viewport=tablet ? {width:820,height:1180} : {width:1360,height:850}
    const context = await browser.newContext({viewport,locale:'de-DE',hasTouch:tablet})
    const [name,value] = headers.cookie.split('=')
    await context.addCookies([{name,value,url:url+'/',httpOnly:true,sameSite:'Strict'}])
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(new URL(url).origin)
    return page
  }
  const lead = await workstation(owner)
  const dialog = lead.getByRole('dialog')
  await button(lead,'Einstellungen').click()
  await button(lead,'Neues Mitglied').click()
  await dialog.locator('[name=name]').fill('Testteam Nord')
  await dialog.locator('[name=email]').fill('testteam@example.invalid')
  await dialog.getByRole('checkbox',{name:'Behandlung',exact:true}).check()
  await dialog.locator('[name=scope]').selectOption('treatment')
  await dialog.getByRole('combobox',{name:'Anmeldung'}).selectOption('manual')
  await dialog.locator('[name=keycloakId]').fill(sub)
  await button(dialog,'Speichern').click()
  await visible(button(lead,'Testteam Nord bearbeiten'))
  await button(lead,'Behandlungsteam').click()
  await button(lead,'Patient zuordnen').click()
  await dialog.getByRole('searchbox').fill('Testfall')
  await button(dialog,'Lina Testfall · 19.03.1992').click()
  await button(dialog,'Patient zuordnen').click()
  await visible(button(lead,'Entfernen'))

  async function openRoster(count) {
    const staff=await workstation(await login(sub),true)
    await button(staff,'Seitenleiste umschalten').tap()
    await button(staff,'Patienten').tap()
    const rows=staff.locator('button.directory')
    await visible(rows.first())
    assert.equal(await rows.count(),count)
    await visible(rows.filter({hasText:'19.03.1992'}))
    return staff
  }
  await (await openRoster(1)).close()
  await button(lead,'Ausnahme erlauben').click()
  await button(dialog,'Lina Testfall · 30.06.1998').click()
  await dialog.locator('[name=minutes]').fill('20')
  await dialog.locator('[name=reason]').fill('Kurzfristige Übernahme der Behandlung')
  await button(dialog,'Ausnahme erlauben').click()
  await visible(button(lead,'Entziehen'))
  await lead.screenshot({path:dest+'/behandlungsteam.png'})
  const staff=await openRoster(2)
  await staff.locator('button.directory').filter({hasText:'30.06.1998'}).tap()
  await visible(staff.getByText('Zusätzlicher Termin am Dienstag',{exact:true}))
  await staff.screenshot({path:dest+'/behandlungsteam-tablet.png'})
  await button(lead,'Entziehen').click()
  await button(dialog,'Zugriff beenden').click()
  await visible(staff.getByRole('heading',{name:'Arbeitsplatz gesperrt'}))
  assert.doesNotMatch(await staff.locator('body').innerText(),/Testfall|Dienstag/)
  await staff.close()
  await button(lead,'Prüfen').click()
  await dialog.locator('[name=result]').selectOption('accepted')
  await dialog.locator('[name=note]').fill('Termin und Anlass überprüft')
  await lead.screenshot({path:dest+'/ausnahme-pruefen.png'})
  await button(dialog,'Prüfung dokumentieren').click()
  await lead.locator('.coverage-history summary').click()
  await visible(lead.getByText(/Geprüft .*Termin und Anlass überprüft/))
  await (await openRoster(1)).close()
  assert.deepEqual(errors,[])
})
