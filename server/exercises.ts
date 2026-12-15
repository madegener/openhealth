import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import {calendarDate,plusDays} from '../shared/dates.js'
import type {ExerciseFeedback,ExerciseRelease,ExerciseSheet,ExerciseView,VoicePreview,VoiceTask} from '../shared/exercises.js'
import {formPermission,type ModuleEntry} from '../shared/modules.js'
import type {User} from '../shared/types.js'
import {actorSql} from './access.js'
import {coverageScopeSql,coverageEndSql} from './coverage.js'
import {readJson,sealJson} from './data-protection.js'
import {enabled,requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,transaction} from './helpers.js'
import {activeModule} from './modules/entries.js'
import {readEntries} from './modules/series.js'
import {writeOnce} from './operations.js'
import {decodePatient} from './patients.js'
import {livePilot,pilotLock} from './pilot-state.js'

type Address={moduleId:string,patientId:string,seriesId:string}
type Message=ExerciseFeedback & {operation:string,origin:'portal'|'manual',answeredBy?:string}
type Release=Address & {
  id:string
  issuer:string
  planId:string
  digest?:string
  shareable?:boolean
  expires:string
  version:number
  withdrawn?:string
  feedback:Message[]
}
const base='/modules/:moduleId/patients/:patientId/series/:seriesId'
const conflict=()=>new ApiError(409,'Der Stand hat sich geändert. Bitte neu laden und erneut prüfen.')
const denied=()=>new ApiError(403,'Kein Zugriff auf diese Aktion in der Serie.')
const inactive=()=>new ApiError(410,'Dieser Zugang ist nicht verfügbar. Bitte an die Praxis wenden.')
const key=(id:string)=>'extension/'+id
const secret=()=>randomBytes(24).toString('base64url')
const digest=(code:string)=>createHash('sha256').update(code).digest('hex')
// Use a non-secret lookup key, never the code, in links, database keys and audit events.
const lookup=(hash:string)=>[hash.slice(0,8),hash.slice(8,12),'4'+hash.slice(13,16),'a'+hash.slice(17,20),hash.slice(20,32)].join('-')
const address=(req:Request):Address=>({
  moduleId:z.string().regex(/^[a-z][a-z0-9-]{0,62}$/).parse(req.params.moduleId),
  patientId:identifier.parse(req.params.patientId),seriesId:identifier.parse(req.params.seriesId),
})

