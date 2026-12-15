import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import {calendarDate,clock,minutes} from '../shared/dates.js'
import {formPermission,type ModuleEntry} from '../shared/modules.js'
import type {NewAppointment,NewPatient,User} from '../shared/types.js'
import {visitFields,visitLabels,visitMinutes,type VisitContent,type VisitDraft,type VisitField,
  type VisitReceipt,type VisitResult,type VisitStop,type VisitVersion} from '../shared/visits.js'
import {readModuleAmendments} from './archive.js'
import {lockPractitioner} from './calendar.js'
import {day} from './calendar-day.js'
import {allowedPatients,coverageEndSql} from './coverage.js'
import {indexKey,readJson,sealJson} from './data-protection.js'
import {requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,snapshotTransaction} from './helpers.js'
import {activeModule,insertModuleEntry,parseEntry} from './modules/entries.js'
import {readEntries,validateSeriesEntry} from './modules/series.js'
import {writeOnce} from './operations.js'

const mod='physiotherapy'
const hash=z.string().regex(/^[a-f0-9]{64}$/)
const time=z.iso.time({precision:-1})
const positive=z.int().positive()
const base=z.strictObject({date:day,start:time,end:time,appointmentRevision:positive,patientRevision:positive,
  travelRevision:positive,series:hash})
const include=z.array(z.enum(visitFields)).max(visitFields.length).refine(items=>new Set(items).size===items.length)
const source=z.strictObject({id:identifier,base,include,expiresAt:positive})
const receipt=source.extend({token:hash})
const confirmation={confirmed:z.literal(true),appointmentRevision:positive,revision:z.int().nonnegative()}
const padding=z.int().min(0).max(240)
const travel=z.strictObject({...confirmation,before:padding,after:padding})
const prepare=z.strictObject({...confirmation,include})
const note=z.string().trim().max(8000).regex(/^[^\0]*$/)
const sync=z.strictObject({receipt,notes:note.min(1),exercises:note.default(''),evidence:z.enum(['Bestätigt','Offen'])})
const decision=z.strictObject({id:identifier,revision:positive,confirmed:z.literal(true)})
const changed=()=>new ApiError(409,'Der Besuch hat sich geändert. Bitte neu abgleichen.')
const missing=()=>new ApiError(404,'Kein eigener Hausbesuch für diesen Termin.')
const overlap=()=>new ApiError(409,'Die Zeit überschneidet sich mit einem Termin oder einer reservierten Wegezeit.')
const digest=(input:unknown)=>createHash('sha256').update(JSON.stringify(input)).digest('hex')

interface Draft {
  id:string
  author:string
  digest:string
  base:VisitVersion
  include:VisitField[]
  text:VisitDraft
}
interface Stored {
  revision:number
  patient:string
  before:number
  after:number
  travelRevision:number
  pending?:Draft
  discarded?:string
  applied?:{id:string,author:string,sessionId:string,fromRevision:number}
}
interface AppointmentRow {
  id:string,staff:string,patient:string,series:string,date:string,start:string,end:string,
  appointmentRevision:number,patientRevision:number,protected_data:Buffer,documented:boolean,
  cancelled:boolean,revision:number|null,encrypted:Buffer|null,linked:string|null,
}
function unpack(row:Pick<AppointmentRow,'id'|'patient'|'revision'|'encrypted'|'linked'>):Stored {
  if(!row.encrypted) return {revision:0,patient:row.patient,before:0,after:0,travelRevision:0}
  const data=readJson<Stored>('extension/'+row.id,row.encrypted)
  if(data.patient!==row.patient || row.linked!==row.patient || row.revision!==data.revision) throw changed()
  return data
}

async function save(db:PoolClient,id:string,data:Stored) {
  const prior=data.revision++
  const encrypted=sealJson('extension/'+id,data)
  const stored=prior===0
    ?await db.query(`INSERT INTO extension_records(id,feature,patient_id,encrypted)
      VALUES($1,'visits',$2,$3) ON CONFLICT DO NOTHING`,[id,data.patient,encrypted])
    :await db.query(`UPDATE extension_records SET revision=revision+1,encrypted=$2
      WHERE id=$1 AND feature='visits' AND revision=$3 AND patient_id=$4`,[id,encrypted,prior,data.patient])
  if(!stored.rowCount) throw changed()
}

