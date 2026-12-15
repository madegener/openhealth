import {createHmac,randomUUID} from 'node:crypto'
import {Router, type Request} from 'express'
import type {Pool, PoolClient} from 'pg'
import {z} from 'zod'
import type {PatientSummary} from '../shared/types.js'
import type {DuplicateReview,PatientLink} from '../shared/records.js'
import {requireOwner} from './coverage-admin.js'
import {allowedPatients} from './coverage.js'
import {indexKey,readJson,sealJson} from './data-protection.js'
import {queryTerms} from './directory.js'
import {checkReadSession,ApiError,audit,identifier,requirePatient,transaction} from './helpers.js'
import {writeOnce} from './operations.js'

function normalize(value:string) {
  return value.toLowerCase().replaceAll('ß','ss').normalize('NFD')
    .replace(/\p{M}/gu,'').replace(/[-\s]/g,'').replace(/([aou])e/g,'$1')
}

// One insertion, deletion, substitution or transposition. Never equate
// different numerical identifiers in synthetic names.
function close(a:string,b:string) {
  if (a===b) return true
  if (Math.abs(a.length-b.length)>1 || Math.min(a.length,b.length)<3) return false
  let i=0
  while(a[i]===b[i]) i++
  if (a.length!==b.length) return a.length>b.length ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1)
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2))
}
function alike(a:Omit<PatientSummary,'id'>,b:PatientSummary) {
  const [f,l,g,m]=[a.firstName,a.lastName,b.firstName,b.lastName].map(normalize)
  if (a.birthDate===b.birthDate) {
    if (f===m && l===g) return true
    const similar=(x:string,y:string)=>x===y || (!/\d/.test(x+y) && close(x,y))
    return (f===g && similar(l,m)) || (l===m && similar(f,g))
  }
  return f===g && l===m && close(a.birthDate,b.birthDate)
}

export async function identityCheck(db:PoolClient,req:Request,person:Omit<PatientSummary,'id'>,token?:string,id?:string) {
  // Lock the small write path, not directory reads. Two concurrent intakes
  // cannot both conclude that this is the first record for the same person.
  await db.query('SELECT pg_advisory_xact_lock(1108,1)')
  const {firstName,lastName,birthDate}=person
  const prefix=[firstName,lastName].map(x=>x.trim().split(/[-\s]/)[0].slice(0,3)).join(' ')
  const {rows}=await db.query(`SELECT id,revision,protected_data FROM patients
    WHERE (search_terms @> $1::text[] OR search_terms @> $2::text[])
    AND id IS DISTINCT FROM $3::uuid AND ($4::uuid[] IS NULL OR id=ANY($4)) ORDER BY id`,
    [queryTerms(birthDate),queryTerms(prefix),id,allowedPatients(req)])
  const matches:PatientSummary[]=[]
  const revisions:string[]=[]
  for(const row of rows) {
    const {firstName,lastName,birthDate}=readJson<PatientSummary>('patient/'+row.id,row.protected_data)
    const summary={id:row.id,firstName,lastName,birthDate}
    if (!alike(person,summary)) continue
    revisions.push(row.id+'/'+row.revision)
    if(matches.length<10) matches.push(summary)
  }
  if(!matches.length) return false
  const signature=createHmac('sha256',indexKey('review')).update(JSON.stringify([
    'duplicates',req.sessionId,id,firstName,lastName,birthDate,revisions,
  ])).digest('hex')
  if (signature!==token) {
    const review:DuplicateReview={kind:'duplicates',token:signature,matches,total:revisions.length}
    throw new ApiError(409,'Ähnliche Stammdaten gefunden. Bitte die Zuordnung prüfen.',review)
  }
  return true
}