async function load(db:PoolClient,actor:User,where:Address,write?:'plan'|'session') {
  const {moduleId,seriesId,patientId}=where
  const manifest=await activeModule(db,moduleId,'entries:read')
  if (!manifest.series || !['core.patients.read','core.records.read','core.calendar.read'].every(r=>can(actor,r))
    || !manifest.forms.every(f=>can(actor,formPermission(moduleId,f.id,'read')))) throw denied()
  if (write && (!manifest.permissions.includes('entries:write') || !can(actor,'core.records.write') ||
    !can(actor,formPermission(moduleId,write,'write')))) throw denied()
  // Take the same first lock as scheduling, changes of plan and closing the series.
  const row=await db.query(`SELECT id FROM module_entries WHERE module_id=$1 AND patient_id=$2
    AND id=$3 AND form_id='series' FOR UPDATE`,[moduleId,patientId,seriesId])
  if (!row.rowCount) throw new ApiError(404,'Serie nicht gefunden.')
  const entries=await readEntries(db,moduleId,[patientId],true,['series','plan','session','close'])
  const series=entries.find(e=>e.id===seriesId)!
  const related=entries.filter(e=>e.values.series===seriesId)
  // Recovery invalidates all preceding public links, including delegated
  // codes. The signed audit sequence also works across clock corrections.
  const {rows}=await db.query<{id:string,encrypted:Buffer,recovered:boolean}>(`
    SELECT id,encrypted,EXISTS (SELECT 1 FROM audit_log a WHERE a.action='recovery.reviewed' AND NOT EXISTS
      (SELECT 1 FROM audit_log released WHERE released.action='exercises.released' AND released.entity_id=e.id::text
         AND released.chain_position>a.chain_position)) AS recovered
    FROM extension_records e WHERE feature='exercises' AND patient_id=$1`,[patientId])
  const releases=rows.map(({id,encrypted,recovered})=>{
    const item=readJson<Release>(key(id),encrypted)
    if(recovered) {delete item.digest;item.shareable=false}
    if (item.id!==id || item.patientId!==patientId) throw conflict()
    return item
  }).filter(r=>r.seriesId===seriesId && r.moduleId===moduleId).sort((a,b)=>b.version-a.version)
  const plans=related.filter(e=>e.formId==='plan')
  const sessions=related.filter(e=>e.formId==='session')
  // An amendment references the entry by FK. The lock prevents a correction
  // committing between our amendment check and authorization for output.
  const ids=[...plans,...sessions].map(e=>e.id)
  await db.query('SELECT id FROM module_entries WHERE id=ANY($1) ORDER BY id FOR UPDATE',[ids])
  const changes=await db.query<{id:string,module_entry_id:string}>(`SELECT id,module_entry_id FROM amendments
    WHERE patient_id=$1 AND module_entry_id=ANY($2) ORDER BY id`,[patientId,ids])
  return {series,plans,sessions,releases,closed:related.some(e=>e.formId==='close'),
    amendments:(id:string)=>changes.rows.filter(e=>e.module_entry_id===id).map(e=>e.id).join('/')}
}
type Context=Awaited<ReturnType<typeof load>>
function status(c:Context,r:Release):ExerciseRelease['status'] {
  if (r.withdrawn) return 'withdrawn'
  if (r.expires<calendarDate()) return 'expired'
  if (c.amendments(r.planId)) return 'amended'
  return c.releases[0]?.id===r.id?'current':'replaced'
}
function sheet(c:Context,r:Release):ExerciseSheet {
  const values=c.plans.find(e=>e.id===r.planId)?.values
  if (!values) throw conflict()
  return {version:r.version,date:String(values.date),exercises:String(values.exercises),
    frequency:values.frequency?String(values.frequency):undefined}
}
function validSheet(c:Context,r:Release|undefined) {
  if (!r || status(c,r)!=='current') throw new ApiError(409,'Diese Fassung ist nicht mehr aktuell oder nicht freigegeben.')
  return sheet(c,r)
}

