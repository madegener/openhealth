import {createHash,randomUUID} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import type {ReportResult,ReportSource} from '../shared/ai-report.js'
import {protocolFields,type ProtocolField,type ProtocolResult} from '../shared/session-protocol.js'
import {classifyProtocol,sourceLines} from './session-protocol.js'
import type {Amendment} from '../shared/archive.js'
import type {NewEntry} from '../shared/types.js'
import {coverageScopeSql} from './coverage.js'
import {open,readJson,sealJson} from './data-protection.js'
import {pdfExcerpt} from './document-check.js'
import {generalDocument} from './document-scope.js'
import {searchDocument} from './documents.js'
import {ApiError,audit,checkReadSession,identifier,requirePatient,requirePermission,transaction} from './helpers.js'
import {writeOnce} from './operations.js'

const text=z.string().trim().min(1).regex(/^[^\0]+$/)
const sourceInput=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('note'),text:text.max(6000)}),
  z.strictObject({kind:z.literal('entry'),id:identifier}),
  z.strictObject({kind:z.literal('document'),id:identifier,revision:z.int().positive()}),
])
const generateInput=z.strictObject({confirmed:z.literal(true),source:sourceInput})
const passage=text.max(2000)
const modelOutput=z.strictObject({text:passage,quote:text.min(3).max(500)})
const acceptance=z.strictObject({
  confirmed:z.literal(true),token:z.string().regex(/^[\w-]{30,65536}$/),text:passage,revision:z.int().nonnegative(),
})
type Review={source:ReportSource,digest:string,text:string,expires:number,id:string,field?:ProtocolField}
const context=(req:Request,id:string,session:boolean)=>[session?'ai-session-v1':'ai-report-v1',req.user.id,req.sessionId,id].join('/')
const digest=(original:string)=>createHash('sha256').update(original).digest('hex')
const changed=()=>new ApiError(409,'Quelle oder Vorschlag nicht mehr aktuell. Bitte erneut prüfen.')
const unavailable={gap:'Quelle fehlt oder ist nicht freigegeben. Die Passage bleibt offen.'}

// Scope can expire during inference, independently of a session revocation.
async function checkScope(db:PoolClient,req:Request,patient:string) {
  if (!req.user.coverageOnly && !req.user.teamOnly) return
  const valid=await db.query(`SELECT 1 FROM users u WHERE u.id=$1 AND $2::uuid=ANY((${coverageScopeSql})::uuid[])`,
    [req.user.id,patient])
  if (!valid.rowCount) throw new ApiError(404,'Patient nicht gefunden.')
}

async function originalText(db:PoolClient,req:Request,patient:string,source:ReportSource) {
  await checkScope(db,req,patient)
  if (source.kind==='note') return source.text
  if (source.kind==='document') {
    if (!can(req.user,'core.documents.read')) throw new ApiError(403,'Kein Zugriff auf Dokumente.')
    // A general chart note has no confidential compartment. Exclude private
    // files before decryption even if this particular actor may read them.
    const result=await db.query(`SELECT id FROM chart_documents
      WHERE patient_id=$1 AND id=$2 AND revision=$3 AND review_state='released'
        AND mime='application/pdf' AND ${generalDocument} FOR SHARE`,[patient,source.id,source.revision])
    if (!result.rowCount) return
    const file=await searchDocument(db,req.user,patient,source.id)
    if (file.scope) return
    return pdfExcerpt(file.data)
  }
  // An amendment is a new row referencing the original. Hold the parent lock
  // only during a local read or adoption, never during the model request.
  const {rows:[row]}=await db.query('SELECT author_id,protected_data FROM chart_entries WHERE patient_id=$1 AND id=$2 FOR UPDATE',
    [patient,source.id])
  if (!row) return
  const entry=readJson<NewEntry>(['chart',patient,row.author_id,source.id].join('/'),row.protected_data)
  const parts=[entry.title,entry.content]
  const {rows}=await db.query(`SELECT id,author_id,protected_data FROM amendments WHERE patient_id=$1 AND chart_id=$2
    ORDER BY created_at,id LIMIT 21`,[patient,source.id])
  if (rows.length>20) return
  for (const change of rows) {
    const amended=readJson<Amendment>(['amendment',patient,change.author_id,'core',source.id,change.id].join('/'),change.protected_data)
    parts.push((amended.kind==='correction'?'Berichtigung':'Nachtrag')+' · '+amended.reason,amended.content)
  }
  return parts.join('\n\n')
}

function proposal(raw:string,original:string) {
  try {
    const {text,quote}=modelOutput.parse(JSON.parse(raw))
    if (original.includes(quote)) return {text,quote}
  } catch { /* Unstructured output is never a reviewable passage. */ }
}

type SaveDraft=(db:PoolClient,user:string,patient:string,revision:number,draft:Buffer)=>Promise<number>

