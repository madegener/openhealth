import {createHash, createHmac, randomUUID, timingSafeEqual} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {Router, type Request} from 'express'
import type {Pool, PoolClient} from 'pg'
import {z} from 'zod'
import {importKinds, type ImportCount, type ImportItem, type ImportKind, type ImportReport} from '../shared/import.js'
import {administrativeActor} from './access.js'
import {requireOwner} from './coverage-admin.js'
import {indexKey, readJson, sealJson} from './data-protection.js'
import {ApiError, audit, checkReadSession, previewChanges, requirePermission, transaction} from './helpers.js'
import {hash, sourceId, transfer, type Known, type Target} from './import-entries.js'
import {writeOnce} from './operations.js'

const dataSchema=z.strictObject({
  format:z.literal('openhealth-lab/1'), source:sourceId, synthetic:z.literal(true),
  records:z.array(z.unknown()).min(1).max(200),
})
type Source=z.infer<typeof dataSchema>
const preview=z.strictObject({data:dataSchema})
const commit=preview.extend({token:hash, confirmed:z.literal(true)})
const header=z.object({key:sourceId,kind:z.enum(importKinds)})

// Order of record fields is immaterial. Order of records is significant:
// references point only to prior, unambiguous rows of this same package.
function canonical(value:unknown,depth=0):unknown {
  if (depth>12) throw new ApiError(400,'Datei zu tief verschachtelt. Exportformat prüfen.')
  if (Array.isArray(value)) return value.map(v=>canonical(v,depth+1))
  if (value && typeof value==='object') {
    return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0)
      .map(([k,v])=>[k,canonical(v,depth+1)]))
  }
  return value
}
function fingerprint(value:unknown) {
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex')
}

type Saved={source:string,key:string,fingerprint:string}
type Existing={fingerprint:string,target:Target}

async function history(db:PoolClient,source:string) {
  const prior=new Map<string,Existing>()
  const {rows}=await db.query(`SELECT DISTINCT ON (target_id) id,kind,target_id,patient_id,protected_data
    FROM import_records WHERE target_id IS NOT NULL ORDER BY target_id,created_at,id`)
  for (const row of rows) {
    const saved=readJson<Saved>('import/'+row.id,row.protected_data)
    if (saved.source===source) {
      prior.set(saved.key,{fingerprint:saved.fingerprint,target:{id:row.target_id,kind:row.kind,patient:row.patient_id}})
    }
  }
  return prior
}

function describe(raw:unknown,n:number):ImportItem {
  const parsed=header.safeParse(raw)
  if (parsed.success) return {row:n,...parsed.data,status:'ready',message:'Eindeutig zugeordnet.'}
  const partial=z.object({key:sourceId.optional().catch(undefined),kind:z.enum(importKinds).catch('unknown')}).safeParse(raw)
  return {row:n,key:partial.data?.key ?? '#'+n,kind:partial.data?.kind ?? 'unknown',
    status:'error',message:'Kennung oder Satzart ungültig. Eindeutigen Schlüssel und Format prüfen.'}
}

function explain(error:unknown,item:ImportItem) {
  if (error instanceof ApiError && [400,404,409].includes(error.status)) {
    if ((error.current as {kind?:string}|undefined)?.kind==='duplicates') {
      item.status='duplicate'
      item.message='Ähnliche Stammdaten gefunden. Identität separat klären und Quelle berichtigen.'
    } else {
      item.status='error'
      item.message=error.message+' Quelle und Ziel prüfen.'
    }
  } else if (error instanceof z.ZodError) {
    item.status='error'
    const issue=error.issues[0]
    const path=issue.path.join('.')
    item.message=issue.code==='unrecognized_keys' ? 'Unbekannte Felder. Feldzuordnung prüfen.' :
      (path ? 'Feld „'+path+'“ ungültig.' : 'Unbekannte Satzart.')+' Format und Pflichtangaben prüfen.'
  } else throw error
}

async function totals(db:PoolClient) {
  const {rows:[result]}=await db.query<Record<ImportKind,number>>(`SELECT
    (SELECT count(*)::int FROM patients) AS patient,
    (SELECT count(*)::int FROM appointments) AS appointment,
    (SELECT count(*)::int FROM chart_entries) AS entry,
    (SELECT count(*)::int FROM chart_documents) AS document,
    (SELECT count(*)::int FROM module_entries) AS module,
    0 AS unknown`)
  return result
}

