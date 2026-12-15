// The upgrade and all bookings here run in a disposable, synthetic test schema.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {transaction} from '../server/helpers.ts'
import {syncAccess} from '../server/access.ts'

test('Privatabrechnung · Bestandsmodul, Rechnungsausgang, Ausdruck, Korrektur, Storno und Rückzahlung',{timeout:90000},async t=>{
  const {url,login,pool}=await testServer(t,false,testProvider,true)
  const origin=new URL(url).origin
  await transaction(pool,async db=>{
    const legacy=JSON.parse(readFileSync('modules/billing/1.0.0.json','utf8'))
    await db.query('INSERT INTO module_installations (id,manifest,active) VALUES ($1,$2,true)',[legacy.id,legacy])
    await syncAccess(db,false)
  })
  const headers=await login()
  async function create(path,body) {
    const res=await fetch(url+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok) assert.fail(path+' '+res.status+' '+await res.text())
    return res.json()
  }
  const patient=await create('/patients',{firstName:'Nora',lastName:'Übungsfall',birthDate:'1989-04-04'})
  await create('/modules/billing/patients/'+patient.id+'/entries',{formId:'service',values:{
    date:'2025-01-03',scheme:'Sonstige',code:'P-1',quantity:2,amount:2350,notes:'Interne Notiz'}})
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  const p=await browser.newPage({locale:'de-DE',viewport:{width:1440,height:1010}})
  const [name,value]=headers.cookie.split('=')
  await p.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  p.setDefaultTimeout(6000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin) return route.continue()
    errors.push('Externer Abruf')
    return route.abort()
  })
  mkdirSync('output/playwright',{recursive:true})
  const snap=file=>p.screenshot({path:'output/playwright/abrechnung-'+file+'.png',fullPage:true})
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true})
  const click=name=>btn(name).click()
  const modal=p.getByRole('dialog').last()
  const field=n=>modal.locator('[name='+n+']')
  const ready=name=>btn(name).waitFor()
  const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1 &&
    [...document.querySelectorAll('.bill-workspace,.bill-layout,.ledger,dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)))
  async function submit(name,check=true) {
    if(check) await modal.getByRole('checkbox').check()
    await btn(name,modal).click()
    await p.locator('dialog[open]').first().waitFor({state:'detached'})
  }
  async function download(name) {
    const [file]=await Promise.all([p.waitForEvent('download'),click(name)])
    const data=readFileSync(await file.path())
    if(file.suggestedFilename().endsWith('.pdf')) assert.equal(data.subarray(0,5).toString(),'%PDF-')
    else assert.match(data.toString(),/Rechnung Cent/)
    return data
  }
  try {
    await p.goto(origin)
    await click('Module')
    await click('Update auf 1.2.0 prüfen')
    await submit('Update installieren')
    await ready('Rechnungen')
    await p.keyboard.press('Control+k')
    await modal.locator('input').fill('Nora Übungsfall')
    await modal.locator('button.chosen').filter({hasText:'Nora Übungsfall'}).waitFor()
    await p.keyboard.press('Enter')
    await click('Privatabrechnung')
    await click('Leistungen')
    await click('In Rechnung übernehmen')
    assert.equal(await field('amount').inputValue(),'23,50')
    for(const [key,text] of Object.entries({description:'Behandlung nach Preisvereinbarung',issuer:'Praxis am Stadtpark',
      issuerAddress:'Parkweg 1, 12345 Teststadt',recipientAddress:'Gartenweg 2, 12345 Teststadt',
      taxId:'TEST-123',terms:'Bitte innerhalb von 14 Tagen überweisen.',exemption:'Testgrund für die Befreiung'})) {
      await field(key).fill(text)
    }
    await click('Position hinzufügen')
    await field('scheme').last().selectOption('GOÄ')
    await field('catalog').selectOption('1')
    await fits()
    await snap('entwurf')
    await submit('Entwurf speichern',false)
    await click('Entwurf bearbeiten')
    await field('note').fill('Vielen Dank.')
    await submit('Entwurf speichern',false)
    await click('Rechnung ausstellen')
    assert.doesNotMatch(await modal.innerText(),/Interne Notiz/)
    assert.match(await modal.innerText(),/57,72/)
    await submit('Ausstellung bestätigen')
    const original=await download('Rechnung als PDF')
    await click('Zahlung erfassen')
    await field('amount').fill('12,50')
    await field('method').selectOption('Karte')
    await submit('Zahlung buchen')
    await download('Beleg als PDF')
    await click('Buchung korrigieren')
    await field('reason').fill('Falscher Betrag')
    await submit('Korrektur buchen')
    await click('Zahlung erfassen')
    await field('amount').fill('20')
    await submit('Zahlung buchen')
    await p.locator('.bill-list').getByText('Teilbezahlt',{exact:true}).waitFor()
    await fits()
    await snap('teilzahlung')
    await btn('Rechnungen').first().click()
    const row=p.locator('.ledger-row')
    await row.waitFor()
    assert.match(await row.innerText(),/37,72/)
    await p.getByLabel('Rechnungen suchen').fill('Nora')
    await p.getByLabel('Rechnungsstatus').selectOption('Offene Posten')
    await download('Alle Rechnungen als CSV')
    await p.setViewportSize({width:820,height:1180})
    await fits()
    await snap('ausgang')
    await row.click()
    await click('Zahlung erfassen')
    assert.equal(await field('amount').inputValue(),'37,72')
    await submit('Zahlung buchen')
    await p.locator('.bill-list').getByText('Bezahlt',{exact:true}).waitFor()
    await click('Rechnung stornieren')
    await field('reason').fill('Abweichender Rechnungsempfänger')
    await submit('Storno bestätigen')
    await ready('Erstattung erfassen')
    await fits()
    await snap('storno')
    await download('Storno als PDF')
    assert.ok(original.equals(await download('Rechnung als PDF')))
    await click('Erstattung erfassen')
    assert.equal(await field('amount').inputValue(),'57,72')
    await field('reason').fill('Rückzahlung nach Storno')
    await submit('Erstattung buchen')
    await p.locator('.bill-list').getByText('Storniert',{exact:true}).waitFor()
    await click('Neu berechnen')
    await fits()
    await field('recipient').fill('Testempfänger')
    await submit('Entwurf speichern',false)
    await click('Entwurf verwerfen')
    await submit('Verwerfen bestätigen')
    await p.locator('.bill-list').getByText('Verworfen',{exact:true}).waitFor()
    assert.deepEqual(errors,[])
  } catch(error) {
    await snap('fehler')
    console.error((await p.locator('body').innerText()).slice(-850),errors)
    throw error
  } finally {await browser.close()}
})
