// The isolated provider only supplies test identities. Session cookies,
// callbacks, HTTP revocation, navigation and tab coordination use the app.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {existsSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

const controls=[
  ['Arbeitsplatz sperren','lock',false],
  ['Abmelden','logout',false],
  ['Benutzer wechseln','lock',true],
]
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const visible=locator=>locator.waitFor({state:'visible'})
const loginLink=page=>page.getByRole('link',{name:'Mit Keycloak anmelden'})
const markers=['Zugriffsprobe','SynthetischerAkteninhalt','PrivaterTestentwurf']

async function checkClean(page) {
  const clean=await page.evaluate(keys=>{
    const candidates=[document.body.textContent,document.title,
      ...Array.from(document.querySelectorAll('input,textarea'),field=>field.value),
      ...Object.values(localStorage),...Object.values(sessionStorage)]
    return !keys.some(key=>candidates.some(value=>value?.includes(key)))
  },markers)
  assert.ok(clean,'Vorherige Daten im DOM, in Formularen oder im Browserspeicher gefunden.')
  assert.equal(await page.locator('.record,dialog[open]').count(),0)
}

for (const [action,endpoint,switching] of controls) test(action+' · Akte, privater Entwurf, weiterer Tab und Browser-Zurück',
  {timeout:90000},async t=>{
  assert.ok(existsSync('dist/client/index.html'),'Bitte zuerst npm run build ausführen.')
  const replacement=randomUUID()
  let identity=testProvider.adminSub
  let revoked=0
  const provider={...testProvider,
    async authorization(flow) {
      return '/api/v1/auth/callback?'+new URLSearchParams({state:flow.state,code:'synthetic'})
    },
    async authenticate(uri,flow) {
      assert.equal(uri.searchParams.get('state'),flow.state)
      assert.equal(uri.searchParams.get('code'),'synthetic')
      return {sub:identity,sid:randomUUID(),sealedRefresh:'test-only',authAt:Math.floor(Date.now()/1000)}
    },
    async logout(sealed) {
      assert.equal(sealed,'test-only')
      revoked++
      return '/'
    },
  }
  const {url,pool}=await testServer(t,false,provider,true)
  const origin=new URL(url).origin
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true,
    ignoreDefaultArgs:['--disable-back-forward-cache']})
  try {
    const context=await browser.newContext({locale:'de-DE',viewport:{width:1360,height:850}})
    context.setDefaultTimeout(10000)
    const errors=[]
    context.on('request',req=>{
      if (new URL(req.url()).origin!==origin) errors.push('Unerwarteter externer Abruf')
    })
    // A cached page must already be obscured when the browser restores
    // it, before the application can issue a fresh session check.
    await context.addInitScript(keys=>{
      window.addEventListener('pageshow',event=>{
        if (event.persisted && !document.documentElement.hidden &&
          keys.some(key=>document.body.textContent.includes(key))) console.error('visible-on-restore')
      })
    },markers)
    const tab=async()=>{
      const page=await context.newPage()
      page.on('pageerror',error=>errors.push(error.name))
      page.on('console',message=>{if (message.text()==='visible-on-restore') errors.push(message.text())})
      await page.goto(origin)
      return page
    }
    const control=await tab()
    await loginLink(control).click()
    await visible(button(control,'Benutzermenü'))
    const me=async()=>await (await context.request.get(url+'/me')).json()
    const first=await me()
    assert.ok(first.user.roles.includes('admin'))
    const cookie=(await context.cookies(url+'/me')).find(c=>c.name==='openhealth_session')
    assert.ok(cookie?.httpOnly)
    const headers={'X-OpenHealth-Session':first.sessionId}
    const create=async(path,data,method='POST')=>{
      const response=await context.request.fetch(url+path,{method,headers,data})
      assert.ok(response.ok(),method+' '+path+' '+response.status())
      return response.json()
    }
    const technical=await create('/users',{name:'Technik Probe',email:'technik@example.invalid',
      keycloakId:replacement,roles:['technical']})
    const patient=await create('/patients',{firstName:'Ina',lastName:markers[0],birthDate:'1993-03-16'})
    const path='/patients/'+patient.id
    await create(path+'/entries',{title:'Fiktiver Verlauf',content:markers[1]})
    await create(path+'/draft',{title:'Notiz',content:markers[2],revision:0},'PUT')

    async function record(page,draft) {
      await page.bringToFront()
      await button(page,'Patienten').click()
      await page.locator('button.directory').filter({hasText:markers[0]}).click()
      await visible(page.getByText(markers[1],{exact:true}))
      if (draft) {
        await button(page,'Entwurf öffnen').click()
        const text=page.locator('dialog[open] textarea')
        await visible(text)
        assert.equal(await text.inputValue(),markers[2])
      }
    }
    // One tab leaves an open draft in its history, one remains on the
    // private draft and a third ends the shared browser session.
    const history=await tab()
    await record(history,true)
    await history.goto(url+'/health')
    const live=await tab()
    await record(live,true)
    await record(control,false)
    await button(control,'Benutzermenü').click()
    identity=replacement
    const response=control.waitForResponse(r=>r.url()===url+'/'+endpoint && r.request().method()==='POST')
    await button(control,action).click()
    assert.equal((await response).status(),endpoint==='logout'?200:204)
    const settled=async page=>{
      if (switching) await visible(button(page,'Benutzermenü').filter({hasText:'Technik Probe'}))
      else await visible(loginLink(page))
      await checkClean(page)
    }
    await settled(control)
    assert.equal(revoked,1)
    await live.bringToFront()
    await visible(loginLink(live))
    await checkClean(live)
    await history.bringToFront()
    await history.goBack({waitUntil:'commit'})
    await settled(history)
    for (const page of [live,control,history]) {
      await page.bringToFront()
      await page.reload()
      await settled(page)
    }
    const current=await me()
    if (switching) {
      assert.equal(current.user.id,technical.id)
      assert.notEqual(current.sessionId,first.sessionId)
    } else assert.equal(current.user,null)
    const old=await pool.query('SELECT 1 FROM sessions WHERE session_id=$1',[first.sessionId])
    assert.equal(old.rowCount,0)
    for (const suffix of ['','/entries','/draft']) {
      const target=url+path+suffix
      // The former cookie and session ID no longer authorize reads.
      const stale=await fetch(target,{headers:{...headers,cookie:cookie.name+'='+cookie.value}})
      assert.equal(stale.status,401)
      assert.equal((await context.request.get(target,{headers})).status(),401)
      if (switching) {
        const denied=await context.request.get(target,{headers:{'X-OpenHealth-Session':current.sessionId}})
        assert.equal(denied.status(),403)
      }
    }
    assert.deepEqual(errors,[])
  } finally {await browser.close()}
})
