// The same patient journey in two independent test schemas. No live accounts.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import {testServer,requestCopy} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

const see=locator=>locator.waitFor({state:'visible'})
const btn=(page,name)=>page.getByRole('button',{name,exact:true})
const click=(page,name)=>btn(page,name).click()
const modal=page=>page.getByRole('dialog').last()
const field=(p,n)=>modal(p).locator('[name='+n+']')
const slot=(page,n)=>page.locator('.series-appointments li').nth(n)
async function submit(p,name) {
  await click(modal(p),name)
  await p.locator('dialog[open]').first().waitFor({state:'detached'})
}
async function progress(p,n) {
  await see(p.locator('.series-overview .series-progress').getByText(n+' von 6 bestätigt',{exact:true}))
}

for(const tablet of [false,true]) test('Physiotherapie mit vier Konten · '+(tablet?'Tablet':'Desktop'),{timeout:180000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  async function call(path,body,method=body?'POST':'GET',headers=owner) {
    const res=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok) assert.fail(path+' '+res.status+' '+await res.text())
    if(res.status!==204) return res.json()
  }
  const base='/modules/physiotherapy'
  await call(base+'/install',{})
  await call(base+'/activate',{})
  const run=await call('/rehearsals',{synthetic:true,profile:{site:'Labor',lead:'Team',source:'Fiktiv',risks:'Test',devices:'Desktop und Tablet'}})
  const device=tablet?'tablet':'desktop'
  const path='/rehearsals/'+run.id
  const prepared=await call(path,{revision:1,kind:'prepare',value:{device,observer:'LAB1',synthetic:true}},'PATCH')
  const item=prepared.cases[0]
  const person={id:item.patientId}
  const label='Maja Testfall-'+person.id.slice(0,8)
  const clinical=base+'/patients/'+person.id
  const other={id:item.controlId}
  async function staff(name,role,coverageOnly=false) {
    const keycloakId=randomUUID()
    const {id}=await call('/users',{name,email:keycloakId+'@example.invalid',keycloakId,roles:[role],coverageOnly})
    return {id,keycloakId}
  }
  const desk=await staff('Lena West','reception')
  const therapist=await staff('Lukas Nord','practitioner')
  const sub=await staff('Julia Ost','practitioner',true)
  const grantPath='/coverage/'+sub.id+'/grants'
  const grant=await call(grantPath,{patientId:person.id,startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+300000).toISOString()})
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  const format=tablet?'tablet':'desktop'
  const errors=[]
  let active
  const origin=new URL(url).origin
  mkdirSync('output/playwright',{recursive:true})
  const snap=(p,label)=>p.screenshot({path:'output/playwright/physio-'+label+'-'+format+'.png'})
  const station=async (headers,overview=false)=>{
    const context=await browser.newContext({locale:'de-DE',hasTouch:tablet,
      viewport:tablet?{width:820,height:1180}:{width:1400,height:910}})
    const [name,value]=headers.cookie.split('=')
    await context.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    const page=await context.newPage()
    active=page
    page.setDefaultTimeout(9500)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin) return route.continue()
      errors.push('Externer Abruf')
      return route.abort()
    })
    // Count discrete form actions only. Never record the values or send telemetry.
    await page.addInitScript(()=>{
      window.steps=0
      document.addEventListener('change',()=>window.steps++,true)
      document.addEventListener('click',e=>{if(e.target.closest('button')) window.steps++},true)
      document.addEventListener('keydown',e=>{if(e.altKey && e.key.startsWith('Arrow')) window.steps++},true)
    })
    await page.goto(origin)
    await see(page.getByRole('main',{name:'Startseite',exact:true}))
    await page.keyboard.press('Control+k')
    await modal(page).locator('input').fill(overview?'Serienübersicht':label)
    await see(modal(page).locator('button.chosen').filter({hasText:overview?'Serienübersicht':label}))
    await page.keyboard.press('Enter')
    if(!overview) {
      await click(page,'Physiotherapie')
      await see(page.getByLabel('Verordnung auswählen'))
    }
    return page
  }
  async function measure(page,task) {
    await page.evaluate(()=>{window.steps=0})
    const start=performance.now()
    return async ()=>{
      const ms=Math.round(performance.now()-start)
      const steps=await page.evaluate(()=>window.steps)
      assert.ok(steps>0 && steps<100)
      console.log(JSON.stringify({format,task,steps,ms}))
    }
  }
  async function session(page,n,i,pending=false) {
    active=page
    await click(slot(page,n),'Dokumentieren')
    await field(page,'goal').fill('Testziel '+i)
    if(i===1) {
      await modal(page).getByLabel('Textvorlage').selectOption({index:1})
      assert.ok((await field(page,'notes').inputValue()).length>0)
    }
    await field(page,'notes').fill('Vertraulicher Verlauf '+i)
    await field(page,'exercises').fill('Übungsblatt A')
    await field(page,'evidence').selectOption(pending?'Offen':'Bestätigt')
    await submit(page,'Sitzung speichern')
    if(pending) {
      await click(page,'Nachweis ergänzen')
      await field(page,'notes').fill('Testnachweis geprüft')
      await field(page,'checked').check()
      await submit(page,'Nachweis bestätigen')
    }
    await progress(page,i)
  }
  try {
    const reception=await station(await login(desk.keycloakId))
    const intake=await measure(reception,'Verordnung')
    await click(reception,'Verordnung anlegen')
    for(const [k,v] of Object.entries({title:'Krankengymnastik Januar',number:'TEST-102',issuer:'Musterpraxis',prescribed:'2025-01-03',units:'6'}))
      await field(reception,k).fill(v)
    await field(reception,'treatment').selectOption('Krankengymnastik')
    assert.equal(await field(reception,'goal').count(),0)
    await field(reception,'checked').check()
    await submit(reception,'Verordnung speichern')
    await see(reception.getByText('Nr. TEST-102'))
    await intake()
    const id=await reception.getByLabel('Verordnung auswählen').inputValue()
    assert.notEqual(id,other.id)
    await click(reception,'Termine planen')
    await field(reception,'frequency').selectOption('weekly')
    await field(reception,'date').fill('2025-01-06')
    await field(reception,'count').fill('6')
    await field(reception,'room').fill('Raum 1')
    await field(reception,'userId').selectOption(therapist.id)
    await snap(reception,'planung')
    await submit(reception,'Termine anlegen')
    await see(slot(reception,5))
    assert.equal(await btn(reception,'Dokumentieren').count(),0)
    const therapy=await station(await login(therapist.keycloakId))
    await progress(therapy,0)
    // Commit the first note but drop the response. The user sees one note.
    const keys=[]
    await therapy.route('**'+clinical+'/entries',async route=>{
      keys.push(route.request().headers()['idempotency-key'])
      if(keys.length===1) {
        assert.equal((await route.fetch()).status(),201)
        return route.abort('failed')
      }
      return route.continue()
    })
    await session(therapy,0,1)
    assert.ok(keys.length===2 && keys[0] && keys[0]===keys[1])
    await therapy.unroute('**'+clinical+'/entries')
    active=reception
    const reschedule=await measure(reception,'Absage und Ersatz')
    await click(slot(reception,1),'Bearbeiten')
    await click(modal(reception),'Termin absagen')
    await field(reception,'reason').fill('Auf Wunsch verschoben')
    await submit(reception,'Absage bestätigen')
    await click(slot(reception,1),'Ersatztermin')
    await field(reception,'userId').selectOption(sub.id)
    await field(reception,'room').fill('Raum 2')
    await field(reception,'room').press('Alt+ArrowRight')
    assert.equal(await field(reception,'date').inputValue(),'2025-01-14')
    await submit(reception,'Ersatztermin anlegen')
    await see(slot(reception,2).getByText(/Ersatz für/))
    await reschedule()
    assert.doesNotMatch(await reception.locator('body').innerText(),/Vertraulicher Verlauf/)
    const limited=await login(sub.keycloakId)
    const substitute=await station(limited)
    await progress(substitute,1)
    await session(substitute,2,2)
    await click(substitute.locator('.series-history > details').first(),'Berichtigen oder ergänzen')
    await field(substitute,'kind').selectOption('addendum')
    await field(substitute,'reason').fill('Übung präzisiert')
    await field(substitute,'content').fill('Nachtrag zum Übungsblatt B')
    await submit(substitute,'Änderung speichern')
    await see(substitute.getByText('Nachtrag zum Übungsblatt B'))
    await call(grantPath+'/'+grant.id,undefined,'DELETE')
    assert.equal((await fetch(url+clinical+'/series',{headers:limited})).status,401)
    await see(substitute.getByRole('heading',{name:'Arbeitsplatz gesperrt'}))
    active=therapy
    await click(therapy,'Serie aktualisieren')
    await progress(therapy,2)
    await click(therapy,'Übungsplan')
    await field(therapy,'exercises').fill('Individueller Plan aus der Testakte')
    await field(therapy,'frequency').fill('Testintervall')
    await submit(therapy,'Übungsplan speichern')
    await click(therapy,'Zwischenbefund')
    await field(therapy,'notes').fill('Zwischenstand im Übungsfall')
    await submit(therapy,'Zwischenbefund speichern')
    await see(therapy.getByText('Zwischenstand im Übungsfall'))
    await snap(therapy,'verlauf')
    const documentation=await measure(therapy,'Sitzung')
    await session(therapy,3,3)
    await documentation()
    for(let i=4;i<=6;i++) await session(therapy,i,i,i===4)
    await click(therapy,'Bericht')
    await field(therapy,'notes').fill('Abschlussbericht zum Testfall')
    await submit(therapy,'Bericht speichern')
    await see(therapy.getByText('Abschlussbericht zum Testfall'))
    await click(therapy,'Serie abschließen')
    await field(therapy,'checked').check()
    assert.equal(await modal(therapy).locator('.series-ledger li').count(),6)
    await btn(therapy,'Abschluss bestätigen').scrollIntoViewIfNeeded()
    await snap(therapy,'abschluss')
    await submit(therapy,'Abschluss bestätigen')
    await see(therapy.locator('.series-overview .chip').filter({hasText:'Abgeschlossen'}))
    const lead=await station(owner,true)
    await lead.locator('.series-filters button').filter({hasText:'Alle'}).click()
    const row=lead.locator('button.series-row').filter({hasText:'Krankengymnastik Januar'})
    await see(row.getByText('6 von 6 bestätigt'))
    await snap(lead,'arbeitsliste')
    await row.click()
    await progress(lead,6)
    assert.equal(await lead.getByLabel('Verordnung auswählen').inputValue(),id)
    const state=await call(clinical+'/series')
    assert.equal(state.appointments.filter(a=>a.cancelledAt).length,1)
    assert.equal(state.entries.filter(e=>e.formId==='session').length,6)
    assert.equal(state.entries.filter(e=>e.values.series===other.id).length,0)
    const archive=await requestCopy(url+'/patients/'+person.id+'/archive',owner)
    assert.ok(archive.ok)
    const bytes=Buffer.from(await archive.arrayBuffer())
    for(const word of ['Leistungsliste.txt','Vertraulicher Verlauf 1','Nachtrag zum Übungsblatt B','6 von 6 bestätigt',
        'Auf Wunsch verschoben','Abschlussbericht zum Testfall','Ersatz für Termin','Individueller Plan']) assert.ok(bytes.includes(word),word)
    const inspected=(await call('/rehearsals?id='+run.id)).run.cases[0]
    assert.equal(inspected.live.confirmed,6)
    assert.equal(inspected.live.seriesId,id)
    assert.ok(Object.values(inspected.live.checks).every(Boolean),JSON.stringify(inspected.live.checks))
    const invalid=await fetch(url+path,{method:'PATCH',headers:{...owner,'Content-Type':'application/json'},
      body:JSON.stringify({revision:2,kind:'review',value:{device,hash:item.live.hash,actions:80,minutes:12,independent:true,confirmed:true}})})
    assert.equal(invalid.status,409)
    if(tablet) await click(lead,'Seitenleiste umschalten')
    await click(lead,'Generalprobe')
    await click(lead,'Praxisablauf')
    await see(lead.getByText('10 von 10 Kriterien erfüllt'))
    await click(lead,'Stand prüfen')
    await see(lead.getByText('Abgeglichen · Stand 2'))
    await click(lead,'Ergebnis bestätigen')
    await field(lead,'minutes').fill('12')
    await field(lead,'actions').fill('80')
    await field(lead,'independent').check()
    await field(lead,'confirmed').check()
    await submit(lead,'Bestätigung speichern')
    await see(lead.getByText(/12 Minuten · 80 Aktionen/))
    await click(lead,'Abweichung erfassen')
    await field(lead,'step').selectOption('replacement')
    await field(lead,'occurrences').fill('3')
    await field(lead,'expected').fill('Zusatzweg <entfällt>')
    await field(lead,'title').fill('Raumwechsel')
    await field(lead,'plan').fill('Raumwechsel erneut prüfen')
    await field(lead,'owner').fill('LAB1')
    await submit(lead,'Speichern')
    await see(lead.getByText(/3 × Raumwechsel/))
    const layout=async()=>{
      const [guide,findings]=await lead.locator('.ws-columns > .rh-detail').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()))
      assert.ok(guide.right<=findings.left || guide.bottom<=findings.top,'Abweichungen verdecken den Prüfplan')
      assert.ok(await lead.locator('.workshop').evaluate(n=>n.scrollWidth===n.clientWidth))
    }
    await layout()
    await snap(lead,'praxisablauf')
    if(tablet){
      await lead.setViewportSize({width:320,height:480})
      await layout()
      await lead.setViewportSize({width:820,height:1180})
    }
    const report=await call(path+'/report',{revision:4})
    assert.equal(report.run.cases[0].review.hash,inspected.live.hash)
    assert.doesNotMatch(JSON.stringify(report),/Vertraulicher Verlauf|Übungsblatt B/)
    assert.equal(report.blockers.filter(b=>b.includes('Praxisablauf')).length,1)
    await click(lead,'Protokoll')
    const save=lead.waitForEvent('download')
    await click(lead,'Druckfassung speichern')
    const html=readFileSync(await (await save).path(),'utf8')
    assert.match(html,/12 Minuten · 80 Aktionen/)
    assert.match(html,/Häufigste Abweichungen für den Nachtest/)
    assert.match(html,/Zusatzweg &lt;entfällt&gt;/)
    assert.doesNotMatch(html,/Vertraulicher Verlauf|Übungsblatt B|<entfällt>/)
    await click(lead,'Praxisablauf')
    await click(lead,'Übungsakte öffnen')
    await progress(lead,6)
    if(tablet) await click(lead,'Seitenleiste umschalten')
    await click(lead,'Generalprobe')
    await click(lead,'Praxisablauf')
    await lead.locator('.ws-devices button').filter({hasText:tablet?'Desktop':'Tablet'}).click()
    await click(lead,'Übungsakte anlegen')
    await field(lead,'observer').fill('LAB-2')
    await field(lead,'synthetic').check()
    await submit(lead,'Testakte erstellen')
    await see(lead.getByText('1 von 10 Kriterien erfüllt'))
    const renewed=await call(grantPath,{patientId:person.id,startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+300000).toISOString()})
    const after=await call(path+'/report',{revision:5})
    assert.equal(after.run.cases[0].live.checks.ended,false)
    assert.equal(after.blockers.filter(b=>b.includes('Praxisablauf')).length,2)
    await call(grantPath+'/'+renewed.id,undefined,'DELETE')
    await call(base+'/deactivate',{})
    await lead.reload()
    await see(lead.getByRole('main',{name:'Startseite',exact:true}))
    if(tablet) await click(lead,'Seitenleiste umschalten')
    await click(lead,'Module')
    const card=lead.locator('.module-card').filter({hasText:'Physiotherapie'}).first()
    await card.locator('summary').filter({hasText:'Paketdetails'}).click()
    await click(card,'Lokalen Verlauf anzeigen')
    await see(btn(card,'Verlauf aktualisieren'))
    await lead.keyboard.press('Control+k')
    await modal(lead).locator('input').fill(label)
    await see(modal(lead).locator('button.chosen').filter({hasText:label}))
    await lead.keyboard.press('Enter')
    await click(lead,'Modularchiv')
    await lead.locator('select[name=module]').selectOption('physiotherapy')
    await lead.locator('select[name=purpose]').selectOption('review')
    await click(lead,'Archiv öffnen')
    await see(lead.getByText('Abschlussbericht zum Testfall',{exact:true}))
    await see(lead.getByText('Nachtrag zum Übungsblatt B',{exact:true}))
    await snap(lead,'modularchiv')
    await click(lead,'Archiv schließen')
    assert.equal(await lead.getByText('Abschlussbericht zum Testfall',{exact:true}).count(),0)
    assert.deepEqual(errors,[])
  } catch(e) {
    if(active) {
      await snap(active,'fehler')
      console.error(await active.locator('dialog[open] [role=alert]').allTextContents())
    }
    throw e
  } finally {await browser.close()}
})
