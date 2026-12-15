import {randomUUID} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {calendarDate} from '../shared/dates.js'
import type {PilotRun,PilotChange,PilotStatus} from '../shared/pilot.js'
import {administrativeActor} from './access.js'
import {requireOwner} from './coverage-admin.js'
import {ApiError,audit,checkReadSession,identifier,transaction} from './helpers.js'
import {writeOnce} from './operations.js'
import {rehearsalBuild} from './rehearsal.js'
import {pilotCreation,pilotChange,pilotRevision,incident} from './pilot-validation.js'
import {event,livePilot,ongoing,pause,pilotById,pilotLock,readiness,state,storePilot,validatePlan} from './pilot-state.js'
import {observe} from './modules/observation.js'
import {pilotGuard} from './pilot-guard.js'

export async function pauseRecoveredPilot(db:PoolClient,owner:string) {
  await pilotLock(db)
  const run=await livePilot(db)
  if (run) {
    pause(run,owner,'recovery','Aus Sicherung wiederhergestellt. Konten, Nachträge und spätere Änderungen abgleichen.')
    await storePilot(db,run,owner)
  }
}

function backup(run:PilotRun,at:string) {
  const ms=Date.parse(at)
  const deadline=ms+run.plan.backupMinutes*60000
  if(!Number.isFinite(ms) || ms>Date.now() || deadline<=Date.now())
    throw new ApiError(409,'Zeitpunkt der Sicherung liegt in der Zukunft oder außerhalb der Sicherungsgrenze.')
  if(run.backupAt && ms<Date.parse(run.backupAt))
    throw new ApiError(409,'Ein jüngerer Sicherungsstand wurde bereits erfasst.')
  run.backupAt=new Date(ms).toISOString()
  run.deadline=new Date(deadline).toISOString()
}
const director=(req:Request)=>!!req.user.roles?.includes('admin') && !req.user.coverageOnly && !req.user.teamOnly
const forbid=()=>new ApiError(403,'Nur die Praxisleitung kann den Pilotplan verwalten.')
const mismatch=()=>new ApiError(409,'Aktion in dieser Phase nicht möglich. Bitte den Pilotplan aktualisieren.')

async function apply(db:PoolClient,run:PilotRun,actor:string,change:PilotChange){
  const {phase,plan}=run
  if(change.kind==='attest') {
    if(phase!=='closed' || !run.closed) throw mismatch()
    if(change.value.date<calendarDate(new Date(run.closed)))
      throw new ApiError(400,'Abschlussprüfung frühestens am Tag der Übergabe dokumentieren.')
    event(run,actor,change.kind,change)
    return
  }
  if (phase==='closed') throw mismatch()
  const draft=phase==='draft'
  switch(change.kind) {
    case 'plan':
      if (!draft) throw mismatch()
      await validatePlan(db,change.value,run.ownerId)
      run.plan=change.value
      run.register=[]
      delete run.teamDigest
      delete run.rehearsalRevision
      break
    case 'register':
      if (phase==='active') throw mismatch()
      if(draft && change.value.id==='transfer') {
        const {digest,revision}=await readiness(db,run)
        run.teamDigest=digest
        run.rehearsalRevision=revision
      }
      run.register=[...run.register.filter(r=>r.id!==change.value.id),change.value]
      break
    case 'start':
    case 'resume': {
      if(phase!==(change.kind==='start'?'draft':'paused')) throw mismatch()
      if(!plan.team.includes(actor)) throw new ApiError(403,'Nur die im Plan benannte Leitung darf die Simulation beginnen oder fortsetzen.')
      if(draft && await livePilot(db)) throw new ApiError(409,'Die andere Simulation erst abschließen.')
      const {issues,digest,revision}=await readiness(db,run)
      if(issues.length) throw new ApiError(409,'Start gesperrt. '+issues.join(' '))
      backup(run,change.backupAt)
      run.phase='active'
      if(draft) {
        // Invalidate pre-existing tabs for accounts outside the pilot.
        await db.query('DELETE FROM sessions WHERE NOT (user_id=ANY($1::uuid[]))',[plan.team])
        run.started=new Date().toISOString()
        run.build=await rehearsalBuild(db)
        run.teamDigest=digest
        run.rehearsalRevision=revision
      }
      break
    }
    case 'backup':
      if(phase!=='active') throw mismatch()
      backup(run,change.backupAt)
      break
    case 'daily': {
      const row=change.value
      if(!run.started || row.date<calendarDate(new Date(run.started)) || row.date>plan.end ||
          !plan.assignments.some(a=>a.process===row.process)) throw mismatch()
      run.days=[...run.days.filter(d=>d.date!==row.date || d.process!==row.process),row]
      if(!row.ok) pause(run,actor,'duplicate','Abweichung im Tagesabgleich · '+row.date+' · '+row.process)
      break
    }
    case 'stop':
      if(draft) throw mismatch()
      pause(run,actor,change.reason,change.note)
      return
    case 'close':
      run.closed=new Date().toISOString()
      run.observation=await observe(db,run,run.closed)
      run.phase='closed'
      break
  }
  event(run,actor,change.kind,change)
}

