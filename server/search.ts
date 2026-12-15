import {eventFor,generalDocument,readPrivate} from './document-scope.js'
import type {User} from '../shared/types.js'
import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import type {Amendment} from '../shared/archive.js'
import type {SearchHit,SearchResult} from '../shared/search.js'
import type {NewEntry} from '../shared/types.js'
import {allowedPatients} from './coverage.js'
import {readJson,sealJson} from './data-protection.js'
import {pdfExcerpt} from './document-check.js'
import {searchDocument} from './documents.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,snapshotTransaction,transaction} from './helpers.js'
import {decodePatient} from './patients.js'
import {ocrEnabled,recognize} from './search-ocr.js'

const input=z.strictObject({
  query:z.string().trim().min(3).max(120).regex(/^[^\p{Cc}\p{Cf}]+$/u),
  area:z.enum(['all','chart','documents']).default('all'),
  cursor:z.string().min(10).max(512).regex(/^[a-zA-Z0-9_-]+$/).optional(),
})
type Row={
  id:string
  patientId:string
  authorId:string
  entryId:string|null
  createdAt:string
  stamp:string
  kind:SearchHit['kind']
  protected_data:Buffer|null
}
type Position=Pick<Row,'stamp'|'kind'|'id'>

// Keyset pagination, bound to this session and exact search. Neither the text
// nor identifiers of nonmatching rows appear in URLs, logs or plaintext cursors.
function resume(context:string,cursor?:string):Position|undefined {
  if(!cursor) return
  try {return readJson<Position>(context,Buffer.from(cursor,'base64url'))}
  catch {throw new ApiError(400,'Die Suche hat sich geändert. Bitte neu starten.')}
}

function excerpt(text:string,query:string) {
  const clean=text.normalize('NFC').replace(/\s+/gu,' ').trim()
  const at=clean.toLowerCase().indexOf(query)
  if(at<0) return
  const from=Math.max(0,at-70),end=at+query.length+80
  return (from?'…':'')+clean.slice(from,end)+(end<clean.length?'…':'')
}

// The catalogue of source keys contains no free text. Read only the protected
// payloads for this bounded page. Module amendments never enter the candidate set.
async function scan(db:PoolClient,user:User,scope:string[]|null,chart:boolean,docs:boolean,query:string,after?:Position) {
  const {rows}=await db.query<Row>(`WITH candidates AS (
    SELECT 'entry' AS kind,id,patient_id,author_id,created_at,NULL::uuid AS entry_id
    FROM chart_entries WHERE $1
    UNION ALL SELECT 'amendment',id,patient_id,author_id,created_at,chart_id
    FROM amendments WHERE $1 AND chart_id IS NOT NULL
    UNION ALL SELECT 'document',id,patient_id,author_id,created_at,NULL::uuid
    FROM chart_documents WHERE $2 AND review_state='released' AND ($7 OR ${generalDocument})
  ), ordered AS MATERIALIZED (
    SELECT * FROM candidates
    WHERE ($3::uuid[] IS NULL OR patient_id=ANY($3))
      AND ($4::timestamptz IS NULL OR (created_at,id,kind)<($4,$5::uuid,$6::text))
    ORDER BY created_at DESC,id DESC,kind DESC LIMIT 257
  ) SELECT o.id,o.patient_id AS "patientId",o.author_id AS "authorId",o.entry_id AS "entryId",
    o.created_at AS "createdAt",o.created_at::text AS stamp,o.kind,
    coalesce(c.protected_data,a.protected_data) AS protected_data
    FROM ordered o
    LEFT JOIN chart_entries c ON o.kind='entry' AND c.id=o.id
    LEFT JOIN amendments a ON o.kind='amendment' AND a.id=o.id
    ORDER BY o.created_at DESC,o.id DESC,o.kind DESC`,
    [chart,docs,scope,after?.stamp,after?.id,after?.kind,readPrivate(user)])
  const matches:Array<Omit<SearchHit,'patient'>&{patientId:string}>=[]
  let bytes=0,scanned=0
  for(const row of rows) {
    // Limit memory, file verification and audit work per request. Never retain
    // a copy of the decrypted text in a global cache or a background index.
    if(scanned>=256 || matches.length>=25 || bytes>=20*1024*1024) break
    scanned++
    const {id,patientId,authorId,kind,createdAt}=row
    const base={id,patientId,kind,createdAt}
    if(kind==='entry') {
      const entry=readJson<NewEntry>(['chart',patientId,authorId,id].join('/'),row.protected_data!)
      const text=excerpt(entry.title+'\n'+entry.content,query)
      if(text) matches.push({...base,excerpt:text,title:entry.title,label:'Akteneintrag'})
    } else if(kind==='amendment') {
      const entryId=row.entryId!
      const amendment=readJson<Amendment>(['amendment',patientId,authorId,'core',entryId,id].join('/'),row.protected_data!)
      const label=amendment.kind==='correction'?'Berichtigung':'Nachtrag'
      const text=excerpt(amendment.content+'\n'+amendment.reason,query)
      if(text) matches.push({...base,entryId,excerpt:text,label,title:amendment.reason})
    } else {
      const doc=await searchDocument(db,user,patientId,id)
      bytes+=doc.bytes
      const title=doc.filename
      const lines=doc.mime==='application/pdf'?pdfExcerpt(doc.data).split('\n'):[]
      const line=lines.findIndex(text=>!!excerpt(text,query))
      const text=line>=0 ? excerpt(lines[line],query) : excerpt(title+'\n'+doc.source,query)
      if(text) matches.push({...base,title,revision:doc.revision,scope:doc.scope,label:(doc.scope?'Vertrauliches Dokument':'Dokument')+' · Version '+doc.version,
        line:line>=0?line+1:undefined,excerpt:text})
    }
  }
  const people=await db.query('SELECT id,protected_data FROM patients WHERE id=ANY($1::uuid[])',
    [[...new Set(matches.map(item=>item.patientId))]])
  const directory=new Map(people.rows.map(row=>{
    const {id,firstName,lastName,birthDate}=decodePatient(row)
    return [id,{id,firstName,lastName,birthDate}]
  }))
  const items=matches.map(({patientId,...item})=>({...item,patient:directory.get(patientId)!}))
  const last=rows[scanned-1]
  const next=last && scanned<rows.length ? {id:last.id,stamp:last.stamp,kind:last.kind} : undefined
  return {items,scanned,next}
}

