// A synthetic chart with clinical, administrative and partial views. No real Keycloak session.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import {transaction} from '../server/helpers.ts'
import {syncAccess} from '../server/access.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {calendarDate,plusDays} from '../shared/dates.ts'

test('Kontingentserie · Antrag, vertraulicher Verlauf, Abschluss und getrennte Verwaltungsansicht',{timeout:90000},async t=>{
  await exercise(t,false)
})

test('Kontingentserie · installierte Version 1.1 bleibt ohne neue Formularfelder bedienbar',{timeout:90000},async t=>{
  await exercise(t,true)
})

async function exercise(t,legacy) {
  const {url,login,pool}=await testServer(t,false,testProvider,true)
  if(legacy) await transaction(pool,async db=>{
    const manifest=JSON.parse(readFileSync('modules/psychotherapy/1.1.0.json','utf8'))
    await db.query('INSERT INTO module_installations (id,manifest,active) VALUES ($1,$2,true)',[manifest.id,manifest])
    await syncAccess(db,false)
  })
  const origin=new URL(url).origin
  const headers=await login()
  async function create(path,body) {
    const res=await fetch(url+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if (!res.ok) assert.fail(path+' '+res.status+' '+await res.text())
    return res.json()
  }
  if(!legacy) {
    await create('/modules/psychotherapy/install',{})
    await create('/modules/psychotherapy/activate',{})
  }
  await create('/patients',{firstName:'Nora',lastName:'Beispielfall',birthDate:'1989-04-04'})
  const {id}=await create('/roles',{name:'Antragsverwaltung',permissions:['psychotherapy.applications.write','core.calendar.manage']})
  const keycloakId=randomUUID()
  await create('/users',{name:'Antragsverwaltung',email:keycloakId+'@example.invalid',roles:[id],keycloakId})
  const {id:limitedRole}=await create('/roles',{name:'Sitzungen einsehen',permissions:['psychotherapy.session.read']})
  const limitedId=randomUUID()
  await create('/users',{name:'Teilansicht',email:limitedId+'@example.invalid',roles:[id,limitedRole],keycloakId:limitedId})
  const today=calendarDate(),yesterday=plusDays(today,-1)
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  const btn=(p,name)=>p.getByRole('button',{name,exact:true})
  const click=(p,name)=>btn(p,name).click()
  const modal=p=>p.getByRole('dialog').last()
  const field=(p,n)=>modal(p).locator('[name='+n+']')
  const see=locator=>locator.waitFor({state:'visible'})
  const errors=[]
  let active
  mkdirSync('output/playwright',{recursive:true})
  const snap=(p,file)=>p.screenshot({path:'output/playwright/psychotherapie-'+file+'.png',fullPage:true})
  async function station(auth,tablet=false) {
    const context=await browser.newContext({locale:'de-DE',hasTouch:tablet,
      viewport:tablet ? {width:820,height:1180}:{width:1400,height:940}})
    const [name,value]=auth.cookie.split('=')
    await context.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    const page=await context.newPage()
    active=page
    page.setDefaultTimeout(7500)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin) return route.continue()
      errors.push('Externer Abruf')
      return route.abort()
    })
    await page.goto(origin)
    await see(page.getByRole('main',{name:'Startseite',exact:true}))
    await page.keyboard.press('Control+k')
    await modal(page).locator('input').fill('Nora Beispielfall')
    await see(modal(page).locator('button.chosen').filter({hasText:'Nora Beispielfall'}))
    await page.keyboard.press('Enter')
    await click(page.locator('.record-tabs'),'Psychotherapie')
    await see(btn(page,'Antrag anlegen'))
    return page
  }
  async function editor(page,name,restored=false) {
    await click(page,name)
    const message=restored ? 'Eigener Entwurf geladen' : 'Privater Entwurf · automatische Speicherung'
    await see(modal(page).locator('.qd-status').filter({hasText:message}))
  }
  async function reopen(page,name,values) {
    await click(modal(page),'Abbrechen')
    await submit(page,'Behalten und schließen')
    await editor(page,name,true)
    for(const [key,value] of Object.entries(values)) assert.equal(await field(page,key).inputValue(),value,key)
  }
  async function submit(page,name) {
    await click(modal(page),name)
    await page.locator('dialog[open]').first().waitFor({state:'detached'})
    await see(btn(page,'Antrag anlegen'))
  }
  const fits=async page=>assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll(
    'html,.quota-workspace,.quota-sections,.quota-panel,.quota-plan,.quota-editor,.quota-detail'
  )].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth])),[])
  try {
    const p=await station(headers)
    await click(p,'Antrag anlegen')
    await field(p,'name').fill('Beispielverfahren')
    if(legacy) {
      assert.equal(await field(p,'followUp').count(),0)
      await field(p,'stage').selectOption({label:'Bewilligt'})
      await submit(p,'Antrag speichern')
      await click(p,'Serie starten')
      assert.equal(await field(p,'reviewOn').count(),0)
      await field(p,'units').fill('5')
      await submit(p,'Kontingent speichern')
      await editor(p,'Sitzung dokumentieren')
      for(const fieldName of ['setting','duration','goal','methods']) assert.equal(await field(p,fieldName).count(),0)
      await field(p,'report').fill('Sitzung unter Version 1.1')
      await submit(p,'Sitzung speichern')
      await see(p.getByText('1 von 5 Einheiten genutzt',{exact:true}))
      assert.deepEqual(errors,[])
      return
    }
    await field(p,'date').fill(yesterday)
    await field(p,'followUp').fill(yesterday)
    await submit(p,'Antrag speichern')
    await see(p.locator('.quota-due').filter({hasText:'Überfällig'}))
    await click(p,'Antragsstand ändern')
    await field(p,'followUp').fill(today)
    await submit(p,'Stand speichern')
    await see(p.locator('.quota-due').filter({hasText:'Heute fällig'}))
    await click(p,'Antragsstand ändern')
    await field(p,'stage').selectOption({label:'Bewilligt'})
    assert.equal(await field(p,'followUp').count(),0)
    await submit(p,'Stand speichern')
    assert.equal(await p.locator('.quota-due').count(),0)
    await click(p,'Serie starten')
    await field(p,'units').fill('4')
    await field(p,'reviewOn').fill(today)
    await submit(p,'Kontingent speichern')
    await see(p.locator('.quota-due').filter({hasText:'Kontingentprüfung'}))
    await click(p,'Kontingent ändern')
    await field(p,'delta').fill('2')
    await field(p,'reason').fill('Erweiterung laut Testbescheid')
    await submit(p,'Änderung speichern')
    await editor(p,'Sitzung dokumentieren')
    await field(p,'units').fill('2')
    assert.equal(await field(p,'units').inputValue(),'2','Erste Eingabe nach dem Öffnen')
    assert.equal(await field(p,'duration').getAttribute('max'),'480')
    assert.equal(await field(p,'duration').getAttribute('min'),'1')
    await field(p,'duration').fill('50')
    await field(p,'setting').selectOption({label:'Einzelgespräch'})
    await field(p,'goal').fill('Vertrauliches Sitzungsziel')
    await field(p,'methods').fill('Vertrauliche Intervention')
    await field(p,'report').fill('Vertraulicher Testverlauf')
    await field(p,'next').fill('Termin im Übungskalender prüfen')
    await fits(p)
    await reopen(p,'Sitzung dokumentieren',{
      date:today,units:'2',duration:'50',setting:'Einzelgespräch',goal:'Vertrauliches Sitzungsziel',
      methods:'Vertrauliche Intervention',report:'Vertraulicher Testverlauf',next:'Termin im Übungskalender prüfen',
    })
    await snap(p,'sitzung')
    await submit(p,'Sitzung speichern')
    await see(p.getByText('2 von 6 Einheiten genutzt',{exact:true}))
    const session=p.locator('.quota-history details').filter({hasText:'Vertraulicher Testverlauf'})
    await session.locator('summary').click()
    await see(session.getByText('Vertrauliches Sitzungsziel',{exact:true}))
    await see(session.getByText('Vertrauliche Intervention',{exact:true}))
    await see(session.getByText(/Einzelgespräch · 50 Min/))
    assert.equal(await p.locator('.quota-low').count(),0)
    await editor(p,'Sitzung dokumentieren')
    await field(p,'units').fill('2')
    await field(p,'report').fill('Zweite Sitzung ohne optionale Angaben')
    await submit(p,'Sitzung speichern')
    await see(p.locator('.quota-low').filter({hasText:'Nur noch 2 Einheiten'}))
    await editor(p,'Bericht erstellen')
    await modal(p).getByText('Sitzungen und Berichte ansehen').click()
    await modal(p).locator('.quota-review details details').filter({hasText:'Vertraulicher Testverlauf'}).locator('summary').click()
    await see(modal(p).getByText('Vertrauliche Intervention',{exact:true}))
    await field(p,'kind').selectOption({label:'Abschlussbericht'})
    await field(p,'notes').fill('Vertraulicher Abschluss')
    await reopen(p,'Bericht erstellen',{kind:'Abschlussbericht',notes:'Vertraulicher Abschluss'})
    await submit(p,'Bericht speichern')
    await fits(p)
    await snap(p,'serie')
    await p.setViewportSize({width:820,height:1180})
    await fits(p)
    await snap(p,'tablet')
    await p.setViewportSize({width:390,height:844})
    await fits(p)
    await p.setViewportSize({width:820,height:1180})
    await click(p,'Serie abschließen')
    await field(p,'reason').fill('Testserie vorzeitig beendet')
    await modal(p).getByRole('checkbox').check()
    await submit(p,'Abschluss bestätigen')
    await see(p.getByText('Serie abgeschlossen',{exact:true}))
    assert.equal(await p.locator('.quota-low,.quota-due').count(),0)
    assert.equal(await btn(p,'Sitzung dokumentieren').count(),0)
    const office=await station(await login(keycloakId),true)
    await see(office.getByText(/Verwaltungsansicht/))
    assert.doesNotMatch(await office.locator('.quota-workspace').textContent(),/Vertraulich|Abgeschlossen|[24] von 6|übrig|Abschlussbericht|Einzelgespräch|Heute fällig/)
    await fits(office)
    await snap(office,'verwaltung')
    const limited=await station(await login(limitedId),true)
    await see(limited.getByText(/Behandlungseinträge · Teilansicht/))
    assert.match(await limited.locator('.quota-workspace').textContent(),/Vertrauliche Intervention/)
    assert.doesNotMatch(await limited.locator('.quota-workspace').textContent(),/Vertraulicher Abschluss|Abgeschlossen|4 von 6|übrig|Abschlussbericht/)
    assert.equal(await btn(limited,'Sitzung dokumentieren').count(),0)
    await fits(limited)
    await snap(limited,'teilansicht')
    assert.deepEqual(errors,[])
  } catch (error) {
    if(active) await snap(active,'fehler')
    throw error
  } finally {await browser.close()}
}
