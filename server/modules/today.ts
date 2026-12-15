import type {PoolClient} from 'pg'
import {can} from '../../shared/access.js'
import {formPermission, type ModuleManifest} from '../../shared/modules.js'
import type {TodayItem, TodaySource} from '../../shared/today.js'
import type {User} from '../../shared/types.js'
import {dueGoals} from './goals.js'
import {activeModule} from './entries.js'
import {hasQuotaContext} from './quota.js'
import {listQuotaBoard} from './quota-board.js'
import {readEntries} from './series.js'

type Event = Omit<TodayItem,'source'|'patient'> & {patientId:string}
type Provider = (db:PoolClient, user:User, scope:string[]|null, day:string)=>Promise<Event[]>

async function installed(db:PoolClient, property:'series'|'quotaSeries') {
  const {rows}=await db.query<{id:string}>(`
    SELECT id FROM module_installations WHERE active AND manifest ? $1 ORDER BY id`,[property])
  return rows.map(row=>row.id)
}

const replacement:Provider=async (db,user,scope)=>{
  if (!can(user,'core.calendar.manage') || !can(user,'core.calendar.read')) return []
  const items:Event[]=[]
  for (const moduleId of await installed(db,'series')) {
    if (!can(user,moduleId+'.series.schedule')) continue
    const module=await activeModule(db,moduleId,'entries:read')
    if(!module.series || !module.permissions.includes('entries:write')) continue
    // Only the last cancelled link of each replacement chain is actionable.
    const {rows}=await db.query<{id:string,patientId:string,date:string,start:string,reference:string}>(`
      SELECT a.id, a.patient_id AS "patientId", to_char(a.day,'YYYY-MM-DD') AS date,
        to_char(a.starts_at,'HH24:MI') AS start, a.series_id AS reference
      FROM appointments a JOIN module_entries e ON e.id=a.series_id AND e.patient_id=a.patient_id
      WHERE e.module_id=$1 AND e.form_id='series' AND a.cancelled_at IS NOT NULL
        AND ($2::uuid[] IS NULL OR a.patient_id=ANY($2))
        AND NOT EXISTS (SELECT 1 FROM appointments n WHERE n.replaces_id=a.id)`,[moduleId,scope])
    if (!rows.length) continue
    const entries=await readEntries(db,moduleId,[...new Set(rows.map(r=>r.patientId))],false)
    const closed=new Set(entries.filter(e=>e.formId==='close').map(e=>e.values.series))
    for (const row of rows) if (!closed.has(row.reference)) items.push({...row,moduleId})
  }
  return items
}

function mayEdit(user:User,module:ModuleManifest,form:string) {
  return module.quotaSeries && module.permissions.includes('entries:write') &&
    can(user,'core.records.read') && can(user,'core.records.write') &&
    hasQuotaContext(user,module,form) && can(user,formPermission(module.id,form,'write'))
}

const followUp:Provider=async (db,user,scope)=>{
  const items:Event[]=[]
  for (const moduleId of await installed(db,'quotaSeries')) {
    const module=await activeModule(db,moduleId,'entries:read')
    if (!mayEdit(user,module,'decision')) continue
    // The administrative projection never reads session notes or clinical closure.
    const board=await listQuotaBoard(db,moduleId,false,scope,{filter:'due',offset:0,limit:Number.MAX_SAFE_INTEGER,q:''})
    for (const {patient,followUp,rootId} of board.items) {
      if (followUp) items.push({moduleId,patientId:patient.id,id:rootId,reference:rootId,date:followUp})
    }
  }
  return items
}

const draft:Provider=async (db,user,scope)=>{
  const items:Event[]=[]
  for (const moduleId of await installed(db,'quotaSeries')) {
    const module=await activeModule(db,moduleId,'entries:read')
    const forms=['session','report'].filter(form=>mayEdit(user,module,form))
    if (!forms.length) continue
    // Resolve the owning case from the quota. Never select encrypted draft contents.
    const {rows}=await db.query<{id:string,patientId:string,reference:string,form:'session'|'report',date:string}>(`
      SELECT id, patient_id AS "patientId", parent_id AS reference, form_id AS form,
        to_char(updated_at AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD') AS date
      FROM module_drafts WHERE author_id=$1 AND module_id=$2 AND encrypted IS NOT NULL
        AND form_id=ANY($3) AND ($4::uuid[] IS NULL OR patient_id=ANY($4))`,[user.id,moduleId,forms,scope])
    if (!rows.length) continue
    const entries=await readEntries(db,moduleId,[...new Set(rows.map(r=>r.patientId))],true,['quota'])
    const quotas=new Map(entries.map(q=>[q.id,q]))
    for (const row of rows) {
      const quota=quotas.get(row.reference)
      if (quota && quota.patientId===row.patientId) items.push({...row,moduleId,caseId:String(quota.values.application ?? quota.id)})
    }
  }
  return items
}

const evaluation:Provider=async (db,user,scope,day)=>{
  const rows=await dueGoals(db,user,scope,day)
  return rows.map(({patientId,moduleId,goalId,review})=>({patientId,moduleId,id:goalId,reference:goalId,date:review}))
}

export const todaySources:Record<TodaySource,Provider>={replacement,followUp,draft,evaluation}
