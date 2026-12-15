import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {calendarDate,plusDays} from '../shared/dates.ts'
import {checkpoints} from '../shared/rehearsal.ts'
import {registerItems} from '../shared/pilot-register.ts'

// Only exercised on testServer's private, disposable PostgreSQL schema.
// The evidence and the two manual backup timestamps below are invented fixtures.
async function prepare(api) {
  const date=calendarDate()
  const {user}=await api('/me')
  const profile={site:'Übungslabor Lindenhof',devices:'Chrome im Testlabor',source:'Fiktives Altsystem',
    lead:'Testleitung',risks:'Synthetische Fälle und simulierte Nachweise'}
  let probe=await api('/rehearsals',{synthetic:true,profile})
  const path='/rehearsals/'+probe.id
  for(const {id,role} of checkpoints){
    probe=await api(path,{revision:probe.revision,kind:'result',value:{
      id,date,owner:role,result:'passed',note:'Fiktiver Nachweis '+id,
    }},'PATCH')
  }
  probe=await api(path,{revision:probe.revision,kind:'paper',value:{
    id:randomUUID(),number:'B-09',area:'Empfang',owner:'Test A',reviewer:'Test B',result:'present',note:'Übungsfall B-09',
  }},'PATCH')
  const report=await api(path+'/report',{revision:probe.revision})
  assert.equal(report.passed,51)
  assert.ok(report.testOnly)
  assert.deepEqual(report.blockers,[])

  const plan={site:profile.site,purpose:'Aufnahme und Terminübergabe erproben',allowedData:'Nur erfundene Stammdaten und Termine',
    roles:'Leitung im Labor',team:[user.id],capacity:10,existingSystem:profile.source,
    assignments:[{process:'patients',place:'Übungsstammdaten',owner:'Empfang'},
      {process:'calendar',place:'Übungskalender',owner:'Disposition'}],
    support:'Testannahme 8 bis 18 Uhr',fallback:'Übungsfall auf Papier abgleichen.',
    start:date,end:plusDays(date,14),backupMinutes:60,rehearsalId:probe.id}
  let pilot=await api('/pilots',{synthetic:true,plan})
  assert.equal((await api('/pilots')).blockers.length,11)
  for(const {id,title} of registerItems){
    pilot=await api('/pilots/'+pilot.id,{revision:pilot.revision,kind:'register',value:{
      id,feature:title,purpose:plan.purpose,source:'Fiktive Testanleitung',version:'09',basis:'Lokale Übung',
      owner:'Testleitung',reviewer:'Testprüfung',evidence:'Laborbeleg '+id,date,next:'Konfigurationswechsel',
      reviewBy:'',decision:'verified',
    }},'PATCH')
  }
  const state=await api('/pilots')
  assert.deepEqual(state.blockers,[])
  assert.equal(state.run.id,pilot.id)
  assert.equal(state.run.phase,'draft')
  assert.equal(state.current.demo,false)
  return pilot
}

const button=(root,name)=>root.getByRole('button',{name,exact:true})
const field=(dialog,name)=>dialog.locator('[name="'+name+'"]')
const visible=locator=>locator.waitFor({state:'visible'})
async function submit(dialog,values,label){
  for(const [key,value] of Object.entries(values)) await field(dialog,key).fill(value)
  await button(dialog,label).click()
  await dialog.waitFor({state:'hidden'})
}

