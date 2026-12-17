// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {emptyFolder} from '../shared/portfolio.ts'
import {createLock,seal} from '../shared/portfolio-lock.ts'
import {fixture,contact} from '../server/portal-fixture.ts'
import {appointmentFileSchema,wishFileSchema} from '../shared/household-office.ts'
import {inBrowser} from './exercises-browser-fixture.mjs'

test('Terminabgleich · Wunsch, Empfang, gesonderte Zustimmung, Umbuchung und Absage im getrennten Browser',
  {timeout:90000},async t=>{
  const {url,desk,open,slot,person,reception}=await fixture(t,true)
  const {date}=slot
  const initial=await open({start:'10:30',end:'11:00'})
  const later=await open({start:'11:30',end:'12:00'})
  const calendar=()=>desk('/appointments?from='+date+'&to='+date)
  await inBrowser(url,reception,async({page:staff,origin,tab,button,modal,errors})=>{
    const web=await tab(360,780)
    // Independent, offline copy of the Home reader. No public receipt or
    // workstation session is carried across to the personal map.
    const home=await tab(1100,850)
    home.on('request',req=>{if(!req.url().startsWith('file:'))errors.push('Netzversuch aus Home')})
    await home.context().setOffline(true)
    await home.goto(pathToFileURL(resolve('dist/client/unterlagen.html')).href)
    const password='Mappe-Probe-Termin'
    const raw=await seal(emptyFolder(),(await createLock(password)).lock)
    await home.getByLabel('Verschlüsselte Mappe').setInputFiles({
      name:'Probe.ohmappe',mimeType:'application/octet-stream',buffer:Buffer.from(raw),
    })
    await home.getByLabel('Kennwort',{exact:true}).fill(password)
    await button('Mappe öffnen',home).click()
    await button('Haushalt',home).click()
    const posts=[]
    web.on('request',req=>{
      const target=new URL(req.url())
      if(target.origin!==origin||target.search||target.hash)errors.push('Unerwartetes Ziel')
      if(req.method()==='POST')posts.push({path:target.pathname,body:req.postDataJSON()})
    })
    async function layout(){
      assert.ok(await web.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    }
    const click=name=>button(name,web).click()
    const heading=name=>web.getByRole('heading',{name,exact:true}).waitFor()
    const upload=value=>web.getByLabel('Wunschdatei').setInputFiles({
      name:'Wunsch.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value)),
    })
    async function save(duplicate=false){
      const [download]=await Promise.all([web.waitForEvent('download'),click('Termin für Home speichern')])
      assert.equal(download.suggestedFilename(),'Termin.json')
      const buffer=await readFile(await download.path())
      const data=appointmentFileSchema.parse(JSON.parse(buffer.toString('utf8')))
      await download.delete()
      const reference='Stand '+data.revision+' · '+data.id
      await web.getByText(reference,{exact:true}).waitFor()
      await home.getByLabel('Termindatei').setInputFiles({name:'Termin.json',mimeType:'application/json',buffer})
      if(duplicate){
        await home.getByText(/neuere Fassung liegt bereits vor/).waitFor()
      }else{
        await home.getByText(reference,{exact:true}).waitFor()
        await home.getByRole('checkbox',{name:/Quelle, Kennung/}).check()
        await button('Termin übernehmen',home).click()
        await home.getByText('Praxisdatei · Stand '+data.revision,{exact:true}).waitFor()
      }
      const sheet=home.locator('.trip-sheet')
      assert.equal(await sheet.count(),1)
      assert.deepEqual(await sheet.locator('.trip-times strong').allTextContents(),[data.time==='10:30'?'10:00':'11:00',data.time])
      if(data.status==='proposed')await sheet.getByText(/Vorschlag · .*11:30/).waitFor()
      if(data.status==='cancelled')await sheet.getByText('Entfallene Abfahrt').waitFor()
      assert.ok(!(await home.locator('body').innerText()).includes(code))
      return data
    }
    await web.goto(origin+'/patienten-app/')
    const readers=web.getByRole('region',{name:'Persönliche Unterlagenmappe'})
    await readers.getByText('Abholung und Testgeräte').click()
    for(const file of ['unterlagen.html','begleitung.html','anzeige.html']){
      const [copy]=await Promise.all([web.waitForEvent('download'),readers.locator('a[download="'+file+'"]').click()])
      assert.deepEqual(await readFile(await copy.path()),await readFile(resolve('dist/client',file)))
      await copy.delete()
    }
    await web.getByRole('button',{name:/Meine Termine/}).click()
    await web.getByRole('button',{name:/11:30/}).waitFor()
    await web.getByText('Terminwunsch aus Home',{exact:true}).click()
    const wish=wishFileSchema.parse({format:'openhealth-wish-v1',day:date,start:'10:00',end:'11:00',synthetic:true})
    await upload({...wish,companion:'Privat'})
    await web.getByText(/kein gültiger Terminwunsch/).waitFor()
    await upload(wish)
    await button('Zeitraum anfragen',web).waitFor()
    assert.equal(await web.locator('.portal-list button').count(),1)
    await web.getByRole('button',{name:/10:30/}).waitFor()
    await layout()
    await click('Zeitraum anfragen')
    for(const [key,value] of Object.entries(contact))await web.locator('[name='+key+']').fill(value)
    await click('Anfrage senden')
    assert.deepEqual(posts,[])
    await web.getByRole('checkbox').check()
    await click('Anfrage senden')
    await heading('Angefragt')
    const code=await web.getByLabel('Geheimer Abrufbeleg').inputValue()
    assert.deepEqual(posts,[{path:'/api/v1/portal/wishes',body:{contact,code,confirmed:true,wish:{date,start:wish.start,end:wish.end}}}])
    assert.equal(await button('Termin für Home speichern',web).count(),0)
    await staff.goto(origin)
    await button('Terminportal').click()
    await staff.getByText(/Wunschzeitraum/).waitFor()
    await button('Anfrage prüfen').click()
    assert.equal(await button('Verbindlich buchen',modal).count(),0)
    await modal.getByRole('combobox',{name:'Anderes Zeitfenster'}).selectOption(initial.id)
    await button('Vorschlag hinterlegen').click()
    await modal.waitFor({state:'detached'})
    await click('Stand prüfen')
    await click('Vorschlag annehmen')
    await heading('Vorschlag angenommen')
    assert.deepEqual(await calendar(),[])
    await button('Anfragen aktualisieren').click()
    await staff.getByText('Vorschlag angenommen',{exact:true}).waitFor()
    await button('Anfrage prüfen').click()
    await modal.getByRole('button',{name:/02\.02\.1999/}).click()
    await modal.getByRole('checkbox').check()
    await button('Verbindlich buchen').click()
    await modal.waitFor({state:'detached'})
    await click('Stand prüfen')
    await heading('Bestätigt')
    const first=await save()
    const [apt]=await calendar()
    assert.equal(apt.start,'10:30')
    assert.equal(apt.patientId,person.id)
    assert.deepEqual(first,{format:'openhealth-appointment-v1',synthetic:true,id:first.id,revision:4,
      status:'confirmed',day:date,time:'10:30'})
    assert.ok(![apt.id,person.id,initial.id].includes(first.id))
    await button('Buchungen').click()
    await button('Umbuchung prüfen').click()
    await modal.getByRole('combobox',{name:'Neue Zeit'}).selectOption(later.id)
    await modal.getByRole('checkbox').check()
    await button('Umbuchung vorschlagen').click()
    await modal.waitFor({state:'detached'})
    await click('Stand prüfen')
    await button('Umbuchung zustimmen',web).waitFor()
    await layout()
    assert.deepEqual(await save(),{...first,status:'proposed',revision:5,proposal:{day:date,time:'11:30'}})
    await click('Umbuchung zustimmen')
    await web.getByText(/Zustimmung eingegangen/).waitFor()
    assert.equal((await calendar())[0].start,'10:30')
    await button('Anfragen aktualisieren').click()
    await staff.getByText('Zugestimmt',{exact:true}).waitFor()
    await button('Umbuchung prüfen').click()
    await modal.getByRole('checkbox').check()
    await button('Verbindlich umbuchen').click()
    await staff.getByText('Termin verbindlich umgebucht.',{exact:true}).waitFor()
    await click('Stand prüfen')
    await web.getByRole('heading',{name:/11:30/}).waitFor()
    const changed={...first,revision:7,time:'11:30'}
    assert.deepEqual(await save(),changed)
    assert.deepEqual(await save(true),changed)
    const rows=await calendar()
    assert.equal(rows.length,1)
    assert.equal(rows[0].id,apt.id)
    assert.equal(rows[0].start,'11:30')
    await desk('/appointments/'+apt.id+'/cancel',{revision:2,reason:'Privat'})
    await click('Stand prüfen')
    await heading('Termin entfällt')
    assert.deepEqual(await save(),{...changed,revision:8,status:'cancelled'})
    await layout()
    for(const privateText of [contact.lastName,contact.phone,slot.room,'Privat',person.id,apt.id])
      assert.ok(!(await web.locator('body').innerText()).includes(privateText))
    assert.deepEqual(await web.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
    assert.ok(posts.every(post=>post.path.startsWith('/api/v1/portal/')))
    assert.deepEqual(errors,[])
  })
})
