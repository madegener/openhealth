import {test} from 'node:test'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Tablet · getrennter Browser, Rückweg, zwei Personen, Abbruch, Ablauf und kontrollierte Auswahl',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const staff=await login()
  const origin=new URL(url).origin
  const person={firstName:'Nora',lastName:'West',birthDate:'1999-02-02'}
  const {id}=await (await fetch(url+'/patients',{method:'POST',headers:{...staff,'Content-Type':'application/json'},body:JSON.stringify(person)})).json()
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.isConnected()?browser.close():undefined)
  const p=await browser.newPage()
  const tablet=await browser.newPage({viewport:{width:820,height:1180}})
  const [name,value]=staff.cookie.split('=')
  await p.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  for(const page of [p,tablet]){
    page.setDefaultTimeout(12000)
    const root=process.env.TABLET_CLIENT_DIR
    if(root) await page.route(origin+'/**',route=>{
      const path=new URL(route.request().url()).pathname
      if(path==='/' || path==='/aufnahme/') return route.fulfill({path:join(root,'index.html')})
      if(/^\/assets\/[a-zA-Z0-9._-]+$/.test(path) || path==='/openhealth.svg') return route.fulfill({path:join(root,path)})
      return route.continue()
    })
    page.on('pageerror',err=>errors.push(err.message))
  }
  const press=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  const begin=async()=>{
    await press(p,'Tablet-Aufnahme')
    await press(p,'Einmalcode erstellen')
    await tablet.locator('[name=code]').fill(await p.locator('.tablet-code').innerText())
    await press(tablet,'Bogen starten')
    await tablet.locator('[name=firstName]').waitFor()
    assert.equal(await tablet.locator('[name=firstName]').inputValue(),'')
  }
  const clean=async()=>{
    await tablet.locator('[name=code]').waitFor()
    const contents=await tablet.evaluate(()=>[document.body.textContent,...Array.from(document.querySelectorAll('input'),input=>input.value),
      JSON.stringify(localStorage),JSON.stringify(sessionStorage),location.href].join(' '))
    assert.doesNotMatch(contents,/Nora|West|Zweite|012345/)
  }
  await p.goto(origin)
  await press(p,'Patienten')
  await p.locator('.table-row.directory').filter({hasText:'Nora West'}).click()
  await tablet.goto(origin+'/aufnahme/')
  await begin()
  for (const [field,text] of Object.entries({...person,phone:'012345',address:'Übung 13'})) await tablet.locator('[name='+field+']').fill(text)
  await press(tablet,'Bogen abgeben')
  await clean()
  await tablet.goto('about:blank')
  await tablet.goBack()
  await clean()
  await press(p,'Abgabe prüfen')
  await p.getByLabel(/Telefon ·/).check()
  await p.getByLabel('Identität und Auswahl geprüft').check()
  await press(p,'Auswahl übernehmen')
  await p.locator('.patient-details').getByText('012345').waitFor()
  const changed=await (await fetch(url+'/patients/'+id,{headers:staff})).json()
  assert.equal(changed.address,'')
  await begin()
  await tablet.locator('[name=firstName]').fill('Zweite')
  await press(tablet,'Abbrechen')
  await clean()
  await p.keyboard.press('Escape')
  // An open form must clear even if only the reception cancels.
  await begin()
  await tablet.locator('[name=firstName]').fill('Zweite')
  const cancelPath='**/api/v1/patients/*/tablet/*'
  await p.route(cancelPath,route=>route.request().method()==='DELETE'?route.abort():route.fallback())
  await press(p,'Abbrechen')
  await p.getByText(/Abbruch nicht bestätigt/).waitFor()
  await p.unroute(cancelPath)
  await press(p,'Abbrechen')
  await clean()
  await begin()
  await tablet.locator('[name=firstName]').fill('Zweite')
  await tablet.goto('about:blank')
  await tablet.goBack()
  await clean()
  await p.keyboard.press('Escape')
  await begin()
  await tablet.locator('[name=firstName]').fill('Zweite')
  await tablet.route('**/api/v1/tablet/status',route=>route.abort(),{times:1})
  await clean()
  await p.keyboard.press('Escape')
  await begin()
  await tablet.locator('[name=firstName]').fill('Zweite')
  const reissue=await fetch(url+'/patients/'+id+'/tablet',{method:'POST',
    headers:{...staff,'Content-Type':'application/json'},body:'{}'})
  assert.equal(reissue.status,201)
  await clean()
  await p.keyboard.press('Escape')
  await tablet.clock.install()
  await begin()
  await tablet.locator('[name=firstName]').fill('Zweite')
  await tablet.clock.fastForward('11:00')
  await clean()
  await browser.close()
  assert.deepEqual(errors,[])
})
