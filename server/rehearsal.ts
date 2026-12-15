import {isDeepStrictEqual} from 'node:util'
import {stepIds,ready} from '../shared/workshop.js'
import {prepareCase,refreshCases} from './modules/physio-trial.js'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {calendarDate} from '../shared/dates.js'
import {checkpoints,evaluate,days,outcome,reconciliation,severities,
  sameBuild,type Change,type Build,type RecordData,type RehearsalRun,type RunState} from '../shared/rehearsal.js'
import {administrativeActor} from './access.js'
import {requireOwner} from './coverage-admin.js'
import {readJson,sealJson} from './data-protection.js'
import {ApiError,audit,checkReadSession,identifier,transaction} from './helpers.js'
import {writeOnce} from './operations.js'
import {migrations} from './schema.js'

const {version}=JSON.parse(readFileSync('package.json','utf8'))
const text=(max:number,min=1)=>z.string().trim().min(min).max(max).regex(/^[^\0]*$/)
const person=text(100)
const date=z.iso.date().refine(day=>day<=calendarDate(),{error:'Das Prüfdatum liegt in der Zukunft.'})
const profile=z.strictObject({site:text(120),lead:person,source:text(260),devices:text(2000),risks:text(2000,0)})
const evidence=z.strictObject({id:text(32).refine(id=>checkpoints.some(p=>p.id===id)),owner:person,
  date,result:z.enum(['passed','failed','pending']),note:text(1500)})
const device=z.enum(['desktop','tablet'])
const observed=z.strictObject({device,step:z.enum(stepIds),occurrences:z.int().min(1).max(999),expected:text(1000)})
const finding=z.strictObject({observed:observed.optional(),id:identifier,title:text(350),owner:person,plan:text(1000),
  severity:z.enum(['critical','high','medium','low']),retest:text(1000,0),date:z.union([date,z.literal('')])})
  .refine(f=>!!f.date===!!f.retest,{error:'Erfolgreichen Nachtest und Datum gemeinsam angeben.'})
const paper=z.strictObject({id:identifier,number:text(60),area:text(100),owner:person,reviewer:text(100,0),
  result:z.enum(['pending','present','entered']),note:text(600)})
  .refine(p=>p.result==='pending' || (p.reviewer && p.reviewer.toLowerCase()!==p.owner.toLowerCase()),
    {error:'Zum Abgleich eine zweite Person eintragen.'})
const revision=z.int().positive()
const change=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('prepare'),revision,value:z.strictObject({
    device,observer:z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,16}$/),synthetic:z.literal(true)})}),
  z.strictObject({kind:z.literal('review'),revision,value:z.strictObject({
    device,hash:z.string().regex(/^[a-f0-9]{64}$/),minutes:z.int().min(1).max(1440),actions:z.int().min(1).max(9999),
    independent:z.literal(true),confirmed:z.literal(true)})}),
  z.strictObject({kind:z.literal('profile'),revision,value:profile}),
  z.strictObject({kind:z.literal('result'),revision,value:evidence}),
  z.strictObject({kind:z.literal('finding'),revision,value:finding}),
  z.strictObject({kind:z.literal('paper'),revision,value:paper}),
])

export async function rehearsalBuild(db:PoolClient):Promise<Build>{
  const active=await db.query("SELECT id || '@' || (manifest->>'version') AS version FROM module_installations WHERE active ORDER BY id")
  return {version,schema:migrations.length,demo:process.env.SEED_DEMO==='true',modules:active.rows.map(m=>m.version)}
}
const columns='id,owner_id AS "ownerId",revision,created_at AS "createdAt",updated_at AS "updatedAt",protected_data'
type Row=Omit<RehearsalRun,keyof RecordData>&{protected_data:Buffer}
const context=(id:string)=>'rehearsal/'+id
export function decodeRehearsal({protected_data,...row}:Row):RehearsalRun {
  return {...row,...readJson<RecordData>(context(row.id),protected_data)}
}
async function load(db:PoolClient,id:string,expected?:number) {
  const {rows:[row]}=await db.query<Row>('SELECT '+columns+' FROM rehearsal_runs WHERE id=$1 FOR UPDATE',[id])
  if (!row) throw new ApiError(404,'Generalprobe nicht gefunden.')
  if (expected && row.revision!==expected) throw new ApiError(409,'Das Protokoll wurde inzwischen geändert. Bitte neu laden.')
  return decodeRehearsal(row)
}
function upsert<T extends {id:string}>(all:T[],value:T,limit=250) {
  const i=all.findIndex(v=>v.id===value.id)
  if (i>=0) all[i]=value
  else if (all.length>=limit) throw new ApiError(409,'Grenze für diesen Durchlauf erreicht. Bitte einen neuen Durchlauf beginnen.')
  else all.push(value)
}