// Use exactly the staff print checks and the same series lock as withdrawal.
// Never pass portal codes, release identifiers or feedback to a copy issuer.
export async function currentExerciseCopy(db:PoolClient,actor:User,where:Address) {
  const c=await load(db,actor,where,'plan')
  const release=c.releases[0]
  if (!release || status(c,release)!=='current') return
  const current=validSheet(c,release)
  const original=c.plans.find(e=>e.id===release.planId)!
  let reason:string|undefined
  if (c.releases[1]) {
    const previous=sheet(c,c.releases[1])
    const changes=[]
    if(current.exercises!==previous.exercises) changes.push('Übungen')
    if(current.frequency!==previous.frequency) changes.push('Häufigkeit und Dauer')
    reason=changes.length?'Neue Freigabe mit Änderungen bei '+changes.join(' sowie ')+'.':
      'Erneute Freigabe mit unverändertem Übungstext.'
  }
  return {...current,reason,author:original.authorName,createdAt:original.createdAt}
}
function describe(c:Context,r:Release):ExerciseRelease {
  return {...sheet(c,r),id:r.id,planId:r.planId,portal:!!r.digest,expires:r.expires,status:status(c,r),
    feedback:r.feedback.map(({operation:_,...f})=>f)}
}
async function update(db:PoolClient,r:Release) {
  const result=await db.query(`UPDATE extension_records SET encrypted=$3, revision=revision+1
    WHERE feature='exercises' AND id=$1 AND patient_id=$2`,[r.id,r.patientId,sealJson(key(r.id),r)])
  if (!result.rowCount) throw conflict()
}
async function task(db:PoolClient,patient:string,entry:string,id:string,owner:string,title:string) {
  // A task is linked to its original form so that desk and handover
  // enforce live rights. No dictated or patient-supplied text in titles.
  const result=await db.query(`INSERT INTO workflow_tasks(id,event_id,patient_id,owner_id,source,title,due,notify)
    SELECT $1,id,patient_id,$2,'Behandlungsserie',$3,$4,true FROM audit_log
    WHERE action='module.entry.created' AND entity_id=$5 AND patient_id=$6 ORDER BY id LIMIT 1`,
    [id,owner,title,calendarDate(),entry,patient])
  if (!result.rowCount) throw conflict()
}
const text=z.string().trim().min(1).max(2000).regex(/^[^\0]+$/)
const confirmed=z.literal(true)
const code=z.string().trim().regex(/^[a-zA-Z0-9_-]{32}$/)
const message=z.strictObject({action:z.literal('feedback'),kind:z.enum(['question','feedback']),text,operation:identifier,confirmed})
const outside=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('read'),code}),message.extend({code}),
])
const releaseId=identifier
const staff=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('release'),planId:identifier,previous:identifier.nullable(),portal:z.boolean(),expires:z.iso.date(),confirmed}),
  z.strictObject({action:z.literal('withdraw'),releaseId,confirmed}),
  z.strictObject({action:z.literal('print'),releaseId,confirmed}),
  message.extend({releaseId}),
  z.strictObject({action:z.literal('answer'),releaseId,questionId:identifier,text,confirmed}),
])
async function feedback(db:PoolClient,r:Release,body:z.infer<typeof message>,actor?:string) {
  const origin=actor?'manual':'portal'
  const old=r.feedback.find(f=>f.operation===body.operation && f.origin===origin)
  if (old) {
    if (old.kind!==body.kind || old.text!==body.text) throw conflict()
    return {id:old.id}
  }
  if (r.feedback.length>=100) throw new ApiError(409,'Bitte direkt mit der Praxis klären.')
  const id=randomUUID()
  r.feedback.push({id,origin,kind:body.kind,text:body.text,operation:body.operation,at:new Date().toISOString()})
  await update(db,r)
  await task(db,r.patientId,r.planId,id,r.issuer,'Übungsplan · Rückmeldung prüfen')
  await audit(db,actor??r.issuer,actor?'exercises.feedback':'exercises.portal.feedback',id,r.patientId)
  return {id}
}
async function act(db:PoolClient,req:Request,body:z.infer<typeof staff>) {
  const where=address(req)
  const {patientId}=where
  const c=await load(db,req.user,where,'plan')
  const actor=req.user.id
  if (body.action==='release') {
    if (req.user.coverageOnly) throw denied()
    if (c.closed || c.plans[0]?.id!==body.planId || (c.releases[0]?.id??null)!==body.previous ||
      c.amendments(body.planId) || c.releases.some(r=>r.planId===body.planId && ['current','replaced'].includes(status(c,r)))) throw conflict()
    if (body.expires<calendarDate() || body.expires>plusDays(calendarDate(),90)) throw new ApiError(400,'Gültigkeit von heute bis maximal 90 Tage wählen.')
    const token=body.portal?secret():undefined
    const hash=token?digest(token):undefined
    const id=hash?lookup(hash):randomUUID()
    const item:Release={...where,id,digest:hash,issuer:actor,feedback:[],planId:body.planId,expires:body.expires,
      version:c.releases.length+1,shareable:!!token && enabled('patientApp')}
    await db.query(`INSERT INTO extension_records(id,feature,patient_id,encrypted) VALUES($1,'exercises',$2,$3)`,
      [id,patientId,sealJson(key(id),item)])
    await audit(db,actor,'exercises.released',id,patientId)
    return {id,code:token,version:item.version}
  }
  const r=c.releases.find(r=>r.id===body.releaseId)
  if (!r) throw conflict()
  if (body.action==='print') {
    const current=validSheet(c,r)
    await audit(db,actor,'exercises.printed',r.id,patientId)
    return current
  }
  if (body.action==='withdraw') {
    if (r.withdrawn) throw conflict()
    r.withdrawn=new Date().toISOString()
    await update(db,r)
    await audit(db,actor,'exercises.withdrawn',r.id,patientId)
    return {id:r.id}
  }
  if (body.action==='feedback') return feedback(db,r,body,actor)
  const f=r.feedback.find(f=>f.id===body.questionId)
  if (!f || f.answer) throw conflict()
  f.answer=body.text
  f.answeredBy=actor
  f.answeredAt=new Date().toISOString()
  await update(db,r)
  await db.query('UPDATE workflow_tasks SET done=true,revision=revision+1 WHERE id=$1 AND patient_id=$2 AND NOT done',[f.id,patientId])
  await audit(db,actor,'exercises.answered',f.id,patientId)
  return {id:f.id}
}

