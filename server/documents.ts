import {eventFor,generalDocument,isPrivate,openSource,readPrivate,sealSource,sourceValue,writePrivate,type DocumentSource} from './document-scope.js'
import {queryTerms} from './directory.js'
import type {User,PatientSummary} from '../shared/types.js'
import { createHash, createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
import { Router, raw, type Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { ChartDocument, DocumentEvent, DocumentState } from '../shared/documents.js'
import { can } from '../shared/access.js'
import { checkReadSession, ApiError, audit, identifier, requirePatient, requirePermission, transaction } from './helpers.js'
import { indexKey, open, readJson, seal, sealJson } from './data-protection.js'
import { allowedPatients } from './coverage.js'
import { requireOwner } from './coverage-admin.js'
import { checkDocument, documentMime, pdfExcerpt } from './document-check.js'
import { writeOnce } from './operations.js'

const digest = (data:Buffer)=>createHash('sha256').update(data).digest('hex')
const integrity = ()=>new ApiError(409,'Dokumentprüfung fehlgeschlagen. Die Datei bleibt gesperrt.')
const sourceContext = (patient:string,id:string,state:DocumentState,revision:number) =>
  ['source',patient,id,state,revision].join('/')
const filenameContext = (patient:string,id:string)=>'filename/'+patient+'/'+id
const fileContext = (patient:string,id:string)=>'document/'+patient+'/'+id

// The first 284 bytes hold the padded authenticated filename. Lists do not
// have to load entire documents, and the original format remains readable.
export function encrypt(patient:string,id:string,filename:string,data:Buffer) {
  const name=Buffer.alloc(256)
  name.write(filename)
  return Buffer.concat([seal(filenameContext(patient,id),name),seal(fileContext(patient,id),data)])
}
function nameFrom(patient:string,id:string,data:Buffer) {
  return open(filenameContext(patient,id),data.subarray(0,284)).toString().replace(/\0+$/,'')
}

export async function migrateDocuments(db:PoolClient) {
  await db.query(`
    ALTER TABLE chart_documents
      ADD COLUMN series_id uuid,
      ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0),
      ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
      ADD COLUMN sha256 text CHECK(sha256 ~ '^[0-9a-f]{64}$'),
      ADD COLUMN protected_source bytea,
      ADD COLUMN review_state text NOT NULL DEFAULT 'pending'
        CHECK(review_state IN ('pending','blocked','released','rejected')),
      ADD COLUMN issue text,
      ADD COLUMN reviewed_by uuid REFERENCES users,
      ADD COLUMN reviewed_at timestamptz,
      ADD CONSTRAINT document_review CHECK(
        (review_state IN ('released','rejected')) = (reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)
        AND (review_state <> 'released' OR issue IS NULL)),
      ADD CONSTRAINT document_version UNIQUE(series_id,version);
    CREATE TABLE document_decisions (
      id uuid PRIMARY KEY,
      document_id uuid NOT NULL REFERENCES chart_documents,
      revision integer NOT NULL,
      version integer NOT NULL,
      series_id uuid NOT NULL,
      patient_id uuid NOT NULL REFERENCES patients,
      next_patient_id uuid REFERENCES patients,
      action text NOT NULL CHECK(action IN ('release','reject','reassign')),
      author_id uuid NOT NULL REFERENCES users,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      protected_data bytea NOT NULL,
      UNIQUE(document_id,revision)
    );`)
  // Schema 8 had no record of a human review. Keep all originals and
  // quarantine them. Process one payload at a time even for large archives.
  await db.query('UPDATE chart_documents SET series_id=gen_random_uuid()')
  const {rows}=await db.query('SELECT id,patient_id,mime,bytes FROM chart_documents')
  for (const row of rows) {
    const {rows:[file]}=await db.query('SELECT encrypted FROM chart_documents WHERE id=$1',[row.id])
    const name=nameFrom(row.patient_id,row.id,file.encrypted)
    const bytes=open(fileContext(row.patient_id,row.id),file.encrypted.subarray(284))
    if (row.bytes!==bytes.length) throw integrity()
    const issue=checkDocument(bytes,name,row.mime)
    const state=issue?'blocked':'pending'
    const source=sealJson(sourceContext(row.patient_id,row.id,state,1),'Altbestand')
    await db.query(`UPDATE chart_documents SET sha256=$2,review_state=$3,issue=$4,protected_source=$5 WHERE id=$1`,
      [row.id,digest(bytes),state,issue,source])
  }
  await db.query(`ALTER TABLE chart_documents ALTER COLUMN series_id SET NOT NULL,
    ALTER COLUMN sha256 SET NOT NULL, ALTER COLUMN protected_source SET NOT NULL`)
}

type Stored = Omit<ChartDocument,'filename'|'source'> & {encrypted:Buffer,protected_source:Buffer}
const fields=`d.id,d.created_at AS "createdAt",d.author_id AS "authorId",u.name AS "authorName",d.mime,d.bytes,
  d.series_id AS "seriesId",d.version,d.revision,d.sha256,d.review_state AS state,d.issue,
  d.reviewed_at AS "reviewedAt",r.name AS reviewer,d.protected_source`
const tables=`FROM chart_documents d JOIN users u ON d.author_id=u.id LEFT JOIN users r ON r.id=d.reviewed_by`

function info(patient:string,row:Stored) {
  const {encrypted,protected_source,...item}=row
  try {
    const origin=openSource(sourceContext(patient,item.id,item.state,item.revision),protected_source)
    const source=typeof origin==='string'?{source:origin}:{source:origin.value,scope:origin.scope}
    return {...item,...source,filename:nameFrom(patient,item.id,encrypted)}
  } catch { throw integrity() }
}

function verified(patient:string,row:Stored) {
  const doc=info(patient,row)
  let data:Buffer
  try { data=open(fileContext(patient,row.id),row.encrypted.subarray(284)) }
  catch { throw integrity() }
  if (row.bytes!==data.length || row.sha256!==digest(data)) throw integrity()
  return {...doc,data}
}

function released(patient:string,row:Stored) {
  if (row.state!=='released') throw new ApiError(409,'Das Dokument ist nicht freigegeben.')
  const doc=verified(patient,row)
  if (checkDocument(doc.data,doc.filename,doc.mime)) throw integrity()
  return doc
}

// Only after checking both record and document access. Never scan pending or
// quarantined files, even for the reviewer. Protect against reassignment.
export async function searchDocument(db:PoolClient,user:User,patientId:string,id:string) {
  const {rows:[row]}=await db.query<Stored>(`SELECT ${fields},d.encrypted ${tables}
    WHERE d.id=$1 AND d.patient_id=$2 AND d.review_state='released' AND ($3 OR ${generalDocument}) FOR SHARE OF d`,[id,patientId,readPrivate(user)])
  if(!row) throw new ApiError(404,'Kein freigegebenes Dokument in dieser Akte gefunden.')
  return released(patientId,row)
}

// Caller has checked read permissions, the copy's size limit and snapshot.
export async function archiveDocuments(db:PoolClient,patientId:string,omit:ReadonlySet<string>=new Set(),user?:User) {
  if((!user || !readPrivate(user)) && (await db.query(`SELECT 1 FROM chart_documents
    WHERE patient_id=$1 AND review_state<>'rejected' AND NOT (${generalDocument}) LIMIT 1`,[patientId])).rowCount) {
    throw new ApiError(403,'Für die Kopie fehlen Leserechte auf mindestens einen Dokumentbereich.')
  }
  const {rows:[pending]}=await db.query(`SELECT 1 FROM chart_documents WHERE patient_id=$1
    AND review_state IN ('pending','blocked') AND NOT(id=ANY($2::uuid[])) LIMIT 1`,[patientId,[...omit]])
  if (pending) throw new ApiError(409,'Bitte zuerst die offenen Dokumente in der Quarantäne prüfen.')
  const {rows}=await db.query<Stored>(`SELECT ${fields},d.encrypted ${tables}
    WHERE patient_id=$1 AND review_state='released' AND NOT(d.id=ANY($2::uuid[]))
    ORDER BY d.created_at,d.id`,[patientId,[...omit]])
  return rows.map(row=>{
    const {id,authorId,authorName,createdAt,filename,mime,bytes,sha256,version,seriesId,source,scope,reviewedAt,data}=released(patientId,row)
    return {id,authorId,authorName,createdAt,filename,mime,bytes,sha256,version,seriesId,source,scope,reviewedAt,data}
  })
}

const revision=z.int().positive()
const reason=z.string().trim().min(1).max(500)
const review=z.discriminatedUnion('decision',[
  z.strictObject({decision:z.literal('release'),confirmed:z.literal(true),source:z.string().trim().min(1).max(200),revision}),
  z.strictObject({decision:z.literal('reject'),reason,revision}),
])
const transfer=z.strictObject({revision,reason,confirmed:z.literal(true),patientId:identifier})
const intakeScope=z.enum(['general','confidential'])
const uploadQuery=z.strictObject({previousId:identifier.optional(),scope:intakeScope.optional(),
  intake:z.string().regex(/^[0-9]{13}\.[a-f0-9]{64}$/).optional()})
const filename=z.string().trim().min(1).max(180).regex(/^[^\p{Cc}\p{Cf}/\\:]+$/u)
  .refine(name=>Buffer.byteLength(name)<=256,'Bitte Dateinamen kürzen.')

const intakeInput=z.strictObject({
  filename,sha256:z.string().regex(/^[a-f0-9]{64}$/),scope:intakeScope,confirmed:z.literal(true),
  firstName:z.string().min(1).max(200),lastName:z.string().min(1).max(200),birthDate:z.iso.date(),
})
const unclear=()=>new ApiError(409,'Zuordnung unklar oder inzwischen geändert. Bitte Stammdaten und Original prüfen.')
const normalizeName=(s:string)=>s.toLowerCase().replaceAll('ß','ss').normalize('NFD').replace(/[\p{M}\s-]/gu,'')

// Use the same lock as patient registration and repeat the check on upload.
// An intake token does not grant access or replace the separate review.
async function intakeCheck(db:PoolClient,req:Request,patient:string,name:string,hash:string,
  scope:'general'|'confidential',expected?:z.infer<typeof intakeInput>,token?:string) {
  // Patient edits lock the row before consulting the directory.
  const {rows:[row]}=await db.query('SELECT revision,protected_data FROM patients WHERE id=$1 FOR SHARE',[patient])
  if(!row) throw new ApiError(404,'Patient nicht gefunden.')
  await db.query('SELECT pg_advisory_xact_lock(1108,1)')
  const {firstName,lastName,birthDate}=readJson<PatientSummary>('patient/'+patient,row.protected_data)
  if(expected && (expected.firstName!==firstName || expected.lastName!==lastName || expected.birthDate!==birthDate)) throw unclear()
  const expiry=token?Number(token.split('.')[0]):Date.now()+300000
  const mac=createHmac('sha256',indexKey('review')).update(JSON.stringify([
    'document-intake',req.sessionId,patient,row.revision,firstName,lastName,birthDate,scope,name,hash,expiry,
  ])).digest('hex')
  const proof=expiry+'.'+mac
  if(token && (expiry<=Date.now() || !timingSafeEqual(Buffer.from(proof),Buffer.from(token)))) throw unclear()
  const {rows}=await db.query(`SELECT id,protected_data FROM patients WHERE search_terms @> $1::text[]
    AND id<>$2 AND ($3::uuid[] IS NULL OR id=ANY($3))`,[queryTerms(birthDate),patient,allowedPatients(req)])
  for(const other of rows) {
    const p=readJson<PatientSummary>('patient/'+other.id,other.protected_data)
    if(p.birthDate===birthDate && normalizeName(firstName)===normalizeName(p.firstName)
      && normalizeName(lastName)===normalizeName(p.lastName)) throw unclear()
  }
  const found=await db.query(`SELECT 1 FROM chart_documents d WHERE d.patient_id=$1 AND d.sha256=$2
    AND (${generalDocument} OR ($3 AND (d.review_state='released' OR $4))) LIMIT 1`,
    [patient,hash,readPrivate(req.user),writePrivate(req.user)])
  if(found.rowCount && token) throw new ApiError(409,'Doppelter Scan. Bitte die Akte prüfen.')
  return found.rowCount?{duplicate:true}:{duplicate:false,token:proof}
}

async function current(db:PoolClient,user:User,patient:string,id:string,revision?:number,write=false) {
  const {rows:[row]} = await db.query<Stored>(
    `SELECT ${fields},d.encrypted ${tables} WHERE d.patient_id=$1 AND d.id=$2
      AND (${generalDocument} OR ($3 AND (d.review_state='released' OR $4))) FOR UPDATE OF d`,
    [patient,id,readPrivate(user),writePrivate(user)])
  if (!row) throw new ApiError(404,'Dokument nicht gefunden.')
  if(write && isPrivate(row.protected_source) && !writePrivate(user)) throw new ApiError(403,'Keine Schreibrechte im vertraulichen Bereich.')
  if (revision!==undefined && revision!==row.revision) {
    throw new ApiError(409,'Das Dokument hat sich geändert. Bitte neu laden.')
  }
  return row
}

async function logDecision(db:PoolClient,row:Stored,user:string,patient:string,
  action:DocumentEvent['action'],source:string,reason:string|null,next:string|null=null) {
  const id=randomUUID()
  const data=sealJson('document-decision/'+row.id+'/'+id,{
    source:sourceValue(source,isPrivate(row.protected_source)?'confidential':undefined),reason})
  await db.query(`INSERT INTO document_decisions
      (id,document_id,revision,version,series_id,patient_id,next_patient_id,action,author_id,protected_data)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
  [id,row.id,row.revision,row.version,row.seriesId,patient,next,action,user,data])
}

// Reading may have waited for a concurrent review or move. A revoked or
// expired workstation must not receive the result of that in-flight read.
async function readDocument<T>(pool:Pool,req:Request,load:(db:PoolClient)=>Promise<T>) {
  const value=await transaction(pool,load)
  await checkReadSession(pool,req)
  return value
}

export function documentRouter(pool:Pool) {
  const router=Router()
  const base='/patients/:id/documents'
  const item=base+'/:documentId'
  const read=requirePermission('core.patients.read','core.records.read','core.documents.read')
  const write=requirePermission('core.records.write','core.documents.write')
  router.get(base,read,async(req,res)=>{
    const patient=identifier.parse(req.params.id)
    const data=await readDocument(pool,req,async db=>{
      await requirePatient(db,patient)
      const {rows}=await db.query<Stored>(`SELECT ${fields},substring(d.encrypted from 1 for 284) AS encrypted ${tables}
        WHERE patient_id=$1 AND ($2 OR d.review_state='released')
          AND (${generalDocument} OR ($3 AND (d.review_state='released' OR $4)))
        ORDER BY d.created_at DESC,d.id`,
      [patient,can(req.user,'core.documents.write'),readPrivate(req.user),writePrivate(req.user)])
      await audit(db,req.user.id,'documents.viewed',patient,patient)
      return rows.map(row=>info(patient,row))
    })
    res.json(data)
  })

  router.post(base+'/intake',read,write,async(req,res)=>{
    const patient=identifier.parse(req.params.id)
    const input=intakeInput.parse(req.body)
    const scope=input.scope==='confidential'?input.scope:undefined
    if(scope && !writePrivate(req.user)) throw new ApiError(403,'Keine Schreibrechte im vertraulichen Bereich.')
    const result=await readDocument(pool,req,async db=>{
      const check=await intakeCheck(db,req,patient,input.filename,input.sha256,input.scope,input)
      await audit(db,req.user.id,eventFor(scope,'intake.checked'),patient,patient)
      return check
    })
    res.json(result)
  })

  router.post(base,read,write,raw({type:'application/octet-stream',limit:'10mb',inflate:false}),async(req,res)=>{
    const patient=identifier.parse(req.params.id)
    const {previousId,scope:requested,intake}=uploadQuery.parse(req.query)
    if(intake && (previousId || !requested)) throw new ApiError(400,'Eingang nur für neue Dateien mit gewähltem Bereich.')
    if(requested==='confidential' && !writePrivate(req.user)) throw new ApiError(403,'Keine Schreibrechte im vertraulichen Bereich.')
    let name:string
    try { name=decodeURIComponent(req.get('X-OpenHealth-Filename') ?? '') }
    catch { throw new ApiError(400,'Ungültiger Dateiname.') }
    name=filename.parse(name)
    const data=req.body
    if (!Buffer.isBuffer(data) || !data.length) throw new ApiError(400,'Die Datei fehlt oder ist leer.')
    const mime=documentMime(data)
    if (!mime) throw new ApiError(415,'Bitte nur PDF-, PNG- oder JPEG-Dateien auswählen.')
    const hash=digest(data)
    const result=await writeOnce(req,pool,async db=>{
      if(intake && requested) await intakeCheck(db,req,patient,name,hash,requested,undefined,intake)
      else await requirePatient(db,patient)
      const id=randomUUID()
      let series:string=randomUUID()
      let version=1
      let scope=requested==='confidential'?requested:undefined
      if (previousId) {
        const previous=await current(db,req.user,patient,previousId,undefined,true)
        scope=info(patient,previous).scope
        if(requested && requested!==(scope ?? 'general')) throw new ApiError(409,'Der Dokumentbereich darf bei einer neuen Version nicht wechseln.')
        const newer=await db.query('SELECT 1 FROM chart_documents WHERE series_id=$1 AND version>$2 LIMIT 1',
          [previous.seriesId,previous.version])
        if (newer.rowCount || previous.state==='pending' || previous.state==='blocked') {
          throw new ApiError(409,'Bitte die aktuelle Version prüfen und die Liste neu laden.')
        }
        series=previous.seriesId
        version=previous.version+1
      }
      const issue=checkDocument(data,name,mime)
      const state=issue?'blocked':'pending'
      const source=sealSource(sourceContext(patient,id,state,1),intake?'Dokumenteneingang':'Manueller Upload',scope)
      await db.query(`INSERT INTO chart_documents
        (id,patient_id,author_id,mime,bytes,encrypted,series_id,version,sha256,protected_source,review_state,issue)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [id,patient,req.user.id,mime,data.length,encrypt(patient,id,name,data),series,version,hash,source,state,issue])
      await audit(db,req.user.id,eventFor(scope,'received'),id,patient)
      if (issue) await audit(db,req.user.id,eventFor(scope,'blocked'),id,patient)
      return {id,state,revision:1}
    })
    res.status(201).json(result)
  })

  router.post(item+'/review',read,write,async(req,res)=>{
    const patient=identifier.parse(req.params.id)
    const id=identifier.parse(req.params.documentId)
    const input=review.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      const row=await current(db,req.user,patient,id,input.revision,true)
      if (!['pending','blocked'].includes(row.state)) throw new ApiError(409,'Das Dokument wurde bereits geprüft.')
      const doc=verified(patient,row)
      if (input.decision==='release' && (row.state!=='pending' || checkDocument(doc.data,doc.filename,doc.mime))) {
        throw new ApiError(409,'Die lokale Dateiprüfung verhindert die Freigabe.')
      }
      const source=input.decision==='release'?input.source:doc.source
      const state=input.decision==='release'?'released':'rejected'
      const protectedSource=sealSource(sourceContext(patient,id,state,row.revision+1),source,doc.scope)
      await logDecision(db,row,req.user.id,patient,input.decision,source,input.decision==='reject'?input.reason:null)
      await db.query(`UPDATE chart_documents SET review_state=$2,reviewed_by=$3,reviewed_at=clock_timestamp(),
        protected_source=$4,revision=revision+1 WHERE id=$1`,[id,state,req.user.id,protectedSource])
      // A confidential document must never trigger the general document workflow.
      await audit(db,req.user.id,eventFor(doc.scope,input.decision==='release'?'created':'rejected'),id,patient)
      return {id,state,revision:row.revision+1}
    })
    res.json(result)
  })

  router.post(item+'/reassign',read,write,async(req,res)=>{
    requireOwner(req.user)
    const patient=identifier.parse(req.params.id)
    const id=identifier.parse(req.params.documentId)
    const {patientId:next,revision,reason}=transfer.parse(req.body)
    if (next===patient) throw new ApiError(400,'Bitte eine andere Person auswählen.')
    const scope=allowedPatients(req)
    if (scope && !scope.includes(next)) throw new ApiError(404,'Patient nicht gefunden.')
    const result=await writeOnce(req,pool,async db=>{
      const row=await current(db,req.user,patient,id,revision,true)
      await requirePatient(db,next)
      if (row.state==='rejected' || row.state==='blocked') throw new ApiError(409,'Diese Datei darf nicht umgehängt werden.')
      const doc=verified(patient,row)
      const encrypted=encrypt(next,id,doc.filename,doc.data)
      const source=sealSource(sourceContext(next,id,'pending',revision+1),doc.source,doc.scope)
      await logDecision(db,row,req.user.id,patient,'reassign',doc.source,reason,next)
      // Moving a single version must never transfer unrelated older files.
      // Start a new series at the destination and require a fresh review.
      await db.query(`UPDATE chart_documents SET patient_id=$2,encrypted=$3,protected_source=$4,
        review_state='pending',reviewed_at=NULL,reviewed_by=NULL,revision=revision+1,series_id=$5,version=1 WHERE id=$1`,
      [id,next,encrypted,source,randomUUID()])
      await audit(db,req.user.id,eventFor(doc.scope,'reassigned.from'),id,patient)
      await audit(db,req.user.id,eventFor(doc.scope,'reassigned.to'),id,next)
      return {id,state:'pending',revision:revision+1}
    })
    res.json(result)
  })

  router.get(item+'/history',read,async(req,res)=>{
    requireOwner(req.user)
    const patient=identifier.parse(req.params.id)
    const id=identifier.parse(req.params.documentId)
    const result=await readDocument(pool,req,async db=>{
      const doc=info(patient,await current(db,req.user,patient,id))
      const {rows}=await db.query(`SELECT h.id,h.action,h.patient_id AS "patientId",h.next_patient_id AS "nextPatientId",
        u.name AS "authorName",h.created_at AS "createdAt",h.protected_data FROM document_decisions h
        JOIN users u ON u.id=h.author_id WHERE h.document_id=$1 ORDER BY h.revision`,[id])
      await audit(db,req.user.id,eventFor(doc.scope,'history.viewed'),id,patient)
      return rows.map(({protected_data,...entry})=>{
        const {source,reason}=readJson<{source:DocumentSource,reason:string|null}>('document-decision/'+id+'/'+entry.id,protected_data)
        return {...entry,reason,source:typeof source==='string'?source:source.value}
      })
    })
    res.json(result)
  })

  for (const preview of [true,false]) router.get(item+(preview?'/preview':''),read,async(req,res)=>{
    const id=identifier.parse(req.params.documentId)
    const patient=identifier.parse(req.params.id)
    const doc=await readDocument(pool,req,async db=>{
      const row=await current(db,req.user,patient,id)
      const file=released(patient,row)
      await audit(db,req.user.id,eventFor(file.scope,preview?'previewed':'downloaded'),id,patient)
      return file
    })
    if (preview && doc.mime==='application/pdf') {
      res.json({text:pdfExcerpt(doc.data)})
      return
    }
    res.set({'Content-Type':'application/octet-stream','Content-Disposition':'attachment',
      'Content-Security-Policy':"sandbox; default-src 'none'"}).send(doc.data)
  })
  return router
}
