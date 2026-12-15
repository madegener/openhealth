import {Router, type Request, type Response} from 'express'
import type {Pool, PoolClient} from 'pg'
import {z} from 'zod'
import {calendarDate} from '../../shared/dates.js'
import type {ModuleEntry} from '../../shared/modules.js'
import {applicationSummary, quotaReadRequirements, quotaSummary} from '../../shared/quota.js'
import {
  quotaAdminFilters, quotaBoardFilters, quotaLowThreshold,
  type QuotaBoard, type QuotaBoardFilter, type QuotaBoardItem,
} from '../../shared/quota-board.js'
import type {PatientSummary} from '../../shared/types.js'
import {allowedPatients, coverageScopeSql} from '../coverage.js'
import {readJson} from '../data-protection.js'
import {ApiError, audit, checkReadSession, requirePermission, snapshotTransaction} from '../helpers.js'
import {activeModule} from './entries.js'
import {hasQuotaContext} from './quota.js'
import {readEntries} from './series.js'

const integer = z.union([z.number(),z.string().regex(/^[0-9]{1,8}$/).transform(Number)])
const page = z.strictObject({
  filter:z.enum(quotaBoardFilters).default('all'),
  offset:integer.pipe(z.int().min(0).max(10_000_000)).default(0),
  limit:integer.pipe(z.int().min(1).max(100)).default(50),
})
const search = page.extend({q:z.string().max(100).trim().default('')})
type Selection = z.infer<typeof search>

function series(item:QuotaBoardItem, quota:ModuleEntry, ledger:ModuleEntry[], clinical:boolean) {
  const {approved, used, remaining, sessions, status, reviewOn} = quotaSummary(quota,ledger)
  item.quotaId = quota.id
  item.approved = approved
  // In the office the review date cannot depend on a hidden clinical closure.
  const review = clinical ? reviewOn : quota.values.reviewOn
  if (typeof review==='string') item.reviewOn = review
  if (clinical) {
    // readEntries uses the same creation order as validateQuotaEntry. An
    // intervening session or adjustment invalidates a previous final report.
    const latest = ledger[0]
    const currentReport = latest?.formId==='report' && latest.values.kind==='Abschlussbericht'
    const reportDue = status==='Offen' && remaining===0 && !currentReport
    Object.assign(item,{used,remaining,sessions,status,reportDue})
  }
}

function patientRows(patient:PatientSummary, entries:ModuleEntry[], clinical:boolean) {
  const rows:QuotaBoardItem[] = []
  const quotas = new Map<string,ModuleEntry>()
  const children = new Map<string,ModuleEntry[]>()
  for (const entry of entries) {
    if (entry.formId==='quota') quotas.set(entry.id,entry)
    const parent = entry.values.application ?? entry.values.quota
    if (typeof parent!=='string') continue
    const list = children.get(parent) ?? []
    list.push(entry)
    children.set(parent,list)
  }
  for (const root of entries) {
    if (root.formId!=='applications' && root.formId!=='quota') continue
    const item = {patient,rootId:root.id,name:String(root.values.name)}
    if (root.formId==='applications') {
      const state = applicationSummary(root,children.get(root.id) ?? [])
      const row:QuotaBoardItem = {...item,date:state.date,stage:state.stage}
      if (state.followUp) row.followUp = state.followUp
      const quota = state.quotaId && quotas.get(state.quotaId)
      if (quota) series(row,quota,children.get(quota.id) ?? [],clinical)
      rows.push(row)
    } else if (root.formId==='quota' && !root.values.application) {
      // An upgraded v1.0 series has no trustworthy link to a particular application.
      const row = {...item,date:String(root.values.date),stage:'Altserie'}
      series(row,root,children.get(root.id) ?? [],clinical)
      rows.push(row)
    }
  }
  return rows
}

function deadline(item:QuotaBoardItem) {
  return item.followUp ?? item.reviewOn
}

function matches(filter:QuotaBoardFilter, item:QuotaBoardItem, today:string) {
  const day = deadline(item)
  switch (filter) {
    case 'all': return true
    case 'due': return !!day && day<=today
    case 'today': return day===today
    case 'pending': return item.stage==='In Vorbereitung' || item.stage==='Eingereicht'
    case 'approved': return item.stage==='Bewilligt' && !item.quotaId
    case 'rejected': return item.stage==='Abgelehnt'
    case 'open': return item.status==='Offen'
    case 'closed': return item.status==='Abgeschlossen' || item.status==='Abgebrochen'
    case 'low': return item.status==='Offen' && item.remaining!==undefined && item.remaining<=quotaLowThreshold
    case 'report': return item.reportDue===true
  }
}