type TravelSlot=Pick<NewAppointment,'date'|'userId'|'start'|'end'>
// Called inside the calendar's day lock. A generic conflict must also apply
// to bookings by users with no access to the underlying visit.
export async function checkVisitTravel(db:PoolClient,input:TravelSlot,appointmentId?:string,reserving=false) {
  const {rows}=await db.query<AppointmentRow>(`SELECT a.id,a.patient_id AS patient,a.user_id AS staff,
    to_char(a.day,'YYYY-MM-DD') AS date,to_char(a.starts_at,'HH24:MI') AS start,to_char(a.ends_at,'HH24:MI') AS "end",
    e.revision,e.encrypted,e.patient_id AS linked
    FROM appointments a JOIN extension_records e ON e.id=a.id AND e.feature='visits'
    WHERE a.cancelled_at IS NULL AND ((a.day=$1 AND a.user_id=$2) OR a.id=$3)`,
    [input.date,input.userId,appointmentId])
  for(const row of rows) {
    const data=unpack(row)
    if(row.id===appointmentId && reserving) continue
    if(!data.before && !data.after && !data.pending) continue
    if(row.id===appointmentId) {
      if(row.staff!==input.userId || row.date!==input.date || row.start!==input.start || row.end!==input.end) {
        throw new ApiError(409,'Vor dem Verschieben bitte die Wegezeit des Hausbesuchs freigeben.')
      }
    } else if(minutes(input.start)<minutes(row.end)+data.after && minutes(input.end)>minutes(row.start)-data.before) {
      throw overlap()
    }
  }
}

async function access(db:PoolClient,user:User) {
  const manifest=await activeModule(db,mod,'entries:write')
  if(!manifest.series || !manifest.permissions.includes('entries:read') ||
    !can(user,formPermission(mod,'session','write')) ||
    !manifest.forms.every(f=>can(user,formPermission(mod,f.id,'read')))) {
    throw new ApiError(403,'Leserechte für die vollständige Physiotherapieserie und Schreibrecht für Sitzungen erforderlich.')
  }
  return manifest
}
const query=`SELECT a.id,a.patient_id AS patient,a.series_id AS series,a.user_id AS staff,
  a.revision AS "appointmentRevision",p.revision AS "patientRevision",p.protected_data,
  to_char(a.day,'YYYY-MM-DD') AS date,to_char(a.starts_at,'HH24:MI') AS start,to_char(a.ends_at,'HH24:MI') AS "end",
  a.cancelled_at IS NOT NULL AS cancelled,a.session_id IS NOT NULL AS documented,
  e.revision,e.encrypted,e.patient_id AS linked
  FROM appointments a JOIN module_entries m ON a.series_id=m.id AND a.patient_id=m.patient_id
  JOIN patients p ON p.id=a.patient_id
  LEFT JOIN extension_records e ON e.id=a.id AND e.feature='visits'
  WHERE m.module_id='physiotherapy' AND m.form_id='series' AND a.user_id=$1
    AND ($2::uuid[] IS NULL OR a.patient_id=ANY($2))`

function stop(row:AppointmentRow,data:Stored):VisitStop {
  const {firstName,lastName,birthDate}=readJson<NewPatient>('patient/'+row.patient,row.protected_data)
  const {id,date,start,end,appointmentRevision,cancelled,documented}=row
  return {id,date,start,end,appointmentRevision,cancelled,documented,
    patient:{id:row.patient,firstName,lastName,birthDate},before:data.before,after:data.after,
    revision:data.revision,pending:data.pending?.author===row.staff}
}

