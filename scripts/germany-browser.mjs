import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
const btn=(page,name)=>page.getByRole('button',{name,exact:true})
async function download(page,label){
  const [file]=await Promise.all([page.waitForEvent('download'),btn(page,label).click()])
  return {name:file.suggestedFilename(),mimeType:'application/json',buffer:readFileSync(await file.path())}
}
async function windowFor(t,width){
  const errors=[]
  const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined})
  t.after(async()=>{await b.close();assert.deepEqual(errors,[])})
  const p=await b.newPage({locale:'de-DE',viewport:{width,height:890}})
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('dialog',d=>d.accept())
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  return p
}
test('Deutschland · Studio, Korrektur, Laborwechsel und Beleg ohne Übertragung',async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const origin=new URL(url).origin
  const p=await windowFor(t,1300)
  const [name,value]=(await login()).cookie.split('=')
  await p.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  await p.goto(origin)
  for(const label of ['Module','OpenHealth Studio','Deutschland']) await btn(p,label).click()
  const sent=[]
  p.on('request',req=>{if(req.method()!=='GET'||new URL(req.url()).origin!==origin)sent.push(req.url())})
  await p.getByRole('combobox',{name:'Prüfpunkt'}).selectOption('A3')
  for(const text of ['Testwerte einsetzen','Abgabe simulieren','Eingang quittieren','Zurückweisen','Korrektur anlegen'])
    await btn(p,text).click()
  await p.getByText(/Entwurf · Dokument 2 · Bezug 1/).waitFor()
  await p.getByLabel('Prüflauf und Datei').fill('TEST-KVDT-02')
  await btn(p,'DMP & eHKS').click()
  await btn(p,'Deutschland').click()
  await btn(p,'Abgabe simulieren').click()
  await btn(p,'Eingang quittieren').click()
  await btn(p,'Fachlich annehmen').click()
  const proof=Buffer.from('Synthetischer Beleginhalt 42')
  await p.getByLabel('Testbeleg zuordnen').setInputFiles({name:'intern.txt',mimeType:'text/plain',buffer:proof})
  await btn(p,'Beleg lösen').waitFor()
  const draft=await download(p,'Testmappe sichern')
  assert.doesNotMatch(draft.buffer.toString(),/Beleginhalt|intern\.txt/)
  const data=JSON.parse(draft.buffer)
  assert.equal(data.entries.A3.previous[0].file,'TEST-KVDT-01')
  assert.equal(data.entries.A3.values.file,'TEST-KVDT-02')
  assert.equal(data.entries.A3.hash,createHash('sha256').update(proof).digest('hex'))
  await btn(p,'Neue Mappe').click()
  await p.getByLabel('Testmappe öffnen').setInputFiles(draft)
  await p.getByRole('combobox',{name:'Prüfpunkt'}).selectOption('A3')
  await p.getByText(/Angenommen · Dokument 2/).waitFor()
  data.entries.A3.events[0].document=3
  await p.getByLabel('Testmappe öffnen').setInputFiles({...draft,buffer:Buffer.from(JSON.stringify(data))})
  await p.getByText(/Ungültige Prüfmappe/).waitFor()
  await p.getByText(/Angenommen · Dokument 2/).waitFor()
  assert.deepEqual(sent,[])
})
test('Deutschland · mobile Offline-Mappe mit allen 16 offenen Entscheidungen',async t=>{
  const p=await windowFor(t,390)
  const requests=[]
  p.on('request',req=>{if(!req.url().startsWith('file:'))requests.push(req.url())})
  await p.goto(pathToFileURL(resolve('output/deutschland/Pruefmappe.html')).href)
  const point=p.getByRole('combobox',{name:'Prüfpunkt'})
  await point.waitFor()
  assert.equal(await point.locator('option').count(),16)
  for(let i=0;i<16;i++){
    await point.selectOption({index:i})
    await btn(p,'Testwerte einsetzen').click()
    await p.getByText(/Eingaben vollständig\. Inhaltliche/).waitFor()
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.ok(await p.locator('.de-lab').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  const report=JSON.parse((await download(p,'Prüfbericht laden')).buffer)
  assert.equal(report.submitted,false)
  assert.equal(report.results.length,16)
  assert.ok(report.results.every(r=>r.decision==='Ausstehend'&&r.external&&r.issues.length===0))
  await point.selectOption('F2')
  await btn(p,'Signatur simulieren').click()
  await btn(p,'Abgabe simulieren').click()
  await btn(p,'Ausfall protokollieren').click()
  await btn(p,'Ersatzweg dokumentieren').click()
  await p.getByText(/Ersatzweg vermerkt/).waitFor()
  mkdirSync('output/playwright',{recursive:true})
  await p.screenshot({path:'output/playwright/deutschland-mobil.png',fullPage:true})
  assert.deepEqual(requests,[])
})