export function searchRouter(pool:Pool) {
  const router=Router()
  const read=requirePermission('core.patients.read','core.records.read')
  const ocr=requirePermission('core.documents.read','core.ai.use')
  router.post('/record-search',read,async(req,res)=>{
    const {query:raw,area,cursor}=input.parse(req.body)
    const query=raw.normalize('NFC').replace(/\s+/gu,' ').toLowerCase()
    const docs=can(req.user,'core.documents.read')
    if(!docs && area==='documents') throw new ApiError(403,'Kein Zugriff auf Dokumente.')
    const context=JSON.stringify(['search',req.sessionId,query,area])
    const after=resume(context,cursor)
    const result=await snapshotTransaction<SearchResult>(pool,async db=>{
      const {items,scanned,next}=await scan(db,req.user,allowedPatients(req),area!=='documents',docs && area!=='chart',query,after)
      return {items,scanned,next:next ? sealJson(context,next).toString('base64url') : undefined}
    })
    // Never hold the scan's old snapshot while extending the shared audit chain.
    // No result leaves the server until the entire page is sealed. A document
    // can move between transactions, so lock and recheck all matching versions.
    await transaction(pool,async db=>{
      const documents=result.items.filter(i=>i.kind==='document')
      if(documents.length) {
        const rows=await db.query(`SELECT d.id FROM chart_documents d
          JOIN unnest($1::uuid[],$2::uuid[],$3::int[]) AS hit(id,pid,rev)
          ON d.id=hit.id AND d.patient_id=hit.pid AND d.revision=hit.rev
          WHERE review_state='released' AND ($4 OR ${generalDocument}) ORDER BY d.id FOR SHARE OF d`,
          [documents.map(i=>i.id),documents.map(i=>i.patient.id),documents.map(i=>i.revision),readPrivate(req.user)])
        if(rows.rowCount!==documents.length) throw new ApiError(409,'Dokument wurde geändert. Suche erneut starten.')
      }
      await audit(db,req.user.id,'search.viewed','search.'+area)
      for(const item of result.items) {
        const action=item.scope?'confidential.matched':'search.matched'
        await audit(db,req.user.id,action,item.id,item.patient.id)
      }
    })
    await checkReadSession(pool,req)
    res.json(result)
  })

  router.get('/ai/ocr',read,ocr,(_req,res)=>{res.json({enabled:ocrEnabled()})})
  router.post('/patients/:patientId/ai/ocr',read,ocr,async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    const {id,page,revision}=z.strictObject({
      id:identifier,page:z.int().min(1).max(999),revision:z.int().positive(),confirmed:z.literal(true),
    }).parse(req.body)
    const doc=await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      const doc=await searchDocument(db,req.user,patient,id)
      if(revision!==doc.revision) throw new ApiError(409,'Dokument wurde geändert. Bitte neu laden.')
      if(page!==1 && doc.mime!=='application/pdf') throw new ApiError(400,'Bilder haben nur eine Seite.')
      if(!ocrEnabled()) throw new ApiError(503,'Die lokale Texterkennung ist nicht eingerichtet.')
      await audit(db,req.user.id,eventFor(doc.scope,'ocr.requested'),id+'.'+page,patient)
      return doc
    })
    await checkReadSession(pool,req)
    const result=await recognize(doc.data,page)
    // Do not hold database locks during inference. Reassignment, role changes
    // and expiry must also take effect while the service was working.
    await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      if(!(await db.query(`SELECT 1 FROM chart_documents WHERE patient_id=$1 AND id=$2 AND revision=$3
          AND review_state='released' FOR SHARE`,[patient,id,revision])).rowCount)
        throw new ApiError(409,'Dokument wurde geändert. Bitte neu laden.')
      await audit(db,req.user.id,eventFor(doc.scope,'ocr.viewed'),id+'.'+page,patient)
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  return router
}
