import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {samplePdf,testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Aktensuche · Original, Berichtigung und freigegebene PDF-Fundstelle vom Suchtreffer öffnen',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const headers=await login()
  const origin=new URL(url).origin
  const post=async(path,body)=>{
    const binary=Buffer.isBuffer(body)
    const result=await fetch(url+path,{method:'POST',headers:{...headers,...(binary?
      {'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'Brief.pdf'}:{'Content-Type':'application/json'})},
      body:binary?body:JSON.stringify(body)})
    if(!result.ok) assert.fail(path+' '+await result.text())
    return result.json()
  }
  const {id}=await post('/patients',{firstName:'Nora',lastName:'Übungsfall',birthDate:'1999-02-01'})
  const path='/patients/'+id
  const entry=await post(path+'/entries',{title:'Zwischenbericht',content:'Kontrolltermin im Januar vereinbart.'})
  await post(path+'/amendments',{entryId:entry.id,kind:'correction',reason:'Monat korrigiert',content:'Kontrolltermin im Februar vereinbart.'})
  const doc=await post(path+'/documents',samplePdf('Kontrolltermin am 12.02.'))
  await post(path+'/documents/'+doc.id+'/review',{decision:'release',revision:1,source:'Testlabor',confirmed:true})
  await post(path+'/documents',samplePdf('Kontrolltermin in Quarantaene'))
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  const page=await browser.newPage({locale:'de-DE',viewport:{width:1340,height:900}})
  const [name,value]=headers.cookie.split('=')
  await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin===origin && !url.href.includes('Kontrolltermin'))return route.continue()
    errors.push('Externer Abruf oder Suchtext in URL')
    return route.abort()
  })
  mkdirSync('output/playwright',{recursive:true})
  const snap=file=>page.screenshot({path:'output/playwright/suche-'+file+'.png'})
  const btn=name=>page.getByRole('button',{name,exact:true})
  const rows=page.locator('.search-result')
  async function search() {
    await btn('Aktensuche').click()
    const field=page.getByRole('searchbox',{name:'Suchbegriff'})
    await field.fill('Kontrolltermin')
    await field.press('Enter')
    await rows.first().waitFor()
    assert.equal(await rows.count(),3)
    assert.equal(await rows.locator('mark').count(),3)
  }
  try {
    await page.goto(origin)
    await search()
    await snap('treffer')
    await rows.filter({hasText:'Akteneintrag'}).click()
    await page.locator('article.search-source:focus').waitFor()
    await search()
    await rows.filter({hasText:'Berichtigung'}).click()
    await page.locator('.record-change.search-source:focus').waitFor()
    await page.keyboard.press('Control+k')
    const modal=page.getByRole('dialog',{name:'Suche und Befehle'})
    await modal.locator('input').fill('Aktensuche')
    await modal.locator('.chosen').filter({hasText:'Aktensuche'}).waitFor()
    await page.keyboard.press('Enter')
    await page.setViewportSize({width:820,height:1100})
    await page.getByLabel('Quellen',{exact:true}).selectOption('documents')
    await page.getByRole('searchbox',{name:'Suchbegriff'}).fill('Kontrolltermin')
    await btn('Suche starten').click()
    await rows.waitFor()
    assert.equal(await rows.count(),1)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1))
    await rows.click()
    const preview=page.getByRole('dialog',{name:'Textvorschau'})
    await preview.locator('mark').waitFor()
    assert.equal(await preview.locator('mark').textContent(),'Kontrolltermin am 12.02.')
    await snap('quelle')
    await page.keyboard.press('Escape')
    await page.locator('.search-source.document-row').waitFor()
    await btn('Texterkennung').click()
    await page.getByRole('dialog',{name:'Lokale Texterkennung'}).waitFor()
    await page.keyboard.press('Escape')
    await page.locator('input[type=file]').first().setInputFiles({
      name:'Sitzung.pdf',mimeType:'application/pdf',buffer:samplePdf('Sitzung Test')
    })
    await page.getByLabel('Dokumentbereich').selectOption('confidential')
    await btn('In Quarantäne aufnehmen').click()
    const privateFile=page.locator('.document-row').filter({hasText:'Sitzung.pdf'})
    await privateFile.getByText('Vertraulich').waitFor()
    await privateFile.getByRole('button',{name:'Prüfen'}).click()
    await page.locator('input[name=source]').fill('Übungsbericht')
    await page.getByRole('checkbox',{name:'Original und Patientenzuordnung geprüft'}).check()
    await btn('Freigeben').click()
    await privateFile.getByText('Freigegeben',{exact:true}).waitFor()
    await snap('vertraulich')
    assert.deepEqual(errors,[])
  } catch(error) {
    await snap('fehler')
    console.error((await page.locator('body').innerText()).slice(-900),errors)
    throw error
  } finally {await browser.close()}
})