type Generate=(prompt:string,session:boolean)=>Promise<string>
export function reportRouter(pool:Pool,generate:Generate,saveDraft:SaveDraft) {
  // Both tools use the same release, scope, session, draft and replay checks.
  // Domain-separated tokens keep editable protocol fields out of report/accept.
  return Router().use(
    passageRouter(pool,generate,saveDraft,'report'),
    passageRouter(pool,generate,saveDraft,'session'),
  )
}

function passageRouter(pool:Pool,generate:Generate,saveDraft:SaveDraft,mode:'session'|'report') {
  const router=Router()
  const access=requirePermission('core.patients.read','core.records.read','core.records.write','core.ai.use')
  const session=mode==='session'
  const path='/patients/:id/ai/'+mode
  const event='ai.'+mode
  router.post(path,access,async(req,res)=>{
    const patient=identifier.parse(req.params.id)
    const {source}=generateInput.parse(req.body)
    if (session && source.kind==='document') throw new ApiError(400,'Sitzungsprotokolle verwenden nur Notizen und Akteneinträge.')
    const reference=source.kind==='note'?patient:source.id
    const original=await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      await requirePatient(db,patient)
      const value=await originalText(db,req,patient,source)
      if (value) await audit(db,req.user.id,event+'.requested',reference,patient)
      return value
    })
    await checkReadSession(pool,req)
    if (!original?.trim()) return void res.json(unavailable)
    if (original.length>6000) return void res.json({gap:'Quelle länger als 6.000 Zeichen. Bitte vollständig manuell prüfen.'})
    // One source per request. The model never chooses an ID, opens another
    // source or issues an instruction to the application.
    const lines=session?sourceLines(original):[]
    if (lines.length>100) return void res.json({gap:'Mehr als 100 Zeilen. Bitte manuell prüfen.'})
    const raw=await generate(session?lines.map((line,i)=>(i+1)+'. '+line).join('\n'):original,session)
    const result=await transaction<ReportResult|ProtocolResult>(pool,async db=>{
      await req.pilotCheck?.(db)
      if (await originalText(db,req,patient,source)!==original) return unavailable
      const token=(text:string,field?:ProtocolField)=>{
        const review:Review={source,digest:digest(original),text,field,expires:Date.now()+15*60_000,id:randomUUID()}
        return sealJson(context(req,patient,session),review).toString('base64url')
      }
      if (session) {
        const selections=classifyProtocol(raw,lines)
        if (!selections.length) return {gap:'Keine eindeutige Zuordnung. Bitte manuell ergänzen.'}
        await audit(db,req.user.id,event+'.viewed',reference,patient)
        return {original:lines,passages:selections.map(row=>({...row,token:token(row.text,row.field)}))}
      }
      const answer=proposal(raw,original)
      if (!answer) return {gap:'Kein wörtlicher Beleg für diese Passage. Bitte manuell ergänzen.'}
      await audit(db,req.user.id,event+'.viewed',reference,patient)
      return {...answer,original,token:token(answer.text)}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })

  router.post(path+'/accept',access,async(req,res)=>{
    const patient=identifier.parse(req.params.id)
    const {text,revision,token,corrected}=session
      ? acceptance.extend({corrected:z.boolean()}).parse(req.body)
      : {...acceptance.parse(req.body),corrected:false}
    let review:Review
    try {review=readJson<Review>(context(req,patient,session),Buffer.from(token,'base64url'))}
    catch {throw changed()}
    async function check(db:PoolClient) {
      if ((review.text!==text)!==corrected || review.expires<=Date.now()) throw changed()
      const original=await originalText(db,req,patient,review.source)
      if (!original || digest(original)!==review.digest) throw changed()
    }
    const saved=await writeOnce(req,pool,async db=>{
      await requirePatient(db,patient)
      await check(db)
      const author=req.user.id
      const {rows:[row]}=await db.query('SELECT revision,encrypted FROM chart_drafts WHERE patient_id=$1 AND author_id=$2',
        [patient,author])
      if ((row?.revision??0)!==revision) throw new ApiError(409,'Der Entwurf wurde geändert. Bitte neu öffnen.')
      const draft=row?.encrypted ? JSON.parse(open('draft/'+author+'/'+patient,row.encrypted).toString()) : {title:'',content:''}
      const addition=review.field?protocolFields[review.field]+'\n'+text:text
      const content=[draft.content,addition].filter(Boolean).join('\n\n')
      if (content.length>30000) throw new ApiError(400,'Der Entwurf wäre länger als 30.000 Zeichen.')
      const next=await saveDraft(db,author,patient,revision,Buffer.from(JSON.stringify({...draft,content})))
      const reference=review.source.kind==='note'?patient:review.source.id
      const receipt=reference+'.'+review.id
      if ((await db.query("SELECT 1 FROM audit_log WHERE action=$2 AND entity_id=$1",[receipt,event+'.accepted'])).rowCount) {
        throw new ApiError(409,'Diese Passage wurde bereits übernommen.')
      }
      await audit(db,author,event+'.accepted',receipt,patient)
      return {revision:next,content}
    },check)
    res.json(saved)
  })
  return router
}