async function own(db:PoolClient,req:Request,id:string) {
  // Serialize with the ordinary series workflow. Read current versions only
  // after both the series and booking locks have been acquired.
  const args=[req.user.id,allowedPatients(req),id]
  const locked=await db.query(query+' AND a.id=$3 FOR UPDATE OF m FOR SHARE OF p',args)
  if(!locked.rowCount) throw missing()
  const {rows:[row]}=await db.query<AppointmentRow>(query+' AND a.id=$3 FOR UPDATE OF a',args)
  if(!row) throw missing()
  return {row,data:unpack(row)}
}

function sign(req:Request,row:AppointmentRow,value:unknown) {
  return createHmac('sha256',indexKey('review')).update(JSON.stringify(
    ['visits',req.sessionId,req.user.id,row.id,row.series,row.patient,value])).digest('hex')
}
function verify(token:string,expected:string) {
  if(!timingSafeEqual(Buffer.from(token),Buffer.from(expected))) throw changed()
}

async function reserve(db:PoolClient,req:Request,row:AppointmentRow,data:Stored,body:z.infer<typeof travel>) {
  const {before,after}=body
  if(row.cancelled || row.documented || (data.pending && !before && !after) || data.applied) throw changed()
  if(before || after) {
    const start=minutes(row.start)-before,end=minutes(row.end)+after
    if(start<0 || end>1439) throw new ApiError(400,'Die Wegezeit muss innerhalb des Besuchstages liegen.')
    await lockPractitioner(db,row.staff)
    await db.query('SELECT pg_advisory_xact_lock(1101,hashtext($1))',[row.date])
    const conflict=await db.query(`SELECT 1 FROM appointments WHERE day=$1 AND user_id=$2 AND cancelled_at IS NULL
      AND id<>$3 AND starts_at<$5 AND ends_at>$4 LIMIT 1`,[row.date,row.staff,row.id,clock(start),clock(end)])
    if(conflict.rowCount) throw overlap()
    await checkVisitTravel(db,{date:row.date,userId:row.staff,start:clock(start),end:clock(end)},row.id,true)
  }
  data.before=before
  data.after=after
  data.travelRevision++
  await save(db,row.id,data)
  await audit(db,req.user.id,'visits.travel',row.id,row.patient)
  return {revision:data.revision}
}

async function context(db:PoolClient,row:AppointmentRow,data:Stored,version:string) {
  const entries=await readEntries(db,mod,[row.patient],true)
  const related=entries.filter(e=>e.id===row.series || e.values.series===row.series)
  const order=related.find(e=>e.id===row.series)
  if(!order) throw missing()
  const ids=related.map(e=>e.id)
  // Corrections have a foreign key to their original entry. Lock those
  // targets before taking the snapshot used to accept a draft.
  await db.query('SELECT id FROM module_entries WHERE id=ANY($1) ORDER BY id FOR UPDATE',[ids])
  const amendments=(await readModuleAmendments(db,row.patient,mod,[...new Set(related.map(e=>e.formId))]))
    .filter(a=>ids.includes(a.entryId))
  const {date,start,end,appointmentRevision,patientRevision}=row
  const snapshot:VisitVersion={date,start,end,appointmentRevision,patientRevision,travelRevision:data.travelRevision,
    series:digest([version,ids,amendments.map(a=>a.id)])}
  const blocked:string[]=[]
  if(row.cancelled) blocked.push('Termin abgesagt')
  if(row.documented) blocked.push('Termin bereits dokumentiert')
  if(related.some(e=>e.formId==='close')) blocked.push('Serie beendet')
  if(related.filter(e=>e.formId==='session' && !e.values.review).length>=Number(order.values.units)) blocked.push('Keine freie Einheit')
  if(!data.before && !data.after) blocked.push('Keine reservierte Wegezeit')
  const patient=readJson<NewPatient>('patient/'+row.patient,row.protected_data)
  const content=(fields:VisitField[])=>fields.map((field):VisitContent=>{
    const label=visitLabels[field]
    function entry(e:ModuleEntry|undefined,keys:string[]) {
      return {label,text:e?keys.map(k=>e.values[k]).filter(Boolean).join(' · '):'Nicht vorhanden',
        changes:amendments.filter(a=>a.entryId===e?.id).map(a=>a.kind==='correction'?'Berichtigung · '+a.content:'Nachtrag · '+a.content)}
    }
    if(field==='plan') return entry(related.find(e=>e.formId==='plan'),['date','exercises','frequency'])
    if(field==='order') return entry(order,['title','prescribed','treatment','goal'])
    if(field==='previous') return entry(related.find(e=>e.formId==='session'),['date','notes','exercises'])
    return {label,text:patient[field] || 'Nicht hinterlegt',changes:[]}
  })
  return {snapshot,blocked,content}
}

