import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {calendarDate,plusDays} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Terminportal · eigener Browser, paralleler Anruf, Gegenvorschlag und erneuter Abruf der Serienbuchung',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const origin=new URL(url).origin
  const headers=await login()
  async function send(path,body) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify(body)})
    if(!response.ok) assert.fail(await response.text())
    return response.json()
  }
  const keycloakId=randomUUID()
  await send('/users',{name:'Empfang',email:'empfang@example.invalid',keycloakId,role:'reception'})
  const user=(await send('/me')).user
  const contact={firstName:'Maja',lastName:'Portalprobe',birthDate:'1999-02-02',phone:'030 5550199'}
  const other={...contact,birthDate:'1998-01-01',phone:'030 5550111'}
  const person=await send('/patients',contact)
  await send('/patients',other)
  await send('/modules/physiotherapy/install',{})
  await send('/modules/physiotherapy/activate',{})
  const {id:seriesId}=await send('/modules/physiotherapy/patients/'+person.id+'/series',{
    title:'Verordnung A',prescribed:calendarDate(),units:6,treatment:'Krankengymnastik'})
  const date=plusDays(calendarDate(),7)
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.close())
  const errors=[]
  mkdirSync('output/playwright',{recursive:true})
  const staff=await browser.newPage({locale:'de-DE',viewport:{width:1360,height:950}})
  const web=await browser.newPage({locale:'de-DE',viewport:{width:360,height:800}})
  const [name,value]=(await login(keycloakId)).cookie.split('=')
  await staff.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  for(const p of [web,staff]) {
    p.setDefaultTimeout(10000)
    p.on('pageerror',err=>errors.push(err.message))
  }
  const calls=[]
  web.on('request',req=>{
    const location=new URL(req.url())
    if(location.pathname.startsWith('/api/')) calls.push(location.pathname)
  })
  const button=(name,page=staff)=>page.getByRole('button',{name,exact:true})
  const modal=staff.getByRole('dialog')
  const fill=async(p,row)=>{
    for(const [key,value] of Object.entries(row)) await p.locator('[name='+key+']').fill(value)
  }
  const snap=(p,label)=>p.screenshot({path:'output/playwright/portal-'+label+'.png',fullPage:true})
  try {
    await staff.goto(origin)
    await button('Terminportal').click()
    for(const day of [date,plusDays(date,1)]) {
      await button('Zeitfenster freigeben').click()
      await fill(modal,{date:day,room:'Raum 2'})
      await modal.locator('select[name=userId]').selectOption(user.id)
      await button('Jetzt freigeben').click()
      await modal.waitFor({state:'detached'})
    }
    await web.goto(origin+'/terminportal/')
    await web.locator('.portal-list button').first().click()
    await fill(web,contact)
    await button('Anfrage senden',web).click()
    await web.getByRole('heading',{name:'Angefragt'}).waitFor()
    const code=await web.getByLabel('Geheimer Abrufbeleg').inputValue()
    assert.match(code,/^[a-f0-9]{48}$/)
    assert.equal(web.url(),origin+'/terminportal/')
    assert.equal(await web.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true)
    await snap(web,'anfrage')
    await button('Ansicht schließen',web).click()
    await button('Telefonanfrage').click()
    await fill(modal,other)
    await button('Anruf erfassen').click()
    await modal.getByRole('heading',{name:'Telefonanfrage erfasst'}).waitFor()
    const phoneCode=await modal.getByLabel('Geheimer Abrufbeleg').inputValue()
    assert.notEqual(phoneCode,code)
    await button('Schließen',modal).last().click()
    await button('Anfragen (2)').waitFor()
    const request=day=>staff.locator('.portal-row').filter({hasText:day}).getByRole('button',{name:'Anfrage prüfen'})
    await request('02.02.1999').click()
    assert.ok(await modal.getByRole('button',{name:/01\.01\.1998/}).isDisabled())
    await modal.getByRole('button',{name:/02\.02\.1999/}).click()
    await modal.getByRole('combobox',{name:'Serienbindung'}).selectOption('physiotherapy')
    await modal.getByRole('combobox',{name:'Offene Serie'}).selectOption(seriesId)
    await modal.getByRole('checkbox').check()
    await snap(staff,'abgleich')
    await button('Verbindlich buchen').click()
    await staff.getByText('Platz nicht mehr frei',{exact:true}).waitFor()
    await snap(staff,'konflikt')
    await request('01.01.1998').click()
    await modal.getByRole('combobox',{name:'Anderes Zeitfenster'}).selectOption({index:1})
    await button('Vorschlag hinterlegen').click()
    await staff.getByText('Gegenvorschlag',{exact:true}).waitFor()
    async function lookup(code) {
      await web.reload()
      await button('Anfrage abrufen',web).click()
      await web.getByLabel('Abrufbeleg').fill(code)
      await button('Stand abrufen',web).click()
    }
    await lookup(phoneCode)
    await button('Vorschlag annehmen',web).click()
    await web.getByRole('heading',{name:'Vorschlag angenommen'}).waitFor()
    await lookup(code)
    await web.getByRole('heading',{name:'Bestätigt'}).waitFor()
    await snap(web,'bestaetigt')
    for(const privateText of [contact.lastName,contact.phone,'Raum 2','Verordnung A',person.id]) {
      assert.ok(!(await web.locator('body').innerText()).includes(privateText))
    }
    assert.ok(calls.length>0 && calls.every(path=>path.startsWith('/api/v1/portal/')))
    const [apt]=await send('/appointments?from='+date+'&to='+date)
    assert.equal(apt.seriesId,seriesId)
    assert.equal(apt.patientId,person.id)
    assert.deepEqual(errors,[])
  } catch(e) {
    await snap(staff,'empfang-fehler')
    await snap(web,'ansicht-fehler')
    throw e
  }
})
