import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

// Exercises the regular API, draft autosave and UI against a loopback stub.
// The second source has a deliberately invented quote and must remain a gap.
test('Berichtshilfe · Fundstelle, Lücke, Einzelübernahme und manueller Bericht bei Ausfall',{timeout:60000},async t=>{
  const requests=[]
  const first='Heute keine Absage.'
  const passage='Der Termin bleibt bestehen.'
  const note='Eigenes Protokoll.'
  let failed=false
  const local=createServer(async(req,res)=>{
    let data=''
    for await(const part of req) data+=part.toString()
    const {prompt}=JSON.parse(data)
    requests.push(prompt)
    const result=prompt===note ? {text:'Zweiter Absatz.',quote:note}
      : prompt.includes(first) ? {text:passage,quote:first} : {text:'Erfunden.',quote:'Ohne Beleg.'}
    res.writeHead(failed?503:200,{'content-type':'application/json'})
    res.end(JSON.stringify({response:JSON.stringify(result)}))
  }).listen(0,'127.0.0.1')
  await once(local,'listening')
  t.after(()=>{local.closeAllConnections();local.close()})
  process.env.OLLAMA_URL='http://127.0.0.1:'+local.address().port
  process.env.OLLAMA_MODEL='test-only'
  const {url,login}=await testServer(t,false,testProvider,true)
  const session=await login()
  async function send(path,body) {
    const result=await fetch(url+path,{method:body?'POST':'GET',headers:{...session,'Content-Type':'application/json'},
      body:JSON.stringify(body)})
    if (!result.ok) assert.fail(path+' · '+await result.text())
    return result.json()
  }
  const patient=await send('/patients',{firstName:'Eva',lastName:'Berichtsprobe',birthDate:'1996-04-04'})
  const path='/patients/'+patient.id
  await send(path+'/entries',{title:'Befund A',content:first})
  await send(path+'/entries',{title:'Befund B',content:'Keine Zeitangabe.'})
  await send(path+'/entries',{title:'Anderer Vorgang',content:'Nur in der Akte.'})
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({locale:'de-DE',viewport:{width:1250,height:940}})
  const [name,value]=session.cookie.split('=')
  await page.context().addCookies([{name,value,url:new URL(url).origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.setDefaultTimeout(7500)
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
  const modal=page.getByRole('dialog')
  await page.goto(new URL(url).origin)
  await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
  await page.keyboard.press('Control+k')
  await modal.locator('input').fill('Berichtsprobe')
  await modal.locator('button.chosen').filter({hasText:'Berichtsprobe'}).waitFor()
  await page.keyboard.press('Enter')
  await button('Neuer Eintrag').click()
  const editor=modal.getByRole('textbox',{name:'Dokumentation',exact:true})
  await editor.fill('Handfassung')
  await button('Bericht mit Fundstellen').click()
  const panel=modal.getByRole('region',{name:'Bericht mit Fundstellen'})
  await panel.getByLabel('Eigene Notiz für den Vorschlag').fill(note)
  for (const id of ['A','B']) await panel.getByLabel('Befund '+id).check()
  assert.ok(await button('Bericht entwerfen').isDisabled())
  await panel.getByLabel(/lokale Modell senden/).check()
  await button('Bericht entwerfen').click()
  await button('Quellen neu wählen').waitFor()
  assert.equal(requests.length,3)
  assert.ok(!requests.some(r=>r.includes('Nur in der Akte.') || r.includes('Handfassung')))
  assert.equal(await panel.locator('.report-gap').count(),1)
  assert.equal(await panel.getByText('Erfunden.').count(),0)
  assert.equal(await editor.inputValue(),'Handfassung')
  const result=panel.locator('article').filter({hasText:'Befund A'})
  const accept=button('Passage anhängen',result)
  assert.ok(await accept.isDisabled())
  await result.locator('summary').press('Enter')
  assert.equal(await result.locator('mark').innerText(),first)
  await result.getByLabel('Passage am Original geprüft').check()
  await accept.click()
  await result.getByText('Im persönlichen Entwurf angehängt').waitFor()
  assert.equal(await editor.inputValue(),'Handfassung\n\n'+passage)
  assert.ok(await button('Eintrag freigeben').isDisabled())
  await page.setViewportSize({width:820,height:1100})
  await button('Quellen neu wählen').click()
  failed=true
  await panel.getByLabel(/lokale Modell senden/).check()
  await button('Bericht entwerfen').click()
  await panel.getByText(/manuell weiterschreiben/).waitFor()
  const final='Handfassung\n\n'+passage+' Weiter geprüft.'
  await editor.fill(final)
  await button('Berichtshilfe schließen').click()
  await button('Schließen',modal.locator('footer')).click()
  await modal.waitFor({state:'hidden'})
  assert.equal((await send(path+'/draft')).content,final)
  assert.equal((await send(path+'/entries')).length,3)
  assert.deepEqual(errors,[])
})