// A portal code conveys no staff identity. Check the original account,
// current patient scope and release under the same locks for every access.
// The id variant is only for a separately authenticated, sealed delegation.
export async function authorizeExerciseRelease(db:PoolClient,source:{code:string}|{id:string}) {
  const hash='code' in source?digest(source.code):undefined
  const id='id' in source?source.id:lookup(hash!)
  const {rows:[row]}=await db.query("SELECT encrypted FROM extension_records WHERE feature='exercises' AND id=$1",[id])
  if (!row) throw inactive()
  const original=readJson<Release>(key(id),row.encrypted)
  if (!original.digest || (hash && !timingSafeEqual(Buffer.from(original.digest),Buffer.from(hash)))) throw inactive()
  await db.query('SELECT pg_advisory_xact_lock_shared(1102, 1)')
  const {rows:[issuer]}=await db.query<User & {scope:string[]|null}>(`SELECT `+actorSql+', '+coverageScopeSql+` AS scope
    FROM users u WHERE u.id=$1 AND u.active AND NOT u.coverage_only AND u.oidc_sub IS NOT NULL FOR SHARE`,[original.issuer])
  if (!issuer || (issuer.scope && !issuer.scope.includes(original.patientId))) throw inactive()
  const c=await load(db,issuer,original,'plan').catch(error=>{if(error instanceof ApiError) throw inactive(); throw error})
  const r=c.releases.find(r=>r.id===id)
  if (!r || r.digest!==original.digest || r.issuer!==issuer.id) throw inactive()
  const state=status(c,r)
  if (state!=='current' && state!=='replaced') throw inactive()
  const {rows:[valid]}=await db.query('SELECT coalesce('+coverageEndSql+' > clock_timestamp(),true) AS ok FROM users u WHERE u.id=$1',[issuer.id])
  if (!valid?.ok) throw inactive()
  return {r,state,sheet:sheet(c,r)} as const
}

export function publicExercisesRouter(pool:Pool) {
  const router=Router()
  router.post('/exercises/access',requireFeature('exercises'),async(req,res)=>{
    const input=outside.parse(req.body)
    const result=await transaction(pool,async db=>{
      await pilotLock(db,false)
      if (await livePilot(db)) throw new ApiError(423,'Der Zugang ist während der Pilotphase gesperrt.')
      const {r,state,sheet:plan}=await authorizeExerciseRelease(db,{code:input.code})
      if (input.action==='feedback') return feedback(db,r,input)
      await audit(db,r.issuer,'exercises.portal.viewed',r.id,r.patientId)
      const {date,version,...fields}=plan
      return {date,version,status:state,expires:r.expires,...(state==='current'?fields:{}),
        ...(state==='current' && r.shareable && enabled('patientApp')?{shareable:true}:{}),
        feedback:r.feedback.filter(f=>f.origin==='portal').map(({id,kind,text,at,answer,answeredAt})=>
          ({id,kind,text,at,answer,answeredAt}))} satisfies ExerciseView
    })
    res.json(result)
  })
  return router
}

const voiceInput=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('preview'),text,sessionId:identifier.optional()}),
  z.strictObject({action:z.literal('cancel'),ticket:code}),
  z.strictObject({action:z.literal('confirm'),ticket:code,confirmed}),
])
type Command=Extract<z.infer<typeof voiceInput>,{action:'preview'}>
type TaskDetail=Address & {text:string,date:string}
const dateLabel=(date:string)=>date.split('-').reverse().join('.')
const label=(e:ModuleEntry)=>e.id.slice(0,8)

