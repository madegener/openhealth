import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

// Deliberate mistakes from a local stub, never run a model or use a real recording.
test('Isolierter KI-Testplatz · Original, Ton und Vorschlag vergleichen, verwerfen und bewusst übernehmen', {timeout:60000},async t=>{
  const original='Keine Absage. Raum 12, Termin um 10 Uhr, Kürzel OH.'
  const wrong='Absage. Raum 21, Termin um 10 Uhr.'
  const service=createServer(async(req,res)=>{
    for await(const chunk of req) void chunk
    res.setHeader('content-type','application/json')
    res.end(JSON.stringify(req.url==='/inference'?{text:'Mustertext zum Prüfen'}:{response:wrong}))
  }).listen(0,'127.0.0.1')
  t.after(()=>{service.closeAllConnections();service.close()})
  await once(service,'listening')
  process.env.OLLAMA_URL=process.env.WHISPER_URL='http://127.0.0.1:'+service.address().port
  process.env.OLLAMA_MODEL='test-only'
  const {url,login}=await testServer(t,false,testProvider,true)
  const headers=await login()
  const patient=await fetch(url+'/patients',{method:'POST',headers:{...headers,'Content-Type':'application/json'},
    body:JSON.stringify({firstName:'Eva',lastName:'Übungsprobe',birthDate:'1996-02-13'})})
  assert.equal(patient.status,201)
  const person=await patient.json()
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  t.after(()=>browser.close())
  const context=await browser.newContext({locale:'de-DE'})
  const [name,value]=headers.cookie.split('=')
  await context.addCookies([{name,value,url:url+'/',httpOnly:true,sameSite:'Strict'}])
  const page=await context.newPage()
  page.setDefaultTimeout(15000)
  const button=name=>page.getByRole('button',{name,exact:true})
  const press=name=>button(name).click()
  const dialog=page.getByRole('dialog')
  await page.goto(new URL(url).origin)
  await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
  await page.keyboard.press('Control+k')
  await dialog.locator('input').fill('Übungsprobe')
  await dialog.locator('button.chosen').filter({hasText:'Übungsprobe'}).waitFor()
  await page.keyboard.press('Enter')
  await press('Neuer Eintrag')
  const editor=dialog.locator('textarea')
  await editor.fill(original)
  await press('Text strukturieren')
  await dialog.getByText(wrong,{exact:true}).waitFor()
  assert.equal(await dialog.locator('.proposal-review p').first().textContent(),original)
  assert.equal(await editor.inputValue(),original)
  await editor.fill(original+' Geprüft.')
  assert.equal(await button('Text ersetzen').isEnabled(),false)
  await press('Verwerfen')
  const wav=Buffer.alloc(44+16000)
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32)
  wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40)
  // Deterministic background noise with no speech.
  for(let i=44;i<wav.length;i+=2) wav.writeInt16LE((i*1901)%997-498,i)
  await dialog.locator('input[accept=".wav"]').setInputFiles({name:'probe.wav',mimeType:'audio/wav',buffer:wav})
  await page.waitForFunction(()=>document.querySelector('audio')?.duration===0.5)
  assert.equal(await editor.inputValue(),original+' Geprüft.')
  await press('Anhängen')
  assert.equal(await editor.inputValue(),original+' Geprüft.\n\nMustertext zum Prüfen')
  assert.equal(await dialog.locator('audio').count(),0)
  const entries=await fetch(url+'/patients/'+person.id+'/entries',{headers})
  assert.deepEqual(await entries.json(),[])
})
