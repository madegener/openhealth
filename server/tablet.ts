import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import type {NewPatient} from '../shared/types.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,transaction} from './helpers.js'
import {newPatient} from './patients.js'
import {effectivePermissionsSql} from './access.js'
import {searchTerms} from './directory.js'
import {writeOnce} from './operations.js'
import {readJson,sealJson} from './data-protection.js'

const contacts=newPatient.omit({insurance:true})
const secret=z.string().regex(/^[0-9a-f]{48}$/)
const ticketInput=z.strictObject({ticket:secret})
const selection=z.strictObject({
  confirmed:z.literal(true), revision:z.int().positive(),
  fields:z.array(z.enum(['phone','email','address'])).min(1).max(3).refine(keys=>new Set(keys).size===keys.length),
})
const digest=(token:string)=>createHash('sha256').update(token).digest('hex')
const expired=()=>new ApiError(410,'Dieser Bogen ist nicht mehr verfügbar. Bitte am Empfang neu beginnen.')
const changed=()=>new ApiError(409,'Angaben oder Aktenstand stimmen nicht überein. Bitte die Zuordnung am Empfang klären.')
const lifetime=10*60*1000
type Handover={
  id:string, session:string, actor:string, patient:string, revision:number, expires:number, timer:NodeJS.Timeout,
  code?:string, ticket?:string, answer?:Buffer, reviewed?:boolean,
}

async function current(db:PoolClient,patient:string,write=false) {
  const {rows:[row]}=await db.query('SELECT revision,protected_data FROM patients WHERE id=$1 FOR '+(write?'UPDATE':'SHARE'),[patient])
  if(!row) throw new ApiError(404,'Patient nicht gefunden.')
  return {revision:row.revision as number,values:readJson<NewPatient>('patient/'+patient,row.protected_data)}
}

function compare(item:Handover,record:Awaited<ReturnType<typeof current>>) {
  if(!item.answer || record.revision!==item.revision) throw changed()
  const values=readJson<z.infer<typeof contacts>>('tablet/'+item.id,item.answer)
  const {firstName,lastName,birthDate}=record.values
  if(firstName!==values.firstName || lastName!==values.lastName || birthDate!==values.birthDate) throw changed()
  return values
}

