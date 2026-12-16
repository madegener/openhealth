// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {mkdtemp,readFile,rm,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {verifyCopy} from '../shared/portfolio.ts'
import {exerciseFixture} from '../server/exercises-fixture.ts'
import {inBrowser} from './exercises-browser-fixture.mjs'

test('Unterlagenmappe · Plan in der Akte prüfen, signieren und Ausgabe nach Rücknahme stoppen',{timeout:60000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'oh-issuer-browser-'))
  const setting='OPENHEALTH_PORTFOLIO_SIGNING_KEY_FILE'
  const previous=process.env[setting]
  t.after(async()=>{
    if(previous===undefined) delete process.env[setting]
    else process.env[setting]=previous
    await rm(dir,{recursive:true,force:true})
  })
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:3072})
  process.env[setting]=join(dir,'private.pem')
  await writeFile(process.env[setting],privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600})
  const {url,owner,call,patient,exercises,release,a}=await exerciseFixture(t)
  const {id}=await call(exercises,release(a.id))
  const {fingerprint}=await call(patient+'/portfolio')
  await inBrowser(url,owner,async({page,origin,button,modal,errors})=>{
    await page.goto(origin)
    await page.getByRole('main',{name:'Startseite',exact:true}).waitFor()
    await page.keyboard.press('Control+k')
    await modal.locator('input').fill('Testfall')
    await modal.getByRole('option').filter({hasText:'05.06.1996'}).click()
    await button('Unterlagenmappe').click()
    const panel=page.locator('.issuer')
    await panel.getByText(fingerprint).waitFor()
    await mkdir('output/playwright',{recursive:true})
    const row=panel.getByRole('listitem').filter({hasText:'Übungsplan'})
    async function openReview() {
      await button('Kopie prüfen',row).click()
      await modal.getByText(/Plan A · Testkarte/).waitFor()
      assert.doesNotMatch(await modal.innerText(),/Interne Notiz|Private Frage/)
      assert.equal(await modal.getByRole('checkbox').count(),3)
      await button('Signieren und laden',modal).click()
      assert.equal(await modal.locator('input:invalid').count(),3)
      for(const check of await modal.getByRole('checkbox').all()) await check.check()
    }
    await openReview()
    await page.screenshot({path:'output/playwright/portfolio-ausgabe.png'})
    const file=page.waitForEvent('download')
    await button('Signieren und laden',modal).click()
    const download=await file
    assert.equal(download.suggestedFilename(),'OpenHealth-Kopie.json')
    const result=await verifyCopy(JSON.parse(await readFile(await download.path(),'utf8')))
    assert.equal(result.fingerprint,fingerprint)
    assert.equal(result.item.kind,'plan')
    assert.match(result.item.body,/Plan A · Testkarte/)
    assert.equal(result.item.subject.birthDate,'1996-06-05')
    await panel.getByText(/Download gestartet/).waitFor()
    await page.setViewportSize({width:768,height:900})
    await openReview()
    assert.equal(await modal.evaluate(e=>e.scrollWidth<=e.clientWidth),true)
    await call(exercises,{action:'withdraw',releaseId:id,confirmed:true})
    await button('Signieren und laden',modal).click()
    await modal.getByText(/Bitte neu prüfen/).waitFor()
    await button('Abbrechen',modal).click()
    await button('Aktualisieren',panel).click()
    await row.waitFor({state:'detached'})
    assert.deepEqual(errors,[])
  })
})