test('Aktive Pilotsimulation · Start, Stopp im zweiten Tab, Tagesabgleich, Wiederaufnahme und Abschluss',
  {timeout:90000},async t=>{
  assert.ok(existsSync('dist/client/index.html'),'Bitte zuerst npm run build ausführen.')
  const {url,login}=await testServer(t,false,testProvider,true)
  const origin=new URL(url).origin
  const session=await login()
  async function api(path,body,method=body?'POST':'GET'){
    const response=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!response.ok) assert.fail(method+' '+path+' '+response.status+' '+await response.text())
    return response.json()
  }
  const pilot=await prepare(api)
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  t.after(()=>browser.close())
  // Use UTC for the test workstation so datetime-local values round-trip even during DST changes.
  const context=await browser.newContext({locale:'de-DE',timezoneId:'UTC',viewport:{width:1360,height:920}})
  context.setDefaultTimeout(10000)
  const [name,value]=session.cookie.split('=')
  await context.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)))
  await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin) return route.continue()
    errors.push('Externer Abruf')
    return route.abort()
  })
  const page=await context.newPage()
  const dialog=page.getByRole('dialog')
  const area=page.locator('.pilot-shell')
  const click=name=>button(area,name).click()
  const status=text=>visible(area.getByText(text,{exact:true}))
  const stamp=minutes=>new Date(Date.now()-minutes*60000).toISOString().slice(0,19)
  mkdirSync('output/playwright',{recursive:true})
  const snap=id=>page.screenshot({path:'output/playwright/pilot-aktiv-'+id+'.png'})
  try{
    await page.goto(origin)
    await button(page,'Pilotbetrieb').click()
    await status('11 von 11 Nachweisen geklärt')
    await click('Simulation starten')
    await dialog.getByRole('checkbox').check()
    await submit(dialog,{backupAt:stamp(5),decision:'Synthetische Übung beginnen.'},'Simulation starten')
    await status('Simulation läuft')
    await status('2 offen · 0 abgeglichen')
    await visible(button(page,'Pilot anhalten'))
    await snap('start')
    const entered=await api('/patients',{firstName:'Isa',lastName:'Übungsfall',birthDate:'1999-02-13'})
    assert.ok(entered.id)

    const second=await context.newPage()
    await second.goto(origin)
    await button(second,'Pilot anhalten').click()
    const stop=second.getByRole('dialog',{name:'Sofort anhalten'})
    await field(stop,'reason').selectOption('identity')
    await submit(stop,{note:'Testvorfall S-19'},'Jetzt anhalten')
    const paused=await api('/pilots')
    assert.equal(paused.run.phase,'paused')
    assert.equal(paused.run.incidents[0].kind,'identity')
    const assertBlocked=async reason=>{
      const denied=await fetch(url+'/patients',{method:'POST',headers:{...session,'Content-Type':'application/json'},
        body:JSON.stringify({firstName:'Mara',lastName:'Muster',birthDate:'1990-04-04'})})
      assert.equal(denied.status,423)
      assert.match((await denied.json()).error,reason)
    }
    await assertBlocked(/angehalten/)
    await page.bringToFront()
    // Let the first tab detect the change on its own, including its 10-second fallback poll.
    await button(page,'Vorfall melden').waitFor({state:'visible',timeout:18000})
    await status('Ersatzverfahren aktivieren')
    await snap('pause')
    await click('Vorfälle')
    await status('Testvorfall S-19')
    await click('Tagesabgleich')
    for (const [i,name] of ['Stammdaten','Termine'].entries()){
      const row=area.locator('.pilot-item').filter({hasText:name})
      await button(row,'Abgleich erfassen').click()
      await field(dialog,'ok').selectOption('yes')
      await submit(dialog,{note:'Übungsbeleg '+name},'Abgleich speichern')
      await status('Tagesabgleich · '+(1-i)+' offen')
    }
    await click('Übersicht')
    await click('Wiederaufnahme prüfen')
    await dialog.getByRole('checkbox').check()
    await submit(dialog,{cause:'Zuordnung in Übung korrigiert.',reconciliation:'Beide Abläufe geprüft.',
      retest:'Nachtest S-19 bestanden.',decision:'Übung fortsetzen.',backupAt:stamp(1)},'Simulation fortsetzen')
    await status('Simulation läuft')
    await status('0 offen · 2 abgeglichen')
    await visible(button(page,'Pilot anhalten'))
    await assertBlocked(/Tagesabgleich/)
    await click('Beenden')
    await submit(dialog,{decision:'Übung abgeschlossen.',handover:'Zum fiktiven Verfahren zurückgekehrt.'},'Endgültig beenden')
    await status('Beendet')
    await button(page,'Pilot anhalten').waitFor({state:'hidden'})
    await click('Zum Bericht')
    const [download]=await Promise.all([page.waitForEvent('download'),click('Bericht als JSON')])
    const report=JSON.parse(readFileSync(await download.path(),'utf8'))
    await download.delete()
    assert.equal(report.testOnly,true)
    assert.equal(report.patients,1)
    assert.equal(report.run.id,pilot.id)
    assert.equal(report.run.phase,'closed')
    assert.deepEqual(report.due,[])
    assert.equal(report.run.incidents.length,1)
    assert.deepEqual(report.run.events.slice(-6).map(e=>e.action),['start','stop','daily','daily','resume','close'])
    assert.deepEqual(errors,[])
  }catch(error){await snap('fehler').catch(()=>{});throw error}
})
