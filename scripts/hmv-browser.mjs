import {test} from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,writeFileSync,mkdtempSync,readFileSync} from 'node:fs'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {totals} from '../shared/hmv/statistics.ts'

test('Muster 13 · KBV-Anweisungen mit Test-VSD und gemeinsamer Historie',{timeout:240000},async t=>{
  process.env.SEED_DEMO='true'
  const {url,login}=await testServer(t,false,testProvider,true)
  const headers=await login()
  async function send(path,body) {
    const res=await fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok) assert.fail(path+' '+await res.text())
    return res.json()
  }
  await send('/modules/hmv/install',{})
  await send('/modules/hmv/activate',{})
  const data=JSON.parse(readFileSync((process.env.HMV_DATA_DIR||'tmp/hmv')+'/testpersonen.json','utf8'))
  const preview=await send('/imports/preview',{data})
  assert.deepEqual(preview.items.map(i=>i.status),['ready','ready'])
  const {items}=await send('/imports/commit',{data,token:preview.token,confirmed:true})
  assert.deepEqual(items.map(i=>i.status),['imported','imported'])
  const people=items.map((item,n)=>({...data.records[n],id:item.targetId}))
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({slowMo:process.env.HMV_EVIDENCE==='1'?135:0,channel:process.env.BROWSER_CHANNEL||undefined,headless:true})
  t.after(()=>browser.close())
  mkdirSync('output/hmv',{recursive:true})
  const dir=mkdtempSync('output/hmv/run-')
  console.log(dir)
  const evidence=process.env.HMV_EVIDENCE==='1'
  const viewport={width:1480,height:1050}
  const context=await browser.newContext({locale:'de-DE',viewport,
    ...(evidence?{recordVideo:{dir,size:viewport},reducedMotion:'reduce'}:{})})
  const [name,value]=headers.cookie.split('=')
  const origin=new URL(url).origin
  await context.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const p=await context.newPage()
  const start=Date.now()
  await p.clock.setFixedTime(new Date('2026-12-16T10:00:00Z'))
  p.setDefaultTimeout(5000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400) console.log(r.url().slice(origin.length),r.status())})
  await p.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin) return route.continue()
    errors.push('Externer Abruf')
    return route.abort()
  })
  const hm=p.locator('.hm').first()
  const modal=p.getByRole('dialog').last()
  const btn=(name,root=hm)=>root.getByRole('button',{name,exact:true})
  const click=async(name,root)=>btn(name,root).first().click()
  const input=(name,root=hm)=>root.getByLabel(name,{exact:true}).or(root.getByRole('combobox',{name,exact:true})).or(root.getByRole('textbox',{name,exact:true})).first()
  const set=(name,v)=>input(name).fill(String(v))
  const choose=(name,v)=>input(name).selectOption({label:v})
  const tick=name=>hm.getByRole('checkbox',{name}).first().check()
  const check=async text=>hm.getByText(text,{exact:false}).filter({visible:true}).first().waitFor()
  const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1))
  let pid,step,n,video
  const files=[],clips={}
  let complete=false
  const pause=async()=>{if(evidence)await p.waitForTimeout(500)}
  async function begin(id,clip) {
    if(video){await pause();clips[video].end=(Date.now()-start)/1000}
    video=clip
    if(clip) clips[clip]={start:(Date.now()-start)/1000}
    step=id;n=0
    console.log('PF'+id)
  }
  async function snap(title) {
    const file=step+'-'+ ++n+'.png'
    if(!await modal.isVisible()) {
      if(title.includes('Blanko')&&await hm.locator('#hm-blank').isVisible())
        await hm.locator('#hm-blank').evaluate(el=>el.scrollIntoView({block:'center'}))
      if(title.includes('Gesamtstatistik')&&n===1)
        await hm.locator('table').evaluate(el=>el.scrollIntoView({block:'center'}))
      if(step==='08.3') await hm.locator('.hm-stats').evaluate(el=>el.scrollIntoView({block:'start'}))
    }
    await pause()
    await p.screenshot({path:dir+'/'+file,fullPage:true,animations:'disabled'})
    files.push({step,title,file})
  }
  async function openPerson(index,priceDecision) {
    pid=people[index].id
    await p.keyboard.press('Control+k')
    await modal.locator('input').fill(people[index].firstName)
    await modal.locator('button.chosen').filter({hasText:people[index].firstName}).waitFor()
    await p.keyboard.press('Enter')
    await click('Heilmittel verordnen',p)
    if(priceDecision) await click(priceDecision)
    await check(people[index].firstName)
    if(await btn('Test-VSD für dieses Quartal einlesen').isVisible()) {
      await click('Test-VSD für dieses Quartal einlesen')
      await check('Testnachweis vom')
    }
  }
  async function codes(first,second) {
    for(const [index,v] of [first,second].entries()) if(v) {
      const field=input(index?'Zweiter ICD-Code':'ICD-10-GM')
      await field.fill(v)
      await field.press('Enter')
      assert.equal(await field.inputValue(),v)
      await pause()
    }
  }
  const group=v=>input('Diagnosegruppe').selectOption({value:v})
  const qty=(name,n)=>set('Einheiten '+name,n)
  async function primary(name,n) {await choose('Vorrangiges Heilmittel hinzufügen',name);await qty(name,n)}
  async function extra(name,n) {await choose('Ergänzung hinzufügen',name);if(n) await qty(name,n)}
  async function general(visit=false,report=true,urgent=false) {
    await click(visit?'Ja':'Nein')
    if(report) await tick('Therapiebericht anfordern')
    if(urgent) await tick('Dringlicher Bedarf')
  }
  const codeText='Schädigung/Störung der Gelenkfunktion'
  const muscle='Schädigung/Störung der Muskelfunktion'
  async function symptoms(...letters) {for(const s of letters)await tick(s+')')}
  async function issue() {
    await fits()
    await click('Vorschau prüfen')
    await modal.getByText(/Vorschau · Muster 13/).waitFor()
    await snap('Vorschau und Hinweise')
    await modal.getByRole('button',{name:/^(Trotz Hinweisen ausstellen|Testverordnung ausstellen)$/}).click()
    await check('Testverordnung ausgestellt.')
    const [download]=await Promise.all([p.waitForEvent('download'),click('Test-PDF')])
    const file=step+'.pdf'
    await download.saveAs(dir+'/'+file)
    files.push({step,title:'Testdruck',file})
  }
  async function repeat(index=0) {
    await click('Verlauf')
    await btn('Übernehmen').nth(index).click()
    if(await modal.isVisible())await click('Verwerfen',modal)
    await input('Diagnosegruppe').waitFor()
  }
  async function fresh() {
    await hm.getByRole('button',{name:/^Neu( •)?$/}).click()
    await click('Neu beginnen')
    if(await modal.isVisible())await click('Verwerfen',modal)
  }
  const regular=()=>hm.getByRole('button',{name:/^Nein, auf eine Blankoverordnung/}).click()
  async function blocked(text) {
    await check(text)
    assert.ok(await btn('Vorschau prüfen').isDisabled())
    await snap('Abschluss gesperrt')
  }
  async function pf06() {
    const heat='Wärmetherapie mittels heiße Rolle'
    await begin('06.1','PF06_1')
    await input('Heilmittelbereich').selectOption('0')
    await codes('M54.0-','Z98.8')
    await group('WS')
    await symptoms('a','b')
    await snap('Entscheidung über die Blankoverordnung')
    await hm.getByRole('button',{name:/^Ja, Heilmittel/}).click()
    await general()
    await snap('Blanko ohne Einheiten oder Frequenz')
    await issue()
    await begin('06.2','PF06_2')
    await repeat()
    await click('Selbst festlegen')
    await primary('KG',3);await primary('MT',3);await extra(heat)
    await check('193,92')
    await snap('Ärztlich festgelegte Therapie')
    await issue()
    await begin('06.3')
    await repeat()
    await snap('Erneute Blankoentscheidung')
    await regular()
    await qty('KG',4);await qty('MT',4);await qty(heat,8)
    await blocked('8 Einheiten überschreiten')
    await begin('06.4')
    await click('MT entfernen')
    await qty('KG',7);await qty(heat,7)
    await blocked('7 Einheiten überschreiten')
    await click('Mengen korrigieren')
    assert.equal(await input('Einheiten KG').inputValue(),'6')
    assert.equal(await input('Einheiten '+heat).inputValue(),'6')
    await snap('Offener Entwurf aus Schritt 3 · auf 6 und 6 korrigiert, keine Ausstellung')
    await fresh()
  }
  try {
    await p.goto(origin)
    await btn('Module',p).waitFor()
    await openPerson(0)
    if(process.env.HMV_FIRST==='06') {
      await pf06()
      assert.equal((await send('/modules/hmv/statistics')).length,2)
      return
    }
    const combination='Standardisierte Heilmittelkombination'
    const bath='KG im Bewegungsbad'
    const ultrasound='Wärmetherapie mittels Ultraschall'
    await begin('01.1','PF01_1')
    await codes('S82.21');await group('EX')
    await symptoms('a','b')
    await set('Leitsymptomatik als Text',codeText+'; '+muscle)
    await snap('Bereich aus EX, Klartexte angepasst')
    await primary('KMT',6);await set('Zusatz KMT','als Doppelbehandlung')
    await extra('Wärmetherapie');await general(true,false);await snap('Preise und Mengen')
    await issue()
    await begin('01.2')
    await repeat()
    await click('Wärmetherapie entfernen');await click('KMT entfernen')
    await choose('Isoliertes Heilmittel wählen',ultrasound);await qty(ultrasound,6)
    await snap('Isolierte Ultraschallwärme');await issue()
    await begin('01.3')
    await repeat();await click(ultrasound+' entfernen')
    await click(combination);await qty(combination,6)
    await snap('Ohne Spezifikation');await issue()
    async function parts(names) {
      await hm.getByText('Bestandteile angeben',{exact:false}).first().click()
      for(const name of names) {await hm.getByRole('checkbox',{name,exact:true}).check();await pause()}
    }
    await begin('01.4','PF01_4')
    await repeat();await parts(['KG',bath]);await blocked('Mindestens drei Bestandteile')
    await begin('01.5')
    await repeat();await parts(['KG',bath,'MT','Wärmetherapie'])
    await snap('Vier Bestandteile');await issue()
    await begin('01.6')
    await repeat();await blocked('auf max. 12')
    for(let n=0;n<5;n++) {
      await begin('01.7.'+(n+1),n===4?'PF01_7':undefined)
      await repeat(n);await click(combination+' entfernen')
      await primary('KG',3);await primary(bath,3);await extra('Warmpackungen (z. B. Fango)')
      if(n===4) {
        await check('54 von 50')
        await check('orientierende Behandlungsmenge')
        await snap('Orientierung überschritten, Fortsetzen möglich')
      }
      await issue()
    }
    for(const n of [37,36]) {
      await begin(n===37?'01.8':'01.9',n===37?'PF01_8':undefined)
      await repeat()
      await codes('M47.0-','G99.2');await group('ZN');await symptoms('a','b')
      await hm.locator('#hm-acute input').fill('2025-12-16')
      await snap('Akutereignis vor einem Jahr · kein BVB')
      await primary('KG-ZNS-Kinder',n)
      if(n===37) await blocked('höchstens 12 Wochen')
      else {await snap('36 Einheiten · zwölf Wochen');await issue()}
    }
    await openPerson(1)
    await begin('02.1')
    await codes('E10.20');await group('DF')
    await snap('Blankoangebot aufgrund der Diagnosegruppe')
    await regular();await symptoms('b');await set('Leitsymptomatik als Text','Pathologisches Nagelwachstum')
    await primary('Nagelbearbeitung',6);await general()
    await snap('Podologische Therapie');await issue()
    await begin('03.1')
    await fresh();await codes('F44.4');await group('ST3')
    await set('Behandlungsrelevante Diagnosen','Dissoziative Bewegungsstörungen; Psychogene Aphonie')
    await primary('Stimmtherapie-30',5);await primary('Stimmtherapie-45',5);await general()
    await check('Leitsymptomatik fehlt.')
    await snap('Leitsymptomatik fehlt · Hinweis');await issue()
    await begin('03.2','PF03_2')
    await repeat();await click('Genehmigung erfassen')
    await modal.locator('textarea').fill('Antrag vom 1.1.2020')
    assert.equal(await modal.locator('input[type=date]').inputValue(),'2027-12-16')
    await snap('Genehmigung für ein Kalenderjahr')
    await click('Genehmigung speichern',modal)
    await check('Individuell genehmigt');await snap('Aktualisierte Kennzeichnung');await issue()
    await begin('03.3')
    await repeat();await check('Individuell genehmigt')
    await snap('Gültige Genehmigung aus der Akte');await issue()
    await begin('04.1')
    await fresh();await input('Heilmittelbereich').selectOption('3')
    await codes('M45.0-');await group('SB1');await check('LHM')
    await tick('Patientenindividuell')
    await blocked('Individuelle Leitsymptomatik als Text')
    await set('Leitsymptomatik als Text','Kyphose der BWS')
    await primary('Motorisch-funkt. Beh.',5);await primary('Motorisch-funkt. Beh. Gruppe',5)
    await extra('Thermische Anwendungen');await click('2-3x wöch.')
    await general(false,true,true)
    await set('Therapieziele, weitere Befunde und Hinweise','Verbesserung der Beweglichkeit')
    await snap('LHM, individuelles Therapieziel und Dringlichkeit');await issue()
    await begin('05.1','PF05')
    await fresh();await input('Heilmittelbereich').selectOption('0')
    await codes('Z98.8','Z96.64');await group('EX')
    await symptoms('a');await set('Leitsymptomatik als Text',codeText)
    await hm.locator('#hm-acute input').fill('2026-12-06')
    await check('BVB');await snap('BVB nach Akutereignis')
    await primary('KG-Gerät',10);await primary('KG',10);await extra('Elektrotherapie',10)
    await click('2x wöch.');await general(false,true,true);await snap('Zehn Wochen');await issue()
    await openPerson(0)
    await pf06()
    await begin('07.1')
    await codes('E71.0');await group('SAS');await symptoms('c')
    await set('Behandlungsrelevante Diagnosen','Ahornsirup- (Harn-) Krankheit')
    await set('Leitsymptomatik als Text','Störung des Fett-/ Energiestoffwechsels; tagesformabhängige Appetitlosigkeit und zeitweise Nahrungsverweigerung')
    await primary('Ernährungstherapie',100);await general(true)
    await check('LHM');await snap('100 Einheiten ohne Frequenz');await issue()
    await begin('08.1')
    await click('Statistik')
    await check('19 Verordnungen')
    await check('11.647,32')
    const records=await send('/modules/hmv/statistics')
    assert.deepEqual(totals(records),{qty:262,cents:1164732})
    assert.equal(records.length,19)
    assert.equal(records.filter(i=>i.bvb).length,1)
    assert.equal(records.filter(i=>i.lhm).length,2)
    assert.equal(records.filter(i=>i.approval).length,2)
    assert.equal(records.filter(i=>i.order.blank).length,1)
    assert.equal(records.filter(i=>i.order.group==='ZN')[0].bvb,false)
    await snap('Gesamtstatistik')
    await hm.locator('tbody tr').last().scrollIntoViewIfNeeded()
    await snap('Gesamtstatistik · weitere Zeilen')
    const [download]=await Promise.all([p.waitForEvent('download'),click('CSV')])
    await download.saveAs(dir+'/statistik.csv')
    await begin('08.2')
    await click('Details SB1 Brigitte')
    await modal.getByText(/Verbesserung der Beweglichkeit/).waitFor()
    await snap('Vollständige Dokumentation PF04')
    await click('Schließen',modal)
    await begin('08.3')
    await hm.locator('summary').click()
    await choose('BVB','Ja');await check('1 Verordnung ·')
    await snap('Nur besonderer Verordnungsbedarf')
    await choose('LHM','Ja');await check('0 Verordnungen')
    await snap('BVB und LHM gleichzeitig')
    await choose('BVB','Alle');await check('2 Verordnungen')
    await snap('Nur langfristiger Heilmittelbedarf')
    await click('Alle Filter zurücksetzen');await check('19 Verordnungen')
    await click('Nur diese Akte');await check('13 Verordnungen')
    await click('Verlauf');await repeat()
    await p.setViewportSize({width:740,height:525});await fits()
    await p.screenshot({path:dir+'/compact.png'})
    await p.setViewportSize({width:390,height:844});await fits()
    await hm.locator('#hm-therapy').evaluate(el=>el.scrollIntoView({block:'start'}))
    assert.ok(await hm.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await p.screenshot({path:dir+'/mobile.png'})
    await p.setViewportSize(viewport)
    await click('Entwurf speichern');await check('Entwurf in dieser Akte gespeichert.')
    await p.reload();await btn('Module',p).waitFor()
    await openPerson(0);await check('Gespeicherten Entwurf geöffnet.')
    assert.equal(await input('Einheiten Ernährungstherapie').inputValue(),'100')
    await click('Vorgaben')
    const [reference]=await Promise.all([p.waitForEvent('download'),click('Diagnoseliste BVB und LHM · PDF')])
    assert.equal(await reference.failure(),null)
    // Chromium headless shell downloads PDFs, desktop Chrome opens its viewer.
    const [viewed,referenceResponse]=await Promise.all([p.waitForEvent('popup').then(async page=>{
      if(process.env.BROWSER_CHANNEL==='chrome') {
        await page.waitForURL(/blob:.*#page=16/,{waitUntil:'commit'})
      } else {
        const file=await page.waitForEvent('download')
        assert.equal(await file.failure(),null)
        assert.equal(readFileSync(await file.path()).subarray(0,5).toString(),'%PDF-')
      }
      return page
    }),p.waitForResponse(r=>r.url().endsWith('/references/rahmen.pdf')),click('Besondere Verordnungsbedarfe · Anhang 1 ab Seite 16 anzeigen')])
    assert.ok(referenceResponse.ok())
    assert.match(referenceResponse.headers()['content-type'],/application\/pdf/)
    await viewed.close()
    if(existsSync((process.env.HMV_DATA_DIR||'tmp/hmv')+'/vergleich-2027-01-01.json')) {
      await click('Regulären Katalog für Januar 2027 vergleichen')
      await check('Stichtagsvergleich')
      await group('UI1');await check('Erforderlicher ICD-Code fehlt')
      await codes('L60.0')
      await check('Sofern mehrere Zehennägel')
      assert.equal(await btn('Vorschau prüfen').count(),0)
      await set('Ausstellungsdatum','2026-12-31')
      await check('Kein freigegebener Vergleichsbestand')
    }
    await openPerson(1)
    await click('Verlauf')
    await hm.getByText('Testaufdruck auf Vordruck').first().click()
    const [overlay]=await Promise.all([p.waitForEvent('download'),click('Nur Aufdruck laden')])
    await overlay.saveAs(dir+'/aufdruck.pdf')
    await click('Bearbeiten')
    assert.equal(await modal.locator('textarea').inputValue(),'Antrag vom 1.1.2020')
    await modal.locator('textarea').fill('Neuer Vermerk')
    await click('Genehmigung speichern',modal)
    await check('Genehmigung gespeichert.')
    const after=await send('/modules/hmv/patients/'+pid+'/orders')
    assert.deepEqual(after.approvals.map(a=>a.note),['Neuer Vermerk'])
    assert.deepEqual(after.history.filter(i=>i.approval).map(i=>i.approval.note),Array(2).fill('Antrag vom 1.1.2020'))
    await hm.getByText('Altbeleg dokumentieren').click()
    await set('Datum des Altbelegs','2020-09-30')
    await set('Quelle','Archiv A')
    await set('Dokumentation des Altbelegs','Frühere Behandlung')
    await click('Als Altbeleg archivieren')
    await check('Altbeleg archiviert.')
    await click('Vorgaben')
    await choose('Hausbesuch','Ja')
    await tick('Therapiebericht anfordern')
    const original=await input('Eigener Preis in Cent').inputValue()
    await set('Eigener Preis in Cent',999)
    for(const keep of [true,false]) {
      await p.evaluate(()=>{
        const key=Object.keys(localStorage).find(k=>k.startsWith('hmv-settings-v1/'))
        localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)),tariff:'Vorquartal'}))
      })
      await p.reload()
      await btn('Module',p).waitFor()
      await openPerson(1,keep?'Eigene Preise behalten':'Mit neuen Preisen überschreiben')
      await click('Vorgaben')
      assert.equal(await input('Eigener Preis in Cent').inputValue(),keep?'999':original)
      assert.equal(await input('Hausbesuch').inputValue(),'true')
      assert.equal(await input('Therapiebericht anfordern').isChecked(),true)
    }
    await click('Verlauf')
    await hm.getByText(/· Archiv A/).click()
    await check('Frühere Behandlung')
    await click('Neue Verordnung')
    await codes('M47.93','G55.2')
    const diagnosis=input('Behandlungsrelevante Diagnosen')
    assert.match(await diagnosis.inputValue(),/; /)
    await click('Diagnose in Akte speichern')
    await check('Diagnose in der Akte dokumentiert.')
    await click('Aus Akte übernehmen')
    await click('Als Befund')
    const originalText=await diagnosis.inputValue()
    assert.equal(await input('Therapieziele, weitere Befunde und Hinweise').inputValue(),originalText)
    await diagnosis.fill('Eigener Text')
    await click('Diagnose ergänzen')
    assert.equal(await diagnosis.inputValue(),'Eigener Text; '+originalText)
    await click('Als Diagnose')
    assert.equal(await diagnosis.inputValue(),originalText)
    assert.equal(await hm.locator('iframe,object,embed,[data-ad],a[target=_blank]').count(),0)
    assert.deepEqual(errors,[])
    complete=true

  } catch(e) {
    await p.screenshot({path:dir+'/error.png',fullPage:true})
    console.log((await p.locator('body').innerText()).slice(-900),errors)
    throw e
  } finally {
    await context.close()
    if(evidence) await p.video().saveAs(dir+'/record.webm')
    const video=evidence?'record.webm':undefined
    const hashes={}
    if(complete && video) {
      for(const path of [...files.map(f=>f.file),video,'statistik.csv']) {
        hashes[path]=createHash('sha256').update(readFileSync(dir+'/'+path)).digest('hex')
      }
    }
    writeFileSync(dir+'/index.json',JSON.stringify({complete,clips,files,video,hashes,
      profile:process.env.HMV_PROFILE||'prf',testDate:'2026-12-16',browser:browser.version()},null,2))
  }
})
