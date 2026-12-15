// Browser probe for OH-07/08. Only the test server creates these sessions.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { testServer } from '../server/testing.ts'
import { testProvider } from '../server/test-provider.ts'

const button = (page,name) => page.getByRole('button',{name,exact:true})
const visible = locator => locator.waitFor({state:'visible'})
const dest = 'output/playwright'

test('Freigabe erteilen, berichtigen, Zugriff entziehen und Aktenkopie herunterladen', {timeout:90_000}, async t=>{
  const {url,login} = await testServer(t,false,testProvider,true)
  const owner = await login()
  const sub = randomUUID()
  const post = async (path,body) => {
    const response = await fetch(url+path,{method:'POST',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(response.status,201,path)
    return response.json()
  }
  const user=await post('/users',{name:'Testvertretung',email:'vertretung@example.invalid',keycloakId:sub,role:'practitioner',coverageOnly:true})
  const patient = await post('/patients',{firstName:'Lina',lastName:'Testfall',birthDate:'1992-03-19'})
  await post('/patients',{firstName:'Lina',lastName:'Testfall',birthDate:'1998-06-30'})
  await post('/patients/'+patient.id+'/entries',{title:'Übergabe',content:'Termin am Montag'})

  const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL || undefined})
  t.after(()=>browser.close())
  const errors = []
  mkdirSync(dest,{recursive:true})
  async function workstation(headers) {
    const context = await browser.newContext({viewport:{width:1360,height:850},locale:'de-DE'})
    const [name,value] = headers.cookie.split('=')
    await context.addCookies([{name,value,url:url+'/',httpOnly:true,sameSite:'Strict'}])
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(new URL(url).origin)
    return page
  }
  const lead = await workstation(owner)
  await button(lead,'Einstellungen').click()
  await button(lead,'Vertretung').click()
  await button(lead,'Freigabe erteilen').click()
  const dialog = lead.getByRole('dialog')
  await dialog.getByRole('searchbox').fill('Testfall')
  await button(dialog,'Lina Testfall · 19.03.1992').click()
  // Avoid ambiguous wall-clock inputs during the change to winter time.
  const dates = [-1,1].map(n=>new Intl.DateTimeFormat('sv-SE',{
    timeZone:'Europe/Berlin',dateStyle:'short',
  }).format(new Date(Date.now()+n*86400000))+'T12:00')
  await dialog.locator('[name=starts]').fill(dates[0])
  await dialog.locator('[name=ends]').fill(dates[1])
  await button(dialog,'Freigabe erteilen').click()
  await visible(button(lead,'Entziehen'))
  await lead.screenshot({path:dest+'/vertretung.png'})

  const staff = await workstation(await login(sub))
  await button(staff,'Patienten').click()
  const rows = staff.locator('button.directory')
  await visible(rows.first())
  assert.equal(await rows.count(),1)
  assert.match(await rows.innerText(),/19\.03\.1992/)
  await rows.click()
  await button(staff,'Berichtigen oder ergänzen').click()
  assert.equal(await staff.locator('button').filter({hasText:'Aktenkopie'}).count(),0)
  await staff.locator('dialog [name=reason]').fill('Übertragungsfehler')
  await staff.locator('dialog [name=content]').fill('Termin am Dienstag')
  await button(staff,'Änderung speichern').click()
  await visible(staff.getByText('Termin am Dienstag',{exact:true}))
  await visible(staff.getByText('Termin am Montag',{exact:true}))
  await staff.screenshot({path:dest+'/berichtigung.png'})
  await button(lead,'Entziehen').click()
  await button(lead,'Jetzt entziehen').click()
  await visible(staff.getByRole('heading',{name:'Arbeitsplatz gesperrt'}))
  assert.doesNotMatch(await staff.locator('body').innerText(),/Testfall|Termin am/)
  await staff.close()

  // A second grant ends while a chart is open, without manual revocation.
  const end=Date.now()+6500
  await post('/coverage/'+user.id+'/grants',{patientId:patient.id,
    startsAt:new Date(Date.now()-1000).toISOString(),endsAt:new Date(end).toISOString()})
  const limited=await login(sub)
  const timed=await workstation(limited)
  await button(timed,'Patienten').click()
  await timed.locator('button.directory').click()
  await visible(timed.getByText('Termin am Dienstag',{exact:true}))
  await visible(timed.getByRole('heading',{name:'Arbeitsplatz gesperrt'}))
  assert.doesNotMatch(await timed.locator('body').innerText(),/Testfall|Termin am/)
  const denied=await fetch(url+'/patients/'+patient.id+'/entries',{headers:limited})
  assert.ok([401,404].includes(denied.status))
  assert.doesNotMatch(await denied.text(),/Termin am/)
  await timed.close()

  await button(lead,'Patienten').click()
  await lead.locator('button.directory').filter({hasText:'19.03.1992'}).click()
  await visible(lead.getByText('Termin am Dienstag',{exact:true}))
  await button(lead,'Aktenkopie').click()
  for(const name of ['identity','thirdParty','storage']) await dialog.locator('[name='+name+']').check()
  await lead.screenshot({path:dest+'/aktenkopie.png'})
  const got = lead.waitForEvent('download')
  await button(dialog,'ZIP herunterladen').click()
  const download = await got
  assert.equal(download.suggestedFilename(),'OpenHealth-Aktenkopie.zip')
  const bytes = await readFile(await download.path())
  assert.equal(bytes.readUInt32LE(0),0x04034b50)
  for (const name of ['Akte.txt','Akte.json','Pruefbericht.json','SHA256SUMS']) assert.ok(bytes.includes(name))
  await download.delete()
  assert.deepEqual(errors,[])
})
