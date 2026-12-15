import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../../shared/access.js'
import {formPermission,type ModuleManifest} from '../../shared/modules.js'
import {readJson,sealJson} from '../data-protection.js'
import {ApiError,audit,checkReadSession,identifier,requirePatient,requirePermission,transaction} from '../helpers.js'
import {writeOnce} from '../operations.js'
import {activeModule} from './entries.js'
import {hasQuotaContext} from './quota.js'

const kind=z.enum(['session','report'])
const revision=z.int().nonnegative()
const fields=z.record(z.string().max(64),z.string().max(10000).regex(/^[^\0]*$/))
const update=z.strictObject({revision,values:fields.nullable()})
type Scope={author:string,patient:string,module:string,parent:string,form:string}
const params=(s:Scope)=>[s.author,s.patient,s.module,s.parent,s.form]
const context=(s:Scope,n:number)=>['module-draft',...params(s),n].join('/')
const where='author_id=$1 AND patient_id=$2 AND module_id=$3 AND parent_id=$4 AND form_id=$5'
async function access(db:PoolClient,req:Request,s:Scope,lock=false) {
  const m=await activeModule(db,s.module,'entries:write')
  if(!m.quotaSeries || !hasQuotaContext(req.user,m,s.form) || !can(req.user,formPermission(s.module,s.form,'write')))
    throw new ApiError(403,'Kein Zugriff auf diesen Entwurf.')
  await requirePatient(db,s.patient)
  const parent=await db.query(`SELECT id FROM module_entries WHERE module_id=$1 AND patient_id=$2
    AND id=$3 AND form_id='quota'`+(lock?' FOR UPDATE':''),[s.module,s.patient,s.parent])
  if(!parent.rowCount) throw new ApiError(404,'Kontingent nicht gefunden.')
  return m
}

function checkFields(m:ModuleManifest,form:string,values:Record<string,string>) {
  // Drafts can be incomplete. Never accept extra keys or a user-supplied parent link.
  const allowed=m.forms.find(f=>f.id===form)!.fields
  for(const [key,value] of Object.entries(values)) {
    const field=allowed.find(f=>f.id===key)
    if(!field || field.type==='reference' || (field.type!=='textarea' && value.length>500))
      throw new ApiError(400,'Das Feld gehört nicht zu diesem Entwurf oder ist zu lang.')
  }
}

// All writers lock the parent first, including final entry validation in quota.ts.
// Keep the revision even for a cleared draft to prevent stale windows reviving it.
async function replace(db:PoolClient,s:Scope,expected:number,values:Record<string,string>|null,finish=false) {
  const {rows:[current]}=await db.query('SELECT revision,encrypted IS NOT NULL AS present FROM module_drafts WHERE '+where,params(s))
  if((current?.revision ?? 0)!==expected) throw new ApiError(409,'Der Entwurf wurde inzwischen geändert. Eingaben sichern und das Formular neu öffnen.')
  const next=expected+1
  await db.query(`INSERT INTO module_drafts(author_id,patient_id,module_id,parent_id,form_id,revision,encrypted)
    VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (author_id,parent_id,form_id) DO UPDATE SET
    encrypted=excluded.encrypted,revision=excluded.revision,updated_at=clock_timestamp()`,
    [...params(s),next,values && sealJson(context(s,next),values)])
  if(values || current?.present) await audit(db,s.author,'module.draft.'+(values?'saved':finish?'completed':'discarded'),s.module+'.'+s.form,s.patient)
  return {revision:next}
}

export async function finishQuotaDraft(db:PoolClient,author:string,patient:string,module:string,parent:string,form:string,expected:unknown) {
  return replace(db,{author,patient,module,parent,form:kind.parse(form)},revision.parse(expected),null,true)
}

export function quotaDraftRouter(pool:Pool) {
  const router=Router()
  const path='/:id/patients/:patientId/quota-drafts/:quotaId/:form'
  const writer=requirePermission('core.patients.read','core.records.read','core.records.write')
  const scope=(req:Request):Scope=>({author:req.user.id,module:String(req.params.id),patient:identifier.parse(req.params.patientId),
    parent:identifier.parse(req.params.quotaId),form:kind.parse(req.params.form)})
  router.get(path,writer,async(req,res)=>{
    const s=scope(req)
    const result=await transaction(pool,async db=>{
      await access(db,req,s)
      const {rows:[row]}=await db.query('SELECT revision,encrypted,updated_at AS "updatedAt" FROM module_drafts WHERE '+where,params(s))
      const values=row?.encrypted ? readJson(context(s,row.revision),row.encrypted):null
      if(values) await audit(db,s.author,'module.draft.viewed',s.module+'.'+s.form,s.patient)
      return {revision:row?.revision ?? 0,updatedAt:row?.updatedAt,values}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.put(path,writer,async(req,res)=>{
    const s=scope(req)
    const input=update.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      const module=await access(db,req,s,true)
      if(input.values){
        checkFields(module,s.form,input.values)
        // The parent reference is encrypted. Check the latest ledger under the same lock as closure.
        const {rows}=await db.query(`SELECT id,author_id,protected_data FROM module_entries
          WHERE module_id=$1 AND patient_id=$2 AND form_id='close'`,[s.module,s.patient])
        if(rows.some(r=>readJson<{quota:string}>(['module',s.patient,r.author_id,s.module,'close',r.id].join('/'),r.protected_data).quota===s.parent))
          throw new ApiError(409,'Serie beendet. Vorhandene Entwürfe können Sie noch lesen oder verwerfen.')
      }
      return replace(db,s,input.revision,input.values)
    },db=>access(db,req,s))
    res.json(result)
  })
  return router
}
