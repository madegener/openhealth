// SPDX-License-Identifier: AGPL-3.0-only
// Real application routes, isolated disposable databases and synthetic records.
// No external mail, conference server, model or recording is used.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {inBrowser} from './exercises-browser-fixture.mjs'

process.env.SEED_DEMO='true'
delete process.env.OPENHEALTH_KIM_LAB_MAILBOX
delete process.env.OPENHEALTH_KIM_LAB_KEY

async function fixture(t) {
  const {url,login,pool}=await testServer(t,false,testProvider,true)
  const session=await login()
  async function send(path,body) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...session,'Content-Type':'application/json'},
      body:JSON.stringify(body)})
    if(!response.ok) assert.fail(path+' · '+await response.text())
    return response.json()
  }
  const patient=await send('/patients',{firstName:'Eva',lastName:'Praxisprobe',birthDate:'1996-04-04'})
  const path='/patients/'+patient.id
  await send(path+'/entries',{title:'Interne Notiz',content:'Privater Testvermerk.'})
  await mkdir('output/playwright',{recursive:true})
  return {url,pool,session,send,path,patient}
}

test('13.0 · Freigabe zurücksetzen, Testbrief zustellen, zuordnen und beantworten',{timeout:60000},async t=>{
  const {url,session,send,path}=await fixture(t)
  await inBrowser(url,session,async({page,origin,button,errors})=>{
    await page.goto(origin)
    await button('KIM-Postfach').click()
    await button('Neuer eArztbrief').click()
    await page.getByLabel('Testakte').selectOption({index:1})
    await button('Vorschau prüfen').click()
    await page.getByLabel(/Testperson, Empfänger/).check()
    await page.getByRole('combobox',{name:/^Anlage/}).selectOption('sample-sheet')
    assert.equal(await button('Brief freigeben').count(),0)
    async function deliver(){
      await button('Vorschau prüfen').click()
      await page.getByLabel(/Testperson, Empfänger/).check()
      await button('Brief freigeben').click()
      await button('Im Labor zustellen').click()
      await button('Quittung abgleichen').click()
      await page.getByText('Technische Quittung eingegangen.',{exact:true}).waitFor()
    }
    await deliver()
    const mailbox=page.getByRole('combobox',{name:/^Postfach/})
    await mailbox.selectOption('sued')
    await button('In Akte übernehmen').waitFor()
    assert.ok(!(await page.locator('main').innerText()).includes('Privater Testvermerk.'))
    await page.screenshot({path:'output/playwright/kim-eingang.png'})
    await page.getByLabel(/Identität, Herkunft/).check()
    await button('In Akte übernehmen').click()
    await button('Antworten').click()
    await page.getByLabel('Antworttext').fill('Antwort für die Testpraxis.')
    await deliver()
    await mailbox.selectOption('nord')
    await page.getByLabel(/Identität, Herkunft/).check()
    await button('In Akte übernehmen').click()
    await page.getByText('In der Akte abgelegt').waitFor()
    await button('Akte öffnen').click()
    await button('Neuer Eintrag').waitFor()
    const entries=await send(path+'/entries')
    assert.equal(entries.length,3)
    // The shared history has a reference only. Read the actual letter through
    // the separately authorized correspondence view for this patient.
    assert.equal(entries.filter(e=>e.content.includes('Antwort auf ')).length,1)
    assert.ok(!JSON.stringify(entries).includes('Antwort für die Testpraxis.'))
    await button('Briefe aus dem KIM-Postfach').click()
    const letters=page.getByRole('dialog')
    await letters.getByText('Antwort für die Testpraxis.',{exact:true}).waitFor()
    assert.ok(!(await letters.innerText()).includes('Privater Testvermerk.'))
    assert.deepEqual(errors,[])
  })
})

test('15.0 · Quellenwahl, Einzelübernahme und manueller Entwurf nach Modellfehler',{timeout:60000},async t=>{
  const requests=[]
  let failed=false
  const local=createServer(async(req,res)=>{
    let input=''
    for await(const chunk of req) input+=chunk
    requests.push(JSON.parse(input).prompt)
    res.writeHead(failed?503:200,{'content-type':'application/json'})
    res.end(JSON.stringify({response:JSON.stringify({ziel:[1],verlauf:[2],vereinbarung:[3]})}))
  }).listen(0,'127.0.0.1')
  await once(local,'listening')
  t.after(()=>{local.closeAllConnections();local.close()})
  process.env.OLLAMA_URL='http://127.0.0.1:'+local.address().port
  process.env.OLLAMA_MODEL='test-only'
  const {url,session,send,path}=await fixture(t)
  await inBrowser(url,session,async({page,origin,button,modal,errors})=>{
    await page.goto(origin)
    await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
    await page.keyboard.press('Control+k')
    await modal.locator('input').fill('Praxisprobe')
    await modal.locator('button.chosen').filter({hasText:'Praxisprobe'}).waitFor()
    await page.keyboard.press('Enter')
    await button('Neuer Eintrag').click()
    const editor=modal.getByRole('textbox',{name:'Dokumentation',exact:true})
    await editor.fill('Handfassung')
    await button('Sitzungsprotokoll').click()
    const panel=modal.getByRole('region',{name:'Sitzungsprotokoll'})
    await panel.getByLabel('Eigene Sitzungsnotiz').fill('Termin klären.\nKeine Absage.\nUhrzeit offen.')
    const generate=button('Protokoll entwerfen',panel)
    assert.ok(await generate.isDisabled())
    await panel.getByLabel(/Quellen einzeln lokal/).check()
    await generate.click()
    const section=panel.locator('article').filter({has:page.locator('mark',{hasText:'Keine Absage.'})})
    const accept=button('In Entwurf übernehmen',section)
    await accept.waitFor()
    assert.deepEqual(requests,['1. Termin klären.\n2. Keine Absage.\n3. Uhrzeit offen.'])
    assert.equal(await editor.inputValue(),'Handfassung')
    assert.ok(await accept.isDisabled())
    await section.getByLabel('Am Original geprüft').check()
    await section.getByRole('textbox').fill('Keine Absage. Geprüft.')
    assert.ok(await accept.isDisabled())
    await section.getByLabel(/Am Original geprüft/).check()
    await section.scrollIntoViewIfNeeded()
    await page.screenshot({path:'output/playwright/sitzungsprotokoll.png'})
    await accept.click()
    await panel.getByText(/Im persönlichen Entwurf gesichert/).waitFor()
    assert.equal(await editor.inputValue(),'Handfassung\n\nSitzungsverlauf\nKeine Absage. Geprüft.')
    assert.ok(await button('Eintrag freigeben').isDisabled())
    await button('Quellen neu wählen').click()
    failed=true
    await panel.getByLabel(/Quellen einzeln lokal/).check()
    await generate.click()
    await panel.getByText(/manuellen Vorlage weiterarbeiten/).waitFor()
    await button('Manuelle Vorlage einfügen').click()
    await button('Protokoll schließen').click()
    await button('Schließen',modal.locator('footer')).click()
    await modal.waitFor({state:'hidden'})
    const draft=await send(path+'/draft')
    assert.match(draft.content,/Keine Absage. Geprüft./)
    assert.match(draft.content,/Vereinbarung und offene Fragen/)
    assert.doesNotMatch(draft.content,/Termin klären|Uhrzeit offen|Privater Testvermerk/)
    assert.equal((await send(path+'/entries')).length,1)
    assert.deepEqual(errors,[])
  })
})