// No background timer is required to remain safe after a restart. The request
// following a missed deadline records the stop before any business operation.
async function monitor(pool:Pool) {
  if(!(await pool.query('SELECT 1 FROM pilot_runs WHERE '+ongoing)).rowCount) return null
  return transaction(pool,async db=>{
    await pilotLock(db)
    const run=await livePilot(db)
    if(run?.phase!=='active') return run
    if(!run.deadline || !(Date.parse(run.deadline)>Date.now())) {
      pause(run,run.ownerId,'backup','Automatisch angehalten. Vereinbarte Sicherungsgrenze überschritten.')
    } else {
      const {issues}=await readiness(db,run)
      if(!issues.length) return run
      pause(run,run.ownerId,'other','Automatisch angehalten. '+issues[0])
    }
    return storePilot(db,run,run.ownerId)
  })
}

async function manager(db:PoolClient,req:Request){
  await pilotLock(db)
  const actor=await administrativeActor(db,req,'core.practice.manage')
  requireOwner(actor)
  return actor.id
}

export function pilotRouter(pool:Pool) {
  const router=Router()
  router.use(async(req,res,next)=>{
    const run=await monitor(pool)
    res.locals.pilot=run
    if(run) res.set('X-OpenHealth-Pilot',run.phase)
    next()
  })
  router.get('/pilots/status',(req,res)=>{
    const run:PilotRun|null=res.locals.pilot
    const status:PilotStatus=run && (director(req)||run.plan.team.includes(req.user.id))?
      {id:run.id,revision:run.revision,phase:run.phase==='active'?'active':'paused',deadline:run.deadline}:null
    res.json(status)
  })
  // A participant can raise the alarm without seeing the leadership dossier.
  // Never require a current revision for this operation.
  router.post('/pilots/:id/stop',async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const {reason,note}=incident.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      await pilotLock(db)
      const run=await pilotById(db,id)
      if(!director(req)&&!run.plan.team.includes(req.user.id)) throw forbid()
      if(run.phase!=='active' && run.phase!=='paused') throw mismatch()
      pause(run,req.user.id,reason,note)
      const saved=await storePilot(db,run,req.user.id)
      return {id,phase:saved.phase,revision:saved.revision}
    })
    res.json(result)
  })
  router.use('/pilots',(req,_res,next)=>{
    if(!director(req)) throw forbid()
    next()
  })
  router.get('/pilots',async(req,res)=>{
    const id=identifier.optional().parse(req.query.id)
    const result=await transaction(pool,async db=>{
      await pilotLock(db,false)
      const data=await state(db,id)
      if(data.run) await audit(db,req.user.id,'pilot.viewed',data.run.id)
      return data
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post('/pilots',async(req,res)=>{
    const {plan}=pilotCreation.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      const actor=await manager(db,req)
      await validatePlan(db,plan,actor)
      const now=new Date().toISOString()
      const run:PilotRun={id:randomUUID(),ownerId:actor,revision:0,createdAt:now,updatedAt:now,phase:'draft',
        plan,register:[],events:[],days:[],incidents:[]}
      event(run,actor,'create',{plan})
      return storePilot(db,run,actor)
    })
    res.status(201).json(result)
  })
  router.patch('/pilots/:id',async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const change=pilotChange.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      const actor=await manager(db,req)
      const run=await pilotById(db,id,change.revision)
      await apply(db,run,actor,change)
      return storePilot(db,run,actor)
    })
    res.json(result)
  })
  router.post('/pilots/:id/report',async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const {revision}=pilotRevision.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      const actor=await manager(db,req)
      const data=await state(db,id)
      if(data.run?.revision!==revision) throw mismatch()
      await audit(db,actor,'pilot.report',id+'.'+revision)
      const {plan}=data.run
      data.accounts=data.accounts.filter(a=>plan.team.includes(a.id))
      data.runs=data.runs.filter(r=>r.id===id)
      data.rehearsals=data.rehearsals.filter(r=>r.id===plan.rehearsalId)
      return {...data,format:'openhealth-pilot-v1',testOnly:true,issuedBy:actor,generatedAt:new Date().toISOString()}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.use(pilotGuard)
  return router
}
