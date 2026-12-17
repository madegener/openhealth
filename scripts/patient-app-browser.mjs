import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {calendarDate,plusDays} from '../shared/dates.ts'
import {exerciseFixture} from '../server/exercises-fixture.ts'
import {inBrowser} from './exercises-browser-fixture.mjs'

const root='/patienten-app/'
async function practice(t,name,start,end) {
  const fix=await exerciseFixture(t)
  const {call,plan,release,exercises}=fix
  await call('/practice',{...await call('/practice'),name},200,'PUT')
  const {user}=await call('/me')
  await call('/portal-staff/slots',{userId:user.id,date:plusDays(calendarDate(),5),start,end,
    room:'West',type:'Behandlung'},201)
  const entry=await plan('Plan '+name)
  const {code}=await call(exercises,{...release(entry.id),expires:plusDays(calendarDate(),1)})
  return {...fix,name,start,code,origin:new URL(fix.url).origin}
}

test('Patienten-App · zwei Installationsbereiche, Termin, Plan, befristete Einzelweitergabe und netzloser Neustart',
  {timeout:90000},async t=>{
  const [a,b]=await Promise.all([practice(t,'Nord','08:00','08:30'),practice(t,'Süd','09:00','09:30')])
  await a.portal({action:'feedback',kind:'question',text:'Meine Rückfrage',operation:crypto.randomUUID(),confirmed:true,code:a.code})
  await inBrowser(a.url,a.owner,async({page:staff,tab,errors})=>{
    // Use two origins in the same browser profile. The delegate gets a separate profile.
    const profile=await staff.context().browser().newContext({locale:'de-DE',viewport:{width:360,height:780}})
    const p=await profile.newPage(),q=await profile.newPage()
    profile.on('weberror',issue=>errors.push(issue.error().message))
    const delegate=await tab(375,780)
    const paths=[]
    const click=(page,name)=>page.getByRole('button',{name}).click()
    const text=(page,value)=>page.getByText(value,{exact:true}).waitFor()
    async function check(page) {
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
      assert.deepEqual(await page.evaluate(async()=>[localStorage.length,sessionStorage.length,await caches.keys(),
        (await indexedDB.databases()).length]),[0,0,[],0])
    }
    await staff.goto(a.origin+root)
    await staff.getByText(/getrennten Browser/).waitFor()
    for (const [page,practice] of [[p,a],[q,b],[delegate,a]]) {
      page.setDefaultTimeout(12000)
      page.on('request',req=>{
        const url=new URL(req.url())
        if (url.origin!==practice.origin || url.search || url.hash) errors.push('Fremder oder parametrisierter Abruf')
        paths.push(url.pathname)
      })
      await page.goto(practice.origin+root)
      await text(page,practice.name)
      await text(page,practice.origin)
      await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.active)
      assert.equal(await page.evaluate(async()=>(await navigator.serviceWorker.ready).scope),practice.origin+root)
      assert.equal(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration('/'))),false)
      const manifestPath=await page.locator('head link[rel=manifest]').getAttribute('href')
      const manifest=await (await page.request.get(practice.origin+manifestPath)).json()
      assert.equal(manifest.scope,root)
      assert.equal(manifest.start_url,root)
      assert.equal(manifest.display,'standalone')
      for (const size of [192,512]) {
        const icon=manifest.icons.find(icon=>icon.sizes===size+'x'+size)
        assert.ok(icon)
        const result=await page.request.get(practice.origin+root+icon.src)
        assert.equal(result.headers()['content-type'],'image/png')
      }
      await check(page)
    }
    const pendingDownload=p.waitForEvent('download')
    await p.getByRole('link',{name:'Offline-Leser herunterladen'}).click()
    const reader=await pendingDownload
    assert.equal(reader.suggestedFilename(),'unterlagen.html')
    assert.equal((await readFile(await reader.path())).equals(await readFile('dist/client/unterlagen.html')),true)
    await reader.delete()
    await p.getByText('Nach der Entlassung · Deutsch / English',{exact:true}).click()
    const [overview]=await Promise.all([p.waitForEvent('download'),
      p.getByRole('link',{name:'Entlassungsübersicht herunterladen'}).click()])
    assert.equal(overview.suggestedFilename(),'uebersicht.html')
    assert.deepEqual(await readFile(await overview.path()),await readFile('dist/client/uebersicht.html'))
    await overview.delete()
    const inspection=await profile.newCDPSession(p)
    assert.deepEqual((await inspection.send('Page.getAppManifest')).errors,[])
    assert.deepEqual((await inspection.send('Page.getInstallabilityErrors')).installabilityErrors,[])
    await inspection.detach()
    await click(p,/Meine Termine/)
    await click(q,/Meine Termine/)
    await q.getByRole('button',{name:/09:00/}).waitFor()
    assert.equal(await q.getByRole('button',{name:/08:00/}).count(),0)
    await click(p,/08:00/)
    for (const [label,value] of [['Vorname','Maja'],['Nachname','Testfall'],['Geburtsdatum','1996-06-05'],['Rückrufnummer','030 5550199']])
      await p.getByLabel(label).fill(value)
    await click(p,'Anfrage senden')
    await text(p,'Angefragt')
    const receipt=await p.getByLabel('Geheimer Abrufbeleg').inputValue()
    assert.equal((await a.call('/portal-staff')).requests.length,1)
    assert.equal((await b.call('/portal-staff')).requests.length,0)
    await click(p,'Ansicht schließen')
    await click(p,/Meine Termine/)
    await click(p,'Anfrage abrufen')
    await p.getByLabel('Abrufbeleg').fill(receipt)
    await click(p,'Stand abrufen')
    await text(p,'Angefragt')
    await click(p,'Ansicht schließen')
    await click(q,'Zur Übersicht')
    async function openPlan(page,practice) {
      await click(page,/Mein Übungsplan/)
      await page.getByLabel('Persönlicher Zugangscode').fill(practice.code)
      await click(page,'Plan öffnen')
      await text(page,'Plan '+practice.name)
    }
    await openPlan(p,a)
    await openPlan(q,b)
    await text(p,'Meine Rückfrage')
    assert.doesNotMatch(await q.locator('body').innerText(),/Nord|Rückfrage/)
    await click(p,'Freigabe verwalten')
    await p.getByLabel(/Wer den Freigabecode hat/).check()
    await click(p,'Nur diese Fassung freigeben')
    const secret=await p.getByLabel(/Einmal angezeigter Freigabecode/).inputValue()
    await check(p)
    await click(p,'Code ausblenden')
    await click(p,'Zur Übersicht')
    await click(delegate,/Als Bezugsperson öffnen/)
    await delegate.getByLabel('Freigabecode mit BP-').fill(secret)
    await click(delegate,'Freigegebenen Plan lesen')
    await text(delegate,'Plan Nord')
    assert.doesNotMatch(await delegate.locator('body').innerText(),/Süd|Rückfrage|Mitteilung|Testfall|Maja|Freigabe verwalten/)
    await check(delegate)
    await openPlan(p,a)
    await click(p,'Freigabe verwalten')
    await click(p,'Freigabe zurücknehmen')
    await text(p,'Keine aktive Freigabe für diese Fassung')
    await click(delegate,'Erneut prüfen')
    await delegate.getByText(/Dieser Zugang ist nicht verfügbar/).waitFor()
    assert.doesNotMatch(await delegate.locator('body').innerText(),/Plan Nord/)
    await text(q,'Plan Süd')
    await check(q)
    await p.context().setOffline(true)
    await p.goto(a.origin+root)
    await text(p,'Keine Verbindung zur Praxis')
    assert.doesNotMatch(await p.locator('body').innerText(),/Plan Nord|Rückfrage|Maja|Testfall/)
    await p.context().setOffline(false)
    await p.getByRole('link',{name:'Erneut verbinden'}).click()
    await text(p,'Meine Praxis')
    await check(p)
    for (const token of [a.code,b.code,secret,receipt]) assert.ok(!paths.join('\n').includes(token))
    assert.ok(!paths.includes('/api/v1/me'))
    assert.deepEqual(errors,[])
  })
})
