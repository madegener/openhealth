import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {asDate,calendarDate,minutes,plusDays} from '../shared/dates.js'
import {canBill} from '../shared/billing.js'
import type {Practice} from '../shared/practice.js'
import {maxOverviewDays,type CalendarTotals,type Outstanding,type PracticeReport} from '../shared/practice-overview.js'
import {practitionerSql} from './access.js'
import {day} from './calendar-day.js'
import {ApiError,audit,checkReadSession,requirePermission,snapshotTransaction} from './helpers.js'
import {billingState} from './modules/billing-state.js'
import {activeModule} from './modules/entries.js'
import {readEntries} from './modules/series.js'

const range=z.strictObject({from:day,to:day,billing:z.string().regex(/^[a-z][a-z0-9-]{0,62}$/).optional()})
  .refine(({from,to})=>from<=to && asDate(to).valueOf()-asDate(from).valueOf()<maxOverviewDays*86400000,
    'Bitte einen Zeitraum mit höchstens '+maxOverviewDays+' Tagen wählen.')

interface Span {start:number,end:number}
interface Slot extends Span {
  staff:string
  cancelled:boolean
  shortNotice:boolean
  replacement:boolean
  moved:boolean
}

const empty=():CalendarTotals=>({
  windows:0,occupied:0,bookings:0,cancellations:0,shortNotice:0,refilled:0,partial:0,gaps:0,moved:0,
  releasedMinutes:0,refilledMinutes:0,gapMinutes:0,capacityMinutes:0,occupiedMinutes:0,freeMinutes:0,
})

// Merge overlapping cancellations per practitioner. Adjacent appointments
// remain distinct windows, even when a single booking covers both.
function merged(spans:Span[]) {
  const result:Span[]=[]
  for(const {start,end} of spans.sort((a,b)=>a.start-b.start)) {
    const last=result.at(-1)
    if(last && start<last.end) last.end=Math.max(end,last.end)
    else result.push({start,end})
  }
  return result
}
const overlap=(a:Span,b:Span)=>Math.max(0,Math.min(a.end,b.end)-Math.max(a.start,b.start))

export function overviewDay(hours:Span,staff:Set<string>,slots:Slot[]) {
  const totals=empty()
  totals.capacityMinutes=(hours.end-hours.start)*staff.size
  const byStaff=new Map<string,Slot[]>()
  for(const slot of slots) {
    const list=byStaff.get(slot.staff) ?? []
    list.push(slot)
    byStaff.set(slot.staff,list)
  }
  for(const [id,list] of byStaff) {
    const cancelled=list.filter(a=>a.cancelled)
    const windows=merged(cancelled)
    const active=list.filter(a=>!a.cancelled)
    const booked=merged(active)
    totals.bookings+=active.length
    totals.cancellations+=cancelled.length
    totals.shortNotice+=cancelled.filter(a=>a.shortNotice).length
    totals.moved+=cancelled.filter(a=>a.moved).length
    if(staff.has(id)) for(const span of booked) totals.occupiedMinutes+=overlap(span,hours)
    for(const slot of active) {
      if(!slot.replacement && !windows.some(w=>overlap(w,slot))) {
        totals.windows++
        totals.occupied++
      }
    }
    for(const window of windows) {
      const covered=booked.reduce((n,b)=>n+overlap(b,window),0)
      const length=window.end-window.start
      totals.windows++
      totals.releasedMinutes+=length
      totals.refilledMinutes+=covered
      if(covered===length) {totals.occupied++;totals.refilled++}
      else if(covered) totals.partial++
      else totals.gaps++
    }
  }
  totals.freeMinutes=totals.capacityMinutes-totals.occupiedMinutes
  totals.gapMinutes=totals.releasedMinutes-totals.refilledMinutes
  return totals
}

