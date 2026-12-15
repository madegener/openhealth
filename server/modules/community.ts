import {Router} from 'express'
import {z} from 'zod'
import type {Pool,PoolClient} from 'pg'
import type {CommunityReview} from '../../shared/community.js'
import {moduleManifest,type ModuleManifest} from '../../shared/modules.js'
import {administrativeActor,syncAccess} from '../access.js'
import {requireOwner} from '../coverage-admin.js'
import {ApiError,audit,checkReadSession,requirePermission,transaction} from '../helpers.js'
import {assertSupported,inspectModule,listModules,manifestHash,transition} from './catalog.js'
import {bytes,eligibleForCommunity,Failure,hash,readMirror,ref,sha256} from './community-format.js'

type Catalog=Map<string,ModuleManifest>

// Only the operator's read-only copy of the CLI mirror and separate public
// key can be used. No paths, publisher keys or manifests come from the client.
function verifiedMirror() {
  const dir=process.env.OPENHEALTH_COMMUNITY_DIR
  if (!dir) throw new ApiError(409,'Kein lokales Community-Verzeichnis eingerichtet.')
  try {
    const digest=process.env.OPENHEALTH_COMMUNITY_SHA256!
    const mirror=readMirror(dir,digest)
    const {catalog,revision,expires,modules}=mirror.current.signed
    return {mirror,modules,header:{catalog,revision,expires,anchor:mirror.anchor,digest}}
  } catch(e) {
    throw new ApiError(409,e instanceof Failure?e.message:'Verzeichnis oder öffentlicher Schlüssel konnte nicht geprüft werden.')
  }
}

function rights(m:ModuleManifest) {
  return m.forms.flatMap(form=>m.permissions.map(permission=>form.id+'.'+permission.slice(8)))
}

function blocked(snapshot:ReturnType<typeof verifiedMirror>,m:ModuleManifest,catalog:Catalog) {
  const {mirror}=snapshot
  const high=mirror.highest.find(item=>item.id===m.id)
  if (!high || high.version!==m.version || high.sha256!==manifestHash(m)) return 'Versionsnachweis fehlt oder weicht ab.'
  if (mirror.recalls.includes(ref(m)) || mirror.current.signed.recalls.includes(ref(m))) return 'Zurückgerufen.'
  if (mirror.blocks.includes(ref(m))) return 'Lokal gesperrt.'
  return eligibleForCommunity(m,catalog)
}

function provenance(id:string,digest:string,anchor:string,catalog:string) {
  // Preserve the module prefix and keep the audit reference below 150 characters.
  return id+'.'+sha256(bytes([digest,anchor,catalog]))
}

export async function checkCommunityActivation(db:PoolClient,catalog:Catalog,id:string) {
  const {rows:[receipt]}=await db.query(`SELECT m.manifest,a.entity_id FROM module_installations m
    JOIN audit_log a ON a.action='module.community' AND split_part(a.entity_id,'.',1)=m.id
    WHERE m.id=$1 ORDER BY a.chain_position DESC LIMIT 1`,[id])
  if(!receipt) return
  const snapshot=verifiedMirror()
  const manifest=moduleManifest.parse(receipt.manifest)
  const current=snapshot.modules.find(m=>m.id===id)
  const {anchor,catalog:name}=snapshot.header
  if(!current || receipt.entity_id!==provenance(id,manifestHash(manifest),anchor,name) ||
    manifestHash(current)!==manifestHash(manifest) || blocked(snapshot,current,catalog))
    throw new ApiError(409,'Die installierte Fassung ist im geprüften Verzeichnis nicht mehr freigegeben.')
}

const confirm=z.strictObject({id:z.string().regex(/^[a-z][a-z0-9-]{0,62}$/),digest:hash,sha256:hash,confirmed:z.literal(true)})

export function communityRouter(pool:Pool,catalog:Catalog) {
  const router=Router()
  const install=requirePermission('core.modules.install')
  router.get('/community',install,async(req,res)=>{
    requireOwner(req.user)
    const snapshot=verifiedMirror()
    const modules=await listModules(pool,catalog)
    const result:CommunityReview={...snapshot.header,items:snapshot.modules.map(manifest=>{
      const current=modules.find(m=>m.id===manifest.id && m.installed)
      const before=current?rights(current):[]
      const after=rights(manifest)
      const inspection=inspectModule(manifest,'offline',modules,true)
      return {manifest,sha256:inspection.sha256,installed:current?.version,
        blocked:blocked(snapshot,manifest,catalog) ?? inspection.blocked,
        added:after.filter(p=>!before.includes(p)),removed:before.filter(p=>!after.includes(p))}
    })}
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post('/community/install',install,async(req,res)=>{
    const choice=confirm.parse(req.body)
    const info=await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      const actor=await administrativeActor(db,req,'core.modules.install')
      requireOwner(actor)
      await db.query('LOCK TABLE module_installations IN SHARE ROW EXCLUSIVE MODE')
      const snapshot=verifiedMirror()
      const m=snapshot.modules.find(m=>m.id===choice.id)
      if(!m || snapshot.header.digest!==choice.digest || manifestHash(m)!==choice.sha256)
        throw new ApiError(409,'Paket oder Spiegel hat sich geändert. Bitte erneut prüfen.')
      const reason=blocked(snapshot,m,catalog) ?? inspectModule(m,'offline',await listModules(db,catalog),true).blocked
      if(reason) throw new ApiError(409,reason)
      assertSupported(m)
      const saved=await transition(db,new Map(catalog).set(m.id,m),m.id,'install',actor.id)
      await audit(db,actor.id,'module.imported',m.id+'.'+choice.sha256)
      await audit(db,actor.id,'module.community',provenance(m.id,choice.sha256,snapshot.header.anchor,snapshot.header.catalog))
      await syncAccess(db,false)
      return saved
    })
    res.status(201).json(info)
  })
  return router
}