async function proposal(db:PoolClient,user:User,where:Address,input:Command) {
  const match=/^(Nachtrag|Aufgabe)(?:\s+|[:.,]\s*)([\s\S]+)$/iu.exec(input.text)
  const kind=/^Plan anzeigen[.!]?$/iu.test(input.text)?'plan':match?.[1].toLowerCase()==='nachtrag'?'addendum':match?'task':undefined
  if (!kind || (kind!=='plan' && !match?.[2].trim())) throw new ApiError(400,'Bitte „Plan anzeigen“, „Nachtrag …“ oder „Aufgabe …“ eingeben.')
  if (kind==='plan' && !enabled('exercises')) throw new ApiError(404,'Die Planfreigabe ist ausgeschaltet.')
  const c=await load(db,user,where,kind==='plan'?undefined:'session')
  const {rows:[row]}=await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1 FOR SHARE',[where.patientId])
  const p=decodePatient(row)
  const person=p.firstName+' '+p.lastName+' · '+dateLabel(p.birthDate)+' · '+p.id.slice(0,8)
  const series=c.series.values.title+' · '+label(c.series)
  if (kind==='plan') {
    const current=c.releases[0]
    const plan=validSheet(c,current)
    return {kind,person,target:series+' · Fassung '+plan.version+' vom '+dateLabel(plan.date),
      content:[plan.exercises,plan.frequency].filter(Boolean).join('\n'),revision:p.revision,ref:current.id,plan} as const
  }
  const session=c.sessions.find(s=>s.id===input.sessionId)
  if (!session) throw new ApiError(400,'Bitte eine Sitzung dieser Serie auswählen.')
  const date=String(session.values.date)
  const target=series+' · Sitzung vom '+dateLabel(date)+' · '+label(session)+(kind==='task'?' · Meine Aufgaben · heute':' · Nachtrag')
  return {kind,person,target,content:match![2].trim(),revision:p.revision,ref:session.id,date,
    day:calendarDate(),changes:c.amendments(session.id)} as const
}
type Proposal=Awaited<ReturnType<typeof proposal>>
type Pending=Address & {ticket:string,until:number,sealed?:Buffer,actor:string}
async function commitProposal(db:PoolClient,user:User,where:Address,draft:Proposal) {
  const {patientId,moduleId}=where
  if (draft.kind==='plan') {
    await audit(db,user.id,'voice.plan.viewed',draft.ref,patientId)
    return draft.plan
  }
  const id=randomUUID()
  if (draft.kind==='task') {
    await task(db,patientId,draft.ref,id,user.id,'Aufgabe zur Sitzung prüfen')
    const data:TaskDetail={...where,text:draft.content,date:draft.date}
    await db.query(`INSERT INTO extension_records(id,feature,patient_id,encrypted) VALUES($1,'voice',$2,$3)`,
      [id,patientId,sealJson(key(id),data)])
    await audit(db,user.id,'voice.task.created',id,patientId)
    return {id}
  }
  // Same authenticated encryption context as the regular archive editor.
  const context=['amendment',patientId,user.id,moduleId,draft.ref,id].join('/')
  const data={kind:'addendum',reason:'Geprüfter Sitzungsnachtrag',content:draft.content}
  await db.query(`INSERT INTO amendments(id,patient_id,module_entry_id,author_id,protected_data)
    VALUES($1,$2,$3,$4,$5)`,[id,patientId,draft.ref,user.id,sealJson(context,data)])
  await audit(db,user.id,'amendment.addendum',id,patientId)
  return {id}
}
async function myTasks(db:PoolClient,user:User,where:Address) {
  const {rows}=await db.query<{id:string,encrypted:Buffer,done:boolean}>(`SELECT r.id,r.encrypted,t.done FROM extension_records r
    JOIN workflow_tasks t ON r.id=t.id AND r.patient_id=t.patient_id
    WHERE r.feature='voice' AND r.patient_id=$1 AND t.owner_id=$2 ORDER BY r.created_at DESC`,[where.patientId,user.id])
  const tasks:VoiceTask[]=[]
  for (const {id,done,encrypted} of rows) {
    const data=readJson<TaskDetail>(key(id),encrypted)
    if (data.patientId===where.patientId && data.moduleId===where.moduleId && data.seriesId===where.seriesId) {
      tasks.push({id,date:data.date,text:data.text,done})
    }
  }
  return {tasks}
}