type VisitContext=Awaited<ReturnType<typeof context>>
function compare(req:Request,row:AppointmentRow,data:Stored,live:VisitContext):VisitResult {
  const draft=data.pending
  if(!draft || draft.author!==req.user.id) throw missing()
  const {base:old}=draft
  const {snapshot:now,blocked}=live
  const changes=[...blocked]
  if(old.date!==now.date) changes.push('Besuchstag geändert')
  if(old.appointmentRevision!==now.appointmentRevision) changes.push('Termin geändert')
  if(old.patientRevision!==now.patientRevision) changes.push('Stammdaten geändert')
  if(old.travelRevision!==now.travelRevision) changes.push('Wegezeit geändert')
  if(old.series!==now.series) changes.push('Serie oder Nachträge geändert')
  const allow=!blocked.length && old.date===now.date && changes.length
  return {state:changes.length?'conflict':'ready',id:draft.id,revision:data.revision,
    stop:stop(row,data),draft:draft.text,original:old,changes,current:live.content(draft.include),
    ...(allow?{token:sign(req,row,['rebase',draft.id,data.revision,now])}:{})}
}

async function leaseEnd(db:PoolClient,req:Request) {
  const {rows:[session]}=await db.query(`SELECT least(s.expires_at,s.idle_until,${coverageEndSql}) AS deadline
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE u.id=$1 AND s.session_id=$2`,[req.user.id,req.sessionId])
  if(!session || session.deadline.getTime()<=Date.now()) throw new ApiError(401,'Bitte erneut anmelden.')
  return Math.min(session.deadline.getTime(),Date.now()+visitMinutes*60000)
}

