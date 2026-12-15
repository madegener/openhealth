import type {RequestHandler} from 'express'
import type {PilotRun,Process} from '../shared/pilot.js'
import {calendarDate} from '../shared/dates.js'
import {ApiError,transactionEvents} from './helpers.js'
import {livePilot,pilotLock} from './pilot-state.js'

// Only the selected documentation processes are writable. No bulk import,
// configuration or newly installed module can become a pilot process by default.
function processFor(path:string):Process|undefined {
  if(/^\/patients(?:\/[a-f0-9-]+(?:\/links(?:\/[a-f0-9-]+)?)?)?$/.test(path)) return 'patients'
  if(/^\/patients\/[a-f0-9-]+\/(entries|amendments|draft)$/.test(path)) return 'records'
  if(/^\/patients\/[a-f0-9-]+\/documents(?:\/|$)/.test(path)) return 'documents'
  if(/^\/appointments(?:\/|$)/.test(path)) return 'calendar'
  if(/^\/modules\/[a-z0-9-]+\/patients\/[a-f0-9-]+\/(entries|series)$/.test(path)) return 'therapy'
  if(/^\/tasks\/[a-f0-9-]+$/.test(path) || path==='/desk/handover') return 'tasks'
}

export const pilotGuard:RequestHandler=(req,res,next)=>{
  const path=req.path.toLowerCase().replace(/\/$/,'')
  const read=['GET','HEAD'].includes(req.method) || /^\/patients\/(?:lookup|search)$/.test(path)
  const control=/^\/(?:users|sessions|credentials|roles|audit)(?:\/|$)/.test(path)
  const revoke=req.method==='DELETE' && /^\/(?:coverage\/[a-f0-9-]+\/grants|treatment\/[a-f0-9-]+\/(?:assignments|exceptions))\/[a-f0-9-]+$/.test(path)
  const essential=control || revoke || (read && ['/modules','/practice','/exit'].includes(path))
  const initial:PilotRun|null=res.locals.pilot
  const area=path.endsWith('/amendments') && req.body?.moduleId?'therapy':processFor(path)
  const create=req.method==='POST' && path==='/patients'
  function permit(run:PilotRun,process?:Process) {
    if(!process || !run.plan.assignments.some(a=>a.process===process))
      throw new ApiError(423,'Dieser Ablauf wird nicht im Pilotverfahren dokumentiert.')
    if(run.days.some(d=>d.date===calendarDate() && d.process===process && d.ok))
      throw new ApiError(423,'Der Tagesabgleich für diesen Ablauf ist abgeschlossen.')
  }
  const check=(run:PilotRun)=>{
    if(essential && req.user.roles?.includes('admin')) return
    const {plan}=run
    if(!plan.team.includes(req.user.id)) throw new ApiError(403,'Kein Zugang zu dieser Pilotsimulation.')
    if(/(?:^|\/)ai(?:\/|$)/.test(path) || /^\/imports(?:\/|$)/.test(path))
      throw new ApiError(423,'KI und Datenumzug bleiben während der Simulation gesperrt.')
    if(essential) return
    // Keep case comparison available to the original director after a
    // restore. A participant whose roles just changed may not use new grants.
    if(read && (run.phase==='active' || (run.ownerId===req.user.id && req.user.roles?.includes('admin')))) return
    if(run.phase!=='active' || !run.deadline || !(Date.parse(run.deadline)>Date.now()) || plan.end<calendarDate())
      throw new ApiError(423,'Pilot angehalten. Ersatzverfahren verwenden und Praxisleitung informieren.')
    if(path==='/desk/settings') return
    permit(run,area)
    if(area==='calendar' && req.body?.userId && !plan.team.includes(req.body.userId))
      throw new ApiError(403,'Termin oder Abwesenheit nur im Pilotteam möglich.')
    if(path==='/desk/handover' && !plan.team.includes(req.body?.targetId))
      throw new ApiError(403,'Aufgaben dürfen nur an das Pilotteam übergeben werden.')
  }
  if(initial) check(initial)
  if(!read && !control) {
    // Capture full API path before nested Express routers strip their prefixes.
    // Re-check inside the transaction, including retries, delayed uploads and
    // requests that arrived before the simulation started. The admission lock
    // makes two simultaneous requests for the last free slot mutually exclusive.
    req.pilotCheck=async(db,final)=>{
      await pilotLock(db,false)
      const current=await livePilot(db)
      if(current?.id!==initial?.id || current?.revision!==initial?.revision)
        throw new ApiError(409,'Pilotstatus inzwischen geändert. Bitte neu laden.')
      if(!current) return
      check(current)
      if(final) {
        // A module entry can also complete an appointment. Audit inserts
        // materialize workflow tasks in this same transaction. Check the
        // effects actually produced and roll them all back on conflict.
        const events=transactionEvents(db)
        const slots=events.filter(e=>['appointment.created','appointment.updated','appointment.documented'].includes(e.action))
        if(slots.length) {
          permit(current,'calendar')
          if((await db.query('SELECT 1 FROM appointments WHERE id=ANY($1::uuid[]) AND NOT (user_id=ANY($2::uuid[]))',
            [slots.map(e=>e.entity_id),current.plan.team])).rowCount)
            throw new ApiError(403,'Behandelnde Person gehört nicht zum Pilotteam.')
        }
        if(events.length && (await db.query('SELECT 1 FROM workflow_tasks WHERE event_id=ANY($1::bigint[])',
          [events.map(e=>e.id)])).rowCount) permit(current,'tasks')
      }
      if(create && !final){
        await db.query('SELECT pg_advisory_xact_lock(1114,hashtext(current_schema()))')
        if(Number((await db.query('SELECT count(*) FROM patients')).rows[0].count)>=current.plan.capacity)
          throw new ApiError(409,'Das vereinbarte Falllimit ist erreicht.')
      }
    }
  }
  next()
}
