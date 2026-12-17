import {test} from 'node:test'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {calendarDate} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

async function setup(t){
  const {url,login}=await testServer(t,false,testProvider,true)
  const staff=await login()
  const origin=new URL(url).origin
  const send=async(path,body,method=body?'POST':'GET')=>{
    const response=await fetch(url+path,{method,headers:{...staff,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await response.json()
    assert.ok(response.ok,path+' '+JSON.stringify(data))
    return data
  }
  const {user}=await send('/me')
  const date=calendarDate()
  const {id}=await send('/patients',{firstName:'Nora',lastName:'West',birthDate:'1999-02-02'})
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const errors=[]
  async function station(account=staff){
    const page=await browser.newPage({viewport:{width:1440,height:1000}})
    const [name,value]=account.cookie.split('=')
    await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    page.setDefaultTimeout(7500)
    page.on('pageerror',err=>errors.push(err.message))
    const root=process.env.SITES_CLIENT_DIR
    if(root) await page.route(origin+'/**',route=>{
      const path=new URL(route.request().url()).pathname
      if(path==='/') return route.fulfill({path:join(root,'index.html')})
      if(/^\/assets\/[a-zA-Z0-9._-]+$/.test(path) || path==='/openhealth.svg') return route.fulfill({path:join(root,path)})
      return route.continue()
    })
    const press=name=>page.getByRole('button',{name,exact:true}).click()
    await page.goto(origin)
    return {page,press}
  }
  return {login,user,send,date,id,station,errors}
}

test('Standorte · Planung einrichten, Kalender filtern, Konflikt erkennen und freie Zeit buchen',{timeout:90000},async t=>{
  const {user,send,date,id,station,errors}=await setup(t)
  const {page,press}=await station()
  await press('Einstellungen')
  await press('Praxis')
  await press('Standort')
  await page.getByLabel('Standortplanung aktivieren').check()
  await page.getByLabel('Wegezeit zwischen Standorten in Minuten').fill('25')
  for(const [index,site] of ['Nord','Süd'].entries()){
    const item=page.locator('.practice-item').nth(index)
    await item.getByLabel('Bezeichnung').fill(site)
    await item.getByLabel('Räume').fill('Raum '+site)
    await item.locator('summary').click()
    await item.getByLabel(user.name).check()
  }
  const done=page.waitForResponse(r=>r.request().method()==='PUT' && r.url().endsWith('/practice'))
  await press('Speichern')
  assert.equal((await done).status(),200)
  const plan=await send('/practice')
  assert.equal(plan.travelMinutes,25)
  assert.deepEqual(plan.locations.map(l=>l.staffIds),[[user.id],[user.id]])
  await send('/appointments',{userId:user.id,patientId:id,date,type:'Behandlung',start:'10:00',end:'10:30',room:'Raum Nord'})
  await press('Kalender')
  await page.getByRole('radio',{name:'Tag',exact:true}).click()
  await press('Heute')
  const filter=page.locator('.calendar-sites select')
  const entries=page.locator('.timeline .event').filter({hasText:'Nora West'})
  await entries.first().waitFor()
  await filter.selectOption('Süd')
  await entries.first().waitFor({state:'detached'})
  await press('Neuer Termin')
  await page.locator('#find-patient').fill('Nora')
  await page.locator('.patient-choice .results button').filter({hasText:'Nora West'}).click()
  await page.locator('[name=room]').selectOption('Raum Süd')
  await page.locator('[name=start]').fill('10:30')
  await page.locator('[name=end]').fill('11:00')
  await press('Termin anlegen')
  await page.getByText(/Standortwechsel.*25 Minuten/).waitFor()
  await press('Nächste freie Zeit einsetzen')
  await page.waitForFunction(()=>document.querySelector('[name=start]')?.value==='10:55')
  assert.equal(await page.locator('[name=end]').inputValue(),'11:25')
  await press('Termin anlegen')
  await page.locator('#find-patient').waitFor({state:'detached'})
  await entries.filter({hasText:'10:55'}).waitFor()
  assert.equal(await entries.count(),1)
  await filter.selectOption('')
  await entries.nth(1).waitFor()
  assert.equal(await entries.count(),2)
  assert.deepEqual(errors,[])
})

test('Standorte · Süd geht offline, Nord belegt den Vorschlag, Süd muss erneut prüfen',{timeout:90000},async t=>{
  const {user,send,login,date,id,station,errors}=await setup(t)
  const locations=['Nord','Süd'].map(name=>({name,address:'',rooms:['Raum '+name],staffIds:[user.id]}))
  await send('/practice',{...await send('/practice'),locations,travelMinutes:25},'PUT')
  const other=await send('/patients',{firstName:'Klara',lastName:'Ost',birthDate:'2000-02-02'})
  const schedule=async()=>{
    const list=await send('/appointments?from='+date+'&to='+date)
    return list.map(a=>[a.userId,a.patientId,a.room,a.start,a.end])
  }
  async function desk(site,firstName){
    const keycloakId=randomUUID()
    await send('/users',{name:'Empfang '+site,keycloakId,email:keycloakId+'@example.invalid',roles:['reception']})
    const {page,press}=await station(await login(keycloakId))
    await press('Kalender')
    await page.getByRole('radio',{name:'Tag',exact:true}).click()
    await press('Heute')
    await page.locator('.calendar-sites select').selectOption(site)
    await press('Neuer Termin')
    await page.locator('#find-patient').fill(firstName)
    await page.locator('.patient-choice .results button').filter({hasText:firstName}).click()
    await page.locator('[name=userId]').selectOption(user.id)
    await page.locator('[name=room]').selectOption('Raum '+site)
    await page.locator('[name=date]').fill(date)
    await page.locator('[name=start]').fill('11:00')
    await page.locator('[name=end]').fill('11:30')
    async function post(button,path,status){
      const response=page.waitForResponse(r=>r.request().method()==='POST' && r.url().endsWith(path))
      await press(button)
      const result=await response
      assert.equal(result.status(),status)
      return result.json()
    }
    const book=status=>post('Termin anlegen','/appointments',status)
    const suggest=async(start,end)=>{
      const result=await post('Nächste freie Zeit einsetzen','/appointments/suggest',200)
      assert.deepEqual(result,{location:site,start,end})
      await page.waitForFunction(([from,to])=>document.querySelector('[name=start]')?.value===from &&
        document.querySelector('[name=end]')?.value===to,[start,end])
    }
    return {page,press,book,suggest}
  }
  const south=await desk('Süd','Nora')
  const north=await desk('Nord','Klara')
  await south.suggest('11:00','11:30')
  const attempts=[]
  south.page.on('request',req=>{
    if(req.method()==='POST' && req.url().endsWith('/appointments')) attempts.push(req.postDataJSON().start)
  })
  await south.page.context().setOffline(true)
  await south.page.waitForFunction(()=>!navigator.onLine)
  await south.press('Termin anlegen')
  await south.page.getByText(/Speicherung nicht bestätigt/).waitFor()
  assert.deepEqual(await schedule(),[])
  const offlineAttempts=attempts.length
  assert.ok(offlineAttempts>0)
  await north.book(201)
  const occupied=[user.id,other.id,'Raum Nord','11:00','11:30']
  assert.deepEqual(await schedule(),[occupied])
  await south.page.context().setOffline(false)
  await south.page.waitForFunction(()=>navigator.onLine)
  assert.equal(await south.page.locator('[name=start]').inputValue(),'11:00')
  assert.equal(attempts.length,offlineAttempts)
  const stale=await south.book(409)
  assert.match(stale.error,/Behandlungsperson.*bereits gebucht/)
  assert.doesNotMatch(JSON.stringify(stale),/Klara|Raum Nord/)
  await south.page.getByText(stale.error).waitFor()
  assert.deepEqual(await schedule(),[occupied])
  await south.suggest('11:55','12:25')
  assert.deepEqual(await schedule(),[occupied])
  await south.book(201)
  await south.page.locator('.timeline .event').filter({hasText:'Nora West'}).filter({hasText:'11:55'}).waitFor()
  assert.deepEqual(await schedule(),[occupied,[user.id,id,'Raum Süd','11:55','12:25']])
  assert.deepEqual(attempts.slice(offlineAttempts),['11:00','11:55'])
  assert.deepEqual(errors,[])
})
