// Isolated OpenHealth 0.6 exercise. Requires a built client and a test-only database.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { calendarDate } from '../shared/dates.ts'
import { testProvider } from '../server/test-provider.ts'
import { testServer } from '../server/testing.ts'

const see=target=>target.waitFor({state:'visible'})
const btn=(page,name)=>page.getByRole('button',{name,exact:true})

// Move with actual Tab keystrokes, including focus traversal inside the modal.
async function reach(page,locator) {
  await see(locator)
  for(let i=0;i<60;i++) {
    await page.keyboard.press('Tab')
    if(await locator.evaluate(el=>document.activeElement===el)){
      assert.ok(await locator.evaluate(el=>el.matches(':focus-visible') && getComputedStyle(el).outlineStyle!=='none'))
      return
    }
  }
  assert.fail('Ziel per Tab nicht erreichbar')
}
async function press(page,locator,key='Enter') {
  await reach(page,locator)
  await page.keyboard.press(key)
}
async function open(page) {
  await see(page.getByRole('main',{name:'Startseite',exact:true}))
  await page.keyboard.press('Control+k')
  const palette=page.getByRole('dialog',{name:'Suche und Befehle'})
  await see(palette)
  await page.keyboard.type('Aufgaben')
  await see(palette.locator('button.chosen').filter({hasText:'Aufgaben'}))
  await page.keyboard.press('Enter')
  await see(btn(page,'Filter speichern'))
}

test('Aufgaben mit Tastatur, persönlichen Filtern, Übergabe, Empfang, Behandlung und gesperrtem Arbeitsplatz',{timeout:90000},async t=>{
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  async function send(path,body,method='POST',expected=201) {
    const response=await fetch(url+path,{method,headers:{...owner,'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(response.status,expected,path)
    return response.json()
  }
  const member=async (name,role)=>{
    const keycloakId=randomUUID()
    const {id}=await send('/users',{name,email:keycloakId+'@example.invalid',keycloakId,roles:[role]})
    return {id,session:await login(keycloakId)}
  }
  const reception=await member('Mia Nord','reception')
  const practitioner=await member('Ella West','practitioner')
  await send('/workflows/new',{name:'Aufnahme',title:'Unterlagen prüfen',event:'patient.created',
    active:true,delay:0,assignee:reception.id},'PUT')
  const input={firstName:'Nora',lastName:'West',birthDate:'1992-04-04'}
  const person=await send('/patients',input)
  const first={...input,birthDate:'1991-04-04'}
  const duplicate=await send('/patients',first,'POST',409)
  await send('/patients',{...first,duplicateToken:duplicate.current.token})
  await send('/appointments',{patientId:person.id,userId:practitioner.id,date:calendarDate(),
    start:'09:45',end:'10:15',room:'Raum 2',type:'Behandlung',status:'arrived'})

  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  t.after(()=>browser.close())
  const origin=new URL(url).origin
  const errors=[]
  mkdirSync('output/playwright',{recursive:true})
  async function station(headers,width){
    const context=await browser.newContext({locale:'de-DE',viewport:{width,height:960}})
    const [name,value]=headers.cookie.split('=')
    await context.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    await context.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin) return route.continue()
      errors.push('Externer Abruf')
      return route.abort()
    })
    const page=await context.newPage()
    page.setDefaultTimeout(7500)
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(origin)
    await open(page)
    return page
  }
  const front=await station(reception.session,1370)
  await see(front.getByText('Termine der Praxis'))
  await see(btn(front,'Patient aufnehmen'))
  assert.equal(await btn(front,'Behandlung').count(),0)
  const today=front.getByRole('button',{name:/2 Heute/})
  await press(front,today)
  await press(front,btn(front,'Filter speichern'))
  await see(front.getByText('Arbeitsbereich und Filter gespeichert.'))
  await front.reload()
  await open(front)
  assert.equal(await today.getAttribute('aria-pressed'),'true')
  await see(btn(front,'Nora West · 04.04.1991'))
  await front.screenshot({path:'output/playwright/desk-empfang.png'})
  const selected=front.getByRole('checkbox',{name:/Für Übergabe auswählen .*04\.04\.1992/})
  await press(front,selected,'Space')
  await press(front,btn(front,'Übergeben (1)'))
  const modal=front.getByRole('dialog',{name:'Aufgaben übergeben'})
  const target=modal.locator('select')
  await see(target)
  assert.ok(!(await modal.textContent()).includes('04.04.1991'))
  assert.ok((await modal.textContent()).includes('04.04.1992'))
  assert.ok(await target.evaluate(el=>el===document.activeElement))
  await front.keyboard.type('Ella')
  assert.equal(await target.inputValue(),practitioner.id)
  await press(front,btn(modal,'Übergabe bestätigen'))
  await see(front.getByText('Eine Aufgabe übergeben.'))
  await see(front.getByText('1 von 1 Aufgaben'))
  const desk=await station(practitioner.session,820)
  await see(desk.getByText('Meine Behandlungen'))
  await see(desk.getByText(/Übernommen von Mia Nord/))
  await press(desk,desk.getByRole('checkbox',{name:'Nur übernommene'}),'Space')
  await desk.screenshot({path:'output/playwright/desk-behandlung.png'})
  await desk.setViewportSize({width:430,height:860})
  assert.ok(await desk.locator('.desk').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await press(desk,btn(desk,'Erledigen'))
  await see(desk.getByText('Aufgabe erledigt.'))
  await press(desk,btn(desk,'Erledigt'))
  await see(btn(desk,'Wieder öffnen'))
  await press(desk,btn(desk,'Wieder öffnen'))
  await see(desk.getByText('Aufgabe wieder geöffnet.'))
  await press(desk,btn(desk,'Offen'))
  await see(btn(desk,'Erledigen'))
  const other=await desk.context().newPage()
  other.setDefaultTimeout(7500)
  await other.goto(origin)
  await open(other)
  await see(btn(other,'Erledigen'))
  await btn(other,'Seitenleiste umschalten').click()
  await btn(other,'Benutzermenü').click()
  await btn(other,'Arbeitsplatz sperren').click()
  for (const page of [desk,other]) {
    await see(page.getByText('Arbeitsplatz gesperrt'))
    const content=await page.evaluate(()=>[document.body.textContent,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join(' '))
    for(const text of ['Nora West','Unterlagen prüfen','04.04.1992']) assert.ok(!content.includes(text))
  }
  assert.deepEqual(errors,[])
})
