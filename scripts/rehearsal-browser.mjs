import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Generalprobe im Browser mit Tastatur, Import, Belegabgleich, Befund und Sperrgrund', {timeout:90000},async t=>{
  const {url,login}=await testServer(t,true,testProvider,true)
  const session=await login()
  const origin=new URL(url).origin
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  t.after(()=>browser.close())
  const context=await browser.newContext({locale:'de-DE',viewport:{width:1360,height:920}})
  const [name,value]=session.cookie.split('=')
  await context.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin) return route.continue()
    errors.push('Externer Abruf')
    return route.abort()
  })
  const page=await context.newPage()
  mkdirSync('output/playwright',{recursive:true})
  const snap=id=>page.screenshot({path:'output/playwright/generalprobe-'+id+'.png'})
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>errors.push(e.message))
  const btn=name=>page.getByRole('button',{name,exact:true})
  const click=name=>btn(name).click()
  const dialog=page.getByRole('dialog')
  const field=name=>dialog.locator('[name="'+name+'"]')
  const see=locator=>locator.waitFor({state:'visible'})
  const done=()=>dialog.waitFor({state:'hidden'})
  const enter=async (fields,label='Speichern')=>{
    for(const [k,v] of Object.entries(fields)) await field(k).fill(v)
    await click(label)
    await done()
  }
  try{
    await page.goto(origin)
    await see(btn('Generalprobe'))
    await page.keyboard.press('Control+k')
    await page.keyboard.type('Generalprobe')
    await page.keyboard.press('Enter')
    await see(btn('Neuer Durchlauf'))
    for(let i=0;i<80;i++){
      await page.keyboard.press('Tab')
      if(await btn('Neuer Durchlauf').evaluate(e=>e===document.activeElement)) break
    }
    assert.ok(await btn('Neuer Durchlauf').evaluate(e=>e.matches(':focus-visible') && parseInt(getComputedStyle(e).outlineWidth)>0))
    await page.keyboard.press('Enter')
    await dialog.getByRole('checkbox').check()
    await enter({site:'Praxis am Stadtpark',lead:'Testleitung',source:'Lernpraxis-Nord · openhealth-lab/1',devices:'Chrome · Testdesktop und Tablet'},'Durchlauf beginnen')
    await see(page.getByRole('heading',{name:'Praxis am Stadtpark'}))
    await btn('Ergebnis erfassen').first().click()
    await field('result').selectOption('passed')
    await enter({owner:'Technik',note:'Synthetische Eingabe geprüft <sichtbar> & Text'})
    await see(page.locator('.rh-progress strong').filter({hasText:/1 von [0-9]+ bestanden/}))
    await snap('plan')
    await click('Datenumzug')
    await click('Beispiel prüfen')
    await see(page.getByRole('heading',{name:'Vorschau · Lernpraxis-Nord'}))
    await see(btn('Eindeutig · 8'))
    await click('Fehler · 1')
    await see(page.getByText('P104',{exact:true}))
    await click('Dublette · 1')
    await see(page.getByText('P103',{exact:true}))
    await snap('vorschau')
    for(let i=0;i<2;i++){
      await page.getByRole('checkbox',{name:/Testdaten, Zuordnungen/}).check()
      await click('Übernahme bestätigen')
      await see(page.getByRole('heading',{name:'Abgleich · Lernpraxis-Nord'}))
      await see(btn(i?'Vorhanden · 8':'Übernommen · 8'))
      if (!i) {
        await click('Erneut prüfen')
        await see(btn('Vorhanden · 8'))
      }
    }
    await click('Ausstieg')
    await see(page.getByText('Akteneinträge',{exact:true}))
    const response=await fetch(url+'/exit',{headers:session})
    const data=await response.json()
    const file=page.locator('.rh-file input')
    for(const delta of [1,0]){
      const receipt={...data,counts:{...data.counts,patients:data.counts.patients+delta},
        sha256:'a'.repeat(64),verifiedAt:new Date().toISOString(),exportId:crypto.randomUUID(),createdAt:new Date().toISOString()}
      await file.setInputFiles({name:'beleg.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(receipt))})
      await see(page.getByText(delta?/Abweichung im Bestand/:/Mengen und Versionsstand/))
    }
    await click('Papierabgleich')
    await click('Blatt erfassen')
    await field('result').selectOption('entered')
    await enter({number:'B-01',area:'Aufnahme',owner:'Test A',reviewer:'Test B',note:'Vorgang 7'})
    await see(page.getByText('1 erfasst · 0 ungeklärt'))
    await click('Befunde')
    await click('Befund anlegen')
    await enter({title:'Ausfallweg prüfen',plan:'Test wiederholen',owner:'IT'})
    await see(page.getByText('Nachtest offen'))
    await click('Protokoll')
    const save=page.waitForEvent('download')
    await click('Protokoll als JSON')
    const download=await save
    const protocol=JSON.parse(readFileSync(await download.path(),'utf8'))
    assert.equal(protocol.run.paper.length,1)
    assert.equal(protocol.open,1)
    assert.ok(protocol.testOnly && protocol.blockers.length)
    await download.delete()
    const htmlSave=page.waitForEvent('download')
    await click('Druckfassung speichern')
    const html=await htmlSave
    const text=readFileSync(await html.path(),'utf8')
    assert.match(text,/&lt;sichtbar&gt; &amp; Text/)
    const preview=await context.newPage()
    await preview.setContent(text)
    assert.equal(await preview.locator('script,img,iframe').count(),0)
    await see(preview.getByText('Tag 10 · Entscheidung und offene Punkte'))
    await preview.close()
    await html.delete()
    await click('Prüfplan')
    for(const width of [820,680,430]){
      await page.setViewportSize({width,height:890})
      await see(page.locator('.rh-days'))
      assert.ok(await page.locator('.rehearsal').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
      if (width===680) await snap('kompakt')
    }
    await page.goto(origin+'/ersatzformular.html')
    await see(page.getByRole('heading',{name:'Ersatzformular bei Serverausfall'}))
    const pdf=await page.pdf({format:'A4',preferCSSPageSize:true})
    assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,1)
    assert.deepEqual(errors,[])
  }catch(error){await snap('fehler').catch(()=>{});throw error}
})
