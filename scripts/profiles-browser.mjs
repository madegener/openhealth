import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {initialPractice} from '../shared/practice.ts'

test('Zwei Praxen · Profil selbst auswählen, offline weitergeben und lokal zuordnen',{timeout:90000},async t=>{
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.close())
  mkdirSync('output/playwright',{recursive:true})
  const errors=[]
  async function instance(room,templates) {
    const {url,login}=await testServer(t,false,testProvider,true)
    const headers=await login()
    const origin=new URL(url).origin
    const saved=await fetch(url+'/practice',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({...initialPractice,locations:[{name:'Lokaler Standort',address:'Ortsweg 5',rooms:[room]}],templates})})
    assert.equal(saved.status,200)
    const [name,value]=headers.cookie.split('=')
    const page=await browser.newPage({locale:'de-DE',viewport:{width:1280,height:940}})
    await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(10000)
    await page.goto(origin)
    const button=name=>page.getByRole('button',{name,exact:true})
    await button('Einstellungen').click()
    await button('Praxisprofile').click()
    return {page,button,templates:async()=>(await (await fetch(url+'/practice',{headers})).json()).templates}
  }
  const a=await instance('Raum Nord',[{name:'Hausbogen',text:'Fremder Text'},
    {name:'Termininfo',text:'{{Rolle}} · {{Raum}}'},{name:'Nicht weitergeben',text:'Interne Notiz'}])
  const local=[{name:'Hausbogen',text:'Eigener Text'}]
  const b=await instance('Raum Süd',local)
  const {page,button}=b
  const snap=id=>page.screenshot({path:'output/playwright/praxisprofil-'+id+'.png'})
  try {
    await a.page.getByRole('checkbox',{name:/Hausbogen/}).check()
    await a.page.getByRole('checkbox',{name:/Termininfo/}).check()
    const waiting=a.page.waitForEvent('download')
    await a.button('Profil herunterladen (2)').click()
    const download=await waiting
    const file={name:download.suggestedFilename(),mimeType:'application/json',buffer:readFileSync(await download.path())}
    assert.doesNotMatch(file.buffer.toString(),/Interne Notiz|Raum Nord|Ortsweg/)
    await button('Profil einlesen').click()
    const load=()=>page.locator('.profiles input[type=file]').setInputFiles(file)
    await load()
    await page.getByText(/Vorlage gleichen Namens/).waitFor()
    assert.ok(await button('Auswahl übernehmen').isDisabled())
    await snap('konflikt')
    await button('Abbrechen').click()
    assert.deepEqual(await b.templates(),local)
    await load()
    await button('Aus Auswahl entfernen · Hausbogen').click()
    await page.getByText(/1 Baustein/).waitFor()
    const assign=async()=>{
      await page.getByRole('combobox',{name:'Raum',exact:true}).selectOption('Raum Süd')
      await page.getByRole('combobox',{name:'Rolle',exact:true}).selectOption('reception')
      await button('Vorschau aktualisieren').click()
    }
    await assign()
    await page.getByText('Empfang · Raum Süd',{exact:true}).waitFor()
    await page.getByRole('checkbox',{name:/Herkunft/}).check()
    await page.setViewportSize({width:768,height:960})
    await snap('zuordnung')
    assert.ok(await page.locator('.profiles').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await button('Auswahl übernehmen').click()
    await page.getByText(/1 neu übernommen/).waitFor()
    assert.deepEqual(await b.templates(),[...local,{name:'Termininfo',text:'Empfang · Raum Süd'}])
    await load()
    await button('Aus Auswahl entfernen · Hausbogen').click()
    await page.getByText(/1 Baustein/).waitFor()
    await assign()
    await page.getByText('Alle Inhalte sind bereits vorhanden.').waitFor()
    assert.equal((await b.templates()).length,2)
    assert.deepEqual(errors,[])
  } catch(e) {
    await snap('fehler')
    throw e
  }
})
