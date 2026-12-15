import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import type {MarketplaceReview,MarketSnapshot,MarketSource} from '../shared/marketplace.js'
import {administrativeActor,syncAccess} from './access.js'
import {requireOwner} from './coverage-admin.js'
import {requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,requirePermission,snapshotTransaction,transaction} from './helpers.js'
import {configuration,conflict,coreVersion,failure,handle,inspect,pending,register,restriction,save,unsupported,
  type Registry,type Source} from './marketplace-store.js'
import {listModules,readCatalog,transition} from './modules/catalog.js'
import {eligibleForCommunity,hash} from './modules/community-format.js'

const catalog=readCatalog()
const choice=z.strictObject({source:handle,revision:z.int().nonnegative(),confirmed:z.literal(true)})
const consent=choice.extend({digest:hash})
const select=consent.extend({id:handle,sha256:hash})
const stale=()=>new ApiError(409,'Stand geändert. Marktplatz neu laden und erneut prüfen.')

function summary({digest,revision,expires,recalls,blocks}:Source):MarketSnapshot {
  return {digest,revision,expires,recalls,blocks}
}

function examine(registry:Registry) {
  const pins=configuration()
  const ids=new Set([...registry.sources,...pins].map(s=>s.id))
  return [...ids].map(id=>{
    const local=registry.sources.find(s=>s.id===id)
    const pin=pins.find(s=>s.id===id)
    const identity=local??pin!
    const view:MarketSource={id,anchor:identity.anchor,catalog:identity.catalog,
      local:local && summary(local),paused:!!local?.paused,offers:[]}
    let candidate:ReturnType<typeof inspect>|undefined
    let recovery:Source|undefined
    if(!pin) {
      view.error='Quelle nicht mehr eingerichtet.'
      if(local?.requiresReview) view.recoveryError='Getrennte Sperrliste zur Wiederherstellung fehlt.'
    }
    else {
      if(local && pending(pin,local)) {
        try {
          recovery=inspect(pin,local,true).source
          view.recovery=summary(recovery)
        } catch(e) {view.recoveryError=failure(e)}
      }
      try {
        candidate=inspect(pin,local)
        view.candidate=summary(candidate.source)
      } catch(e) {view.error=failure(e)}
    }
    return {view,local,candidate,recovery}
  })
}
async function review(db:PoolClient,data:Registry):Promise<MarketplaceReview> {
  const mirrors=examine(data)
  const modules=await listModules(db,catalog)
  const sources=mirrors.flatMap(m=>m.candidate?.source??m.local??[])
  for(const {view,candidate,local,recovery} of mirrors) {
    const source=candidate?.source??local
    if(!source) continue
    const saved=data.installed.filter(m=>m.source===view.id)
    const offers=[...source.offers]
    for(const entry of saved) {
      if(!offers.some(p=>p.id===entry.id && p.version===entry.version)) offers.push(entry.offer)
    }
    for(const offer of offers) {
      const current=candidate?.source.offers.some(m=>m.id===offer.id && m.version===offer.version)
      const manifest=current?candidate?.contents.modules.find(m=>m.id===offer.id):undefined
      const listing=current?candidate?.contents.listings?.find(p=>p.id===offer.id):undefined
      const profile=listing?.kind==='profile'?listing.profile:undefined
      const conflicts=conflict(source,offer.id,sources)
      const m=modules.find(m=>m.id===offer.id)
      const installed=saved.some(entry=>entry.id===offer.id && entry.version===offer.version) && m?.installed
        ?{active:m.active,version:m.version}:undefined
      const blocked=restriction(recovery??source,offer) || restriction(source,offer) ||
        (view.recovery || view.recoveryError?'Zuerst die getrennte Sperrliste abgleichen.':undefined) ||
        (conflicts.length?'Herausgeberkonflikt mit '+conflicts.join(', ')+'.':undefined) ||
        unsupported(offer) || view.error || (!current?'Nicht mehr angeboten.':undefined) ||
        (source.expires<=Date.now()?'Verzeichnis abgelaufen.':undefined) ||
        (manifest && eligibleForCommunity(manifest,catalog)) ||
        (m && !installed?'Kennung bereits lokal vergeben.':undefined) ||
        (view.paused?'Verzeichnis pausiert.':undefined) ||
        (local?.digest!==source.digest?'Stand zuerst übernehmen.':undefined) ||
        (installed?'Bereits installiert.':undefined)
      view.offers.push({...offer,...(blocked?{}:{manifest,profile}),installed,conflicts,blocked})
    }
  }
  return {version:coreVersion(),revision:data.revision,sources:mirrors.map(m=>m.view)}
}

