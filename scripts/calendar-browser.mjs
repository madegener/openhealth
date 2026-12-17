// Scheduling trial on isolated synthetic data. testServer supplies the local test session.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {calendarDate,monday,plusDays} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Urlaub sperrt Buchungen. Empfang löst den Terminwunsch ein und verschiebt per Tastatur', {timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  async function create(path,body) {
    const response=await fetch(url+path,{method:'POST',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(response.status,201)
    return response.json()
  }
  const keycloakId=randomUUID()
  await create('/users',{name:'Empfang',email:'empfang@example.invalid',keycloakId,role:'reception'})
  const person=await create('/patients',{firstName:'Nora',lastName:'Kalenderprobe',birthDate:'1999-01-02'})
  const session=await login(keycloakId)
  const get=async path=>{
    const response=await fetch(url+path,{headers:session})
    assert.equal(response.status,200)
    return response.json()
  }
  const start=plusDays(monday(calendarDate()),7)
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
  const snap=id=>page.screenshot({path:'output/playwright/kalender-'+id+'.png'})
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const dialog=page.getByRole('dialog')
  const field=name=>dialog.locator('[name='+name+']')
  const see=locator=>locator.waitFor({state:'visible'})
  try {
    await page.goto(new URL(url).origin)
    await page.getByRole('navigation',{name:'Hauptnavigation'}).getByRole('button',{name:'Kalender',exact:true}).click()
    // The empty day track uses pointer coordinates for time and the usual default for keyboard entry.
    const track=page.getByRole('button',{name:/^Termin anlegen am /}).first()
    await track.press('Enter')
    assert.equal(await field('start').inputValue(),'09:00')
    await page.keyboard.press('Escape')
    const height=await track.evaluate(el=>el.getBoundingClientRect().height)
    await track.click({position:{x:12,y:height*(10*60+32)/1440}})
    assert.equal(await field('start').inputValue(),'10:30')
    await page.keyboard.press('Escape')
    await click('Abwesenheiten')
    await field('from').fill(start)
    await field('to').fill(start)
    await click('Zeitraum sperren')
    await see(dialog.getByRole('button',{name:'Entfernen',exact:true}))
    await page.keyboard.press('Escape')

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
    await click('Auf Warteliste setzen')
    await dialog.waitFor({state:'detached'})
    await click('Warteliste')
    await see(dialog.getByRole('button',{name:'Termin buchen'}))
    await snap('warteliste-04')
    await click('Termin buchen')
    await see(dialog.locator('.selected-patient'))
    await click('Termin anlegen')
    await see(dialog.getByText(/an diesem Tag abwesend/))
    assert.equal((await get('/appointments/waitlist')).length,1)
    await field('date').fill(plusDays(start,1))
    await field('room').fill('Raum 1')
    await click('Termin anlegen')
    await dialog.waitFor({state:'detached'})
    assert.deepEqual(await get('/appointments/waitlist'),[])

    await page.locator('.event').focus()
    await page.keyboard.press('Enter')
    await field('room').fill('Raum 2')
    await page.keyboard.press('Alt+ArrowRight')
    await page.keyboard.press('Alt+ArrowDown')
    assert.equal(await field('date').inputValue(),plusDays(start,2))
    assert.equal(await field('start').inputValue(),'09:15')
    assert.equal(await field('end').inputValue(),'09:45')
    await snap('umbuchung-04')
    await click('Speichern')
    await dialog.waitFor({state:'detached'})
    const rows=await get('/patients/'+person.id+'/appointments')
    assert.equal(rows.length,1)
    assert.equal(rows[0].room,'Raum 2')
    assert.equal(rows[0].date,plusDays(start,2))
    assert.equal(rows[0].start,'09:15')
    assert.equal(rows[0].revision,2)
    assert.deepEqual(errors,[])
  } catch(e) {
    await snap('fehler-04')
    throw e
  } finally {await browser.close()}
})
