import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {generateKeyPairSync} from 'node:crypto'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import type {TestContext} from 'node:test'
import type {MarketplaceReview} from '../shared/marketplace.js'
import {coreVersion,type Pin} from './marketplace-store.js'
import {bytes,sha256} from './modules/community-format.js'

export function marketClient(url:string,session:Record<string,string>) {
  return async(path:string,body?:object,status=200)=>{
    const response=await fetch(url+path,{method:body?'POST':'GET',body:JSON.stringify(body),
      headers:{...session,'Content-Type':'application/json'}})
    const result=await response.json()
    assert.equal(response.status,status,path+' '+JSON.stringify(result))
    return result
  }
}

// Used by the isolated database, replacement-computer and browser rehearsals.
// New, ephemeral publisher keys stay outside both application mounts.
export function marketplaceFixture(t:TestContext) {
  const temp=mkdtempSync(join(tmpdir(),'oh-market-'))
  const env=['OPENHEALTH_MARKETPLACE_DIR','OPENHEALTH_MARKETPLACE_RECOVERY_DIR','OPENHEALTH_MARKETPLACE_SOURCES']
  const before=env.map(k=>process.env[k])
  const dir=join(temp,'local'),archive=join(temp,'separate')
  mkdirSync(dir)
  mkdirSync(archive)
  process.env[env[0]]=dir
  process.env[env[1]]=archive
  t.after(()=>{
    env.forEach((key,i)=>{
      if(before[i]===undefined) delete process.env[key]
      else process.env[key]=before[i]
    })
    rmSync(temp,{recursive:true,force:true})
  })
  const pins:Pin[]=[]
  const configure=()=>{process.env[env[2]]=JSON.stringify(pins)}
  const example='docs/examples/sprachwerkstatt'
  const form=join(temp,'spielset')
  mkdirSync(form)
  const manifest=JSON.parse(readFileSync(join(example,'manifest.json'),'utf8'))
  writeFileSync(join(form,'manifest.json'),bytes({...manifest,id:'spielset',name:'Materialliste'}))
  const common={version:'1.0.0',maintainedUntil:'2099-12-31',compatible:[coreVersion().split('.').slice(0,2).join('.')]}
  const profile={format:'openhealth-profile',version:1,items:[{kind:'template',name:'Test',text:'Farbe'}]}
  const listings=join(temp,'listings.json')
  writeFileSync(listings,bytes([
    {...common,kind:'module',id:manifest.id},
    {...common,kind:'form',id:'spielset'},
    {...common,kind:'profile',id:'uebung',name:'Übungsprofil',author:'Praxisteam',source:'Lokales Labor',profile},
    {...common,kind:'profile',id:'veraltet',name:'Alte Vorlage',author:'Team',source:'Labor',profile,maintainedUntil:'2020-01-01'},
    {...common,kind:'profile',id:'fremd',name:'Fremde Version',author:'Team',source:'Labor',profile,compatible:['0.0']},
  ]))
  function publisher(id:string) {
    const key=generateKeyPairSync('ed25519')
    const privateFile=join(temp,id+'.key')
    const publicFile=join(temp,id+'.pub')
    const store=join(dir,id)
    writeFileSync(privateFile,key.privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600})
    writeFileSync(publicFile,key.publicKey.export({format:'pem',type:'spki'}))
    function cli(command:string,...options:string[]) {
      return JSON.parse(execFileSync(process.execPath,['--import','tsx','scripts/community.mjs',command,'--catalog',id,
        '--key',command==='publish'?privateFile:publicFile,...options],{encoding:'utf8',timeout:30000}))
    }
    function issue(revision:number,...args:string[]) {
      const file=join(temp,id+revision+'.json')
      cli('publish','--revision',String(revision),'--out',file,...args)
      return file
    }
    const original=issue(1,'--module',example,...(id==='praxis'?['--module',form,'--listings',listings]:[]))
    const {anchor}=cli('init','--store',store,'--file',original)
    copyFileSync(publicFile,join(store,'publisher.pub'))
    const path=join(store,'mirror.json')
    const pin:Pin={id,catalog:id,anchor,digest:sha256(readFileSync(path))}
    pins.push(pin)
    configure()
    return {path,pin,store,issue,cli}
  }
  const main=publisher('praxis')
  const original=readFileSync(main.path)
  const evidence={formId:'kartensatz',values:{titel:'Marktplatzprobe',material:'Bildkarten',runden:2}}
  const prefix='/modules/sprachwerkstatt'
  const chart=(patient:string)=>prefix+'/patients/'+patient
  let entry:string
  async function checkArchive(url:string,headers:Record<string,string>,patient:string) {
    const send=marketClient(url,headers)
    assert.match((await send(prefix+'/activate',{},409)).error,/Zurückgerufen/)
    const result=await send(chart(patient)+'/archive?purpose=review')
    assert.equal(result.entries[0].id,entry)
    assert.equal(result.entries[0].values.titel,evidence.values.titel)
  }
  return {
    main,configure,original,evidence,profile,
    conflict:()=>publisher('partner'),
    disconnect:()=>renameSync(main.store,join(temp,'offline')),
    tamper(){
      const {state}=JSON.parse(original.toString())
      state.current.signed.listings[0].maintainedUntil='2099-01-01'
      const altered=bytes({state,checksum:sha256(bytes(state))})
      writeFileSync(main.path,altered)
      main.pin.digest=sha256(altered)
      configure()
    },
    reset(){
      writeFileSync(main.path,original)
      main.pin.digest=sha256(original)
      configure()
    },
    async prepare(url:string,headers:Record<string,string>,patient:string) {
      const send=marketClient(url,headers)
      const acceptance={source:main.pin.id,digest:main.pin.digest,confirmed:true}
      await send('/marketplace/sync',{...acceptance,revision:0})
      const review:MarketplaceReview=await send('/marketplace')
      const offer=review.sources[0].offers.find(m=>m.id===manifest.id)!
      assert.equal(offer.blocked,undefined)
      const installed=await send('/marketplace/install',{...acceptance,revision:review.revision,id:offer.id,sha256:offer.sha256},201)
      assert.equal(installed.active,false)
      await send(prefix+'/activate',{})
      entry=(await send(chart(patient)+'/entries',evidence,201)).id
    },
    async assertHeld(url:string,headers:Record<string,string>,patient:string) {
      const send=marketClient(url,headers)
      const review:MarketplaceReview=await send('/marketplace')
      assert.ok(review.sources[0].recoveryError)
      await send('/marketplace/sync',{source:main.pin.id,revision:review.revision,confirmed:true,digest:main.pin.digest},409)
      assert.match((await send(chart(patient)+'/entries',evidence,409)).error,/Sperrliste/)
      await send('/patients/'+patient+'/amendments',{moduleId:manifest.id,entryId:entry,kind:'addendum',
        reason:'Kontrollprobe',content:'Keine Änderung vor dem Abgleich'},409)
    },
    recall(){
      const file=main.issue(2,'--recall','sprachwerkstatt@1.0.0')
      const store=join(archive,main.pin.id)
      renameSync(main.store,store)
      main.cli('mirror','--file',file,'--store',store)
      main.cli('block','--target','spielset@1.0.0','--store',store)
      main.pin.recovery=sha256(readFileSync(join(store,'mirror.json')))
      configure()
    },
    async restore(url:string,headers:Record<string,string>,patient:string) {
      const send=marketClient(url,headers)
      assert.match((await send(chart(patient)+'/entries',evidence,409)).error,/Sperrliste/)
      const review:MarketplaceReview=await send('/marketplace')
      const source=review.sources.find(s=>s.id===main.pin.id)!
      assert.ok(source.error)
      assert.equal(source.local?.revision,1)
      assert.equal(source.recovery?.revision,2)
      const result=await send('/marketplace/reconcile',{source:source.id,revision:review.revision,
        confirmed:true,digest:source.recovery.digest})
      assert.deepEqual(result.stopped,[manifest.id])
      await checkArchive(url,headers,patient)
    },
    checkArchive,
  }
}