async function apply(db:PoolClient,req:Request,data:Source,approved?:string):Promise<ImportReport> {
  const digest=fingerprint(data)
  const run=randomUUID()
  const before=await totals(db)
  const prior=await history(db,data.source)
  const known:Known=new Map()
  const items=data.records.map((v,i)=>describe(v,i+1))
  const frequencies=new Map<string,number>()
  for (const item of items) frequencies.set(item.key,(frequencies.get(item.key) ?? 0)+1)
  for (const item of items) {
    if (item.status==='error') continue
    const raw=data.records[item.row-1]
    if (item.kind==='document') {
      const file=z.object({sha256:hash}).safeParse(raw)
      if (file.success) item.sha256=file.data.sha256
    }
    const old=prior.get(item.key)
    if (frequencies.get(item.key)!>1) {
      item.status='duplicate'
      item.message='Kennung kommt mehrfach in der Quelle vor. Alle Vorkommen und ihre Verweise berichtigen.'
    } else if (old && old.fingerprint!==fingerprint(raw)) {
      item.status='error'
      item.message='Bereits übernommene Kennung mit geändertem Inhalt. Unterschiede manuell abgleichen.'
    } else if (JSON.stringify(raw).includes('\\u0000')) {
      item.status='error'
      item.message='Unzulässiges Steuerzeichen. Quelldatei neu erzeugen.'
    } else {
      try {
        const target=await transfer(db,req,raw,known,data.source,approved ? undefined : item.row,old?.target)
        known.set(item.key,target)
        if (target.verifiedSha256) item.verifiedSha256=target.verifiedSha256
        if (old || approved) {
          item.targetId=target.id
          item.patientId=target.patient
          item.status=old ? 'existing' : 'imported'
          item.message=old ? 'Bereits übernommen. Unverändert belassen.' : 'Übernommen.'
        }
        if (item.kind==='document' && !old) item.message+=' Manuelle Dokumentprüfung erforderlich.'
      } catch (error) {
        explain(error,item)
      }
    }
  }
  const after=await totals(db)
  const counts:ImportCount[]=importKinds.filter(kind=>kind!=='unknown'||items.some(i=>i.kind===kind)).map(kind=>{
    const rows=items.filter(i=>i.kind===kind)
    const added=rows.filter(i=>i.status==='ready'||i.status==='imported').length
    const deferred=rows.filter(i=>i.status==='duplicate'||i.status==='error').length
    const existing=rows.filter(i=>i.status==='existing').length
    if (before[kind]+added!==after[kind] || added+deferred+existing!==rows.length) {
      throw new ApiError(409,'Bestandszahlen haben sich geändert. Neue Vorschau erstellen.')
    }
    return {kind,source:rows.length,before:before[kind],after:after[kind],added,existing,deferred}
  })
  // Fresh row IDs are deliberately different in the dry run and commit.
  // Existing targets, source contents, assignments and projected counts
  // must still match exactly what the current session reviewed.
  const decisions=items.map(i=>i.status==='ready'||i.status==='imported' ?
    [i.row,'ready',i.verifiedSha256,known.get(i.key)?.staff] : i)
  const token=createHmac('sha256',indexKey('review')).update(JSON.stringify([
    'import/v1',req.sessionId,digest,counts,decisions,
  ])).digest('hex')
  if (approved) {
    if (!timingSafeEqual(Buffer.from(token,'hex'),Buffer.from(approved,'hex'))) {
      throw new ApiError(409,'Quelle, Zuordnung oder Bestand hat sich geändert. Vorschau erneut prüfen.')
    }
    for (const item of items) {
      const id=randomUUID()
      const {row,kind,targetId,patientId,...decision}=item
      const payload=sealJson('import/'+id,{source:data.source,digest,fingerprint:fingerprint(data.records[row-1]),...decision})
      await db.query(`INSERT INTO import_records(id,run_id,row_number,actor_id,kind,target_id,patient_id,protected_data)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[id,run,row,req.user.id,kind,targetId,patientId,payload])
    }
    const repeat=items.some(i=>i.status==='existing') && !items.some(i=>i.status==='imported')
    await audit(db,req.user.id,repeat?'import.repeated':'import.committed',run)
  }
  return {source:data.source,digest,committed:!!approved,token,counts,items}
}

export function importRouter(pool:Pool) {
  const router=Router()
  router.use('/imports',requirePermission('core.practice.manage','core.patients.read','core.patients.write',
    'core.calendar.read','core.calendar.manage','core.records.read','core.records.write',
    'core.documents.read','core.documents.write'),(req,_res,next)=>{
    requireOwner(req.user)
    next()
  })
  router.get('/imports/example',(_req,res)=>{
    res.json(dataSchema.parse(JSON.parse(readFileSync('docs/examples/umzug.json','utf8'))))
  })
  router.post('/imports/preview',async(req,res)=>{
    const {data}=preview.parse(req.body)
    // Reserve room for the review token and the confirmation flag within
    // the same 256 KiB JSON limit. Count UTF-8 bytes, not JS characters.
    const confirmed=JSON.stringify({data:canonical(data),token:'0'.repeat(64),confirmed:true})
    if (Buffer.byteLength(confirmed)>256*1024) {
      throw new ApiError(413,'Mit Bestätigung und Prüftoken überschreitet die Anfrage 256 KiB. Bitte die Quelle in kleinere Pakete aufteilen.')
    }
    const result=await transaction(pool,async db=>{
      requireOwner(await administrativeActor(db,req,'core.practice.manage'))
      const report=await previewChanges(db,()=>apply(db,req,data))
      await audit(db,req.user.id,'import.previewed',report.digest)
      return report
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post('/imports/commit',async(req,res)=>{
    const {data,token}=commit.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      requireOwner(await administrativeActor(db,req,'core.practice.manage'))
      return apply(db,req,data,token)
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  return router
}
