import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

// Only the fixture and the test session use HTTP directly. Every interaction in
// the workspace uses the keyboard. DOM access below is read-only.
test('Tastatur · Sprung, Navigation, Palette, Patientenakte und Dialogrückkehr bis 320 CSS-Pixel',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const headers=await login()
  const origin=new URL(url).origin
  const created=await fetch(url+'/patients',{method:'POST',headers:{...headers,'Content-Type':'application/json'},
    body:JSON.stringify({firstName:'Nora',lastName:'Übungsprobe',birthDate:'1999-02-01'})})
  assert.equal(created.status,201)
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined,headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({locale:'de-DE',viewport:{width:1280,height:840},reducedMotion:'reduce'})
  const [name,value]=headers.cookie.split('=')
  await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  page.setDefaultTimeout(4500)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('response',response=>{if(response.status()>=500) errors.push('HTTP '+response.status())})
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin) return route.continue()
    errors.push('Externer Abruf')
    return route.abort()
  })
  mkdirSync('output/playwright',{recursive:true})
  const snap=id=>page.screenshot({path:'output/playwright/tastatur-'+id+'.png'})
  const key=button=>page.keyboard.press(button)
  const focused=async selector=>{
    await page.locator(selector+':focus').waitFor()
    const visible=await page.locator(':focus').evaluate(element=>{
      const r=element.getBoundingClientRect()
      const x=r.left+r.width/2,y=r.top+r.height/2
      return x>=0 && x<innerWidth && y>=0 && y<innerHeight && element.contains(document.elementFromPoint(x,y))
    })
    assert.ok(visible,'Fokus verdeckt oder außerhalb des Fensters bei '+selector)
  }
  async function press(button,selector) {
    await key(button)
    await focused(selector)
  }
  async function fits() {
    const overflow=await page.evaluate(()=>[...document.querySelectorAll(
      'html,.shell,main,.topbar,.page,.calendar-toolbar,aside,.modal,.modal-body,.form-grid,.commands,.record-tabs'
    )].filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>[el.className || el.nodeName,el.clientWidth,el.scrollWidth]))
    assert.deepEqual(overflow,[])
  }
  try {
    await page.goto(origin)
    await page.getByRole('navigation',{name:'Hauptnavigation'}).waitFor()
    await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
    await press('Tab','.skip-content')
    await snap('sprung')
    await press('Enter','#workspace-content')
    await press('Tab','.side-toggle')
    await press('Control+k','[role=combobox]')
    await press('ArrowDown','[aria-activedescendant=command-1]')
    assert.equal(await page.locator('[role=option][aria-selected=true]').count(),1)
    await press('Enter','input[name=firstName]')
    // Catch missing Tailwind utilities and accidental form submissions during the migration.
    const form = page.getByRole('dialog')
    assert.deepEqual(await form.locator('footer button').evaluateAll(buttons =>
      buttons.map(button => [button.type, getComputedStyle(button).height, getComputedStyle(button).borderRadius])
    ), [['button','36px','8px'], ['submit','36px','8px']])
    assert.deepEqual(await form.locator('input[name=firstName]').evaluate(input => {
      const style = getComputedStyle(input)
      return [style.minHeight, style.padding, style.outlineWidth, style.outlineStyle]
    }), ['38px','8px 11px','2px','solid'])
    await press('Shift+Tab','dialog [aria-label=Schließen]')
    await press('Shift+Tab','dialog footer .primary')
    await press('Tab','dialog [aria-label=Schließen]')
    await press('Escape','.side-toggle')
    await press('Control+k','[role=combobox]')
    await press('Escape','.side-toggle')

    // A reduced CSS viewport also exercises the responsive breakpoint used by zoom.
    await page.setViewportSize({width:320,height:480})
    await page.locator('aside').waitFor({state:'detached'})
    await fits()
    await press('Enter','aside nav [aria-current]')
    assert.equal(await page.locator('main[inert]').count(),1)
    await press('End','aside nav button:last-child')
    await press('Home','aside nav button:first-child')
    await press('Shift+Tab','.searchbox')
    await press('Shift+Tab','.mobile-close')
    await press('Shift+Tab','.profile')
    await press('Enter','.account .pop-content a')
    await press('Escape','.profile')
    await press('Escape','.side-toggle')
    await press('Enter','aside nav [aria-current]')
    await press('ArrowDown','aside nav button:text-is("Kalender")')
    await press('ArrowDown','aside nav button:text-is("Patienten")')
    await snap('navigation')
    await press('Enter','#workspace-content')
    await page.getByRole('heading',{name:'Patienten',exact:true}).waitFor()
    await fits()
    await press('Tab','.side-toggle')
    await press('Tab','.topbar .btn:not(.primary)')
    await press('Tab','.topbar .primary')
    await press('Enter','input[name=firstName]')
    await fits()
    await snap('dialog')
    await press('Shift+Tab','dialog [aria-label=Schließen]')
    await press('Shift+Tab','dialog footer .primary')
    await snap('aktionen')
    await press('Escape','.topbar .primary')
    await press('Tab','[aria-label="Patienten durchsuchen"]')
    await page.keyboard.type('Nora')
    await page.locator('button.directory').filter({hasText:'Nora'}).waitFor()
    await fits()
    await press('Tab','button.directory')
    await press('Enter','#workspace-content')
    await page.locator('.record .record-tabs').waitFor()
    await fits()
    await press('Tab','.side-toggle')
    await press('Tab','.breadcrumb')
    await press('Tab','.topbar .primary')
    await press('Tab','.record .record-buttons .btn:first-child')
    await press('Tab','.record .record-buttons .btn:nth-child(2)')
    assert.equal(await page.locator(':focus').innerText(),'Tablet-Aufnahme')
    await press('Tab','.record .record-buttons .btn:last-child')
    await press('Enter','input[name=firstName]')
    await key('ControlOrMeta+a')
    await page.keyboard.type('Hanna')
    await press('Enter','#workspace-content')
    await page.getByRole('heading',{name:'Hanna Übungsprobe',level:1}).waitFor()
    await fits()
    await press('Control+k','[role=combobox]')
    await page.keyboard.type('Kalender')
    await page.locator('button.chosen').filter({hasText:'Kalender'}).waitFor()
    await fits()
    await snap('palette')
    await press('Enter','#workspace-content')
    await page.getByRole('heading',{name:'Kalender',exact:true}).waitFor()
    await page.locator('.timeline').waitFor()
    await page.waitForLoadState('networkidle')
    await fits()
    await snap('kalender')
    assert.deepEqual(errors,[])
  } catch(error) {
    await snap('fehler')
    console.error(await page.evaluate(()=>({focus:document.activeElement?.outerHTML.slice(0,250),
      visible:document.body.innerText.slice(0,350)})),errors)
    throw error
  }
})
