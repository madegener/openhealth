import {test} from 'node:test'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {calendarDate} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Hausbesuch · offline auswählen und schreiben, online prüfen, Antwortverlust und Sitzungsende',{timeout:90000},async t=>{
  const {url,login,pool}=await testServer(t,false,testProvider,true)
  const staff=await login()
  const origin=new URL(url).origin
  const send=async(path,body)=>{
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...staff,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await response.json()
    assert.ok(response.ok,path+' '+JSON.stringify(data))
    return data
  }
  const mod='/modules/physiotherapy'
  await send(mod+'/install',{})
  await send(mod+'/activate',{})
  const {user}=await send('/me')
  const date=calendarDate()
  for(const [firstName,start,end] of [['Nora','10:00','10:30'],['Karla','11:00','11:30']]){
    const {id}=await send('/patients',{firstName,lastName:'West',birthDate:'1999-02-02',address:'Übungsweg 1',phone:'123456789'})
    const order=await send(mod+'/patients/'+id+'/entries',{formId:'series',values:{title:'Verordnung A',prescribed:date,
      units:6,treatment:'Krankengymnastik',goal:'Privates Ziel'}})
    await send('/appointments',{userId:user.id,patientId:id,date,type:'Behandlung',start,end,room:'West',seriesId:order.id})
  }
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const page=await browser.newPage({viewport:{width:820,height:1180},hasTouch:true})
  const [name,value]=staff.cookie.split('=')
  const ctx=page.context()
  await ctx.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  page.setDefaultTimeout(7500)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  const root=process.env.VISITS_CLIENT_DIR
  if(root) await page.route(origin+'/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/') return route.fulfill({path:join(root,'index.html')})
    if(/^\/assets\/[a-zA-Z0-9._-]+$/.test(path) || path==='/openhealth.svg') return route.fulfill({path:join(root,path)})
    return route.continue()
  })
  const press=name=>page.getByRole('button',{name,exact:true}).click()
  const show=text=>page.getByText(text,{exact:false}).first().waitFor()
  const sessionCount=async()=>Number((await pool.query("SELECT COUNT(*) FROM module_entries WHERE form_id='session'")).rows[0].count)
  const safe=async()=>assert.doesNotMatch(await page.evaluate(()=>[location.href,JSON.stringify(localStorage),
    JSON.stringify(sessionStorage),window.name].join(' ')),/Übungsweg|Testverlauf|West|123456789/)
  await page.goto(origin)
  await page.getByRole('button',{name:'Seitenleiste umschalten'}).waitFor({state:'attached'})
  if(!await page.locator('#workspace-sidebar').isVisible()) await press('Seitenleiste umschalten')
  await press('Hausbesuche')
  async function take(person){
    const row=page.locator('.visits article').filter({hasText:person})
    await row.getByLabel('Anfahrt in Min.').fill('15')
    await row.getByRole('button',{name:'Wegezeit reservieren'}).click()
    await row.getByLabel('Diesen Besuch mitnehmen').check()
    await row.getByLabel('Anschrift').check()
    await page.getByLabel('Personen, Termine und mitgenommene Unterlagen geprüft').check()
    await press('Tagesausschnitt öffnen')
    await show('Übungsweg 1')
    await ctx.setOffline(true)
    await show('Offline · Nur mitgenommene Inhalte nutzen')
    await page.getByLabel('Behandlungsverlauf').fill('Testverlauf für '+person)
    await safe()
  }
  await take('Nora')
  assert.doesNotMatch(await page.locator('.visits').innerText(),/Karla|Privates Ziel|123456789/)
  assert.equal(await sessionCount(),0)
  await ctx.setOffline(false)
  await press('Entwurf mit Praxisserver abgleichen')
  await show('Abgleich ohne Abweichung')
  assert.equal(await sessionCount(),0)
  const apply='Sitzung verbindlich übernehmen'
  assert.ok(await page.getByRole('button',{name:apply}).isDisabled())
  await page.getByLabel('Identität, aktuellen Stand, Entwurf und Nachweis geprüft').check()
  await page.route('**/visits/*/apply',async route=>{
    const response=await route.fetch()
    assert.equal(response.status(),200)
    await route.abort()
  },{times:1})
  await press(apply)
  await page.locator('.visits .error').waitFor()
  assert.equal(await sessionCount(),1)
  await press(apply)
  await show('Sitzung übernommen')
  assert.equal(await sessionCount(),1)
  page.once('dialog',dialog=>dialog.accept())
  await press('Zur Route')
  await take('Karla')
  await pool.query("UPDATE sessions SET idle_until=clock_timestamp()-interval '1 second' WHERE session_id=$1",[staff['X-OpenHealth-Session']])
  await ctx.setOffline(false)
  const denied=page.waitForResponse(r=>r.url().endsWith('/review'))
  await press('Entwurf mit Praxisserver abgleichen')
  assert.equal((await denied).status(),401)
  await page.locator('.visits').waitFor({state:'detached'})
  assert.doesNotMatch(await page.locator('body').innerText(),/Übungsweg|Karla|Testverlauf/)
  assert.equal(await sessionCount(),1)
  await safe()
  assert.deepEqual(errors,[])
})
