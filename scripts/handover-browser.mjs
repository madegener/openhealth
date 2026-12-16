import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {open} from '../server/data-protection.ts'
import {exerciseFixture} from '../server/exercises-fixture.ts'
import {inBrowser} from './exercises-browser-fixture.mjs'

test('Berichtsübergabe · Sechs Einheiten, kontrollierte Vorschau, separate Datei und Code', {timeout:60000},async t=>{
  const {url,owner,call,person,patient,path,a,control}=await exerciseFixture(t)
  const {user}=await call('/me')
  const {date,series}=a.values
  const add=(formId,values)=>call(path+'/entries',{formId,values:{series,...values}},201)
  for (let hour=11;hour<=15;hour++) {
    const slot=await call('/appointments',{date,type:'Behandlung',start:hour+':00',end:hour+':30',room:'West',
      patientId:person.id,userId:user.id,seriesId:series},201)
    await add('session',{date,notes:'Interne Notiz',appointment:slot.id,appointmentRevision:slot.revision,evidence:'Bestätigt'})
  }
  const text='Sechs bestätigte Termine im Testfall.'
  const report=await add('report',{date,notes:text})
  await add('close',{kind:'Abgeschlossen',checked:6,report:report.id})
  await add('report',{date,notes:'Fremder Bericht aus offener Verordnung',series:control.id})
  const recipient='Gegenpraxis Süd'
  const purpose='Abschluss der Testserie'
  const history=()=>call(patient+'/handover')
  let delivery
  await inBrowser(url,owner,async({page,origin,button,modal,errors})=>{
    await page.goto(origin)
    await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
    await page.keyboard.press('Control+k')
    await modal.locator('input').fill('Testfall')
    await modal.getByRole('option').filter({hasText:'05.06.1996'}).click()
    await button('Berichtsübergabe').click()
    const panel=page.locator('.transfer')
    const select=panel.getByLabel('Abschlussbericht')
    await select.selectOption(report.id)
    assert.equal(await select.locator('option').count(),1)
    await panel.getByLabel('Empfängerpraxis').fill(recipient)
    await panel.getByLabel('Anlass').fill(purpose)
    await button('Bericht prüfen',panel).click()
    const preview=await modal.innerText()
    for (const part of [recipient,purpose,text,'Maja Testfall','05.06.1996']) assert.ok(preview.includes(part))
    assert.doesNotMatch(preview,/Interne Notiz|Fremder Bericht|Testkarte/)
    await button('Datei erstellen',modal).click()
    assert.equal((await history()).items.length,0)
    await modal.getByRole('checkbox').check()
    await button('Datei erstellen',modal).click()
    const code=await modal.getByLabel('Übergabecode').inputValue()
    assert.ok(/^[0-9a-f]{64}$/.test(code))
    const downloading=page.waitForEvent('download')
    await button('Datei herunterladen',modal).click()
    const link=await downloading
    const raw=await readFile(await link.path(),'utf8')
    await link.delete()
    assert.doesNotMatch(raw,/Maja Testfall|Verordnung Nord|Interne Notiz|Plan A · Testkarte/)
    assert.equal(raw.includes(code),false)
    const file=JSON.parse(raw)
    assert.equal(file.format,'openhealth-transfer-v1')
    delivery={code,buffer:Buffer.from(raw)}
    const packet=JSON.parse(open(file.format,Buffer.from(file.payload,'base64url'),Buffer.from(code,'hex')).toString())
    assert.equal(packet.recipient,recipient)
    assert.equal(packet.text,text)
    assert.equal(packet.purpose,purpose)
    assert.equal(link.suggestedFilename(),'uebergabe-'+packet.id+'.json')
    assert.doesNotMatch(JSON.stringify(packet),/Interne Notiz|Fremder Bericht|Testkarte|patientId|reportId|seriesId/)
    await button('Schließen',modal).click()
    await panel.locator('summary').filter({hasText:recipient}).click()
    await button('Datei erneut erstellen',panel).click()
    await modal.getByText(/bereits erfasst/).waitFor()
    await modal.getByRole('checkbox').check()
    await button('Datei erstellen',modal).click()
    const second=await modal.getByLabel('Übergabecode').inputValue()
    assert.ok(second!==code)
    assert.equal((await history()).items.length,1)
    assert.deepEqual(errors,[])
  })

  // The receiving practice does not get the sender's login or patient ID.
  const partner=await exerciseFixture(t)
  const settings=await partner.call('/practice')
  await partner.call('/practice',{...settings,name:recipient},200,'PUT')
  await inBrowser(partner.url,partner.owner,async({page,origin,button,modal,errors})=>{
    await page.setViewportSize({width:820,height:1060})
    await page.goto(origin)
    await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
    await page.keyboard.press('Control+k')
    await modal.locator('input').fill('Testfall')
    await modal.getByRole('option').filter({hasText:'05.06.1996'}).click()
    await button('Berichtsübergabe').click()
    const panel=page.locator('.transfer')
    for(const duplicate of [false,true]) {
      await panel.getByLabel('Übergabedatei').setInputFiles({name:'uebergabe.json',mimeType:'application/json',buffer:delivery.buffer})
      await panel.getByLabel('Übergabecode').fill(delivery.code)
      await button('Eingang prüfen',panel).click()
      await modal.getByText(text,{exact:true}).waitFor()
      if(duplicate) await modal.getByText(/bereits erfasst/).waitFor()
      await modal.getByRole('checkbox').check()
      await button('Eingang übernehmen',modal).click()
      await modal.getByRole('heading',{name:duplicate?'Bereits eingegangen':'Eingang übernommen'}).waitFor()
      await button('Schließen',modal).click()
      assert.equal(await panel.locator('summary').count(),1)
    }
    await panel.locator('summary').click()
    await panel.getByLabel('Rückfrage').fill('Rückfrage zu Fassung 1')
    await button('Rückfrage prüfen',panel).click()
    await modal.getByText('Rückfrage zu Fassung 1',{exact:true}).waitFor()
    await modal.getByRole('checkbox').check()
    await button('Datei erstellen',modal).click()
    await modal.getByLabel('Übergabecode').waitFor()
    const received=await partner.call(partner.patient+'/handover')
    assert.equal(received.items.length,2)
    assert.equal(received.items[0].packet.previous,received.items[1].packet.id)
    assert.equal(received.items[0].packet.kind,'question')
    assert.deepEqual(errors,[])
  })
})
