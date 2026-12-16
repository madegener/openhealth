import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {calendarDate,plusDays} from '../shared/dates.ts'

test('Kontingentliste · genauer Fall, Filter, Verwaltung und zwei konkurrierende Entwurfsfenster',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  async function send(path,body) {
    const res=await fetch(url+path,{method:body?'POST':'GET',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok) assert.fail(path+' '+res.status+' '+await res.text())
    return res.json()
  }
  const base='/modules/psychotherapy'
  await send(base+'/install',{})
  await send(base+'/activate',{})
  const data=JSON.parse(readFileSync('docs/examples/psychotherapie.json','utf8'))
  const {token}=await send('/imports/preview',{data})
  const {items}=await send('/imports/commit',{data,token,confirmed:true})
  const id=items[0].targetId
  const root=items[1].targetId
  const quota=items[4].targetId
  const date=calendarDate()
  const record=base+'/patients/'+id
  const add=(patient,formId,values)=>send(base+'/patients/'+patient+'/entries',{formId,values})
  await add(id,'applications',{name:'Weiterer Testantrag',stage:'In Vorbereitung',date,followUp:date})
  const b=await send('/patients',{firstName:'Anton',lastName:'Übungsfall',birthDate:'1987-02-02'})
  const order=await add(b.id,'applications',{name:'Antrag West',stage:'Bewilligt',date})
  const plan=await add(b.id,'quota',{name:'Gruppe West',units:3,application:order.id,date,reviewOn:plusDays(date,7)})
  await add(b.id,'session',{date,report:'Vertraulicher Verlauf',units:2,quota:plan.id})
  const role=await send('/roles',{name:'Antragsstelle',permissions:['psychotherapy.applications.write','core.calendar.manage']})
  const keycloakId=randomUUID()
  await send('/users',{name:'Verwaltung',email:keycloakId+'@example.invalid',roles:[role.id],keycloakId})
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  t.after(()=>browser.close())
  const errors=[]
  const origin=new URL(url).origin
  mkdirSync('output/playwright',{recursive:true})
  const btn=(p,name)=>p.getByRole('button',{name,exact:true})
  const click=(p,name)=>btn(p,name).click()
  const wait=l=>l.waitFor({state:'visible'})
  const modal=p=>p.getByRole('dialog').last()
  const row=p=>p.locator('.qb-entry').filter({hasText:'Beispielverfahren'})
  const snap=(p,file)=>p.screenshot({path:'output/playwright/kontingent-'+file+'.png'})
  async function page(headers,width=1360) {
    const ctx=await browser.newContext({locale:'de-DE',viewport:{width,height:width<1000?1180:900}})
    const [name,value]=headers.cookie.split('=')
    await ctx.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    const p=await ctx.newPage()
    p.setDefaultTimeout(9000)
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      const target=new URL(route.request().url())
      if(target.origin===origin && !target.search.includes('Beispielfall')) return route.continue()
      errors.push('Externer Abruf oder Suchwort in URL')
      return route.abort()
    })
    await p.goto(origin)
    await wait(p.getByRole('main',{name:'Startseite',exact:true}))
    if(width<1050) await click(p,'Seitenleiste umschalten')
    await click(p,'Kontingente')
    await wait(row(p))
    return p
  }
  const first=await page(owner)
  assert.equal(await first.locator('.qb-entry').count(),3)
  await snap(first,'liste')
  await first.locator('.qb-filters button').filter({hasText:'Wenig Rest'}).click()
  await wait(first.locator('.qb-entry').filter({hasText:'Antrag West'}))
  assert.equal(await first.locator('.qb-entry').count(),1)
  await first.locator('.qb-filters button').filter({hasText:'Alle'}).click()
  await first.getByLabel('Kontingente durchsuchen').fill('Nora Beispielfall')
  await wait(row(first))
  assert.equal(await first.locator('.qb-entry').count(),2)
  const office=await page(await login(keycloakId),820)
  assert.doesNotMatch(await office.locator('.qb-wrap').innerText(),/Wenig Rest|Bericht fehlt|übrig|Sitzungen|Vertraulicher Verlauf|Laufend/)
  await snap(office,'verwaltung')
  await row(office).click()
  await wait(office.getByText(/Verwaltungsansicht\./))
  assert.equal(await btn(office,'Sitzung dokumentieren').count(),0)
  async function edit(p){
    await row(p).click()
    await wait(btn(p,'Sitzung dokumentieren'))
    assert.equal(await p.getByLabel('Antrag oder Serie auswählen').inputValue(),root)
    await click(p,'Sitzung dokumentieren')
    await wait(modal(p).getByText(/automatische Speicherung/))
  }
  const other=await page(owner)
  await edit(first)
  await edit(other)
  await modal(first).locator('[name=report]').fill('Notiz A')
  await wait(modal(first).getByText('Privater Entwurf gespeichert'))
  await modal(other).locator('[name=report]').fill('Notiz B')
  await wait(modal(other).getByText(/inzwischen geändert/))
  assert.equal(await modal(other).locator('[name=report]').inputValue(),'Notiz B')
  assert.equal((await send(record+'/quota-drafts/'+quota+'/session')).values.report,'Notiz A')
  await snap(other,'konflikt')
  await click(modal(other),'Abbrechen')
  await click(modal(other),'Ohne Speichern schließen')
  await click(modal(first),'Sitzung speichern')
  await wait(first.getByText('Sitzung gespeichert'))
  assert.equal((await send(record+'/quota-drafts/'+quota+'/session')).values,null)
  assert.equal((await send(record+'/entries')).filter(e=>e.formId==='session').length,3)
  await click(first,'Bericht erstellen')
  await wait(modal(first).getByText(/automatische Speicherung/))
  await modal(first).locator('[name=notes]').fill('Unvollständiger Bericht')
  await click(modal(first),'Abbrechen')
  await click(modal(first),'Entwurf verwerfen')
  await modal(first).waitFor({state:'hidden'})
  assert.equal((await send(record+'/quota-drafts/'+quota+'/report')).values,null)
  assert.deepEqual(errors,[])
})
