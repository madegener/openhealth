// SPDX-License-Identifier: AGPL-3.0-only
// One format and verification path for the offline tool and the practice server.
import {createHash, createPublicKey, verify, type KeyObject} from 'node:crypto'
import {closeSync,constants,fstatSync,openSync,readSync} from 'node:fs'
import {join} from 'node:path'
import {z} from 'zod'
import {moduleManifest,type ModuleManifest} from '../../shared/modules.js'
import {profile,name} from '../profile-format.js'

const mib=1024*1024
const day=86400000
const sha256=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const bytes=(value:unknown)=>Buffer.from(JSON.stringify(value)+'\n')
const handle=z.string().regex(/^[a-z][a-z0-9-]{0,62}$/)
const version=z.string().max(32).regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)
const target=z.string().refine(value=>{
  const [id,v,...extra]=value.split('@')
  return !extra.length && handle.safeParse(id).success && version.safeParse(v).success
})
const hash=z.string().regex(/^[a-f0-9]{64}$/)
const distinct=(items:string[])=>new Set(items).size===items.length
const restrictions=z.array(target).max(8192).refine(distinct)
const metadata={
  id:handle,version,maintainedUntil:z.iso.date(),
  compatible:z.array(z.string().max(20).regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/)).min(1).max(24).refine(distinct),
}
const listing=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.enum(['module','form']),...metadata}),
  z.strictObject({kind:z.literal('profile'),...metadata,name,author:name,source:name,profile}),
])
const signed=z.strictObject({
  format:z.literal('openhealth-community-v1'),catalog:handle,revision:z.int().positive(),
  issued:z.int().positive(),expires:z.int().positive(),
  modules:z.array(moduleManifest).max(32).refine(items=>distinct(items.map(m=>m.id))),
  recalls:restrictions,
  listings:z.array(listing).max(32).refine(items=>distinct(items.map(m=>m.id))).optional(),
}).refine(value=>value.listings?.every(item=>{
  const module=value.modules.find(m=>m.id===item.id)
  return item.kind==='profile'?!module:module?.version===item.version
}) ?? true)

// Keep the publisher, CLI mirror and application on the same content hash.
// Maintenance declarations can evolve separately from immutable packages.
function packages(payload:z.infer<typeof signed>) {
  const modules=payload.modules.map(m=>({id:m.id,version:m.version,sha256:sha256(Buffer.from(JSON.stringify(m)))}))
  const profiles=(payload.listings??[]).flatMap(item=>item.kind==='profile'
    ?[{id:item.id,version:item.version,sha256:sha256(Buffer.from(JSON.stringify(item.profile)))}]:[])
  return [...modules,...profiles]
}
const envelope=z.strictObject({signed,signature:z.string().regex(/^[a-f0-9]{128}$/)})
const state=z.strictObject({
  format:z.literal('openhealth-mirror-v1'),anchor:hash,current:envelope,
  highest:z.array(z.strictObject({id:handle,version,sha256:hash})).max(8192)
    .refine(items=>distinct(items.map(m=>m.id))),
  recalls:restrictions,blocks:restrictions,
})
const ref=(m:ModuleManifest)=>m.id+'@'+m.version

class Failure extends Error {}
function check(ok:unknown,message:string):asserts ok {
  if(!ok) throw new Failure(message)
}

function read(path:string,max:number,privateFile=false) {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try {
    const file=fstatSync(fd)
    check(file.isFile() && file.size>0 && file.size<=max,'Datei fehlt, ist leer oder zu groß.')
    if(privateFile) check(!(file.mode&0o077),'Private Datei benötigt Modus 0600.')
    const content=Buffer.alloc(file.size+1)
    check(readSync(fd,content)===file.size,'Datei während der Prüfung verändert.')
    return content.subarray(0,file.size)
  } finally {closeSync(fd)}
}

// Reject ambiguous duplicate keys, alternate encodings and extra fields.
// Only the exact bytes emitted by this format's publisher are accepted.
function decode<T>(raw:Buffer,schema:z.ZodType<T>) {
  const obj=schema.parse(JSON.parse(raw.toString('utf8')))
  check(bytes(obj).equals(raw),'Unerwartetes Dateiformat oder doppelte Schlüssel.')
  return obj
}

function publicKey(path:string) {
  const pem=read(path,4096)
  check(pem.toString('utf8').startsWith('-----BEGIN PUBLIC KEY-----'),'Separaten öffentlichen Schlüssel angeben.')
  const key=createPublicKey(pem)
  check(key.asymmetricKeyType==='ed25519','Ed25519-Schlüssel erforderlich.')
  return key
}

const fingerprint=(key:KeyObject)=>sha256(key.export({format:'der',type:'spki'}))

export function readMirror(dir:string,digest:string|undefined,allowExpired=false) {
  const raw=read(join(dir,'mirror.json'),12*mib)
  check(sha256(raw)===digest,'Der lokale Spiegel wurde seit der Freigabe verändert.')
  const {state:mirror,checksum}=decode(raw,z.strictObject({state,checksum:hash}))
  check(sha256(bytes(mirror))===checksum,'Lokaler Spiegel beschädigt.')
  const key=publicKey(join(dir,'publisher.pub'))
  check(fingerprint(key)===mirror.anchor,'Der öffentliche Prüfschlüssel passt nicht zum Spiegel.')
  validate(mirror.current,key,mirror.current.signed.catalog,allowExpired)
  return mirror
}

function eligibleForCommunity(m:ModuleManifest,builtins:{has:(id:string)=>boolean}) {
  if (builtins.has(m.id)) return 'Mitgelieferte Modulkennung.'
  const fields=['id','name','version','author','publication','description','kind','apiVersion','permissions','dependencies','forms','explicitAccess']
  if (m.kind!=='declarative' || m.apiVersion!==1 || !m.publication ||
      !m.permissions.includes('entries:read') || m.dependencies.length || m.forms.some(f=>f.output) ||
      Object.keys(m).some(key=>!fields.includes(key))) return 'Nur eigenständige veröffentlichte Formulare der API 1 ohne Sonderprofil oder Ausgabe.'
  if (bytes(m).length>128*1024) return 'Manifest zu groß.'
}

function validate(item:z.infer<typeof envelope>,key:KeyObject,catalog:string,allowExpired=false) {
  const payload=item.signed
  check(verify(null,bytes(payload),key,Buffer.from(item.signature,'hex')),'Signaturprüfung fehlgeschlagen.')
  check(payload.catalog===catalog,'Anderes Verzeichnis.')
  check(payload.expires>payload.issued && payload.expires-payload.issued<=90*day,'Ungültige Gültigkeitsdauer.')
  check(payload.issued<=Date.now(),'Ausstellungszeit liegt in der Zukunft.')
  if(!allowExpired) check(payload.expires>Date.now(),'Verzeichnis abgelaufen. Aktuellen Stand spiegeln.')
}

export { mib,day,sha256,bytes,target,hash,distinct,signed,envelope,state,ref,Failure,check,read,decode,publicKey,fingerprint,validate,eligibleForCommunity,packages }
