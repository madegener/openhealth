// SPDX-License-Identifier: AGPL-3.0-only
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {moduleManifest,newerVersion,type ModuleManifest} from '../../shared/modules.js'
import type {ReservationUpdate} from '../../shared/reservations.js'
import {administrativeActor,syncAccess} from '../access.js'
import {requireOwner} from '../coverage-admin.js'
import {ApiError,audit,checkReadSession,requirePermission,transaction} from '../helpers.js'
import {checkMarketModule} from '../marketplace-store.js'
import {isBundled,manifestHash} from './catalog.js'

const preview=z.strictObject({manifest:moduleManifest})
const apply=preview.extend({sha256:z.string().regex(/^[0-9a-f]{64}$/),confirmed:z.literal(true)})

export function reviewUpdate(old:ModuleManifest,candidate:ModuleManifest):ReservationUpdate {
  if(!old.reservations || old.id!==candidate.id) throw new ApiError(409,'Kein passendes Modul für die Platzvergabe.')
  const sha256=createHash('sha256').update(manifestHash(old)+manifestHash(candidate)).digest('hex')
  const result={from:old.version,to:candidate.version,sha256,...old.reservations,addedFields:[] as string[]}
  if(!newerVersion(candidate.version,old.version)) return {...result,blocked:'Eine neuere Fassung wählen.'}
  if(!candidate.reservations || candidate.apiVersion!==old.apiVersion ||
      !isDeepStrictEqual(old.permissions,candidate.permissions)) {
    return {...result,blocked:'Geänderte Rechte oder Schnittstellen verlangen eine gesonderte Entscheidung.'}
  }
  // Existing meanings, labels and form rights stay pinned. There is no
  // executable migration and never a grant based on author-supplied data.
  for(const form of old.forms) {
    const current=candidate.forms.find(f=>f.id===form.id)!
    if(current.name!==form.name || form.fields.some(field=>
        !isDeepStrictEqual(current.fields.find(f=>f.id===field.id),field)))
      return {...result,blocked:'Bisherige Felder und Bezeichnungen müssen erhalten bleiben.'}
    for(const field of current.fields) {
      if(!form.fields.some(f=>f.id===field.id)) result.addedFields.push(field.label)
    }
  }
  if(!candidate.publication?.changes.some(c=>c.version===old.version))
    return {...result,blocked:'Die installierte Fassung fehlt im Versionsverlauf.'}
  return result
}

async function prepare(db:PoolClient,id:string,candidate:ModuleManifest) {
  if(isBundled(id)) throw new ApiError(409,'Für diese Kennung das Programmpaket verwenden.')
  if(Buffer.byteLength(JSON.stringify(candidate))>128*1024) throw new ApiError(413,'Manifest zu groß.')
  const {rows:[row]}=await db.query('SELECT manifest FROM module_installations WHERE id=$1 FOR SHARE',[id])
  if(!row) throw new ApiError(404,'Modul nicht installiert.')
  const old=moduleManifest.parse(row.manifest)
  await checkMarketModule(db,id,'install',candidate)
  const review=reviewUpdate(old,candidate)
  const dependencies=await db.query(`SELECT 1 FROM module_installations
    WHERE manifest->'dependencies' @> $1::jsonb`,[JSON.stringify([{id}])])
  if(dependencies.rowCount) review.blocked='Ein installiertes Modul benötigt die bisherige Version.'
  const next=review.blocked?old:moduleManifest.parse({...candidate,reservations:old.reservations})
  if(Buffer.byteLength(JSON.stringify(next))>128*1024) review.blocked='Lokale Fassung zu groß.'
  return {review,next}
}

export function reservationUpdateRouter(pool:Pool) {
  const router=Router()
  const install=requirePermission('core.modules.install')
  router.post('/:id/reservations/preview',install,async(req,res)=>{
    requireOwner(req.user)
    const {manifest}=preview.parse(req.body)
    const result=await transaction(pool,async db=>(await prepare(db,req.params.id,manifest)).review)
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post('/:id/reservations/upgrade',install,async(req,res)=>{
    const {manifest,sha256}=apply.parse(req.body)
    const {id}=req.params
    await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      const actor=await administrativeActor(db,req,'core.modules.install')
      requireOwner(actor)
      await db.query('LOCK TABLE module_installations IN SHARE ROW EXCLUSIVE MODE')
      const {review,next}=await prepare(db,id,manifest)
      if(review.blocked || review.sha256!==sha256) throw new ApiError(409,review.blocked??'Fassung geändert. Erneut prüfen.')
      await db.query('UPDATE module_installations SET manifest=$2 WHERE id=$1',[id,next])
      await audit(db,actor.id,'module.imported',id+'.'+manifestHash(next))
      await audit(db,actor.id,'module.upgraded',id+'.'+next.version)
      await syncAccess(db,false,actor.id)
    })
    res.status(204).end()
  })
  return router
}
