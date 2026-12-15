import {Router, type Request, type Response} from 'express'
import type {Pool, PoolClient} from 'pg'
import {z} from 'zod'
import {calendarDate} from '../shared/dates.js'
import {todayActions, type TodayItem, type TodayList, type TodaySource} from '../shared/today.js'
import {allowedPatients, coverageScopeSql} from './coverage.js'
import {readJson} from './data-protection.js'
import {ApiError, audit, checkReadSession, identifier, requirePermission, snapshotTransaction} from './helpers.js'
import {todaySources} from './modules/today.js'

const source = z.enum(Object.keys(todayActions) as [TodaySource,...TodaySource[]])

async function load(db:PoolClient, req:Request, scope:string[]|null, day:string, kind:TodaySource, id?:string) {
  const events = await todaySources[kind](db,req.user,scope,day)
  const selected = id ? events.filter(event=>event.id===id) : events
  if (!selected.length) return []
  const {rows} = await db.query<{id:string,protected_data:Buffer}>(`
    SELECT id,protected_data FROM patients WHERE id=ANY($1) AND ($2::uuid[] IS NULL OR id=ANY($2))`,
    [[...new Set(selected.map(e=>e.patientId))],scope])
  const people = new Map(rows.map(({id,protected_data})=>{
    const {firstName,lastName,birthDate}=readJson<TodayItem['patient']>('patient/'+id,protected_data)
    return [id,{id,firstName,lastName,birthDate}]
  }))
  return selected.map(({patientId,...event}):TodayItem=>{
    const patient=people.get(patientId)
    if (!patient) throw new ApiError(403,'Kein Zugriff auf den Vorgang.')
    return {...event,patient,source:kind}
  })
}

export function todayRouter(pool:Pool) {
  const router=Router()
  const read=requirePermission('core.patients.read')
  async function send(req:Request,res:Response) {
    const scope=allowedPatients(req)
    const day=calendarDate()
    const pick=req.params.source && {source:source.parse(req.params.source),id:identifier.parse(req.params.id)}
    const result=await snapshotTransaction(pool,async db=>{
      if (pick) {
        const [item]=await load(db,req,scope,day,pick.source,pick.id)
        if (!item) throw new ApiError(404,'Der Vorgang ist nicht mehr offen oder verfügbar. Bitte aktualisieren.')
        await audit(db,req.user.id,'today.opened',item.moduleId+'.'+pick.source,item.patient.id)
        return item
      }
      const result:TodayList={day,items:[],failed:[]}
      for (const kind of source.options) {
        // Providers only read. Do not retain partial results, counts or error details.
        await db.query('SAVEPOINT today_source')
        try {
          result.items.push(...await load(db,req,scope,day,kind))
        } catch (error) {
          if ((error as {code?:string}).code==='40001') throw error
          await db.query('ROLLBACK TO SAVEPOINT today_source')
          result.failed.push(kind)
        }
        await db.query('RELEASE SAVEPOINT today_source')
      }
      result.items.sort((a,b)=>a.date.localeCompare(b.date) || (a.start??'').localeCompare(b.start??'') || a.id.localeCompare(b.id))
      await audit(db,req.user.id,'today.viewed','today')
      return result
    })
    if(scope) {
      const current=await pool.query(`SELECT 1 FROM users u WHERE u.id=$1 AND $2::uuid[] <@ (${coverageScopeSql})`,[req.user.id,scope])
      if(!current.rowCount) throw new ApiError(401,'Bitte erneut anmelden.')
    }
    await checkReadSession(pool,req)
    res.json(result)
  }
  router.get('/today',read,send)
  router.get('/today/:source/:id',read,send)
  return router
}
