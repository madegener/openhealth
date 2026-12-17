// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {inBrowser} from './exercises-browser-fixture.mjs'

test('Studio · zwei Praxisansichten, verspätete Zusage, Auswertungsplan und Prüfbindung',{timeout:60000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  await inBrowser(url,await login(),async({page,origin,button,modal,errors})=>{
    await page.goto(origin)
    await button('Module').click()
    await button('OpenHealth Studio').click()
    await button('Connect & Research',modal).click()
    const discharge=modal.getByRole('region',{name:'Entlassung',exact:true})
    for(const name of ['entlassung.html','uebersicht.html','landesmodule.html']){
      const area=name==='landesmodule.html'?modal.getByRole('region',{name:'Landesmodule',exact:true}):discharge
      const [item]=await Promise.all([page.waitForEvent('download'),area.locator('a[download="'+name+'"]').click()])
      assert.equal(item.suggestedFilename(),name)
      assert.deepEqual(await readFile(await item.path()),await readFile('dist/client/'+name))
      await item.delete()
    }
    const lab=modal.getByRole('region',{name:'Partnerprobe'})
    const connect=lab.locator('details').filter({hasText:'OpenHealth Connect'})
    const research=lab.locator('details').filter({hasText:'OpenHealth Research'})
    const click=name=>button(name,connect).click()
    const run=name=>button(name,research).click()
    const file=async(name,scope)=>{
      const event=page.waitForEvent('download')
      await button(name,scope).click()
      const item=await event
      const buffer=await readFile(await item.path())
      await item.delete()
      return {name:item.suggestedFilename(),mimeType:'application/json',buffer}
    }
    const writes=[]
    page.on('request',req=>{
      if (req.method()!=='GET' && /\/(patients|appointments|modules|imports)\b/.test(req.url()))
        writes.push(req.url())
    })
    await connect.locator('summary').click()
    await connect.getByLabel('Eigener Vorgang in Praxis A').selectOption('A-01')
    await click('Platz anfragen')
    const request=await file('Nachricht herunterladen',connect)
    assert.doesNotMatch(request.buffer.toString(),/A-01|waiting|patient|notes/)
    await click('Praxis B')
    await connect.getByLabel('Nachricht aus Datei prüfen').setInputFiles(request)
    const accept=button('Eingang übernehmen',connect)
    await accept.waitFor()
    assert.equal(await accept.isEnabled(),false)
    await connect.getByLabel('Eigener Vorgang in Praxis B').selectOption('B-02')
    await accept.click()
    await click('Nachricht von Praxis A prüfen')
    await accept.click()
    await connect.getByText(/Nachricht bereits vorhanden/).waitFor()
    await click('Freien Platz melden')
    await mkdir('output/playwright',{recursive:true})
    await page.screenshot({path:'output/playwright/studio-connect.png'})
    const reply=await file('Nachricht herunterladen',connect)
    assert.doesNotMatch(reply.buffer.toString(),/B-02|waiting|patient|notes/)
    await click('Praxis A')
    await click('Anfrage zurückziehen')
    await click('Nachricht von Praxis B prüfen')
    await accept.click()
    await connect.getByText(/Verspätete Nachricht ignoriert/).waitFor()
    assert.equal(await connect.locator('li').count(),2)
    await page.setViewportSize({width:360,height:800})
    assert.ok(await lab.evaluate(node=>node.scrollWidth<=node.clientWidth+1))
    await research.locator('summary').first().click()
    await run('Lokal auswerten')
    await research.getByText('2 sicher neu besetzt · höchstens 4').waitFor()
    const report=button('Ergebnis herunterladen',research)
    assert.equal(await report.isEnabled(),false)
    await research.getByRole('checkbox').check()
    const first=await file('Ergebnis herunterladen',research)
    assert.doesNotMatch(first.buffer.toString(),/examples|minutesBefore|seat/)
    const plan=await file('Plan mit Testfällen herunterladen',research)
    await research.getByLabel('Absagen bis einschließlich').selectOption('12')
    assert.equal(await report.count(),0)
    await run('Praxis B')
    await research.getByLabel('Auswertungsplan aus Datei prüfen').setInputFiles(plan)
    await run('Plan übernehmen')
    await run('Lokal auswerten')
    assert.equal(await report.isEnabled(),false)
    await research.getByRole('checkbox').check()
    const second=await file('Ergebnis herunterladen',research)
    assert.deepEqual(first.buffer,second.buffer)
    await research.getByText('6 Testfälle prüfen und ändern').click()
    await research.getByLabel('Minuten vor Beginn').first().fill('31')
    assert.equal(await report.count(),0)
    assert.ok(await lab.evaluate(node=>node.scrollWidth<=node.clientWidth+1))
    await button('Beide Übungen zurücksetzen',lab).click()
    assert.equal(await connect.locator('li').count(),0)
    assert.deepEqual(writes,[])
    assert.deepEqual(errors,[])
  })
})
