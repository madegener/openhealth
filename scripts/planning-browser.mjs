import {test} from 'node:test'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {calendarDate,monday,plusDays} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Wochenvergleich · Vorschau, fremde Buchung, erneute Freigabe und Rückruf im Arbeitsbereich',{timeout:90000},async t=>{
  const {url,login,pool}=await testServer(t,false,testProvider,true)
  const account=await login()
  const origin=new URL(url).origin
  const send=async(path,body)=>{
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...account,'Content-Type':'application/json'},
      body:JSON.stringify(body)})
    const data=await response.json()
    assert.ok(response.ok,path+' '+JSON.stringify(data))
    return data
  }
  const {user}=await send('/me')
  const keycloakId=randomUUID()
  const other=await send('/users',{name:'Zweite Fachkraft',email:keycloakId+'@example.invalid',role:'practitioner',keycloakId})
  const person=firstName=>send('/patients',{firstName,lastName:'Fiktiv',birthDate:'1999-02-02'})
  const one=await person('Nora'),two=await person('Simon')
  const date=plusDays(monday(calendarDate()),7)
  const slot={date,start:'14:00',end:'14:30',room:'Raum 1',type:'Behandlung',userId:user.id,patientId:one.id}
  const target=await send('/appointments',slot)
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const errors=[]
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  const [name,value]=account.cookie.split('=')
  await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  page.setDefaultTimeout(7500)
  page.on('pageerror',err=>errors.push(err.message))
  const root=process.env.PLANNING_CLIENT_DIR
  if(root) await page.route(origin+'/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/') return route.fulfill({path:join(root,'index.html')})
    if(/^\/assets\/[a-zA-Z0-9._-]+$/.test(path) || path==='/openhealth.svg') return route.fulfill({path:join(root,path)})
    return route.continue()
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const approve=()=>button('Variante A bestätigen und prüfen').click()
  const call=button('Rückrufaufgabe anlegen')
  await page.goto(origin)
  await button('Wochenvergleich').click()
  await page.getByLabel('Fachkraft B').selectOption(user.id)
  await button('Woche vergleichen').click()
  await page.getByText('Ausgangslage',{exact:true}).waitFor()
  await page.locator('.wp-columns summary').first().click()
  await page.locator('.wp-columns').getByText('Nora Fiktiv').first().waitFor()
  await approve()
  const work=page.locator('.wp-work')
  await work.getByText(/Vorschlag.*14:00.*Raum 2/).waitFor()
  assert.deepEqual(await send('/tasks'),[])
  await send('/appointments',{...slot,userId:other.id,patientId:two.id,room:'Raum 2'})
  await call.click()
  await page.getByText(/Vorschläge sind gesperrt/).waitFor()
  assert.equal(await call.isDisabled(),true)
  assert.deepEqual(await send('/tasks'),[])
  await button('Woche neu vergleichen').click()
  await approve()
  await work.getByText(/Vorschlag.*14:00.*Raum 3/).waitFor()
  await page.setViewportSize({width:768,height:960})
  assert.equal(await page.locator('.week-planning').evaluate(el=>el.scrollWidth<=el.clientWidth),true)
  await call.click()
  await work.getByText('Aufgabe vorhanden').waitFor()
  await page.setViewportSize({width:1440,height:1000})
  await button('Aufgaben').click()
  await page.getByLabel('Auslöser').selectOption('planning.callback')
  await page.locator('.task-row').filter({hasText:'Nora Fiktiv'}).waitFor()
  assert.equal(await page.locator('.task-row').count(),1)
  await button('Wochenvergleich').click()
  await button('Woche vergleichen').click()
  await approve()
  await work.getByText('Aufgabe vorhanden').waitFor()
  assert.equal(await call.count(),0)
  assert.equal((await send('/tasks')).length,1)
  assert.deepEqual((await pool.query('SELECT revision,room FROM appointments WHERE id=$1',[target.id])).rows,[{revision:1,room:'Raum 1'}])
  assert.deepEqual(errors,[])
})
