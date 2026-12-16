// Scheduling trial on isolated synthetic data. testServer supplies the local test session.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {calendarDate,monday,plusDays} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Empfang gleicht abgesagten Platz ab, erfasst Rückrufe und bucht erst nach Zusage', {timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  async function create(path,body) {
    const response=await fetch(url+path,{method:'POST',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(response.status,201)
    return response.json()
  }
  const keycloakId=randomUUID()
  await create('/users',{name:'Empfang',email:'empfang@example.invalid',keycloakId,role:'reception'})
  const person=await create('/patients',{firstName:'Nora',lastName:'Kalenderprobe',birthDate:'1999-01-02',phone:'030 000000'})
  const session=await login(keycloakId)
  const get=async path=>{
    const response=await fetch(url+path,{headers:session})
    assert.equal(response.status,200)
    return response.json()
  }
  const start=plusDays(monday(calendarDate()),7)
  const {user}=await (await fetch(url+'/me',{headers:owner})).json()
  const original=await create('/appointments',{patientId:person.id,userId:user.id,date:start,
    start:'09:15',end:'09:45',type:'Behandlung',room:'West'})
  const cancellation=await fetch(url+'/appointments/'+original.id+'/cancel',{method:'POST',
    headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify({revision:1,reason:'Privat'})})
  assert.equal(cancellation.status,200)
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  const context=await browser.newContext({locale:'de-DE',viewport:{width:1360,height:850}})
  const [name,value]=session.cookie.split('=')
  await context.addCookies([{name,value,url:url+'/',httpOnly:true,sameSite:'Strict'}])
  const page=await context.newPage()
  const errors=[]
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message))
  mkdirSync('output/playwright',{recursive:true})
  const snap=id=>page.screenshot({path:'output/playwright/warteliste-'+id+'.png'})
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const dialog=page.getByRole('dialog')
  const field=name=>dialog.locator('[name='+name+']')
  const see=locator=>locator.waitFor({state:'visible'})
  try {
    await page.goto(new URL(url).origin)
    await page.getByRole('navigation',{name:'Hauptnavigation'}).getByRole('button',{name:'Kalender',exact:true}).click()
    await click('Warteliste')
    await click('Wunsch aufnehmen')
    await dialog.getByRole('searchbox').fill(person.lastName)
    await see(dialog.getByRole('button',{name:/Nora Kalenderprobe/}))
    await page.keyboard.press('Enter')
    await see(dialog.locator('.selected-patient'))
    await field('type').selectOption('Behandlung')
    await field('date').fill(start)
    await field('until').fill(plusDays(start,3))
    await field('end').fill('12:00')
    await field('duration').fill('20')
    await field('preferredRoom').fill('West')
    await field('preferredStaff').selectOption(user.id)
    await click('Auf Warteliste setzen')
    await dialog.waitFor({state:'detached'})
    await click('Warteliste')
    await click('Lücken aus Absagen')
    await dialog.getByLabel('Freier Platz').selectOption(original.id)
    await see(dialog.getByText(/09:15 – 09:35 · Behandlung/))
    assert.doesNotMatch(await dialog.innerText(),/Privat/)
    await click('Telefonnummer anzeigen')
    await see(dialog.getByText(person.phone,{exact:true}))
    await field('outcome').selectOption('missed')
    await click('Rückruf festhalten')
    await see(dialog.locator('strong').filter({hasText:'Nicht erreicht'}))
    assert.equal(await dialog.getByRole('button',{name:'Verbindlich buchen'}).count(),0)
    await field('outcome').selectOption('accepted')
    await click('Rückruf festhalten')
    await see(dialog.getByRole('button',{name:'Verbindlich buchen'}))
    await snap('platz-18')
    for(const width of [768,360]) {
      await page.setViewportSize({width,height:800})
      assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
    }
    await snap('mobil-18')
    assert.equal((await get('/appointments/waitlist')).length,1)
    await click('Verbindlich buchen')
    await see(dialog.getByText(/Gebucht für Nora Kalenderprobe/))
    assert.deepEqual(await get('/appointments/waitlist'),[])
    const booked=(await get('/patients/'+person.id+'/appointments')).filter(a=>!a.cancelledAt)
    assert.equal(booked.length,1)
    assert.deepEqual([booked[0].start,booked[0].end,booked[0].room],['09:15','09:35','West'])
    assert.deepEqual(errors,[])
  } catch(e) {
    await snap('fehler-18')
    throw e
  } finally {await browser.close()}
})
