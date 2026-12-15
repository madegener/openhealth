// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createPrivateKey,generateKeyPairSync,sign} from 'node:crypto'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test,type TestContext} from 'node:test'
import {testServer} from '../testing.js'
import {manifestHash,readManifest} from './catalog.js'

const example='docs/examples/sprachwerkstatt'
const manifest=readManifest(example)
const target=manifest.id+'@'+manifest.version
const expected=manifestHash(manifest)

function cli(command:string[],ok=true) {
  const result=spawnSync(process.execPath,command,{encoding:'utf8',timeout:30000})
  assert.ifError(result.error)
  assert.equal(result.status,ok?0:1,command.join(' ')+' '+result.stderr)
  if(ok) return JSON.parse(result.stdout)
  assert.equal(result.stdout,'')
  assert.ok(result.stderr)
  return result.stderr
}

function folder(t:TestContext) {
  const dir=mkdtempSync(join(tmpdir(),'oh-community-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

function fixture(t:TestContext) {
  const dir=folder(t)
  const key=join(dir,'private.key')
  const store=join(dir,'store')
  const out=join(dir,'handoff.json')
  const pub=key+'.pub'
  const first=join(dir,'one.json')
  const pair=generateKeyPairSync('ed25519')
  writeFileSync(key,pair.privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600})
  writeFileSync(pub,pair.publicKey.export({format:'pem',type:'spki'}))
  function community(command:string,options:string[],ok=true,trust=pub,catalog='labor') {
    return cli(['--import','tsx','scripts/community.mjs',command,'--catalog',catalog,'--key',trust,...options],ok)
  }
  function publish(file:string,revision:number,options=['--module',example],ok=true) {
    return community('publish',['--revision',String(revision),'--out',file,...options],ok,key)
  }
  const local=(cmd:string,options:string[]=[],ok=true,trust=pub)=>
    community(cmd,['--store',store,...options],ok,trust)
  function start() {
    const issued=publish(first,1)
    const mirror=local('init',['--file',first])
    assert.deepEqual(mirror,issued)
    assert.equal(mirror.modules[0].sha256,expected)
  }
  const stage=(ok=true,confirm=expected)=>local('stage',['--target',target,'--confirm',confirm,'--out',out],ok)
  const mirror=(file:string,ok=true)=>local('mirror',['--file',file],ok)
  // Re-sign deliberately invalid decisions with the correct publisher key.
  // This distinguishes publisher policy failures from transport damage.
  function snapshot(name:string,changes:object) {
    const file=join(dir,name+'.json')
    const signed={...JSON.parse(readFileSync(first,'utf8')).signed,...changes}
    const signature=sign(null,Buffer.from(JSON.stringify(signed)+'\n'),createPrivateKey(readFileSync(key))).toString('hex')
    writeFileSync(file,JSON.stringify({signed,signature})+'\n')
    return file
  }
  return {dir,first,pub,key,out,store,community,local,publish,start,stage,mirror,snapshot}
}

test('Community · Schlüssel, Inhaltsbindung, explizite Freigabe und unveränderte Zieldateien',t=>{
  const {dir,first,pub,key,out,store,community,local,start,stage}=fixture(t)
  start()
  const wrong=join(dir,'wrong.pub')
  writeFileSync(wrong,generateKeyPairSync('ed25519').publicKey.export({format:'pem',type:'spki'}))
  const verify=['--file',first]
  assert.equal(community('verify',verify).modules[0].sha256,expected)
  assert.match(community('verify',verify,false,wrong),/Signatur/)
  assert.match(community('verify',verify,false,key),/öffentlichen Schlüssel/)
  assert.match(community('verify',verify,false,pub,'anderes'),/Anderes Verzeichnis/)
  assert.match(local('list',[],false,wrong),/Prüfschlüssel/)
  const broken=join(dir,'altered.json')
  writeFileSync(broken,readFileSync(first,'utf8').replace('Kartensatz','Verändert'))
  assert.match(community('verify',['--file',broken],false),/Signatur/)
  const link=join(dir,'link.json')
  symlinkSync(first,link)
  community('verify',['--file',link],false)
  const reviewed=local('review',['--target',target])
  assert.deepEqual(reviewed.manifest,manifest)
  local('stage',['--target',target,'--out',out],false)
  assert.match(stage(false,'0'.repeat(64)),/bestätigen/)
  assert.equal(existsSync(out),false)
  assert.equal(stage().sha256,reviewed.sha256)
  assert.equal(statSync(out).mode & 0o077,0)
  assert.deepEqual(JSON.parse(readFileSync(out,'utf8')),manifest)
  stage(false)
  const path=join(store,'mirror.json')
  writeFileSync(path,readFileSync(path,'utf8').replace('"blocks":[]','"blocks":["test@1.2.3"]'))
  assert.match(local('list',[],false),/beschädigt/)
})

test('Community · keine Rückstufung, kein Austausch derselben Version, Ablauf und Sperre',t=>{
  const {first,local,start,store,stage,mirror,snapshot}=fixture(t)
  start()
  assert.equal(mirror(first).revision,1)
  const changed={...manifest,name:'Anderer Inhalt'}
  const fork=snapshot('fork',{modules:[changed]})
  assert.match(mirror(fork,false),/widersprüchlich/)
  const swapped=snapshot('changed',{revision:2,modules:[changed]})
  assert.match(mirror(swapped,false),/Modulversion/)
  const now=Date.now()
  assert.match(mirror(snapshot('expired',{revision:2,issued:now-5000,expires:now-2000}),false),/abgelaufen/)
  assert.match(mirror(snapshot('future',{revision:2,issued:now+60000,expires:now+90000}),false),/Zukunft/)
  const newer={...manifest,version:'1.1.0',publication:{...manifest.publication,
    changes:[{version:'1.1.0',summary:'Weitere Ansicht'}]}}
  const change=snapshot('next',{revision:2,modules:[newer]})
  assert.equal(mirror(change).revision,2)
  assert.match(mirror(first,false),/Veralteter/)
  assert.match(mirror(snapshot('older',{revision:3}),false),/Modulversion/)
  assert.match(stage(false),/fehlt/)
  assert.equal(local('list').revision,2)
  mkdirSync(join(store,'.lock'))
  assert.match(local('block',['--target',target],false),/gesperrt/)
})

test('Community · Rückrufe und lokale Versionssperren bleiben über weitere Revisionen bestehen',t=>{
  const {dir,out,start,publish,local,mirror,stage}=fixture(t)
  start()
  const withdrawn=join(dir,'withdrawn.json')
  publish(withdrawn,2,['--recall',target])
  assert.deepEqual(mirror(withdrawn).recalls,[target])
  const blocked='karten@2.0.0'
  local('block',['--target',blocked])
  const cards=join(dir,'karten')
  mkdirSync(cards)
  const next={...manifest,id:'karten',version:'2.0.0',publication:{...manifest.publication,
    changes:[{version:'2.0.0',summary:'Test'}]}}
  writeFileSync(join(cards,'manifest.json'),JSON.stringify(next))
  const fresh=join(dir,'fresh.json')
  publish(fresh,3,['--module',example,'--module',cards])
  const latest=mirror(fresh)
  assert.deepEqual(latest.recalls,[target])
  assert.deepEqual(latest.blocks,[blocked])
  assert.match(stage(false),/Zurückgerufen/)
  assert.match(local('stage',['--target',blocked,'--confirm',latest.modules[1].sha256,'--out',out],false),/Lokal gesperrt/)
  assert.equal(existsSync(out),false)
})

test('Community · Katalogkennungen und gesonderte Funktionen sind auch mit gültiger Signatur gesperrt',t=>{
  const {dir,start,publish,snapshot,mirror,local}=fixture(t)
  start()
  publish(join(dir,'duplicates.json'),2,['--module',example,'--module',example],false)
  assert.match(publish(join(dir,'protected.json'),2,['--module','modules/billing'],false),/Modulkennung/)
  const invoice={...readManifest('modules/billing'),id:'eigene-abrechnung'}
  const kim={...readManifest('modules/kim'),id:'nachrichten'}
  const imported=snapshot('unsupported',{revision:2,modules:[invoice,kim,{...manifest,id:'wasm-probe',kind:'wasm'}]})
  const result=mirror(imported)
  for(const entry of result.modules) {
    assert.ok(entry.blocked)
    local('stage',['--target',entry.target,'--confirm',entry.sha256,'--out',join(dir,'no.json')],false)
  }
  assert.equal(existsSync(join(dir,'no.json')),false)
})

test('Community · Übergabe an die API-Vorschau installiert erst nach getrenntem Import und bleibt inaktiv',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'},async t=>{
  const {out,start,stage}=fixture(t)
  start()
  stage()
  const data=readFileSync(out,'utf8')
  const {url,login}=await testServer(t)
  const headers={...await login(),'Content-Type':'application/json'}
  async function send(path:string,status:number,body?:string) {
    const r=await fetch(url+'/modules'+path,{method:body?'POST':'GET',headers,body})
    assert.equal(r.status,status)
    return r.json()
  }
  const result=await send('/preview?inspection=true',200,data)
  assert.equal(result.inspection.sha256,expected)
  assert.equal(result.inspection.blocked,undefined)
  assert.equal((await send('',200)).some((m:{id:string})=>m.id===manifest.id),false)
  await send('/import',201,data)
  const current=(await send('',200)).find((m:{id:string})=>m.id===manifest.id)
  assert.equal(current.installed,true)
  assert.equal(current.active,false)
  assert.equal(current.inspection.sha256,expected)
  await send('/import',409,data)
})

test('WASM-Labor · Wiederholung, falsche Ergebnisse, Speicher, Importe und Abbruch',t=>{
  const file=join(folder(t),'sample.wasm')
  cli(['scripts/wasm.mjs','example','--out',file])
  const run=(ok=false,expect='42')=>cli(['scripts/wasm.mjs','run','--file',file,'--input','41','--expect',expect],ok)
  const valid=run(true)
  assert.equal(valid.result,42)
  assert.equal(valid.runs,2)
  assert.match(run(false,'43'),/Sollwert/)
  const original=readFileSync(file)
  const prefix=original.subarray(0,30)
  const imported=Buffer.from('0061736d0100000001060160017f017f0207010161016200000707010372756e0000','hex')
  const memory=Buffer.concat([original.subarray(0,20),Buffer.from('0503010001','hex'),original.subarray(20)])
  for(const bytes of [imported,memory]) {
    assert.ok(WebAssembly.validate(Uint8Array.from(bytes)))
    writeFileSync(file,bytes)
    assert.match(run(),/Testprofil/)
  }
  writeFileSync(file,Buffer.alloc(4097))
  assert.match(run(),/4096/)
  writeFileSync(file,Buffer.concat([original,Buffer.from([0,1,0])]))
  assert.match(run(),/Testprofil/)
  const spin=Buffer.concat([prefix,Buffer.from('0b01090003400c000b41000b','hex')])
  assert.ok(WebAssembly.validate(Uint8Array.from(spin)))
  writeFileSync(file,spin)
  assert.match(run(),/Zeitlimit/)
  writeFileSync(file,original)
  assert.deepEqual(run(true),valid)
})

test('Signierter Spiegel · erneute Kontrolle bei Installation und Aktivierung, Lesbarkeit nach Stilllegung',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'},async t=>{
  const {start,local,pub,store}=fixture(t)
  start()
  const file=join(store,'mirror.json')
  const original=readFileSync(file)
  const {sha256,bytes}=await import('./community-format.js')
  const before={...process.env}
  t.after(()=>{
    for(const key of ['OPENHEALTH_COMMUNITY_DIR','OPENHEALTH_COMMUNITY_SHA256']) {
      if (before[key]===undefined) delete process.env[key]
      else process.env[key]=before[key]
    }
  })
  writeFileSync(join(store,'publisher.pub'),readFileSync(pub))
  process.env.OPENHEALTH_COMMUNITY_DIR=store
  const {url,login}=await testServer(t)
  const headers={...await login(),'Content-Type':'application/json'}
  async function send(path:string,status=200,body?:object) {
    const response=await fetch(url+path,{headers,method:body?'POST':'GET',body:JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,status,JSON.stringify(data))
    return data
  }
  const route='/modules/community'
  const root='/modules/'+manifest.id
  process.env.OPENHEALTH_COMMUNITY_SHA256=sha256(original)
  const review=await send(route)
  assert.equal(review.items[0].sha256,expected)
  assert.equal(review.items[0].added.length,4)
  assert.equal(review.items[0].blocked,undefined)
  const choice={id:manifest.id,digest:review.digest,sha256:expected,confirmed:true}
  await send(route+'/install',400,{...choice,confirmed:false})
  await send(route+'/install',409,{...choice,sha256:'0'.repeat(64)})
  const corrupt=JSON.parse(original.toString())
  corrupt.state.current.signed.modules[0].author='Geänderte Herkunft'
  corrupt.checksum=sha256(bytes(corrupt.state))
  writeFileSync(file,bytes(corrupt))
  await send(route+'/install',409,choice)
  process.env.OPENHEALTH_COMMUNITY_SHA256=sha256(bytes(corrupt))
  assert.match((await send(route,409)).error,/Signatur/)
  writeFileSync(file,original)
  process.env.OPENHEALTH_COMMUNITY_SHA256=review.digest
  assert.equal((await send(route+'/install',201,choice)).active,false)
  assert.equal((await send('/modules')).find((m:{id:string})=>m.id===manifest.id).inspection.communityVerifiedAtImport,true)
  assert.equal((await send(root+'/history'))[0].action,'module.community')
  await send(route+'/install',409,choice)
  assert.equal((await send(root+'/activate',200,{})).active,true)
  const person=await send('/patients',201,{firstName:'Klara',lastName:'Übung',birthDate:'1999-02-01'})
  const path=root+'/patients/'+person.id
  const record=await send(path+'/entries',201,{formId:'kartensatz',values:{titel:'Probe',material:'Bildkarten',runden:2}})
  local('block',['--target',target])
  process.env.OPENHEALTH_COMMUNITY_SHA256=sha256(readFileSync(file))
  const blocked=await send(route)
  assert.match(blocked.items[0].blocked,/gesperrt/)
  assert.deepEqual(blocked.items[0].added,[])
  await send(root+'/deactivate',200,{})
  await send(root+'/activate',409,{})
  const archive=await send(path+'/archive?purpose=review')
  assert.equal(archive.entries[0].id,record.id)
})
