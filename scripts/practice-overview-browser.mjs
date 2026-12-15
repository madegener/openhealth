import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {calendarDate,clock,monday,plusDays} from '../shared/dates.ts'

test('Praxisübersicht · belegte Zeitfenster, Ersatz und optionale Finanzzahlen auf Desktop und Tablet',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const headers=await login()
  async function send(path,body) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!response.ok) assert.fail(path+' '+await response.text())
    return response.json()
  }
  const {user}=await send('/me')
  const patient=await send('/patients',{firstName:'Klara',lastName:'Übersicht',birthDate:'1999-02-19'})
  const keycloakId=randomUUID()
  await send('/users',{name:'Empfangsprobe',keycloakId,email:'empfang@example.invalid',role:'reception'})
  await send('/modules/billing/install',{})
  await send('/modules/billing/activate',{})
  const date=monday(calendarDate())
  const slot={userId:user.id,patientId:patient.id,date,type:'Behandlung',room:'West'}
  const ids=[]
  for(let n=0;n<10;n++) {
    const {id}=await send('/appointments',{...slot,start:clock(480+30*n),end:clock(510+30*n)})
    ids.push(id)
  }
  for(const id of ids.slice(0,2)) await send('/appointments/'+id+'/cancel',{revision:1,reason:'Synthetische Absage'})
  await send('/appointments',{...slot,start:'08:00',end:'08:30'})
  await send('/appointments',{...slot,replacesId:ids[1],date:plusDays(date,1),start:'08:30',end:'09:00'})
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const origin=new URL(url).origin
  const errors=[]
  async function station(session) {
    const page=await browser.newPage({locale:'de-DE',viewport:{width:1366,height:900}})
    const [name,value]=session.cookie.split('=')
    await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(7500)
    await page.goto(origin)
    return page
  }
  const p=await station(headers)
  const button=(name,page=p)=>page.getByRole('button',{name,exact:true})
  await button('Praxisübersicht').click()
  const main=p.getByRole('main')
  await main.getByText('9 von 10',{exact:true}).waitFor()
  await main.getByText('30 Min. offen',{exact:true}).waitFor()
  assert.equal(await main.locator('.overview-finance').count(),0)
  assert.equal(await main.locator('tbody tr').count(),7)
  await main.getByLabel('Bis',{exact:true}).fill(date)
  await main.getByLabel('Offene Posten').selectOption('billing')
  await button('Anzeigen').click()
  await main.getByText('Forderungen (0)').waitFor()
  assert.equal(await main.locator('tbody tr').count(),1)
  assert.match(await main.innerText(),/9 aktuelle Termine/)
  assert.doesNotMatch(await main.innerText(),/Klara|Synthetische Absage/)
  mkdirSync('output/playwright',{recursive:true})
  await p.screenshot({path:'output/playwright/praxisuebersicht.png'})
  await p.setViewportSize({width:820,height:1100})
  await main.locator('summary').click()
  await main.getByText(/Der Zeitraum umfasst/).waitFor()
  await main.getByLabel('Offene Posten').selectOption('')
  assert.equal(await main.locator('.overview-finance').count(),0)
  await button('Anzeigen').click()
  await main.getByText('9 von 10',{exact:true}).waitFor()
  const other=await station(await login(keycloakId))
  await button('Einstellungen',other).waitFor()
  assert.equal(await button('Praxisübersicht',other).count(),0)
  await browser.close()
  assert.deepEqual(errors,[])
})
