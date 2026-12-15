// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {generateKeyPairSync} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {testServer} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {bytes,sha256} from '../server/modules/community-format.ts'

// Exercise the real publisher and mirror CLI. Neither the ephemeral signing
// key nor the operator's production directory is available to the browser.
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'oh-community-browser-'))
  const env=['OPENHEALTH_COMMUNITY_DIR','OPENHEALTH_COMMUNITY_SHA256']
  const before=env.map(key=>process.env[key])
  t.after(()=>{
    env.forEach((key,i)=>{
      if (before[i]===undefined) delete process.env[key]
      else process.env[key]=before[i]
    })
    rmSync(dir,{recursive:true,force:true})
  })
  const privateFile=join(dir,'signing.key')
  const publicFile=join(dir,'signing.pub')
  const snapshot=join(dir,'directory.json')
  const store=join(dir,'mirror')
  const file=join(store,'mirror.json')
  const pair=generateKeyPairSync('ed25519')
  writeFileSync(privateFile,pair.privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600})
  writeFileSync(publicFile,pair.publicKey.export({format:'pem',type:'spki'}),{mode:0o600})
  const catalog='browserprobe'
  function cli(command,...args) {
    const options=command==='publish'?['--key',privateFile]:['--key',publicFile,'--store',store]
    return JSON.parse(execFileSync(process.execPath,['--import','tsx','scripts/community.mjs',command,
      '--catalog',catalog,...options,...args],{encoding:'utf8',timeout:30000}))
  }
  const kit=join(dir,'sdk')
  execFileSync(process.execPath,['scripts/sdk-kit.mjs',kit],{timeout:30000})
  const offline=(...args)=>JSON.parse(execFileSync(process.execPath,
    ['--no-global-search-paths','--disallow-code-generation-from-strings',join(kit,'sdk.cjs'),...args],
    {cwd:dir,env:{},encoding:'utf8',timeout:30000}))
  const probe=offline('new','spielprobe','Ausleihe der Spielprobe')
  assert.deepEqual(offline('probe','spielprobe'),probe)
  assert.equal(probe.liveApproval,false)
  const published=cli('publish','--revision','1','--days','1','--out',snapshot,
    '--module',join(dir,'spielprobe'))
  assert.equal(published.modules[0].sha256,probe.manifestSha256)
  assert.deepEqual(cli('init','--file',snapshot),published)
  writeFileSync(join(store,'publisher.pub'),readFileSync(publicFile),{mode:0o600})
  process.env.OPENHEALTH_COMMUNITY_DIR=store
  const pin=()=>{process.env.OPENHEALTH_COMMUNITY_SHA256=sha256(readFileSync(file))}
  pin()
  const original=readFileSync(file)
  const [candidate]=published.modules
  return {
    candidate,anchor:published.anchor,digest:sha256(original),
    corrupt() {
      // Recompute both local checksums. Only verifying the publisher's
      // signature still distinguishes this altered form from the original.
      const {state}=JSON.parse(original)
      state.current.signed.modules[0].author='Geänderte Herkunft'
      writeFileSync(file,bytes({state,checksum:sha256(bytes(state))}))
      pin()
    },
    restore() {writeFileSync(file,original);pin()},
    block() {cli('block','--target',candidate.target);pin()},
  }
}

test('Community · signierte Vorschau, Bestätigung, Manipulationsschutz, inaktive Installation und Sperre',{timeout:90000},async t=>{
  const mirror=fixture(t)
  const {url,login}=await testServer(t,false,testProvider,true)
  const owner=await login()
  const [id]=mirror.candidate.target.split('@')
  async function installed() {
    const response=await fetch(url+'/modules',{headers:owner})
    assert.equal(response.status,200)
    return (await response.json()).find(item=>item.id===id)
  }
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  t.after(()=>browser.close())
  const origin=new URL(url).origin
  const page=await browser.newPage({locale:'de-DE',viewport:{width:1366,height:900}})
  const [name,value]=owner.cookie.split('=')
  await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
  page.setDefaultTimeout(10000)
  const attempts=[]
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',req=>{
    if (req.url()===url+'/modules/community/install') attempts.push(req.postDataJSON())
  })
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
  const dialog=page.getByRole('dialog',{name:'Signierter Offline-Katalog'})
  const open=()=>button('Community-Module').click()
  async function close() {
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
  }
  await page.goto(origin)
  await button('Module').click()
  await open()
  await dialog.getByText('Signatur geprüft · browserprobe · Stand 1').waitFor()
  await dialog.getByText('Prüfschlüssel und Spiegel').click()
  for (const hash of [mirror.anchor,mirror.digest,mirror.candidate.sha256]) {
    await dialog.getByText(hash,{exact:true}).waitFor()
  }
  const preview=await dialog.innerText()
  assert.match(preview,/SDK-Testteam · Lokaler Entwurf · AGPL-3.0-only/)
  assert.match(preview,/set\.read, set\.write, rueckgabe\.read, rueckgabe\.write/)
  assert.match(preview,/Vollständig · Unvollständig/)
  assert.match(preview,/Verweis auf set/)
  assert.equal(await dialog.locator('.community-sample').count(),2)
  const submit=button('Inaktiv installieren',dialog)
  const checkbox=dialog.getByRole('checkbox',{name:'Herkunft, Version und Rechte geprüft'})
  await submit.click()
  assert.equal(await checkbox.evaluate(node=>node.validity.valueMissing),true)
  assert.deepEqual(attempts,[])
  assert.equal(await installed(),undefined)
  await checkbox.check()
  mirror.corrupt()
  await submit.click()
  await dialog.getByRole('alert').filter({hasText:'Signaturprüfung fehlgeschlagen'}).waitFor()
  assert.equal(await installed(),undefined)
  await close()
  mirror.restore()
  await open()
  await checkbox.waitFor()
  assert.ok(!await checkbox.isChecked())
  await checkbox.check()
  await submit.click()
  await dialog.waitFor({state:'hidden'})
  const request={id,confirmed:true,digest:mirror.digest,sha256:mirror.candidate.sha256}
  assert.deepEqual(attempts,[request,request])
  const item=await installed()
  assert.equal(item.installed,true)
  assert.equal(item.active,false)
  assert.equal(item.explicitAccess,true)
  assert.equal(item.inspection.sha256,mirror.candidate.sha256)
  const card=page.locator('.module-card').filter({hasText:item.name})
  await card.getByText('Inaktiv',{exact:true}).waitFor()
  mirror.block()
  await page.setViewportSize({width:820,height:1100})
  await open()
  await dialog.getByRole('alert').filter({hasText:'Lokal gesperrt.'}).waitFor()
  assert.match(await dialog.innerText(),/Neu · Keine/)
  assert.equal(await submit.count(),0)
  await close()
  await button('Aktivieren',card).click()
  await card.getByText(/nicht mehr freigegeben/).waitFor()
  assert.equal((await installed()).active,false)
  assert.deepEqual(errors,[])
})