function normalize(text:string) {
  return text.toLowerCase().replaceAll('ß','ss').normalize('NFD').replace(/\p{M}/gu,'')
}

export async function listQuotaBoard(db:PoolClient,moduleId:string,clinical:boolean,scope:string[]|null,
  {filter,offset,limit,q}:Selection):Promise<QuotaBoard> {
  const filters:readonly QuotaBoardFilter[] = clinical ? quotaBoardFilters : quotaAdminFilters
  if (!filters.includes(filter)) throw new ApiError(403,'Für diesen Filter sind alle klinischen Leserechte erforderlich.')
  const counts:QuotaBoard['counts'] = {}
  for (const key of filters) counts[key] = 0
  const items:QuotaBoardItem[] = []
  const today = calendarDate()
  const words = normalize(q).split(/\s+/).filter(Boolean)
  const forms = quotaReadRequirements(clinical ? 'session' : 'applications')
  let after:string|null = null
  for (;;) {
    // Restrict patients before decryption. For administrative readers even
    // the set of fetched entries is independent of all clinical activity.
    const patients:{id:string,protected_data:Buffer}[] = (await db.query(`
      SELECT id,protected_data FROM patients p
      WHERE ($1::uuid[] IS NULL OR p.id=ANY($1)) AND ($2::uuid IS NULL OR p.id>$2)
        AND EXISTS (SELECT 1 FROM module_entries e WHERE e.patient_id=p.id
          AND e.module_id=$3 AND e.form_id IN ('applications','quota'))
      ORDER BY p.id LIMIT 50`,[scope,after,moduleId])).rows
    if (!patients.length) break
    const entries = await readEntries(db,moduleId,patients.map(p=>p.id),true,forms)
    const byPatient = new Map<string,ModuleEntry[]>()
    for (const entry of entries) {
      const group = byPatient.get(entry.patientId) ?? []
      group.push(entry)
      byPatient.set(entry.patientId,group)
    }
    for (const {id,protected_data} of patients) {
      const {firstName,lastName,birthDate} = readJson<PatientSummary>('patient/'+id,protected_data)
      const patient = {id,firstName,lastName,birthDate}
      for (const item of patientRows(patient,byPatient.get(id) ?? [],clinical)) {
        const text = normalize([firstName,lastName,birthDate,item.name].join(' '))
        if (!words.every(word=>text.includes(word))) continue
        for (const key of filters) {
          if (!matches(key,item,today)) continue
          counts[key] = (counts[key] ?? 0)+1
          if (key===filter) items.push(item)
        }
      }
    }
    if (patients.length<50) break
    after = patients.at(-1)!.id
  }
  items.sort((a,b)=>(deadline(a) ?? '9999-99-99').localeCompare(deadline(b) ?? '9999-99-99') ||
    a.date.localeCompare(b.date) || a.rootId.localeCompare(b.rootId))
  return {today,clinical,items:items.slice(offset,offset+limit),counts,offset,total:items.length}
}

export function quotaBoardRouter(pool:Pool):Router {
  const router = Router()
  const read = requirePermission('core.patients.read','core.records.read')
  async function send(req:Request,res:Response) {
    const id = z.string().regex(/^[a-z][a-z0-9-]{0,62}$/).parse(req.params.id)
    const scope = allowedPatients(req)
    const selection = req.method==='POST' ? search.parse(req.body) : {...page.parse(req.query),q:''}
    const result = await snapshotTransaction(pool,async db=>{
      const module = await activeModule(db,id,'entries:read')
      if (!module.quotaSeries) throw new ApiError(404,'Das Modul unterstützt keine Kontingentserien.')
      if (!hasQuotaContext(req.user,module,'applications')) {
        throw new ApiError(403,'Für die Kontingentliste fehlen Verwaltungsleserechte.')
      }
      const clinical = hasQuotaContext(req.user,module,'session')
      const board = await listQuotaBoard(db,module.id,clinical,scope,selection)
      await audit(db,req.user.id,clinical?'quota.board.clinical.viewed':'quota.board.viewed',module.id)
      return board
    })
    // A grant can lapse while computing counts. Check the original scope,
    // including the patients not shown on this page, before sending anything.
    if (scope) {
      const stillValid = await pool.query(`SELECT 1 FROM users u WHERE u.id=$1 AND $2::uuid[] <@ (${coverageScopeSql})`,
        [req.user.id,scope])
      if (!stillValid.rowCount) throw new ApiError(401,'Bitte erneut anmelden.')
    }
    await checkReadSession(pool,req)
    res.json(result)
  }
  router.get('/:id/quota-board',read,send)
  router.post('/:id/quota-board/search',read,send)
  return router
}
