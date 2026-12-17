import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {preview} from 'vite'

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
const report=JSON.parse(readFileSync('docs/dmp-schema-bericht.json','utf8'))

test('Gast-Demo · alle 30 Auszüge ohne Schreib- oder Profilzugriff',async t=>{
  const local=process.env.DEMO_URL ? null : await preview({mode:'public-demo',preview:{host:'127.0.0.1',port:0}})
  if(local) t.after(()=>local.close())
  const url=process.env.DEMO_URL||local.resolvedUrls.local[0]
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined})
  t.after(()=>browser.close())
  for(const width of [1280,390]) {
    const page=await browser.newPage({viewport:{width,height:820}})
    page.setDefaultTimeout(7500)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{
      if(req.method()!=='GET'||/\/api\/|laborprofile|\.xml($|\?)/.test(req.url())) errors.push(req.url())
    })
    await page.goto(url)
    const button=name=>page.getByRole('button',{name,exact:true})
    async function open(name) {
      const toggle=button('Seitenleiste umschalten')
      await toggle.waitFor()
      if(await toggle.getAttribute('aria-expanded')==='false') await toggle.click()
      await page.getByRole('navigation',{name:'Hauptnavigation'}).getByRole('button',{name,exact:true}).click()
      await page.getByRole('heading',{name,exact:true,level:1}).waitFor()
    }
    await open('Aufgaben')
    await open('Kalender')
    await open('DMP & eHKS')
    const program=page.getByRole('combobox',{name:'Programm',exact:true})
    const form=page.getByRole('combobox',{name:'Bogen',exact:true})
    await program.waitFor()
    const article=page.getByRole('article')
    const ids=[...new Set(report.scenarios.map(r=>r.source.id))]
    assert.equal(await program.locator('option').count(),14)
    const seen=new Set()
    for(const id of ids.reverse()) {
      await program.selectOption(id)
      assert.equal(await form.inputValue(),'0')
      const cases=report.scenarios.filter(r=>r.source.id===id)
      assert.equal(await form.locator('option').count(),cases.length)
      for(const [index,row] of cases.entries()) {
        await form.selectOption(String(index))
        const body=await article.innerText()
        assert.ok(body.includes(row.source.name)&&body.includes(row.source.version))
        assert.ok(body.includes(await form.locator('option:checked').innerText()))
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        assert.ok(await article.evaluate(element=>element.scrollWidth<=element.clientWidth+1))
        seen.add(body)
      }
    }
    assert.equal(seen.size,30)
    assert.equal(await page.locator('main input, main textarea, main [contenteditable=true]').count(),0)
    assert.equal(await button('OpenHealth Studio').count(),0)
    assert.deepEqual(errors,[])
    await page.close()
  }
})
