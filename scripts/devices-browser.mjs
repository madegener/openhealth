import {test} from 'node:test'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {sampleMeasurement} from '../shared/devices.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Geräteeingang · Testdatei, Doppelmeldung und bestätigte Korrektur derselben Messung',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const account=await login()
  const origin=new URL(url).origin
  const send=async(path,body)=>{
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...account,'Content-Type':'application/json'},
      body:JSON.stringify(body)})
    const data=await response.json()
    assert.ok(response.ok,path+' '+JSON.stringify(data))
    return data
  }
  const patient=await send('/patients',sampleMeasurement.person)
  const chart='/patients/'+patient.id
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const errors=[]
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  const [name,value]=account.cookie.split('=')
  await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  page.setDefaultTimeout(7500)
  page.on('pageerror',err=>errors.push(err.message))
  const root=process.env.DEVICES_CLIENT_DIR
  if(root) await page.route(origin+'/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/') return route.fulfill({path:join(root,'index.html')})
    if(/^\/assets\/[a-zA-Z0-9._-]+$/.test(path) || path==='/openhealth.svg') return route.fulfill({path:join(root,path)})
    return route.continue()
  })
  const press=name=>page.getByRole('button',{name,exact:true}).click()
  const confirmation=page.getByLabel('Person, Quelle und Fassung geprüft')
  await page.goto(origin)
  await press('Geräteeingang')
  await page.getByLabel('Messdatei').setInputFiles({
    name:'synthetisch.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sampleMeasurement)),
  })
  await press('Einlesen')
  await page.getByText('Zur Prüfung · 1').waitFor()
  await page.getByText(/Maja Testfall.*05\.06\.1996/).waitFor()
  await page.getByText('Genau eine passende Akte · '+patient.id.slice(0,8)).waitFor()
  await page.getByText('12 Wiederholungen',{exact:true}).waitFor()
  await press('Testmessung einlesen')
  await page.getByText(/Bereits eingelesen/).waitFor()
  assert.equal((await send('/devices')).length,1)
  await press('In Akte übernehmen')
  assert.deepEqual(await send(chart+'/entries'),[])
  await confirmation.check()
  await press('In Akte übernehmen')
  await page.getByText('Messung in die Testakte übernommen.').waitFor()
  await page.getByText('Zur Prüfung · 0').waitFor()
  const original=await send(chart+'/entries')
  assert.equal(original.length,1)
  assert.match(original[0].content,/12 Wiederholungen/)
  await press('Testkorrektur einlesen')
  await page.getByText(/14 Wiederholungen.*Vorige Lieferung 12.*Fassung 1 in der Akte/).waitFor()
  assert.equal(await confirmation.isChecked(),false)
  assert.deepEqual(await send(chart+'/amendments'),[])
  await confirmation.check()
  await press('Korrektur bestätigen')
  await page.getByText('Korrektur beim ursprünglichen Eintrag ergänzt.').waitFor()
  await page.getByText('Zur Prüfung · 0').waitFor()
  await page.reload()
  await press('Geräteeingang')
  await page.getByText(/Fassung 2 in der Akte/).waitFor()
  assert.equal(await confirmation.count(),0)
  assert.deepEqual(await send(chart+'/entries'),original)
  const changes=await send(chart+'/amendments')
  assert.equal(changes.length,1)
  assert.equal(changes[0].entryId,original[0].id)
  assert.match(changes[0].content,/14 Wiederholungen/)
  assert.deepEqual(errors,[])
})