// Single-process, temporary handoff. A restart invalidates all codes. The
// tablet can only submit a blank form, never read an identity or an answer.
export function tabletRouters(pool:Pool) {
  const transfers=new Map<string,Handover>()
  const tablet=Router(), staff=Router()
  function forget(item:Handover) {
    clearTimeout(item.timer)
    transfers.delete(item.id)
    item.answer?.fill(0)
  }
  function find(matches:(item:Handover)=>boolean) {
    const item=Array.from(transfers.values()).find(matches)
    if(!item) throw expired()
    if(item.expires<=Date.now()) {forget(item);throw expired()}
    return item
  }
  function owned(req:Request) {
    const id=identifier.parse(req.params.id)
    return find(row=>row.session===req.sessionId && row.actor===req.user.id && row.patient===req.params.patientId && row.id===id)
  }
  // The tablet must not extend the workstation session. Re-check the exact
  // token synchronously after this await, including concurrent submissions.
  async function checkIssuer(item:Handover) {
    const valid=await pool.query(`SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.user_id=$1 AND s.session_id=$2 AND u.active AND s.oidc_issuer=u.oidc_issuer
      AND least(s.idle_until,s.expires_at)>clock_timestamp() AND NOT u.coverage_only AND NOT u.team_only
      AND ARRAY['core.patients.read','core.patients.write']::text[] <@ ${effectivePermissionsSql}`,[item.actor,item.session])
    if(!valid.rowCount) {forget(item);throw expired()}
  }
  const access=requirePermission('core.patients.read','core.patients.write')
  const path='/patients/:patientId/tablet'
  staff.post(path,access,async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    const revision=await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      const record=await current(db,patient)
      await audit(db,req.user.id,'tablet.issued','contact-v1',patient)
      return record.revision
    })
    await checkReadSession(pool,req)
    for (const previous of transfers.values()) if (previous.session===req.sessionId) forget(previous)
    const code=randomBytes(10).toString('hex')
    const id=randomUUID()
    const item:Handover={id,session:req.sessionId,actor:req.user.id,patient,revision,code:digest(code),expires:Date.now()+lifetime,
      timer:setTimeout(()=>forget(item),lifetime).unref()}
    transfers.set(id,item)
    res.status(201).json({id,code,expires:item.expires,remaining:lifetime})
  })
  staff.get(path+'/:id/status',access,(req,res)=>{
    const item=owned(req)
    res.json({remaining:item.expires-Date.now()})
  })
  staff.get(path+'/:id',access,async(req,res)=>{
    const item=owned(req)
    if(!item.answer) {
      res.json({status:item.ticket?'started':'waiting'})
      return
    }
    const values=await transaction(pool,async db=>{
      const record=await current(db,item.patient)
      const data=compare(owned(req),record)
      await audit(db,req.user.id,'tablet.reviewed','contact-v1',item.patient)
      return data
    })
    await checkReadSession(pool,req)
    owned(req).reviewed=true
    res.json({status:'submitted',values})
  })
  staff.post(path+'/:id/apply',access,async(req,res)=>{
    const {fields,revision}=selection.parse(req.body)
    const item=owned(req)
    await writeOnce(req,pool,async db=>{
      const record=await current(db,item.patient,true)
      const values=compare(owned(req),record)
      if(!item.reviewed || revision!==item.revision) throw changed()
      const patient=record.values
      for(const field of fields) {
        if(!values[field] || values[field]===patient[field]) throw changed()
        patient[field]=values[field]
      }
      await db.query('UPDATE patients SET protected_data=$2, search_terms=$3, revision=revision+1 WHERE id=$1',
        [item.patient,sealJson('patient/'+item.patient,patient),searchTerms(patient)])
      await audit(db,req.user.id,'patient.updated',item.patient,item.patient)
      await audit(db,req.user.id,'tablet.applied','contact-v1',item.patient)
      // A cancellation or reissue during a row lock rolls this write back.
      // Consume before commit. If the commit fails, require a fresh handoff.
      forget(owned(req))
      return true
    })
    res.status(204).end()
  })
  staff.delete(path+'/:id',access,(req,res)=>{
    const item=transfers.get(identifier.parse(req.params.id))
    if (item?.session===req.sessionId && item.patient===req.params.patientId) forget(item)
    res.status(204).end()
  })
  tablet.use((req,_res,next)=>{
    if(req.cookies.openhealth_session || req.get('X-OpenHealth-Session')) {
      throw new ApiError(403,'Bitte einen getrennten Tablet-Browser ohne Praxisanmeldung verwenden.')
    }
    next()
  })
  tablet.post('/start',async(req,res)=>{
    const {code}=z.strictObject({code:z.string().regex(/^[0-9a-f]{20}$/)}).parse(req.body)
    const key=digest(code)
    const item=find(t=>t.code===key)
    await checkIssuer(item)
    find(t=>t===item && t.code===key)
    const ticket=randomBytes(24).toString('hex')
    item.code=undefined
    item.ticket=digest(ticket)
    res.json({ticket,remaining:item.expires-Date.now()})
  })
  tablet.post('/status',async(req,res)=>{
    const key=digest(ticketInput.parse(req.body).ticket)
    const item=find(t=>t.ticket===key)
    await checkIssuer(item)
    find(t=>t===item && t.ticket===key)
    res.json({remaining:item.expires-Date.now()})
  })
  tablet.post('/cancel',(req,res)=>{
    const key=digest(ticketInput.parse(req.body).ticket)
    forget(find(t=>t.ticket===key))
    res.status(204).end()
  })
  tablet.post('/submit',async(req,res)=>{
    const {ticket,values}=ticketInput.extend({values:contacts}).parse(req.body)
    const key=digest(ticket)
    const item=find(t=>t.ticket===key)
    await checkIssuer(item)
    find(t=>t===item && t.ticket===key)
    item.answer=sealJson('tablet/'+item.id,values)
    item.ticket=undefined
    res.status(204).end()
  })
  return {tablet,staff}
}
