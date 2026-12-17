import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {changeGroup,emptyLine,fresh} from '../shared/hmv/model.ts'

// All dates, prices and releases in this test are synthetic.
test('Automatikprofil · offene Akte, Jahreswechsel, Quartalswechsel, Berichtigung und Historie',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'hmv-auto-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  copyFileSync(join(process.env.HMV_DATA_DIR||'tmp/hmv','catalog.json'),join(dir,'catalog.json'))
  process.env.HMV_DATA_DIR=dir
  process.env.HMV_PROFILE='auto'
  process.env.SEED_DEMO='true'
  const {testServer}=await import('../server/testing.ts')
  const {testProvider}=await import('../server/test-provider.ts')
  const {cards,hashes,...data}=JSON.parse(readFileSync(join(dir,'catalog.json'),'utf8'))
  const root=join(dir,'updates')
  mkdirSync(join(root,'catalogs'),{recursive:true})
  function put(from,until,cents) {
    const body=JSON.stringify({...data,profile:'Test '+from,validFrom:from,validUntil:until,
      priceSource:'Testpreis '+cents,tariff:String(cents),prices:{...data.prices,X0501:cents}})
    const hash=createHash('sha256').update(body).digest('hex')
    writeFileSync(join(root,'catalogs',hash+'.json'),body)
    return {from,until,hash}
  }
  function publish(...releases) {
    writeFileSync(join(root,'next'),JSON.stringify({format:1,checkedAt:'2026-12-01T10:00:00Z',releases}))
    renameSync(join(root,'next'),join(root,'index.json'))
  }
  const dec=put('2026-10-01','2026-12-31',2900),jan=put('2027-01-01','2027-03-31',3047)
  const apr=put('2027-04-01','2027-06-30',3200)
  const {url,login}=await testServer(t,false,testProvider,true)
  const headers={...await login(),'Content-Type':'application/json'}
  async function send(path,body,status=body?201:200) {
    const res=await fetch(url+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined})
    if(res.status!==status) assert.fail([path,res.status,(await res.text()).slice(0,320)].join(' '))
    return res.json()
  }
  for(const action of ['install','activate']) await send('/modules/hmv/'+action,{},200)
  const c=cards[0]
  const patient=await send('/patients',{firstName:c.Vorname,lastName:c.Nachname,birthDate:c.birth})
  const path='/modules/hmv/patients/'+patient.id+'/orders'
  const at=date=>'/modules/hmv/catalog?date='+date
  const updates='/modules/hmv/updates'
  assert.equal((await send(path)).automatic,true)
  assert.deepEqual((await send(updates)).releases,[])
  await send(at(jan.from),null,422)
  publish(dec,jan,apr)
  assert.deepEqual((await send(updates)).releases,[dec,jan,apr])
  const catalog=await send(at(jan.until))
  assert.equal(catalog.version,jan.hash)
  assert.equal(catalog.cards,undefined)
  await send(at('2027-02-29'),null,400)
  const order={...changeGroup(fresh(jan.from),data.groups.find(g=>g.id==='EX')),codes:['S82.21',''],
    diagnosis:'Test',symptoms:['a'],visit:false,primary:[emptyLine('KG',6)]}
  const submit=async(action,version,fields,code)=>send(path,{revision:(await send(path)).revision,
    action,catalogVersion:version,...fields},code)
  await submit('proof',dec.hash,{date:jan.from},409)
  await submit('prepare',undefined,{order},409)
  await submit('prepare',jan.hash,{order,catalogDate:dec.until},409)
  await submit('proof',jan.hash,{date:jan.from})
  await submit('approval',jan.hash,{catalogDate:jan.from,approval:{carrier:c.Kostentraegerkennung,
    group:'EX',codes:['S82.21'],until:'',remedies:['KG'],note:''}})
  const issue={confirmed:true,acceptWarnings:true,order}
  await submit('issue',apr.hash,{...issue,order:{...order,date:'2027-07-01'}},422)
  await submit('issue',jan.hash,issue)
  const {history:[saved]}=await send(path)
  assert.equal(saved.cents,6*3047)
  assert.equal(saved.version,jan.hash)
  const corrected=put(jan.from,jan.until,3100)
  publish(dec,corrected,apr)
  await submit('issue',jan.hash,issue,409)
  assert.equal((await send(at(jan.from))).prices.X0501,3100)
  assert.equal((await send(path)).history[0].cents,6*3047)

  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined,headless:true})
  t.after(()=>browser.close())
  const origin=new URL(url).origin
  const [name,value]=headers.cookie.split('=')
  const context=await browser.newContext({locale:'de-DE',viewport:{width:1440,height:940}})
  await context.addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  const p=await context.newPage()
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(7500)
  await p.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'))
  await p.goto(origin)
  await p.getByRole('button',{name:'Module',exact:true}).waitFor()
  await p.keyboard.press('Control+k')
  const modal=p.getByRole('dialog').last()
  await modal.locator('input').fill(c.Vorname)
  await modal.locator('button.chosen').filter({hasText:c.Vorname}).waitFor()
  await p.keyboard.press('Enter')
  await p.getByRole('button',{name:'Heilmittel verordnen',exact:true}).click()
  const hm=p.locator('.hm').first()
  const date=hm.getByLabel('Ausstellungsdatum')
  const text=s=>hm.getByText(s,{exact:false}).first().waitFor()
  const check=r=>text('Test '+r.from)
  await check(dec)
  assert.equal(await date.inputValue(),dec.until)
  const code=hm.getByRole('combobox',{name:'ICD-10-GM',exact:true})
  await code.fill('S82.21')
  await date.fill(jan.from)
  await check(jan)
  assert.equal(await code.inputValue(),'S82.21')
  await date.fill(jan.until)
  await date.fill(apr.from)
  await check(apr)
  await date.fill('2027-07-01')
  await text('Für dieses Datum fehlen')
  assert.equal(await hm.getByText('Entwurf speichern').count(),0)
  await date.fill(apr.until)
  await check(apr)
  assert.equal(await code.inputValue(),'S82.21')
  await hm.getByRole('button',{name:'Entwurf speichern'}).click()
  await text('Entwurf in dieser Akte gespeichert.')
  assert.equal((await send(path)).draft.date,apr.until)
  await hm.getByRole('button',{name:'Vorgaben'}).click()
  await hm.getByRole('combobox',{name:'Position',exact:true}).selectOption('X0501')
  await hm.getByLabel('Eigener Preis in Cent').fill('3300')
  const v=put(apr.from,apr.until,3350)
  publish(v)
  await hm.getByText('Stände neu laden').click()
  await hm.getByText('Eigene Preise behalten').click()
  await text('Testpreis 3350')
  await hm.getByRole('combobox',{name:'Position',exact:true}).selectOption('X0501')
  assert.equal(await hm.getByLabel('Eigener Preis in Cent').inputValue(),'3300')
  publish(put(apr.from,apr.until,3400))
  await hm.getByText('Stände neu laden').click()
  await hm.getByText('Mit neuen Preisen überschreiben').click()
  await hm.getByRole('combobox',{name:'Position',exact:true}).selectOption('X0501')
  assert.equal(await hm.getByLabel('Eigener Preis in Cent').inputValue(),'3400')
  await send(at(jan.from),null,422)
  assert.equal((await send(path)).history[0].version,jan.hash)
  const pdf=await fetch(url+path+'/'+saved.id+'/pdf',{headers})
  assert.equal(pdf.status,200)
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-')
  await submit('cancel',undefined,{target:saved.id})
  assert.ok((await send(path)).history[0].canceled)
  assert.deepEqual(errors,[])
})
