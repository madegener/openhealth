import {lstatSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import type {PoolClient} from 'pg'
import {z} from 'zod'
import type {MarketPackage,MarketSnapshot} from '../shared/marketplace.js'
import {moduleManifest,newerVersion,type ModuleManifest} from '../shared/modules.js'
import {readJson,sealJson} from './data-protection.js'
import {enabled} from './features.js'
import {ApiError} from './helpers.js'
import {check,distinct,Failure,hash,packages,readMirror,sha256} from './modules/community-format.js'

// The offline SDK also bundles the manifest helpers without a package.json.
// Only resolve the core version when the application actually uses the market.
let version:string|undefined
export function coreVersion():string {
  return version??=JSON.parse(readFileSync('package.json','utf8')).version as string
}
export const handle=z.string().regex(/^[a-z][a-z0-9-]{0,62}$/)
const pins=z.array(z.strictObject({id:handle,catalog:handle,anchor:hash,digest:hash.optional(),recovery:hash.optional()}))
  .max(8).refine(items=>distinct(items.map(p=>p.id)) && distinct(items.map(p=>p.anchor+'/'+p.catalog)))
export type Pin=z.infer<typeof pins>[number]
export function configuration():Pin[] {
  try {
    return pins.parse(JSON.parse(process.env.OPENHEALTH_MARKETPLACE_SOURCES??'[]'))
  } catch {
    throw new ApiError(409,'Freigaben der lokalen Verzeichnisse prüfen.')
  }
}

export interface Source extends MarketSnapshot {
  id:string
  catalog:string
  anchor:string
  paused:boolean
  issued:number
  signature:string
  reconciled?:string
  requiresReview?:boolean
  highest:ReturnType<typeof packages>
  offers:MarketPackage[]
}
interface Receipt {id:string,version:string,sha256:string,source:string,offer:MarketPackage}
export interface Registry {revision:number,sources:Source[],installed:Receipt[]}
// One encrypted, non-clinical register. All mutations share the existing
// module lifecycle lock, including the archive of revoked installations.
const key='33a4b9d1-ecb6-4d40-9f4d-766a42470101'
export async function register(db:PoolClient):Promise<Registry> {
  const {rows:[row]}=await db.query("SELECT revision,encrypted FROM extension_records WHERE feature='marketplace' AND id=$1",[key])
  if(!row) return {revision:0,sources:[],installed:[]}
  const data=readJson<Registry>('extension/'+key,row.encrypted)
  if(data.revision!==row.revision) throw new ApiError(409,'Stand des Marktplatzes ist widersprüchlich.')
  return data
}
export async function save(db:PoolClient,data:Registry) {
  const revision=data.revision++
  const encrypted=sealJson('extension/'+key,data)
  const result=revision===0
    ?await db.query("INSERT INTO extension_records(id,feature,encrypted) VALUES($1,'marketplace',$2) ON CONFLICT DO NOTHING",[key,encrypted])
    :await db.query("UPDATE extension_records SET revision=revision+1,encrypted=$2 WHERE id=$1 AND feature='marketplace' AND revision=$3",[key,encrypted,revision])
  if(!result.rowCount) throw new ApiError(409,'Stand geändert. Marktplatz neu laden.')
}
export const target=(m:{id:string,version:string})=>m.id+'@'+m.version
const union=(a:string[]|undefined,b:string[])=>[...new Set([...(a??[]),...b])]
export function restriction(source:MarketSnapshot,m:{id:string,version:string}) {
  if(source.recalls.includes(target(m))) return 'Zurückgerufen.'
  if(source.blocks.includes(target(m))) return 'Lokal gesperrt.'
}
export function unsupported(m:MarketPackage) {
  const release=coreVersion().split('.').slice(0,2).join('.')
  if(m.compatible && !m.compatible.includes(release)) return 'Mit OpenHealth '+release+' nicht kompatibel.'
  if(m.maintainedUntil && m.maintainedUntil<new Date().toISOString().slice(0,10)) return 'Pflege beendet.'
}
export function conflict(source:Source,id:string,sources:Source[]) {
  return sources.filter(s=>s.anchor!==source.anchor && s.highest.some(m=>m.id===id)).map(s=>s.id)
}

type Mirror=ReturnType<typeof readMirror>
function describe(mirror:Mirror) {
  const {modules,listings=[]}=mirror.current.signed
  return packages(mirror.current.signed).map((p):MarketPackage=>{
    const listing=listings.find(l=>l.id===p.id)
    const details={...p,maintainedUntil:listing?.maintainedUntil,compatible:listing?.compatible}
    if(listing?.kind==='profile') return {...details,kind:'profile',name:listing.name,author:listing.author,source:listing.source}
    const m=modules.find(m=>m.id===p.id)!
    return {...details,kind:listing?.kind??'module',name:m.name,author:m.author,source:m.publication?.source??'Unbekannt'}
  })
}

// The operator pins the *whole* local copy (including local blocks), while
// the publisher signs the catalog itself. Browser input never selects a path,
// a public key or an unapproved digest. Recovery uses a separate directory.
export function inspect(pin:Pin,prior:Source|undefined,recovery=false) {
  const root=recovery?process.env.OPENHEALTH_MARKETPLACE_RECOVERY_DIR:process.env.OPENHEALTH_MARKETPLACE_DIR
  const digest=recovery?pin.recovery:pin.digest
  check(root && digest,'Keine Lesekopie freigegeben.')
  const dir=join(root,pin.id)
  check(lstatSync(dir).isDirectory(),'Verzeichnis fehlt.')
  const mirror=readMirror(dir,digest,true)
  const {anchor,current}=mirror
  const {catalog,revision,issued,expires,recalls}=current.signed
  check(anchor===pin.anchor && catalog===pin.catalog && (!prior || (anchor===prior.anchor && catalog===prior.catalog)),
    'Herausgeber oder Verzeichnis weicht von der Freigabe ab.')
  check(!prior || (revision===prior.revision && prior.signature===current.signature) ||
    (revision>prior.revision && issued>=prior.issued),'Älterer oder widersprüchlicher Stand abgewiesen.')
  const high=new Map(mirror.highest.map(m=>[m.id,m]))
  const offers=describe(mirror)
  for(const p of offers) {
    const saved=high.get(p.id)
    check(saved?.version===p.version && saved.sha256===p.sha256,'Versionsnachweis fehlt oder weicht ab.')
  }
  for(const p of prior?.highest??[]) {
    const next=high.get(p.id)
    if(!next) high.set(p.id,p)
    else check(newerVersion(next.version,p.version) || (p.version===next.version && p.sha256===next.sha256),
      'Ältere oder veränderte Paketversion abgewiesen.')
  }
  const combined=union(prior?.recalls,union(mirror.recalls,recalls))
  const blocks=union(prior?.blocks,mirror.blocks)
  check(Math.max(combined.length,blocks.length,high.size)<=8192,'Verzeichnis zu groß.')
  const source:Source={id:pin.id,anchor,catalog,digest,revision,issued,expires,signature:current.signature,
    paused:prior?.paused??false,reconciled:recovery?digest:prior?.reconciled,
    highest:[...high.values()],recalls:combined,blocks,offers}
  return {source,contents:current.signed}
}
export function failure(e:unknown) {
  return e instanceof Failure?e.message:'Quelle fehlt oder ist nicht prüfbar.'
}
export function pending(pin:Pin|undefined,s:Source) {
  return !!s.requiresReview || (!!pin?.recovery && pin.recovery!==s.reconciled)
}
// A restored environment may contain old or missing mirror pins. Persist the
// hold independently of its configuration. Only inspect(...,true) can clear it.
export async function holdRestoredSources(db:PoolClient) {
  const data=await register(db)
  if(!data.sources.length) return
  for(const source of data.sources) source.requiresReview=true
  await save(db,data)
}
export function known(registry:Registry,id:string) {
  const match=(value:string)=>value.startsWith(id+'@')
  return registry.sources.some(s=>s.highest.some(m=>m.id===id) || s.recalls.some(match) || s.blocks.some(match))
}

// Used by *all* install/activation routes, including manual imports and
// practice profiles. Existing unrelated local installations stay independent.
export async function checkMarketModule(db:PoolClient,id:string,action:'install'|'activate'|'write',input?:ModuleManifest) {
  const data=await register(db)
  const saved=data.installed.find(m=>m.id===id)
  if(!saved) {
    if(action==='install' && known(data,id))
      throw new ApiError(409,'Diese Kennung ist im Marktplatz erfasst. Dort die Herkunft prüfen.')
    return
  }
  const manifest=input??moduleManifest.parse((await db.query('SELECT manifest FROM module_installations WHERE id=$1',[id])).rows[0].manifest)
  const source=data.sources.find(s=>s.id===saved.source)
  if(!source || source.paused || saved.version!==manifest.version ||
     saved.sha256!==sha256(Buffer.from(JSON.stringify(manifest))))
    throw new ApiError(409,'Fassung oder Freigabe der Quelle weicht ab.')
  const block=restriction(source,saved)
  if(block) throw new ApiError(409,block)
  const pin=configuration().find(p=>p.id===source.id)
  if(pending(pin,source)) throw new ApiError(409,'Zuerst die getrennte Sperrliste abgleichen.')
  if(pin?.digest && pin.digest!==source.digest) throw new ApiError(409,'Zuerst den neuen Verzeichnisstand prüfen.')
  // Continue offline with the last accepted snapshot. Activation always
  // requires the pinned mirror to be present and checked again.
  if(action==='write') return
  if(!enabled('marketplace') || !pin) throw new ApiError(409,'Marktplatz oder Quelle nicht eingerichtet.')
  try {
    const {source:current}=inspect(pin,source)
    const offer=current.offers.find(m=>m.id===saved.id && m.sha256===saved.sha256)
    check(offer && current.expires>Date.now(),'Fassung fehlt oder Verzeichnis abgelaufen.')
    check(!unsupported(offer),unsupported(offer)??'')
    check(!conflict(source,saved.id,data.sources).length,'Herausgeberkonflikt. Quelle prüfen.')
  } catch(e) {throw new ApiError(409,failure(e))}
}
