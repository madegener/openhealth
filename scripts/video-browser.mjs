// SPDX-License-Identifier: AGPL-3.0-only
// Test-only participants. Chromium supplies synthetic camera and microphone tracks.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {calendarDate} from '../shared/dates.ts'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'

test('Video · Kalender, mobile Einladung, getrennter Wartebereich und erneuter Verbindungsaufbau', {timeout:90000}, async t=>{
  const previous=process.env.SEED_DEMO
  process.env.SEED_DEMO='true'
  t.after(()=>{if(previous===undefined) delete process.env.SEED_DEMO; else process.env.SEED_DEMO=previous})
  const {url,login,pool}=await testServer(t,false,testProvider,true)
  const owner=await login()
  async function create(path,body) {
    const response=await fetch(url+path,{method:'POST',headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(response.status,201)
    return response.json()
  }
  const {rows:[account]}=await pool.query('SELECT user_id FROM sessions WHERE session_id=$1',[owner['X-OpenHealth-Session']])
  const person=await create('/patients',{firstName:'Nora',lastName:'Videoprobe',birthDate:'1999-01-02'})
  const slot=await create('/appointments',{date:calendarDate(),start:'10:30',end:'11:15',type:'Sprechstunde',
    userId:account.user_id,patientId:person.id,notes:'Private Termininformation'})
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true,
    args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
  t.after(()=>browser.close())
  const host=await browser.newPage({locale:'de-DE',viewport:{width:1360,height:910}})
  const guest=await browser.newPage({locale:'de-DE',viewport:{width:375,height:812}})
  const [name,value]=owner.cookie.split('=')
  await host.context().addCookies([{name,value,url:url+'/',httpOnly:true,sameSite:'Strict'}])
  const errors=[]
  for(const page of [host,guest]) {
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
  }
  mkdirSync('output/playwright',{recursive:true})
  const snap=(page,id)=>page.screenshot({path:'output/playwright/video-'+id+'.png'})
  const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  const modal=host.getByRole('dialog')
  const preview=async page=>{
    await click(page,'Bild und Ton prüfen')
    await page.waitForFunction(()=>document.querySelector('video[aria-label="Eigene Vorschau"]')?.videoWidth>0)
  }
  async function join() {
    await Promise.all([preview(host),preview(guest)])
    await click(guest,'Im Wartezimmer anmelden')
    const code=await guest.locator('output').innerText()
    assert.match(code,/^[a-f0-9]{6}$/)
    assert.equal(await guest.locator('video').count(),1)
    assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.doesNotMatch(await guest.locator('body').innerText(),/Nora|Videoprobe|Private Termininformation/)
    await snap(guest,'wartezimmer')
    await modal.getByLabel('Prüfcode des Gasts').fill(code)
    await modal.getByLabel('Identität und Termin geprüft').check()
    await click(host,'Gast einlassen')
    for(const page of [host,guest]) {
      await page.getByText('Verbunden',{exact:true}).waitFor()
      await page.waitForFunction(()=>{
        const peer=document.querySelector('video[aria-label="Gegenüber"]')
        return peer?.videoWidth>0 && peer.srcObject.getAudioTracks().some(track=>track.readyState==='live')
      })
    }
  }
  try {
    await host.goto(new URL(url).origin)
    await click(host.getByRole('navigation',{name:'Hauptnavigation'}),'Kalender')
    await click(host,'Videosprechstunde')
    await click(host,'Testdienst aktivieren')
    await modal.getByLabel('Eigener Termin').selectOption(slot.id)
    await click(host,'Einladung erstellen')
    const invitation=await modal.getByLabel('Einladungslink').inputValue()
    assert.ok(invitation.startsWith(new URL(url).origin+'/#video='))
    await guest.goto(invitation)
    await join()
    await snap(host,'verbindung')
    await click(host,'Verbindung unterbrechen')
    await guest.getByText('Unterbrochen',{exact:true}).waitFor()
    assert.equal(await guest.locator('video').count(),0)
    await join()
    await modal.getByLabel('Tatsächliche Dauer in Minuten').fill('40')
    await modal.getByLabel('Verlauf').fill('Erfundener Beispielfall. Verbindung nach kurzer Pause fortgesetzt.')
    await modal.getByLabel('Videosprechstunde und Dauer bestätigt').check()
    await snap(host,'protokoll')
    await click(host,'Protokoll bestätigen')
    await modal.getByText(/Protokoll in der Akte gespeichert/).waitFor()
    await guest.locator('video').first().waitFor({state:'detached'})
    await guest.getByText('Sitzung beendet oder Einladung nicht mehr gültig.').waitFor()
    const {rows}=await pool.query('SELECT id FROM chart_entries WHERE patient_id=$1',[person.id])
    assert.equal(rows.length,1)
    assert.deepEqual(errors,[])
  } catch(error) {
    await Promise.all([snap(host,'fehler-praxis'),snap(guest,'fehler-gast')])
    throw error
  }
})