async function calendar(db:PoolClient,practice:Practice,from:string,to:string) {
  const {rows:workers}=await db.query<{date:string,staff:string}>(`
    WITH team AS MATERIALIZED (SELECT u.id FROM users u WHERE u.active AND (${practitionerSql})),
    days AS (SELECT $1::date + i AS d FROM generate_series(0,$2::date-$1::date) AS i)
    SELECT to_char(d,'YYYY-MM-DD') AS date,team.id AS staff FROM days CROSS JOIN team
    WHERE NOT EXISTS (SELECT 1 FROM calendar_absences a WHERE a.user_id=team.id AND d BETWEEN a.starts_on AND a.ends_on)`,
    [from,to])
  const {rows}=await db.query<Slot & {date:string}>(`
    SELECT to_char(a.day,'YYYY-MM-DD') AS date, a.user_id AS staff,
      (extract(epoch from a.starts_at)/60)::int AS start,(extract(epoch from a.ends_at)/60)::int AS "end",
      a.cancelled_at IS NOT NULL AS cancelled, a.replaces_id IS NOT NULL AS replacement,
      a.cancelled_at IS NOT NULL AND
        (a.day+a.starts_at) AT TIME ZONE 'Europe/Berlin' - a.cancelled_at
        BETWEEN interval '0 seconds' AND interval '24 hours' AS "shortNotice",
      r.id IS NOT NULL AND r.day<>a.day AS moved
    FROM appointments a LEFT JOIN appointments r ON r.replaces_id=a.id AND r.cancelled_at IS NULL
    WHERE a.day BETWEEN $1 AND $2`,[from,to])
  const days:PracticeReport['days']=[]
  const totals=empty()
  for(let date=from;;date=plusDays(date,1)) {
    const day=practice.hours[(asDate(date).getUTCDay()+6)%7]
    const hours=day.open?{start:minutes(day.start),end:minutes(day.end)}:{start:0,end:0}
    const staff=new Set(workers.filter(w=>w.date===date).map(w=>w.staff))
    const result=overviewDay(hours,staff,rows.filter(a=>a.date===date))
    for(const k of Object.keys(totals) as (keyof CalendarTotals)[]) totals[k]+=result[k]
    days.push({date,...result})
    if(date===to) break
  }
  return {days,totals}
}

// Reuse the private billing ledger. Never load the patient directory, drafts
// or service forms, and never send invoice rows to the calendar dashboard.
async function outstanding(db:PoolClient,moduleId:string,asOf:string) {
  const result:Outstanding={moduleId,asOf,count:0,cents:0,overdue:0,overdueCents:0,refunds:0,refundCents:0}
  let after:string|null=null
  for(;;) {
    const ids:string[]=(await db.query<{id:string}>(`SELECT DISTINCT patient_id AS id FROM module_entries
      WHERE module_id=$1 AND form_id='invoice' AND ($2::uuid IS NULL OR patient_id>$2)
      ORDER BY patient_id LIMIT 40`,[moduleId,after])).rows.map(p=>p.id)
    if(!ids.length) break
    const entries=await readEntries(db,moduleId,ids,true,['invoice','cancellation','payment'])
    for(const id of ids) {
      const {invoices}=billingState(entries.filter(e=>e.patientId===id),asOf)
      for(const {balance,overdue} of invoices) {
        if(balance<0) {result.refunds++;result.refundCents-=balance}
        if(balance>0) {result.count++;result.cents+=balance}
        if(overdue) {result.overdue++;result.overdueCents+=balance}
      }
    }
    after=ids.at(-1)!
  }
  return result
}

export function overviewRouter(pool:Pool,readPractice:(db:PoolClient)=>Promise<Practice>) {
  const router=Router()
  router.get('/practice/overview',requirePermission('core.patients.read','core.calendar.read'),async(req,res)=>{
    const actor=req.user
    if(!actor.roles?.includes('admin') || actor.teamOnly || actor.coverageOnly) {
      throw new ApiError(403,'Nur die Praxisleitung kann die Praxisübersicht öffnen.')
    }
    const {from,to,billing}=range.parse(req.query)
    if(billing && !canBill(actor,billing)) throw new ApiError(403,'Keine Berechtigung für offene Posten.')
    const report=await snapshotTransaction(pool,async(db):Promise<PracticeReport>=>{
      if(billing && !(await activeModule(db,billing,'entries:read')).invoicing) {
        throw new ApiError(409,'Dieses Modul unterstützt keine Privatabrechnung.')
      }
      const now=new Date()
      const practice=await readPractice(db)
      const result:PracticeReport={from,to,generatedAt:now.toISOString(),defaults:!practice.revision,
        ...await calendar(db,practice,from,to)}
      if(billing) {
        result.outstanding=await outstanding(db,billing,calendarDate(now))
        await audit(db,actor.id,'billing.overview.viewed',billing)
      }
      await audit(db,actor.id,'practice.overview.viewed','practice')
      return result
    })
    await checkReadSession(pool,req)
    res.json(report)
  })
  return router
}
