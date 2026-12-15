import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import {test} from 'node:test'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Einrichtung · zwei Räume, Unterbrechung, getrennte Konten und synthetische Rollenprobe',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  const origin=new URL(url).origin
  const get=async path=>{
    const response=await fetch(url+path,{headers:owner})
    assert.equal(response.status,200)
    return response.json()
  }
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const errors=[]
  async function workstation(headers) {
    const page=await browser.newPage({locale:'de-DE',viewport:{width:1366,height:900}})
    const [name,value]=headers.cookie.split('=')
    await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(7500)
    await page.goto(origin)
    return page
  }
  const p=await workstation(owner)
  const button=(name,root=p)=>root.getByRole('button',{name,exact:true})
  async function open(){
    await button('Einstellungen').click()
    await button('Einrichtung').click()
    await p.getByRole('heading',{name:'Geführte Einrichtung'}).waitFor()
  }
  const dialog=p.getByRole('dialog')
  async function create(role,id,sub) {
    await button('Neues Mitglied').click()
    await dialog.locator('[name=name]').fill(id)
    await dialog.locator('[name=email]').fill(id+'@example.invalid')
    await dialog.getByRole('checkbox',{name:role,exact:true}).check()
    await dialog.getByRole('combobox',{name:'Anmeldung'}).selectOption('manual')
    await dialog.locator('[name=keycloakId]').fill(sub)
    await button('Speichern',dialog).click()
    await button(id+' bearbeiten').waitFor()
  }
  await open()
  const rooms=p.getByLabel(/^Räume/)
  await rooms.fill('Nord, nord')
  await button('Änderungen speichern').click()
  await p.getByText(/Raumbezeichnungen müssen praxisweit eindeutig sein/).first().waitFor()
  await rooms.fill('Nord, Süd')
  await button('Änderungen speichern').click()
  await p.getByText('2 Räume',{exact:true}).waitFor()
  await button(/Weiter .*Konten/).click()
  const sub=randomUUID()
  await create('Empfang','Empfangsprobe',sub)
  await p.reload()
  await open()
  await button('Empfangsprobe bearbeiten').waitFor()
  await create('Behandlung','Behandlungsprobe',randomUUID())
  await button(/Weiter .*Rechte/).click()
  await p.getByRole('region',{name:'Berechtigungsmatrix'}).waitFor()
  await button(/Weiter .*Module/).click()
  const module=p.locator('.module-card').filter({hasText:'Physiotherapie'}).first()
  await button('Installieren',module).click()
  await button('Aktivieren',module).click()
  await button('Deaktivieren',module).waitFor()
  await button(/Weiter .*Rollenprobe/).click()
  const accounts=await get('/users')
  assert.equal(accounts.length,3)
  const a=accounts.find(u=>u.name==='Empfangsprobe').id
  const b=accounts.find(u=>u.name==='Behandlungsprobe').id
  assert.deepEqual((await get('/practice')).locations[0].rooms,['Nord','Süd'])
  const writes=[]
  p.on('request',req=>{
    if(req.method()!=='GET' && /\/api\/v1\/(patients|users|modules|appointments|practice|roles)/.test(req.url())) writes.push(req.method())
  })
  await p.getByLabel('Praxisraum').selectOption('Süd')
  await p.getByLabel('Terminart').selectOption('Behandlung')
  await p.getByLabel('Konto für Empfang').selectOption(a)
  await p.getByLabel('Konto für Behandlung').selectOption(a)
  await button('Empfang prüfen').click()
  await p.getByText(/Abweichung bei Konten/).waitFor()
  await p.getByLabel('Konto für Behandlung').selectOption(b)
  await button('Empfang prüfen').click()
  await p.getByLabel('Ergebnis für Empfang geprüft').check()
  await button('Behandlung prüfen').click()
  await p.getByLabel('Ergebnis für Behandlung geprüft').check()
  await p.getByText(/Beide Rollenproben geprüft/).waitFor()
  mkdirSync('output/playwright',{recursive:true})
  await p.locator('.toast').waitFor({state:'hidden'})
  await p.screenshot({path:'output/playwright/einrichtung.png'})
  await p.setViewportSize({width:820,height:1100})
  await p.getByLabel('Praxisraum').selectOption('Nord')
  assert.equal(await p.getByText(/Beide Rollenproben geprüft/).count(),0)
  const staff=await workstation(await login(sub))
  await button('Einstellungen',staff).click()
  await button('Sicherheit',staff).waitFor()
  assert.equal(await button('Einrichtung',staff).count(),0)
  const changed=await fetch(url+'/users/'+b,{method:'PATCH',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify({active:false})})
  assert.equal(changed.status,200)
  await button('Behandlung prüfen').click()
  await p.getByText(/Einstellungen oder Konten wurden geändert/).waitFor()
  assert.deepEqual(writes,[])
  assert.deepEqual(await get('/patients'),[])
  await browser.close()
  assert.deepEqual(errors,[])
})