const reason=z.string().trim().min(8).max(500)
export function linkRouter(pool:Pool) {
  const router=Router()
  const path='/:id/links'
  router.use(path,(req,_res,next)=>{requireOwner(req.user); next()})
  router.get(path,async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const links=await transaction(pool,async db=>{
      await requirePatient(db,id)
      const {rows}=await db.query(`SELECT l.id,l.primary_id AS "primaryId",l.created_at AS "createdAt",
        u.name AS "createdBy",l.reason,l.removed_at AS "removedAt",v.name AS "removedBy",l.removal_reason,
        p.id AS other,p.protected_data FROM patient_links l JOIN users u ON u.id=l.created_by
        LEFT JOIN users v ON v.id=l.removed_by
        JOIN patients p ON p.id=CASE WHEN l.primary_id=$1 THEN l.related_id ELSE l.primary_id END
        WHERE l.primary_id=$1 OR l.related_id=$1 ORDER BY l.created_at DESC`,[id])
      if (rows.length) await audit(db,req.user.id,'patient.links.viewed',id,id)
      return rows.map(({protected_data,reason,removal_reason,other,...link}):PatientLink=>{
        const {firstName,lastName,birthDate}=readJson<PatientSummary>('patient/'+other,protected_data)
        return {...link,other:{id:other,firstName,lastName,birthDate},
          reason:readJson<string>('link/'+link.id,reason),
          removalReason:removal_reason?readJson<string>('unlink/'+link.id,removal_reason):undefined}
      })
    })
    await checkReadSession(pool,req)
    res.json(links)
  })
  router.post(path,async(req,res)=>{
    const primary=identifier.parse(req.params.id)
    const input=z.strictObject({relatedId:identifier,revision:z.int().positive(),
      relatedRevision:z.int().positive(),reason,confirmed:z.literal(true)}).parse(req.body)
    const related=input.relatedId
    if(primary===related) throw new ApiError(400,'Bitte zwei verschiedene Akten auswählen.')
    const link=await writeOnce(req,pool,async db=>{
      const {rows}=await db.query('SELECT id,revision FROM patients WHERE id=ANY($1) ORDER BY id FOR UPDATE',[[primary,related]])
      if(rows.length!==2) throw new ApiError(404,'Akte nicht gefunden.')
      if(rows.some(row=>row.revision!==(row.id===primary?input.revision:input.relatedRevision))) {
        throw new ApiError(409,'Stammdaten geändert. Bitte beide Akten erneut vergleichen.')
      }
      const conflict=await db.query(`SELECT id FROM patient_links WHERE removed_at IS NULL
        AND (related_id=ANY($1) OR primary_id=$2)`,[[primary,related],related])
      if(conflict.rowCount) throw new ApiError(409,'Zuordnung bereits vorhanden oder mehrdeutig. Bitte bestehende Verknüpfungen prüfen.')
      const id=randomUUID()
      await db.query('INSERT INTO patient_links(id,primary_id,related_id,created_by,reason) VALUES($1,$2,$3,$4,$5)',
        [id,primary,related,req.user.id,sealJson('link/'+id,input.reason)])
      for(const p of [primary,related]) await audit(db,req.user.id,'patient.linked',id,p)
      return {id}
    })
    res.status(201).json(link)
  })
  router.delete(path+'/:linkId',async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const link=identifier.parse(req.params.linkId)
    const input=z.strictObject({reason}).parse(req.body)
    await writeOnce(req,pool,async db=>{
      const {rows:[row]}=await db.query(`UPDATE patient_links SET removed_at=clock_timestamp(),
        removed_by=$1,removal_reason=$2 WHERE id=$3 AND $4 IN (primary_id,related_id)
        AND removed_at IS NULL RETURNING primary_id,related_id`,
        [req.user.id,sealJson('unlink/'+link,input.reason),link,id])
      if(!row) throw new ApiError(404,'Aktive Zuordnung nicht gefunden.')
      for (const p of [row.primary_id,row.related_id]) await audit(db,req.user.id,'patient.unlinked',link,p)
    })
    res.status(204).end()
  })
  return router
}
