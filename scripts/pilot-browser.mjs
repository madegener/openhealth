// Opt-in real browser probes. The supplied sessions live exclusively in
// testServer's temporary schema. No demo passwords or production URLs.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { calendarDate, monday } from '../shared/dates.ts'

const action = (page, name) => page.getByRole('button',{name,exact:true})
const field = (page,name) => page.locator('dialog [name="'+name+'"]')
const visible = locator => locator.waitFor({state:'visible', timeout:7000})

export async function browserTrial({pool,url,clients}) {
  assert.ok(existsSync('dist/client/index.html'),'Bitte zuerst npm run build ausführen.')
  const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL || undefined})
  const base = new URL(url).origin
  const dest=process.env.OPENHEALTH_BENCHMARK_STAGE ? null : 'output/playwright'
  if (dest) mkdirSync(dest,{recursive:true})
  const errors = []
  const pages = []
  try {
    const [admin] = await (await fetch(url+'/users',{headers:clients[0]})).json()
    const {rows:[patient]} = await pool.query('SELECT id FROM patients ORDER BY gdt_number LIMIT 1')
    const request = async (path,method,body) => {
      const response=await fetch(url+path,{method,headers:{...clients[0],'content-type':'application/json'},body:JSON.stringify(body)})
      assert.ok(response.ok,path+' '+response.status)
      return response.json()
    }
    await request('/appointments','POST',{patientId:patient.id,userId:admin.id,date:monday(calendarDate()),
      start:'10:00',end:'11:00',type:'Behandlung',room:'Praxis'})
    await request('/workflows/new','PUT',{name:'Probe',event:'patient.created',title:'Aufnahme prüfen',delay:1,assignee:null,active:true})
    const contexts=await Promise.all(clients.map(async headers=>{
      const context=await browser.newContext({viewport:{width:1360,height:850},locale:'de-DE'})
      const [name,value]=headers.cookie.split('=')
      await context.addCookies([{name,value,url:base+'/api/v1/',httpOnly:true,sameSite:'Strict'}])
      const page=await context.newPage()
      page.setDefaultTimeout(7500)
      page.on('pageerror', e=>errors.push(e.message))
      await page.goto(base)
      await action(page.getByRole('navigation',{name:'Hauptnavigation'}),'Kalender').click()
      await visible(page.locator('.event').first())
      return page
    }))
    pages.push(...contexts)
    const [first,second] = pages
    const both = callback=>Promise.all([first,second].map(callback))
    const save = async page=>{
      await action(page,'Speichern').click()
      await page.locator('dialog').waitFor({state:'detached'})
    }
    await both(async page=>{
      await page.locator('.event').first().click()
      await visible(page.locator('.selected-patient'))
    })
    await field(first,'room').fill('Raum Nord')
    await field(second,'notes').fill('Erster Termin')
    const switchPatient = async q=>{
      await action(second,'Patienten wechseln').click()
      await second.locator('#find-patient').fill(q)
      await second.locator('.results button').filter({hasText:q}).click()
    }
    await switchPatient('Weber-00001')
    assert.equal(await field(second,'notes').inputValue(),'')
    await switchPatient('Müller-00000')
    assert.equal(await field(second,'notes').inputValue(),'Erster Termin')
    await save(first)
    await action(second,'Speichern').click()
    await visible(second.getByText('Änderungen vergleichen'))
    if (dest) await second.screenshot({path:dest+'/termin-konflikt.png'})
    await action(second,'Auswahl übernehmen').click()
    assert.equal(await field(second,'room').inputValue(),'Raum Nord')
    assert.equal(await field(second,'notes').inputValue(),'Erster Termin')
    await save(second)
    await Promise.all(pages.map(async page=>{
      await action(page,'Patienten').click()
      await visible(page.locator('button.directory').first())
    }))
    const queries=['Müll','Schmidt','Testname','Milo','Weber','Luise','Nora','Richter','Meier','Muster']
    const times=[]
    for(let i=0;i<10;i++) await Promise.all(pages.map(async (page,j)=>{
      const q=queries[(j+i)%queries.length]
      const start=performance.now()
      await page.getByRole('searchbox',{name:'Patienten durchsuchen'}).fill(q)
      await visible(page.locator('button.directory').filter({hasText:q}).nth(29))
      times.push(performance.now()-start)
    }))
    times.sort((a,b)=>a-b)
    if (dest) console.log(JSON.stringify({browser:browser.version(),clients:pages.length,requests:times.length,
      p50:Math.round(times[49]),p95:Math.round(times[94]),max:Math.round(times[99])}))
    await both(async page=>{
      await page.getByRole('searchbox',{name:'Patienten durchsuchen'}).fill('Müller-00000')
      await page.locator('button.directory').filter({hasText:'Müller-00000'}).click()
      await action(page,'Stammdaten').click()
    })
    await field(first,'phone').fill('Platz A')
    await field(second,'phone').fill('Platz B')
    await save(first)
    await action(second,'Speichern').click()
    await visible(second.getByText('Änderungen vergleichen'))
    if (dest) await second.screenshot({path:dest+'/stammdaten-konflikt.png'})
    await second.locator('.compare label').filter({hasText:'Platz B'}).click()
    await action(second,'Auswahl übernehmen').click()
    assert.equal(await field(second,'phone').inputValue(),'Platz B')
    await save(second)
    const result = await request('/patients/'+patient.id,'GET')
    assert.equal(result.phone,'Platz B')
    assert.equal(result.revision,3)

    // The first HTTP request commits, but the client never receives its reply.
    const submit=pages[2]
    const keys=[]
    await submit.route('**/api/v1/patients',async route=>{
      keys.push(route.request().headers()['idempotency-key'])
      if(keys.length===1) {
        const response=await route.fetch()
        assert.equal(response.status(),201)
        return route.abort('failed')
      }
      return route.continue()
    })
    await action(submit,'Neuer Patient').click()
    await field(submit,'firstName').fill('Unterbrechung')
    await field(submit,'lastName').fill('Test')
    await field(submit,'birthDate').fill('1999-12-30')
    await action(submit,'Patient anlegen').click()
    await visible(submit.getByRole('heading',{name:'Unterbrechung Test'}).first())
    assert.equal(keys.length,2)
    assert.ok(keys[0] && keys[0]===keys[1])
    const check=await pool.query('SELECT (SELECT count(*) FROM patients) AS people, (SELECT count(*) FROM workflow_tasks) AS tasks')
    assert.deepEqual(check.rows,[{people:'10001',tasks:'1'}])
    assert.deepEqual(errors,[])
    // The report runner evaluates the goal after both workloads have finished.
    // A slow but complete measurement must remain available for comparison.
    if (!dest) return {times,clients:pages.length,chromium:Number(browser.version().split('.')[0])}
    console.log('Beide Konflikte aufgelöst. Antwort verloren, identisch wiederholt. Ein neuer Datensatz und eine Aufgabe.')
    assert.ok(times[94] <= 500,'95. Perzentil über 500 ms')
  } catch(e) {
    if (dest) for(const [i,page] of pages.slice(0,3).entries()) await page.screenshot({path:dest+'/pilot-error-'+i+'.png'}).catch(()=>{})
    throw e
  } finally { await browser.close() }
}
