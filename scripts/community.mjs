// SPDX-License-Identifier: AGPL-3.0-only
// One signed snapshot per independent directory. This SDK tool never connects
// to the app, its database or a package server. See docs/community.md.
import {createPrivateKey,createPublicKey,randomUUID,sign} from 'node:crypto'
import {closeSync,fsyncSync,lstatSync,mkdirSync,openSync,
  readdirSync,renameSync,rmdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {z} from 'zod'
import {newerVersion} from '../shared/modules.ts'
import {manifestHash,readManifest} from '../server/modules/catalog.ts'

import { mib,day,sha256,bytes,target,hash,distinct,signed,envelope,state,ref,Failure,check,read,decode,publicKey,fingerprint,validate,eligibleForCommunity,packages } from '../server/modules/community-format.ts'

const builtins=new Set(readdirSync(new URL('../modules/',import.meta.url),{withFileTypes:true})
  .filter(entry=>entry.isDirectory()).map(entry=>entry.name))
const eligibility=m=>eligibleForCommunity(m,builtins)

function create(path,data) {
  const fd=openSync(path,'wx',0o600)
  try {
    writeFileSync(fd,data)
    fsyncSync(fd)
  } finally {closeSync(fd)}
}

function publish(args) {
  const privateKey=createPrivateKey(read(args.key,4096,true))
  check(privateKey.asymmetricKeyType==='ed25519','Ed25519-Schlüssel erforderlich.')
  const key=createPublicKey(privateKey)
  const issued=Date.now()
  check(/^[1-9]\d*$/.test(args.revision),'Positive Revision angeben.')
  const days=z.int().min(1).max(90).parse(Number(args.days??30))
  const payload=signed.parse({
    format:'openhealth-community-v1',catalog:args.catalog,revision:Number(args.revision),
    issued,expires:issued+days*day,recalls:args.recall??[],
    ...(args.listings && {listings:JSON.parse(read(args.listings,6*mib).toString('utf8'))}),
    modules:(args.module??[]).map(dir=>{
      check(lstatSync(dir).isDirectory(),'Reguläres Modulverzeichnis erwartet.')
      return readManifest(dir)
    }),
  })
  for(const manifest of payload.modules) {
    const refusal=eligibility(manifest)
    check(!refusal,refusal)
  }
  check(payload.modules.length || payload.recalls.length || payload.listings?.length,'Mindestens ein Paket oder Rückruf erforderlich.')
  const signedFile={signed:payload,signature:sign(null,bytes(payload),privateKey).toString('hex')}
  validate(signedFile,key,args.catalog)
  const raw=bytes(signedFile)
  check(raw.length<=6*mib,'Verzeichnis zu groß.')
  create(args.out,raw)
  return describe(signedFile,key)
}

function describe(item,key,mirror) {
  const {catalog,revision,expires,modules}=item.signed
  const {recalls,blocks=[]}=mirror??item.signed
  return {catalog,revision,anchor:fingerprint(key),expires:new Date(expires).toISOString(),
    ...(item.signed.listings && {listings:item.signed.listings.map(({profile,...entry})=>({...entry,
      sha256:packages(item.signed).find(p=>p.id===entry.id).sha256}))}),
    recalls,blocks,modules:modules.map(m=>({
      target:ref(m),sha256:manifestHash(m),source:m.publication?.source,license:m.publication?.license,
      permissions:m.permissions,forms:m.forms.map(f=>f.id),
      blocked:expires<=Date.now()?'Abgelaufen':recalls.includes(ref(m))?'Zurückgerufen':
        blocks.includes(ref(m))?'Lokal gesperrt':eligibility(m)??null,
    }))}
}

// The trusted local state survives removal from the publisher's latest list.
// A new revision cannot reuse a module version with different permissions or
// content. A recalled version never becomes available again in this mirror.
function advance(previous,current,key) {
  const {revision,issued,recalls}=current.signed
  if(previous) {
    const prior=previous.current.signed
    if(revision===prior.revision && current.signature===previous.current.signature) return previous
    check(revision>prior.revision && issued>=prior.issued,'Veralteter oder widersprüchlicher Verzeichnisstand.')
  }
  const highest=new Map((previous?.highest??[]).map(m=>[m.id,m]))
  for(const m of packages(current.signed)) {
    const last=highest.get(m.id)
    const sha=m.sha256
    check(!last || newerVersion(m.version,last.version) || (m.version===last.version && sha===last.sha256),
      'Ältere oder veränderte Modulversion abgelehnt.')
    highest.set(m.id,{id:m.id,version:m.version,sha256:sha})
  }
  return state.parse({format:'openhealth-mirror-v1',anchor:fingerprint(key),current,
    highest:[...highest.values()],recalls:[...new Set([...(previous?.recalls??[]),...recalls])],blocks:previous?.blocks??[]})
}

function operate(command,args) {
  if(command==='publish') return publish(args)
  const key=publicKey(args.key)
  const incoming=args.file && decode(read(args.file,6*mib),envelope)
  if(incoming) validate(incoming,key,args.catalog)
  if(command==='verify') return describe(incoming,key)
  if(command==='init') mkdirSync(args.store,{mode:0o700})
  const directory=lstatSync(args.store)
  check(directory.isDirectory() && !(directory.mode&0o077),'Lokaler Spiegel benötigt ein privates Verzeichnis mit Modus 0700.')
  const lock=join(args.store,'.lock')
  const location=join(args.store,'mirror.json')
  // Directory creation is exclusive. Concurrent stage/update calls cannot
  // race each other. A leftover lock after a crash requires an operator.
  mkdirSync(lock,{mode:0o700})
  try {
    let mirror
    if(command!=='init') {
      const file=decode(read(location,12*mib,true),z.strictObject({state,checksum:hash}))
      mirror=file.state
      check(file.checksum===sha256(bytes(mirror)),'Lokaler Spiegel beschädigt.')
      check(mirror.anchor===fingerprint(key),'Prüfschlüssel des Spiegels stimmt nicht überein.')
      validate(mirror.current,key,args.catalog,true)
    }
    if(incoming) mirror=advance(mirror,incoming,key)
    if(command==='block' && !mirror.blocks.includes(args.target)) mirror.blocks.push(target.parse(args.target))
    const info=describe(mirror.current,key,mirror)
    if(command==='review' || command==='stage') {
      const entry=info.modules.find(m=>m.target===args.target)
      check(entry,'Modulversion fehlt im aktuellen Spiegel.')
      check(!entry.blocked,entry.blocked)
      const module=mirror.current.signed.modules.find(m=>ref(m)===entry.target)
      if(command==='review') return {revision:info.revision,anchor:info.anchor,sha256:entry.sha256,manifest:module}
      check(args.confirm===entry.sha256,'Geprüfte SHA-256 des Manifests bestätigen.')
      create(args.out,bytes(module))
      return {target:entry.target,sha256:entry.sha256,revision:info.revision,anchor:info.anchor,
        next:'Unter Module die Importvorschau und den SHA-256-Wert prüfen. Die Installation bleibt zunächst inaktiv.'}
    }
    if(incoming || command==='block') {
      const content=bytes({state:state.parse(mirror),checksum:sha256(bytes(mirror))})
      check(content.length<=12*mib,'Lokaler Spiegel zu groß.')
      const temp=join(args.store,randomUUID()+'.tmp')
      create(temp,content)
      renameSync(temp,location)
    }
    return info
  } finally {rmdirSync(lock)}
}

function run([command,...args]) {
  const commands=new Map([
    ['publish',['catalog','key','revision','out']],
    ['verify',['catalog','key','file']],
    ['init',['catalog','key','file','store']],
    ['mirror',['catalog','key','file','store']],
    ['list',['catalog','key','store']],
    ['block',['catalog','key','store','target']],
    ['review',['catalog','key','store','target']],
    ['stage',['catalog','key','store','target','confirm','out']],
  ])
  const required=commands.get(command)
  check(required,'Befehle: publish, verify, init, mirror, list, block, review, stage. Siehe docs/community.md.')
  const options=Object.fromEntries(required.map(k=>[k,{type:'string'}]))
  if(command==='publish') Object.assign(options,{days:{type:'string'},listings:{type:'string'},module:{type:'string',multiple:true},recall:{type:'string',multiple:true}})
  const {values,tokens}=parseArgs({args,options,tokens:true})
  const single=tokens.filter(t=>t.kind==='option'&&!options[t.name].multiple).map(t=>t.name)
  check(distinct(single) && required.every(k=>values[k]),'Option fehlt oder ist doppelt. Siehe docs/community.md.')
  return operate(command,values)
}

try {console.log(JSON.stringify(run(process.argv.slice(2)),null,2))}
catch(e) {
  console.error(e instanceof Failure?e.message:e instanceof z.ZodError?'Ungültiger Verzeichnis- oder Manifestvertrag.':
    e.code==='EEXIST'?'Ziel existiert bereits oder der Spiegel ist gesperrt.':'Datei, Schlüssel, Optionen und Verzeichnisformat prüfen.')
  process.exitCode=1
}
