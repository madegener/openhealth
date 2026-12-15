import {createHmac,timingSafeEqual} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {hostReport,initialPlan,plan,type Maintenance,type Diagnostic,type Recipient} from '../shared/maintenance.js'
import {administrativeActor} from './access.js'
import {requireOwner} from './coverage-admin.js'
import {indexKey,readJson,sealJson} from './data-protection.js'
import {requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,requirePermission} from './helpers.js'
import {writeOnce} from './operations.js'

const id='83b8af6a-f472-490d-b27b-3ee0c85d0400'
const version:string=JSON.parse(readFileSync('package.json','utf8')).version
const revision=z.int().nonnegative()
const update=z.strictObject({revision,plan,report:hostReport.nullable()})
const request=z.strictObject({revision,recipient:z.enum(['internal','partner','vendor'])})
const confirmation=request.extend({confirmed:z.literal(true),token:z.string().regex(/^[0-9a-f]{64}$/),until:z.int()})

async function state(db:Pool|PoolClient):Promise<Maintenance> {
  const {rows:[row]}=await db.query("SELECT revision,encrypted FROM extension_records WHERE id=$1 AND feature='maintenance'",[id])
  return row?{...readJson<Omit<Maintenance,'revision'>>('extension/'+id,row.encrypted),revision:row.revision}:
    {revision:0,report:null,plan:initialPlan}
}
async function current(db:PoolClient,req:Request,revision:number) {
  requireOwner(await administrativeActor(db,req,'core.practice.manage'))
  const saved=await state(db)
  if(saved.revision!==revision) throw new ApiError(409,'Wartungsstand geändert. Bitte neu laden.')
  return saved
}
// This is the entire support format. Neither inventory text nor identifiers,
// timestamps, hostnames, file paths or logs are ever part of this projection.
function diagnostic(data:Maintenance,recipient:Recipient):Diagnostic {
  const r=data.report
  if(!r) throw new ApiError(409,'Zuerst einen Betriebsbericht einlesen und speichern.')
  return {format:'openhealth-support/1',version,recipient,mode:r.mode,warnings:r.warnings,errors:r.errors,
    lastRunOk:r.lastRunOk,replica:r.replica,restoreChecked:!!r.restore}
}
function receipt(req:Request,packet:Diagnostic,revision:number,until:number) {
  return createHmac('sha256',indexKey('review')).update(JSON.stringify(['support',req.user.id,req.sessionId,packet,revision,until])).digest()
}

export function maintenanceRouter(pool:Pool) {
  const router=Router()
  router.use('/maintenance',requireFeature('maintenance'),requirePermission('core.practice.manage'),(req,_res,next)=>{
    requireOwner(req.user)
    next()
  })
  router.get('/maintenance',async(req,res)=>{
    const data=await state(pool)
    await checkReadSession(pool,req)
    res.json(data)
  })
  router.post('/maintenance',async(req,res)=>{
    const input=update.parse(req.body)
    res.json(await writeOnce(req,pool,async db=>{
      const {report:old}=await current(db,req,input.revision)
      const r=input.report
      if(old && r && (old.project!==r.project || old.mode!==r.mode) && !r.restore)
        throw new ApiError(409,'Geändertes Projekt. Bitte einen eigenen Wiederanlauf nachweisen.')
      if(old && (!r || r.checkedAt<old.checkedAt || (old.restore && (!r.restore ||
        r.restore.restoredAt<old.restore.restoredAt)) || (old.backupAt && (!r.backupAt || r.backupAt<old.backupAt)))) {
        throw new ApiError(409,'Ein älterer oder fehlender Nachweis kann den bisherigen Stand nicht ersetzen.')
      }
      const encrypted=sealJson('extension/'+id,{plan:input.plan,report:r})
      const {rows:[next]}=await db.query(`INSERT INTO extension_records(id,feature,encrypted) VALUES($1,'maintenance',$2)
        ON CONFLICT(id) DO UPDATE SET revision=extension_records.revision+1,encrypted=excluded.encrypted
        WHERE extension_records.feature='maintenance' RETURNING revision`,[id,encrypted])
      if(!next) throw new ApiError(409,'Wartungsstand nicht verfügbar.')
      await audit(db,req.user.id,'maintenance.saved',id)
      return {...input,revision:next.revision}
    }))
  })
  router.post('/maintenance/preview',async(req,res)=>{
    const {revision,recipient}=request.parse(req.body)
    res.json(await writeOnce(req,pool,async db=>{
      const packet=diagnostic(await current(db,req,revision),recipient)
      const until=Date.now()+5*60000
      return {packet,until,token:receipt(req,packet,revision,until).toString('hex')}
    }))
  })
  router.post('/maintenance/export',async(req,res)=>{
    const {revision,recipient,token,until}=confirmation.parse(req.body)
    const verify=async(db:PoolClient)=>{
      const packet=diagnostic(await current(db,req,revision),recipient)
      if(until<=Date.now() || !timingSafeEqual(receipt(req,packet,revision,until),Buffer.from(token,'hex')))
        throw new ApiError(409,'Vorschau nicht mehr gültig. Bitte nochmals prüfen.')
      return packet
    }
    res.json(await writeOnce(req,pool,async db=>{
      const packet=await verify(db)
      await audit(db,req.user.id,'maintenance.exported',recipient)
      return packet
    },verify))
  })
  return router
}