export function exerciseRouter(pool:Pool) {
  const router=Router()
  const read=requirePermission('core.patients.read','core.records.read','core.calendar.read')
  const exercises=requireFeature('exercises')
  const voice=requireFeature('voice')
  // Only one pending command per staff session. Never persist its text. A
  // restart, new preview, chart switch or expiry requires a fresh review.
  const pending=new Map<string,Pending>()
  function clear(session:string) {pending.delete(session)}
  router.use(['/patients/:patientId','/modules/:moduleId/patients/:patientId'],(req,_res,next)=>{
    const preview=pending.get(req.sessionId)
    if (preview && (preview.until<=Date.now() || (typeof req.params.patientId==='string' &&
        z.uuid().safeParse(req.params.patientId).success && preview.patientId!==req.params.patientId.toLowerCase()))) clear(req.sessionId)
    next()
  })
  // Replay of a saved response could reveal an expired code, stale print or
  // already used ticket. Retries use version checks, a message UUID or ticket.
  const noReplay=async()=>{throw conflict()}
  router.get(base+'/exercises',exercises,read,async(req,res)=>{
    const where=address(req)
    const result=await transaction(pool,async db=>{
      const c=await load(db,req.user,where)
      await audit(db,req.user.id,'exercises.viewed',where.seriesId,where.patientId)
      return {releases:c.releases.map(r=>describe(c,r))}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post(base+'/exercises',exercises,read,async(req,res)=>{
    const body=staff.parse(req.body)
    res.json(await writeOnce(req,pool,db=>act(db,req,body),noReplay))
  })
  router.get(base+'/voice',voice,read,async(req,res)=>{
    const where=address(req)
    const result=await transaction(pool,async db=>{
      await load(db,req.user,where)
      const list=await myTasks(db,req.user,where)
      await audit(db,req.user.id,'voice.tasks.viewed',where.seriesId,where.patientId)
      return list
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post(base+'/voice',voice,read,async(req,res)=>{
    const where=address(req)
    const body=voiceInput.parse(req.body)
    const session=req.sessionId
    const actor=req.user.id
    if (body.action==='preview') {
      // Bind the context before awaiting a lock. A chart switch while the
      // preview is still being prepared must invalidate it just as reliably.
      const ticket=secret()
      const until=Date.now()+120000
      pending.set(session,{...where,actor,ticket,until})
      setTimeout(()=>{if (pending.get(session)?.ticket===ticket) clear(session)},120000).unref()
      const result=await writeOnce(req,pool,async db=>{
        const draft=await proposal(db,req.user,where,body)
        await audit(db,actor,'voice.previewed',where.seriesId,where.patientId)
        return draft
      },noReplay)
      if (pending.get(session)?.ticket!==ticket || Date.now()>=until) throw conflict()
      const {kind,person,target,content}=result
      pending.set(session,{...where,actor,ticket,until,sealed:sealJson('voice/'+ticket,{draft:result,input:body})})
      res.json({ticket,kind,person,target,content,expires:new Date(until).toISOString()} satisfies VoicePreview)
      return
    }
    const preview=pending.get(session)
    if (!preview?.sealed || preview.ticket!==body.ticket) throw conflict()
    const sealed=preview.sealed
    // Consume first, before any asynchronous work. Concurrent confirmations
    // and a second attempt after a failed validation both require re-review.
    clear(session)
    if (preview.actor!==actor || preview.until<=Date.now() || preview.moduleId!==where.moduleId ||
      preview.seriesId!==where.seriesId || preview.patientId!==where.patientId) throw conflict()
    const result=await writeOnce(req,pool,async db=>{
      if (body.action==='cancel') {
        await audit(db,actor,'voice.cancelled',where.seriesId,where.patientId)
        return {cancelled:true}
      }
      const {input,draft}=readJson<{input:Command,draft:Proposal}>('voice/'+preview.ticket,sealed)
      const next=await proposal(db,req.user,where,input)
      if (preview.until<=Date.now() || JSON.stringify(draft)!==JSON.stringify(next)) throw conflict()
      return commitProposal(db,req.user,where,next)
    },noReplay)
    res.json(result)
  })
  return router
}
