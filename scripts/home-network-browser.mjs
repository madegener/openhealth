// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {answer,networkPractice,note,question} from '../server/home-network-fixture.ts'
import {readJson} from '../server/data-protection.ts'
import {readAnswer,readLetter,sealLetter,networkRoute} from '../shared/home-network.ts'
import {inBrowser} from './exercises-browser-fixture.mjs'

const upload=(label,data,scope)=>scope.getByLabel(label).setInputFiles({
  name:'Probe.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
})
async function download(page,trigger,name) {
  const request=page.waitForEvent('download')
  await trigger.click()
  const file=await request
  assert.equal(file.suggestedFilename(),name+'.json')
  return JSON.parse(await readFile(await file.path(),'utf8'))
}

test('OpenHealth Network · von der privaten Woche über die Patienten-App zur neuen Praxis und zurück',
  {timeout:100000},async t=>{
  const [old,p]=await Promise.all([networkPractice(t,'Physio Alt'),networkPractice(t,'Physio Neu')])
  const first=await old.invite()
  await inBrowser(p.url,p.owner,async({page,tab,origin,errors,button,modal})=>{
    const cabinet=page.locator('.network')
    const here=name=>button(name,cabinet)
    const check=()=>modal.getByRole('checkbox').check()
    await page.goto(origin)
    await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
    await page.keyboard.press('Control+k')
    await modal.locator('input').fill('Testfall')
    await modal.getByRole('option').filter({hasText:'05.06.1996'}).click()
    await button('Terminfragen').click()
    async function invite(){
      await here('Einladung ausstellen').click()
      await modal.getByLabel('Offener Termin').selectOption({index:1})
      await check()
      await button('Einladung erstellen',modal).click()
      const code=await modal.getByLabel('Einmal angezeigter Termincode').inputValue()
      const ticket=await download(page,button('Einladung laden',modal),'Einladung')
      assert.equal(ticket.practice,'Physio Neu')
      assert.ok(!JSON.stringify(ticket).includes(code))
      await button('Code ausblenden',modal).click()
      assert.ok(!(await page.locator('body').innerText()).includes(code))
      return {code,ticket}
    }
    const {ticket,code}=await invite()
    const home=await tab(1080,920)
    const local=name=>button(name,home)
    home.on('request',req=>{if(!req.url().startsWith('file:'))errors.push('Unerwarteter Netzabruf aus Home')})
    await home.context().setOffline(true)
    await home.goto(pathToFileURL(resolve('dist/client/unterlagen.html')).href)
    await local('Neue Mappe').click()
    for(const field of await home.locator('input[type=password]').all())await field.fill('Lokale Testmappe für eine erfundene Woche')
    await local('Verschlüsselung einrichten').click()
    await home.getByRole('checkbox').check()
    await local('Zur Mappe').click()
    for(const day of ['Montag','Dienstag','Mittwoch','Donnerstag','Samstag']) {
      const row=home.getByRole('button',{name:new RegExp('^'+day+',')})
      await row.click()
      const mark=day==='Mittwoch'?'Pause':'Geübt'
      await local(mark).click()
      await home.getByLabel('Persönliche Notiz').fill('Privater Tagebuchsatz am '+day)
      await local('Eintrag speichern').click()
      await home.getByRole('button',{name:new RegExp('^'+day+',.*'+mark)}).waitFor()
    }
    for(const label of ['4 geübt','1 Pause','2 ohne Eintrag'])await home.getByText(label,{exact:true}).waitFor()
    await local('Messwerte verwalten').click()
    await home.getByLabel('Messwert',{exact:true}).fill('73')
    await local('Messwert speichern').click()
    await home.getByText(/Messwert eingetragen/).waitFor()
    await local('Gespräch').click()
    for(const text of [question,'Private Frage A','Private Frage B']) {
      await home.getByLabel('Neue Frage').fill(text)
      await local('Frage hinzufügen').click()
      await home.getByRole('checkbox',{name:text}).waitFor()
    }
    async function target(invite){
      await upload('Einladung der Praxis',invite.ticket,home)
      await home.getByLabel('Termincode').fill(invite.code)
      await local('Einladung prüfen').click()
      await local('Zielpraxis wechseln').waitFor()
    }
    const selected=home.getByRole('checkbox',{name:question})
    await target(first)
    await selected.check()
    await local('Zielpraxis wechseln').click()
    assert.equal(await selected.isChecked(),false)
    await target({ticket,code})
    assert.equal(await local('Terminfrage prüfen').isDisabled(),true)
    await selected.check()
    await local('Terminfrage prüfen').click()
    const preview=await home.getByRole('article',{name:'Inhalt der Ausgabe'}).innerText()
    assert.ok(preview.includes(question) && preview.includes('Physio Neu') && preview.includes('Ohne Anlage'))
    assert.doesNotMatch(preview,/Physio Alt|Private Frage|Tagebuchsatz/)
    await home.getByRole('checkbox',{name:/Praxis und Termin stimmen/}).check()
    const file=await download(home,local('Terminfrage verschlüsselt speichern'),'Terminfrage')
    const letter=await readLetter(ticket,code,file)
    assert.deepEqual(letter,{id:letter.id,question})
    const portal=await tab(375,780)
    const requests=[]
    portal.on('request',req=>{
      if(req.method()==='POST')requests.push([req.url(),req.postDataJSON()])
    })
    await portal.goto(origin+'/patienten-app/')
    await portal.getByRole('button',{name:/Terminfrage übermitteln/}).click()
    const transmit=button('Frage übermitteln',portal)
    const present=async()=>{
      await upload('Verschlüsselte Terminfrage',file,portal)
      await portal.getByRole('checkbox',{name:/Physio Neu/}).check()
    }
    // The server commits before the browser loses the HTTP response.
    let dropped
    await portal.route(origin+networkRoute,async route=>{
      dropped=await (await route.fetch()).json()
      await route.abort('connectionclosed')
    },{times:1})
    await present()
    await transmit.click()
    await portal.getByText(/Eingang unklar/).waitFor()
    const receipt=await download(portal,transmit,'Beleg')
    assert.deepEqual(dropped,{file:receipt})
    await upload('Verschlüsselter Beleg',receipt,home)
    await home.getByText('Antwort steht noch aus.').waitFor()
    await here('Aktualisieren').click()
    await cabinet.getByText(question,{exact:true}).waitFor()
    assert.equal(await cabinet.locator('article').count(),1)
    assert.equal(await here('Gespräch dokumentieren').count(),0)
    assert.equal((await old.list()).threads[0].incoming,undefined)
    assert.deepEqual((await p.list()).threads[0].incoming,{question,recorded:false,via:'portal',
      receivedAt:(await readAnswer(ticket,code,receipt)).receivedAt})
    assert.deepEqual(await download(page,here('Eingangsbeleg laden'),'Beleg'),receipt)
    await here('Antwort verfassen').click()
    await modal.getByLabel('Antwort der Praxis').fill(answer.text)
    await modal.getByLabel('Vereinbarter nächster Schritt').fill(answer.nextStep)
    await check()
    await button('Antwort freigeben',modal).click()
    await cabinet.getByText(answer.text,{exact:true}).waitFor()
    assert.deepEqual(await p.call(p.patient+'/entries'),[])
    await present()
    const reply=await download(portal,transmit,'Beleg')
    assert.deepEqual(requests,Array(3).fill([origin+networkRoute,{file}]))
    assert.deepEqual(await download(page,here('Antwort laden'),'Beleg'),reply)
    await upload('Verschlüsselter Beleg',reply,home)
    await home.getByText(answer.text,{exact:true}).waitFor()
    await home.getByLabel('Mein privater Merksatz').fill('Privater Merksatz')
    await home.getByLabel('Gemeinsam vereinbarter nächster Schritt').fill('Persönlicher Schritt')
    await home.getByLabel('Als besprochen markieren').check()
    await local('Privat speichern').click()
    await home.getByText(/Gespräch privat gespeichert/).waitFor()
    await local('Fragen vorbereiten').click()
    await home.getByText('2 offen').waitFor()
    await page.setViewportSize({width:768,height:960})
    await here('Gespräch dokumentieren').click()
    const text=modal.getByLabel('Eigene Gesprächsnotiz')
    assert.equal(await text.inputValue(),'')
    await text.fill(note)
    await button('Notiz in der Akte speichern',modal).click()
    assert.equal(await modal.locator('input:invalid').count(),1)
    assert.equal(await modal.evaluate(e=>e.scrollWidth<=e.clientWidth),true)
    await check()
    await button('Notiz in der Akte speichern',modal).click()
    await cabinet.getByText('Eigene Gesprächsnotiz in der Akte gespeichert').waitFor()
    assert.equal(await cabinet.evaluate(e=>e.scrollWidth<=e.clientWidth),true)
    const record=readJson('extension/'+ticket.id,(await p.pool.query('SELECT encrypted FROM extension_records WHERE id=$1',[ticket.id])).rows[0].encrypted)
    assert.deepEqual(record.incoming.letter,letter)
    assert.doesNotMatch(JSON.stringify(record),/Privater Merksatz|Persönlicher Schritt|Privater Tagebuchsatz|Private Frage/)
    await mkdir('output/playwright',{recursive:true})
    await cabinet.screenshot({path:'output/playwright/terminfrage-praxis.png'})
    await button('Patientenakte').click()
    await page.getByText(note,{exact:true}).waitFor()
    assert.equal((await p.call(p.patient+'/entries')).length,1)
    await button('Terminfragen').click()
    await here('Einladung widerrufen').click()
    await check()
    await button('Zugang widerrufen',modal).click()
    await cabinet.getByText(/Widerrufen/).waitFor()
    await p.send({file},410)
    // Second invitation exercises the manual route without the portal.
    const manual=await invite()
    const next=await sealLetter(manual.ticket,manual.code,{id:crypto.randomUUID(),question:'Datei persönlich übergeben?'})
    await here('Frage aus Datei').click()
    await upload('Verschlüsselte Terminfrage',next,modal)
    await check()
    await button('Frage einlesen',modal).click()
    await cabinet.getByText('Datei persönlich übergeben?').waitFor()
    assert.equal((await p.call(p.patient+'/entries')).length,1)
    // A name change in another session must never put correspondence
    // underneath an outdated patient heading.
    await p.call(p.patient,{revision:p.person.revision,lastName:'Testfall-Neu'},200,'PATCH')
    await here('Aktualisieren').click()
    await page.getByText('Stammdaten geändert. Bitte die Akte neu öffnen.').waitFor()
    assert.equal(await cabinet.count(),0)
    await p.send({file:next},410)
    assert.deepEqual(errors,[])
  })
})