type Action='travel'|'prepare'|'review'|'resume'|'rebase'|'apply'|'discard'
async function handle(db:PoolClient,req:Request,id:string,action:Action) {
  const manifest=await access(db,req.user)
  const {row,data}=await own(db,req,id)
  const author=req.user.id
  if(action==='travel' || action==='prepare') {
    const body=(action==='travel'?travel:prepare).parse(req.body)
    if(data.revision!==body.revision || row.appointmentRevision!==body.appointmentRevision) throw changed()
    if('before' in body) {
      if(!can(req.user,mod+'.series.schedule')) throw new ApiError(403,'Kein Planungsrecht für diese Serie.')
      return reserve(db,req,row,data,body)
    }
    const live=await context(db,row,data,manifest.version)
    if(row.date!==calendarDate() || data.pending || data.applied || live.blocked.length) {
      throw new ApiError(409,'Nur heutige offene Besuche mit Wegezeit und freier Einheit vorbereiten.')
    }
    await audit(db,author,'visits.prepared',id,row.patient)
    const expiresAt=await leaseEnd(db,req)
    const meta=source.parse({id:randomUUID(),base:live.snapshot,include:body.include,expiresAt})
    const proof:VisitReceipt={...meta,token:sign(req,row,[meta,data.discarded])}
    return {stop:stop(row,data),receipt:proof,content:live.content(body.include),remaining:expiresAt-Date.now()}
  }

  if(action==='review') {
    const {receipt:stamp,...text}=sync.parse(req.body)
    const {token,...meta}=stamp
    verify(token,sign(req,row,[meta,data.discarded]))
    if(stamp.expiresAt<=Date.now()) throw new ApiError(410,'Der Tagesausschnitt ist abgelaufen.')
    if(data.applied || data.discarded===stamp.id) throw changed()
    if(!data.pending) {
      data.pending={id:stamp.id,author,base:stamp.base,include:stamp.include,text,digest:digest(text)}
      await save(db,id,data)
    } else if(data.pending.id!==stamp.id || data.pending.author!==author || data.pending.digest!==digest(text)) {
      throw new ApiError(409,'Es liegt bereits ein anderer Entwurf vor. Bitte zuerst den gespeicherten Stand klären.')
    }
  }

  if(action==='review' || action==='resume') {
    const view=compare(req,row,data,await context(db,row,data,manifest.version))
    await audit(db,author,'visits.reviewed',id,row.patient)
    return view
  }
  const input=(action==='rebase'?decision.extend({token:hash}):decision).parse(req.body)
  const applied=data.applied
  if(action==='apply' && applied?.author===author && applied.id===input.id && applied.fromRevision===input.revision) {
    return {state:'applied',id:input.id,revision:data.revision,sessionId:applied.sessionId}
  }
  const draft=data.pending
  if(!draft || draft.author!==author || draft.id!==input.id || input.revision!==data.revision) throw changed()
  if(action==='discard') {
    data.discarded=draft.id
    delete data.pending
    await save(db,id,data)
    await audit(db,author,'visits.discarded',id,row.patient)
    return {revision:data.revision}
  }
  const live=await context(db,row,data,manifest.version)
  const result=compare(req,row,data,live)
  if(action==='rebase' && 'token' in input) {
    if(result.state!=='conflict' || !result.token) throw changed()
    verify(input.token as string,result.token)
    draft.base=live.snapshot
    await save(db,id,data)
    await audit(db,author,'visits.rebased',id,row.patient)
    return compare(req,row,data,live)
  }
  if(result.state!=='ready' || action!=='apply') throw changed()

  // Use exactly the module's validated session path, including its deferred
  // appointment link, unit limit and evidence rules. Commit the receipt with it.
  const sessionId=randomUUID()
  const {fields}=parseEntry(manifest,{formId:'session',values:{
    series:row.series,appointment:row.id,appointmentRevision:row.appointmentRevision,date:row.date,
    notes:draft.text.notes,exercises:draft.text.exercises,evidence:draft.text.evidence,
  }})
  await validateSeriesEntry(db,req.user,manifest,row.patient,'session',fields,sessionId)
  await insertModuleEntry(db,req.user,mod,row.patient,'session',fields,sessionId)
  data.applied={id:draft.id,author,sessionId,fromRevision:data.revision}
  delete data.pending
  await save(db,id,data)
  await audit(db,author,'visits.applied',id,row.patient)
  return {state:'applied',id:draft.id,revision:data.revision,sessionId}
}

export function visitsRouter(pool:Pool) {
  const router=Router()
  const base='/visits'
  router.use(base,requireFeature('visits'),requirePermission('core.patients.read','core.records.read','core.records.write',
    'core.calendar.read','core.calendar.manage'))
  router.get(base,async(req,res)=>{
    const {date}=z.strictObject({date:day}).parse(req.query)
    const result=await snapshotTransaction(pool,async db=>{
      await access(db,req.user)
      const {rows}=await db.query<AppointmentRow>(query+' AND a.day=$3 ORDER BY a.starts_at,a.id',
        [req.user.id,allowedPatients(req),date])
      const items=rows.map(row=>stop(row,unpack(row))).filter(item=>item.pending || !item.cancelled && (!item.documented || item.revision))
      await audit(db,req.user.id,'visits.listed','visits')
      return {items}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  for(const action of ['travel','prepare','review','resume','rebase','apply','discard'] as const) {
    router.post(base+'/:id/'+action,async(req,res)=>{
      const id=identifier.parse(req.params.id)
      // No response cache for contact data. The appointment record itself
      // carries the durable, actor-bound acknowledgement for /apply retries.
      if(req.get('Idempotency-Key') && action!=='apply') throw new ApiError(400,'Bitte die Prüfkennung des Besuchs verwenden.')
      const result=await writeOnce(req,pool,db=>handle(db,req,id,action),async db=>{
        await access(db,req.user)
        await own(db,req,id)
      })
      res.json(result)
    })
  }
  return router
}
