import {test} from 'node:test'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {fields,steps} from '../shared/maintenance.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Wartung · getrennte Sicherungsstände, gespeicherte Übergabe und geprüfter lokaler Download',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const account=await login()
  const origin=new URL(url).origin
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true})
  const [name,value]=account.cookie.split('=')
  await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  page.setDefaultTimeout(7500)
  const errors=[],exports=[],external=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',request=>{
    if(request.url()===url+'/maintenance/export') exports.push(request.postDataJSON())
    if(/^https?:/.test(request.url()) && new URL(request.url()).origin!==origin) external.push(request.url())
  })
  const root=process.env.MAINTENANCE_CLIENT_DIR
  if(root) await page.route(origin+'/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/') return route.fulfill({path:join(root,'index.html')})
    if(/^\/assets\/[a-zA-Z0-9._-]+$/.test(path) || path==='/openhealth.svg') return route.fulfill({path:join(root,path)})
    return route.continue()
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const press=name=>button(name).click()
  const field=name=>page.getByLabel(name,{exact:true})
  const upload=data=>field('Wartungsbericht').setInputFiles({
    name:'wartung.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
  })
  const card=name=>page.locator('.ops-card').filter({has:page.getByRole('heading',{name,exact:true})})
  const backup=card('Letzte erfolgreiche Sicherung')
  const recovery=card('Geprüfte Wiederherstellung')
  const save=async()=>{
    await press('Wartungsstand speichern')
    await page.getByText('Wartungsstand gespeichert.').waitFor()
  }
  const first={format:'openhealth-maintenance/1',mode:'test',project:'a'.repeat(64),checkedAt:'2025-03-01T12:00:00Z',
    warnings:[],errors:[],lastRunOk:true,replica:true,backupAt:'2025-03-01T10:00:00Z',
    restore:{snapshotAt:'2025-03-01T10:00:00Z',restoredAt:'2025-03-01T10:30:00Z',
      ageAtStartSeconds:1140,elapsedSeconds:660}}
  const newer={...first,checkedAt:'2025-03-02T12:00:00Z',backupAt:'2025-03-02T10:00:00Z',
    warnings:['network'],errors:['backup'],lastRunOk:false,replica:false,restore:null}
  const marker='INTERN-'+randomUUID()
  await page.goto(origin)
  await press('Wartung')
  await field('Wartungsbericht').waitFor()
  assert.equal(await button('Vorschau prüfen').isDisabled(),true)
  await upload(first)
  await recovery.getByText(/Wiederaufbau · 660 s/).waitFor()
  await save()
  // A new server report without a rehearsal must retain the older restore proof.
  await upload(newer)
  await recovery.getByText('Die jüngere Sicherung wurde in dieser Probe nicht geprüft.').waitFor()
  await backup.getByText(/02\.03\.2025.*11:00/).waitFor()
  await backup.getByText(/Letzter Versuch · fehlgeschlagen/).waitFor()
  await recovery.getByText(/01\.03\.2025.*11:30/).waitFor()
  await recovery.getByText(/Sicherungsstand.*01\.03\.2025.*11:00/).waitFor()
  await field('Maximale Ausfallzeit in Minuten').fill('12')
  await field('Tolerierter Datenverlust in Minuten').fill('10')
  await recovery.getByText(/660 s · innerhalb des Ziels von 12 min/).waitFor()
  await recovery.getByText(/1140 s · außerhalb des Ziels von 10 min/).waitFor()
  await page.getByRole('textbox',{name:fields.access}).fill(marker)
  await field(steps.inventory).check()
  await field(steps.restore).check()
  assert.equal(await button('Vorschau prüfen').isDisabled(),true)
  await save()
  const reload=page.waitForResponse(response=>
    new URL(response.url()).pathname==='/api/v1/maintenance' && response.request().method()==='GET')
  await press('Neu laden')
  assert.equal((await (await reload).json()).revision,2)
  await page.getByText('Betreuung übergeben · 2 von 8').waitFor()
  assert.equal(await page.getByRole('textbox',{name:fields.access}).inputValue(),marker)
  await page.reload()
  await press('Wartung')
  await page.getByText('Betreuung übergeben · 2 von 8').waitFor()
  assert.equal(await page.getByRole('textbox',{name:fields.access}).inputValue(),marker)
  assert.equal(await field(steps.inventory).isChecked(),true)
  assert.equal(await field(steps.restore).isChecked(),true)
  assert.equal(await field(steps.accounts).isChecked(),false)
  await recovery.getByText('Die jüngere Sicherung wurde in dieser Probe nicht geprüft.').waitFor()
  await page.setViewportSize({width:820,height:1000})
  const preview=page.locator('.ops-card pre')
  await press('Vorschau prüfen')
  await preview.waitFor()
  assert.equal(JSON.parse(await preview.innerText()).recipient,'internal')
  await page.getByRole('combobox',{name:'Empfängergruppe'}).selectOption('partner')
  await preview.waitFor({state:'detached'})
  await press('Vorschau prüfen')
  await preview.waitFor()
  const version=JSON.parse(await readFile('package.json','utf8')).version
  const expected={format:'openhealth-support/1',version,recipient:'partner',mode:'test',warnings:['network'],
    errors:['backup'],lastRunOk:false,replica:false,restoreChecked:true}
  const shown=await preview.innerText()
  assert.ok(!shown.includes(marker))
  assert.deepEqual(JSON.parse(shown),expected)
  const overflow=await page.locator('.oh-ops,.ops-wrap,.ops-card,.ops-split,.ops-card pre').evaluateAll(nodes=>
    nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>[n.className||n.tagName,n.scrollWidth,n.clientWidth]))
  assert.deepEqual(overflow,[],'Horizontales Überlaufen bei 820 px')
  await press('Diagnosepaket herunterladen')
  assert.deepEqual(exports,[])
  await field('Inhalt und Empfängergruppe geprüft').check()
  const [file]=await Promise.all([page.waitForEvent('download'),press('Diagnosepaket herunterladen')])
  assert.equal(file.suggestedFilename(),'OpenHealth-Diagnose.json')
  const actual=await readFile(await file.path(),'utf8')
  await file.delete()
  assert.ok(!actual.includes(marker))
  assert.equal(actual,shown)
  assert.deepEqual(JSON.parse(actual),expected)
  assert.equal(exports.length,1)
  assert.equal(exports[0].confirmed,true)
  assert.equal(exports[0].recipient,'partner')
  await page.getByText('Download vorbereitet. Es wurde nichts versendet.').waitFor()
  assert.deepEqual(external,[])
  assert.deepEqual(errors,[])
})