export function rehearsalRouter(pool:Pool) {
  const router=Router()
  router.use('/rehearsals',(req,_res,next)=>{
    if (!req.user.roles?.includes('admin') || req.user.teamOnly || req.user.coverageOnly)
      throw new ApiError(403,'Nur die Praxisleitung kann die Generalprobe verwalten.')
    next()
  })
  router.get('/rehearsals',async(req,res)=>{
    const selected=identifier.optional().parse(req.query.id)
    const result:RunState=await transaction(pool,async db=>{
      const {rows}=await db.query<Row>('SELECT '+columns+' FROM rehearsal_runs ORDER BY created_at DESC LIMIT 50')
      const runs=rows.map(row=>({id:row.id,revision:row.revision,createdAt:row.createdAt,site:decodeRehearsal(row).profile.site}))
      const id=selected ?? rows[0]?.id
      const run=id ? await load(db,id) : null
      if(run) await refreshCases(db,run,req.user)
      if (run) await audit(db,req.user.id,'rehearsal.viewed',run.id)
      return {current:await rehearsalBuild(db),runs,run}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post('/rehearsals',async(req,res)=>{
    const input=z.strictObject({profile,synthetic:z.literal(true)}).parse(req.body)
    const run=await writeOnce(req,pool,async db=>{
      const actor=await administrativeActor(db,req,'core.practice.manage')
      requireOwner(actor)
      const id=randomUUID()
      const data:RecordData={profile:input.profile,build:await rehearsalBuild(db),results:[],paper:[],findings:[]}
      const {rows:[row]}=await db.query<Row>('INSERT INTO rehearsal_runs(id,owner_id,protected_data) VALUES ($1,$2,$3) RETURNING '+columns,
        [id,actor.id,sealJson(context(id),data)])
      await audit(db,actor.id,'rehearsal.created',id)
      return decodeRehearsal(row)
    })
    res.status(201).json(run)
  })
  router.patch('/rehearsals/:id',async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const input=change.parse(req.body)
    const run=await writeOnce(req,pool,async db=>{
      const actor=await administrativeActor(db,req,'core.practice.manage')
      requireOwner(actor)
      const current=await load(db,id,input.revision)
      if (!sameBuild(current.build,await rehearsalBuild(db)))
        throw new ApiError(409,'Softwarestand oder Module geändert. Bitte neuen Durchlauf beginnen.')
      const {profile,results,findings,paper,history=[]}=current
      const data:RecordData={profile,build:current.build,results,findings,paper,history,cases:current.cases}
      const preserve=(previous:Change)=>{
        history.push({revision:current.revision,changedAt:new Date().toISOString(),changedBy:actor.id,previous})
      }
      if(input.kind==='prepare') await prepareCase(db,req,actor,data,input.value)
      if(input.kind==='review'){
        const {device,hash,minutes,actions}=input.value
        await refreshCases(db,data,actor)
        const item=data.cases?.find(c=>c.device===device)
        if(!item || !ready(item) || item.live?.hash!==hash)
          throw new ApiError(409,'Der Praxisablauf ist unvollständig oder verändert. Bitte erneut prüfen.')
        if(item.review?.hash===hash) throw new ApiError(409,'Dieser Stand ist bereits bestätigt.')
        if(item.review) (item.previous ??= []).push(item.review)
        item.review={minutes,actions,hash,by:actor.id,at:new Date().toISOString()}
        for(const c of data.cases!) delete c.live
      }
      if (input.kind==='profile') {
        if (input.value.site!==profile.site || input.value.source!==profile.source || input.value.devices!==profile.devices)
          throw new ApiError(409,'Bei anderem Standort, Quellsystem oder Geräten einen neuen Durchlauf beginnen.')
        preserve({kind:'profile',value:profile})
        data.profile=input.value
      }
      if (input.kind==='result') {
        const old=results.find(r=>r.id===input.value.id)
        if (old) preserve({kind:'result',value:old})
        upsert(results,input.value)
      }
      if (input.kind==='finding') {
        const old=findings.find(f=>f.id===input.value.id)
        if(input.value.observed && !data.cases?.some(c=>c.device===input.value.observed!.device))
          throw new ApiError(409,'Zu diesem Gerät gibt es noch keinen Übungsfall.')
        if(old && !isDeepStrictEqual(old.observed,input.value.observed))
          throw new ApiError(409,'Die ursprüngliche Beobachtung bleibt erhalten.')
        if (!old && input.value.date) throw new ApiError(409,'Befund vor dem Nachtest anlegen.')
        if (old && (old.title!==input.value.title || old.severity!==input.value.severity))
          throw new ApiError(409,'Titel und Einstufung bleiben erhalten.')
        if (old) preserve({kind:'finding',value:old})
        upsert(findings,input.value)
      }
      if (input.kind==='paper') {
        const key=input.value.number.toLowerCase()
        if (paper.some(row=>row.id!==input.value.id && row.number.toLowerCase()===key))
          throw new ApiError(409,'Diese Blattnummer ist bereits erfasst.')
        if (paper.some(row=>row.id===input.value.id && row.number!==input.value.number))
          throw new ApiError(409,'Die Blattnummer bleibt erhalten.')
        const old=paper.find(p=>p.id===input.value.id)
        if (old) preserve({kind:'paper',value:old})
        upsert(paper,input.value)
      }
      const {rows:[updated]}=await db.query<Row>('UPDATE rehearsal_runs SET protected_data=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING '+columns,
        [id,sealJson(context(id),data)])
      await audit(db,actor.id,'rehearsal.updated',id+'.'+input.kind+'.'+updated.revision)
      const response=decodeRehearsal(updated)
      await refreshCases(db,response,actor)
      return response
    })
    res.json(run)
  })
  router.post('/rehearsals/:id/report',async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const input=z.strictObject({revision}).parse(req.body)
    const report=await writeOnce(req,pool,async db=>{
      const actor=await administrativeActor(db,req,'core.practice.manage')
      requireOwner(actor)
      const run=await load(db,id,input.revision)
      await refreshCases(db,run,actor)
      const current=await rehearsalBuild(db)
      await audit(db,actor.id,'rehearsal.report',id+'.'+run.revision)
      return {format:'openhealth-rehearsal-v1',generatedAt:new Date().toISOString(),issuedBy:actor.id,
        run,current,days,checkpoints,outcome,severities,reconciliation,...evaluate(run,current),testOnly:true}
    })
    await checkReadSession(pool,req)
    res.json(report)
  })
  return router
}