// An explicit recall also stops active dependants, in dependency order.
// All changes either commit together or leave the previous state intact.
async function archive(db:PoolClient,actor:string,data:Registry,source:Source) {
  const modules=await listModules(db,catalog)
  const stopped:string[]=[]
  async function stop(id:string) {
    const module=modules.find(m=>m.id===id && m.active)
    if(!module) return
    module.active=false
    for(const m of modules) if(m.active && m.dependencies.some(d=>d.id===id)) await stop(m.id)
    await transition(db,catalog,id,'deactivate',actor)
    stopped.push(id)
  }
  for(const item of data.installed) {
    if(item.source===source.id && (source.paused || restriction(source,item))) await stop(item.id)
  }
  return stopped
}

export function marketplaceRouter(pool:Pool) {
  const router=Router()
  router.use('/marketplace',requireFeature('marketplace'),requirePermission('core.modules.install'),(req,_res,next)=>{
    requireOwner(req.user)
    next()
  })
  router.get('/marketplace',async(req,res)=>{
    const data=await snapshotTransaction(pool,async db=>review(db,await register(db)))
    await checkReadSession(pool,req)
    res.json(data)
  })
  for(const action of ['sync','pause','reconcile','install','download'] as const) {
    router.post('/marketplace/'+action,async(req,res)=>{
      const input=action==='pause'?choice.parse(req.body):
        action==='install'||action==='download'?select.parse(req.body):consent.parse(req.body)
      const result=await transaction(pool,async db=>{
        await req.pilotCheck?.(db)
        const actor=await administrativeActor(db,req,'core.modules.install')
        requireOwner(actor)
        await db.query('LOCK TABLE module_installations IN SHARE ROW EXCLUSIVE MODE')
        const data=await register(db)
        if(data.revision!==input.revision) throw stale()
        const local=data.sources.find(s=>s.id===input.source)
        if(action==='install' || action==='download') {
          const pick=select.parse(input)
          const market=await review(db,data)
          const source=market.sources.find(s=>s.id===pick.source)
          const offer=source?.offers.find(m=>m.id===pick.id && m.sha256===pick.sha256)
          if(!offer || !local || source?.candidate?.digest!==pick.digest) throw stale()
          if(offer.blocked) throw new ApiError(409,offer.blocked)
          if(action==='download') {
            if(!offer.profile) throw stale()
            await audit(db,actor.id,'marketplace.downloaded',offer.id+'.'+offer.sha256)
            return offer.profile
          }
          if(!offer.manifest) throw stale()
          const selected=local.offers.find(m=>m.id===offer.id && m.sha256===pick.sha256)
          if(!selected) throw stale()
          data.installed.push({id:selected.id,version:selected.version,sha256:selected.sha256,offer:selected,source:local.id})
          await save(db,data)
          const module=await transition(db,new Map(catalog).set(offer.id,offer.manifest),offer.id,'install',actor.id)
          await audit(db,actor.id,'module.imported',offer.id+'.'+offer.sha256)
          await audit(db,actor.id,'marketplace.installed',offer.id+'.'+local.digest)
          await syncAccess(db,false)
          return module
        }
        let source:Source
        if(action==='pause') {
          if(!local || local.paused) throw stale()
          source={...local,paused:true}
        } else {
          const found=examine(data).find(s=>s.view.id===input.source)
          const next=action==='sync'?found?.candidate?.source:found?.recovery
          if(!found || !next || next.digest!==consent.parse(input).digest) throw stale()
          if(action==='sync' && (found.view.recovery || found.view.recoveryError))
            throw new ApiError(409,'Zuerst die getrennte Sperrliste abgleichen.')
          if(!local && (data.sources.length>=8 || data.sources.some(s=>s.anchor===next.anchor && s.catalog===next.catalog)))
            throw new ApiError(409,'Verzeichnis schon registriert oder acht Quellen erreicht.')
          source=action==='sync'?{...next,paused:false}:next
        }
        data.sources=[...data.sources.filter(s=>s.id!==source.id),source]
        const stopped=await archive(db,actor.id,data,source)
        await save(db,data)
        await audit(db,actor.id,action==='pause'?'marketplace.paused':action==='sync'?'marketplace.synced':'marketplace.reconciled',
          source.id+'.'+source.digest)
        return {revision:data.revision,stopped}
      })
      res.status(action==='install'?201:200).json(result)
    })
  }
  return router
}
