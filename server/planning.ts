import {createHmac,timingSafeEqual} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import {calendarDate,clock,localTime,minutes,monday,plusDays} from '../shared/dates.js'
import type {Comparison,Displacement,Place,PlanInput,Restriction,Variant,WorkProposal} from '../shared/planning.js'
import type {Practice} from '../shared/practice.js'
import type {Patient} from '../shared/types.js'
import {practitionerSql} from './access.js'
import {lockPractitioner} from './calendar.js'
import {day} from './calendar-day.js'
import {localEndpoint,requestAI} from './clinical.js'
import {requireOwner} from './coverage-admin.js'
import {indexKey,readJson} from './data-protection.js'
import {requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,snapshotTransaction,transactionEvents} from './helpers.js'
import {writeOnce} from './operations.js'
import {readPractice} from './practice.js'

const restriction=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('room'),room:z.string().min(1).max(100)}),
  z.strictObject({kind:z.literal('morning'),userId:identifier,until:z.iso.time({precision:-1})}),
])
const planInput=z.strictObject({
  week:day.refine(d=>d>='0001-01-01' && d<='9999-12-25' && monday(d)===d,'Bitte einen Montag auswählen.'),
  variants:z.tuple([restriction,restriction]),
})
const signature=z.string().regex(/^[a-f0-9]{64}$/)
const selected=z.strictObject({plan:planInput,token:signature,expiresAt:z.int().positive(),
  index:z.union([z.literal(0),z.literal(1)]),confirmed:z.literal(true)})
const prepare=selected.extend({useModel:z.boolean()})
const callback=selected.extend({approval:signature,appointmentId:identifier})
const stale=()=>new ApiError(409,'Vorschlag abgelaufen oder Kalender geändert. Bitte die Woche neu vergleichen.')
const norm=(s:string)=>s.toLowerCase()
const sign=(req:Request,parts:unknown[])=>createHmac('sha256',indexKey('review')).update(
  JSON.stringify(['planning.v1',req.sessionId,req.user.id,...parts])).digest('hex')

interface Booking {
  id:string
  revision:number
  patient:string
  patientRevision:number
  userId:string
  date:string
  start:string
  end:string
  room:string
  status:string
  locked:boolean
  absent:boolean
  before:number
  after:number
  pending:boolean
}
type Stored=Omit<Booking,'before'|'after'|'pending'> & {visit:Buffer|null,linked:string|null,version:number|null}
type Visit={patient:string,revision:number,before:number,after:number,pending?:unknown}
type Room={room:string,location:string,staffIds?:string[]}

async function schedule(db:PoolClient,week:string) {
  const {rows}=await db.query<Stored>(`SELECT a.id,a.revision,a.patient_id AS patient,p.revision AS "patientRevision",
      a.user_id AS "userId",to_char(a.day,'YYYY-MM-DD') AS date,to_char(a.starts_at,'HH24:MI') AS start,
      to_char(a.ends_at,'HH24:MI') AS "end",a.room,a.status,a.session_id IS NOT NULL AS locked,
      EXISTS(SELECT 1 FROM calendar_absences c WHERE c.user_id=a.user_id AND a.day BETWEEN c.starts_on AND c.ends_on) AS absent,
      e.encrypted AS visit,e.revision AS version,e.patient_id AS linked
    FROM appointments a JOIN patients p ON p.id=a.patient_id
    LEFT JOIN extension_records e ON e.id=a.id AND e.feature='visits'
    WHERE a.cancelled_at IS NULL AND a.day BETWEEN $1::date AND $1::date+6
    ORDER BY a.day,a.starts_at,a.id`,[week])
  return rows.map(({visit,version,linked,...b}):Booking=>{
    if(!visit) return {...b,before:0,after:0,pending:false}
    const data=readJson<Visit>('extension/'+b.id,visit)
    if(data.patient!==b.patient || linked!==b.patient || version!==data.revision) throw stale()
    return {...b,before:data.before,after:data.after,pending:!!data.pending}
  })
}

// Consider a move of just this appointment. Keep all other originals reserved
// as well as prior suggestions, so no move depends on another being approved.
function alternative(b:Booking,rooms:Room[],busy:Booking[],location:(s:string)=>string,
    travel:number,opens:number,closes:number):Booking|undefined {
  const duration=minutes(b.end)-minutes(b.start)
  const original=minutes(b.start)
  const relevant=busy.filter(a=>a.id!==b.id && a.date===b.date)
  let best:Booking|undefined
  let distance=Infinity
  for(const room of rooms) {
    if(room.staffIds?.length && !room.staffIds.includes(b.userId)) continue
    const windows:{from:number,to:number}[]=[]
    for(const a of relevant) {
      const staff=a.userId===b.userId
      if(!staff && a.patient!==b.patient && norm(a.room)!==norm(room.room)) continue
      const gap=staff && location(a.room)!==room.location?travel:0
      windows.push({from:minutes(a.start)-Math.max(gap,staff?a.before:0),
        to:minutes(a.end)+Math.max(gap,staff?a.after:0)})
    }
    windows.sort((a,b)=>a.from-b.from)
    let from=opens
    // Nearest feasible minute in each gap, with the original site preferred on ties.
    for(const window of [...windows,{from:closes,to:closes}]) {
      const last=Math.min(window.from,closes)-duration
      if(last>=from) {
        const at=Math.min(last,Math.max(from,original))
        const cost=2*Math.abs(original-at)+Number(location(b.room)!==room.location)
        if(cost<distance) {
          distance=cost
          best={...b,room:room.room,start:clock(at),end:clock(at+duration)}
          if(!cost) return best
        }
      }
      from=Math.max(from,window.to)
      if(from+duration>closes) break
    }
  }
  return best
}

function compareWeek(plan:PlanInput,practice:Practice,rows:Booking[],staff:Map<string,string>,now:Date) {
  const today=calendarDate(now),time=localTime(now)
  const rooms=practice.locations.flatMap(l=>l.rooms.map(room=>({room,location:l.name,staffIds:practice.travelMinutes===undefined?undefined:l.staffIds})))
  const sites=new Map(rooms.map(r=>[norm(r.room),r.location]))
  const location=(s:string)=>sites.get(norm(s)) ?? ''
  const hours=new Map(practice.hours.map((h,i)=>[plusDays(plan.week,i),
    {start:minutes(h.start),end:h.open?minutes(h.end):minutes(h.start)}]))
  const totalHours=[...hours.values()].reduce((sum,h)=>sum+h.end-h.start,0)
  function free(open:Room[],calendar:Booking[]) {
    const active=new Set(open.map(r=>norm(r.room)))
    return calendar.reduce((n,b)=>{
      const h=hours.get(b.date)!
      return n-(active.has(norm(b.room))?Math.max(0,Math.min(h.end,minutes(b.end))-Math.max(h.start,minutes(b.start))):0)
    },totalHours*open.length)
  }
  function travel(calendar:Booking[]) {
    const previous=new Map<string,Booking>()
    let sum=0
    for(const b of [...calendar].sort((a,b)=>a.start.localeCompare(b.start))) {
      const key=b.userId+b.date,last=previous.get(key)
      // A visit may already reserve part or all of a site transfer.
      if(last && location(last.room)!==location(b.room))
        sum+=Math.max(0,(practice.travelMinutes ?? 0)-last.after-b.before)
      sum+=b.before+b.after
      previous.set(key,b)
    }
    return sum
  }
  const place=({date,start,end,room}:Booking):Place=>({date,start,end,room,location:location(room)})
  const travelMinutes=travel(rows)
  function simulate(rule:Restriction):Variant {
    if(rule.kind==='room'?!rooms.some(r=>r.room===rule.room):!staff.has(rule.userId))
      throw new ApiError(409,'Raum oder Behandlungsperson nicht verfügbar. Bitte neu laden.')
    const label=rule.kind==='room'?rule.room+' fällt aus':staff.get(rule.userId)+' bis '+rule.until+' Uhr'
    const open=rooms.filter(r=>rule.kind!=='room'||r.room!==rule.room)
    const affected:Displacement[]=[]
    const calendar:Booking[]=[],busy=[...rows]
    let replaceable=0
    for(const b of rows) {
      if(rule.kind==='room'?norm(b.room)!==norm(rule.room):b.userId!==rule.userId || b.end<=rule.until) {
        calendar.push(b)
        continue
      }
      const blocked=b.date<today || (b.date===today && b.start<=time)?'Termin hat bereits begonnen':
        b.locked || b.status!=='planned'?'Termin ist nicht mehr frei verschiebbar':
        b.before || b.after || b.pending?'Hausbesuch mit Wegezeit oder offenem Abgleich':
        b.absent || !staff.has(b.userId)?'Behandlungsperson nicht verfügbar':undefined
      const h=hours.get(b.date)!
      const next=!blocked && alternative(b,open,busy,location,practice.travelMinutes ?? 0,
        Math.max(h.start,b.date===today?minutes(time)+1:0),Math.min(h.end,rule.kind==='morning'?minutes(rule.until):h.end))
      if(next) {
        replaceable++
        busy.push(next)
        calendar.push(next)
      } else if(blocked) calendar.push(b)
      affected.push({id:b.id,revision:b.revision,patientName:'',staff:staff.get(b.userId) ?? 'Inaktiv',
        source:place(b),reason:label,blocked,alternative:next?place(next):undefined})
    }
    return {label,kept:rows.length-affected.length,replaceable,freeRoomMinutes:free(open,calendar),
      extraTravelMinutes:Math.max(0,travel(calendar)-travelMinutes),affected}
  }
  return {total:rows.length,freeRoomMinutes:free(rooms,rows),travelMinutes,variants:plan.variants.map(simulate)}
}

async function compare(db:PoolClient,req:Request,plan:PlanInput,expiresAt:number,prior?:string) {
  if(expiresAt<=Date.now()) throw stale()
  const practice=await readPractice(db)
  const {rows:users}=await db.query<{id:string,name:string}>(
    'SELECT u.id,u.name FROM users u WHERE u.active AND ('+practitionerSql+') ORDER BY u.id')
  const rows=await schedule(db,plan.week)
  const now=new Date(),due=calendarDate(now)
  const summary=compareWeek(plan,practice,rows,new Map(users.map(u=>[u.id,u.name])),now)
  const token=sign(req,[plan,expiresAt,due,practice.revision,rows,summary])
  if(prior && !timingSafeEqual(Buffer.from(prior),Buffer.from(token))) throw stale()
  const bookings=new Map(rows.map(b=>[b.id,b]))
  // Decrypt names only for displaced appointments. No notes, contact details
  // or other record contents are returned to the planning workspace.
  const affected=summary.variants.flatMap(v=>v.affected)
  if(affected.length && !prior) {
    const ids=[...new Set(affected.map(a=>bookings.get(a.id)!.patient))]
    const patients=await db.query('SELECT id,protected_data FROM patients WHERE id=ANY($1)',[ids])
    const names=new Map(patients.rows.map(row=>{
      const {firstName,lastName}=readJson<Patient>('patient/'+row.id,row.protected_data)
      return [row.id,firstName+' '+lastName]
    }))
    for(const a of affected) a.patientName=names.get(bookings.get(a.id)!.patient)!
  }
  const comparison:Comparison={token,expiresAt,...summary}
  return {comparison,bookings,due}
}

const reference=(b:Booking)=>b.id+'.'+b.revision
async function existing(db:PoolClient,items:Booking[]) {
  const {rows}=await db.query<{ref:string}>(`SELECT a.entity_id AS ref FROM audit_log a
    JOIN workflow_tasks t ON t.event_id=a.id AND t.patient_id=a.patient_id
    WHERE a.action='planning.callback' AND a.entity_id=ANY($1)`,[items.map(reference)])
  return new Set(rows.map(r=>r.ref))
}

// A model may choose one of two presentation orders. Numbers are the only
// practice data it sees. No generated text, identifier or action is accepted.
async function suggestOrder(withoutPlace:number,count:number):Promise<WorkProposal['ordering']> {
  const model=process.env.OLLAMA_MODEL
  if(!model || /cloud/i.test(model)) throw new ApiError(503,'Kein lokales Modell konfiguriert.')
  const url=localEndpoint(process.env.OLLAMA_URL,'ollama')
  const output=await requestAI(url+'/api/generate',JSON.stringify({
    model,stream:false,format:'json',options:{temperature:0,num_predict:40},
    system:'Wähle die Reihenfolge für Rückrufe in einer Praxis. Wenn noch Ersatzplätze fehlen, '+
      'können diese Fälle zuerst geprüft werden (without-place). Sonst chronologisch (chronological). '+
      'Antworte nur als JSON mit dem Feld ordering.',
    prompt:JSON.stringify({rueckrufe:count,ohneErsatz:withoutPlace}),
  }),'response')
  return z.strictObject({ordering:z.enum(['chronological','without-place'])}).parse(JSON.parse(output)).ordering
}

export function planningRouter(pool:Pool) {
  const router=Router()
  router.use('/planning',requireFeature('planning'),
    requirePermission('core.patients.read','core.calendar.read','core.calendar.manage','core.practice.manage'),
    (req,_res,next)=>{requireOwner(req.user);next()})

  router.post('/planning/compare',async(req,res)=>{
    const plan=planInput.parse(req.body)
    const result=await snapshotTransaction(pool,async db=>{
      await req.pilotCheck?.(db)
      const {comparison}=await compare(db,req,plan,Date.now()+15*60*1000)
      await audit(db,req.user.id,'planning.compared',plan.week)
      return comparison
    })
    await checkReadSession(pool,req)
    res.json(result)
  })

  const assistant=[requireFeature('assistant'),requirePermission('core.workflows.manage')]
  router.post('/planning/prepare',...assistant,async(req,res)=>{
    const {plan,index,token,expiresAt,useModel}=prepare.parse(req.body)
    if(useModel && !can(req.user,'core.ai.use')) throw new ApiError(403,'Keine Berechtigung für lokale KI.')
    const {items,due}=await snapshotTransaction(pool,async db=>{
      await req.pilotCheck?.(db)
      const {comparison,bookings,due}=await compare(db,req,plan,expiresAt,token)
      const affected=comparison.variants[index].affected.filter(a=>!a.blocked)
      const done=await existing(db,affected.map(a=>bookings.get(a.id)!))
      await audit(db,req.user.id,'planning.prepared',plan.week+'.'+index+(useModel?'.local':'.rules'))
      return {due,items:affected.map(a=>({id:a.id,missing:!a.alternative,existing:done.has(reference(bookings.get(a.id)!))}))}
    })
    const pending=items.filter(a=>!a.existing)
    let mode:WorkProposal['mode']='rules'
    let ordering:WorkProposal['ordering']='chronological'
    if(useModel && pending.length) {
      try {
        ordering=await suggestOrder(pending.filter(a=>a.missing).length,pending.length)
        mode='local'
      } catch {
        mode='fallback'
      }
    }
    await checkReadSession(pool,req)
    if(expiresAt<=Date.now()) throw stale()
    if(ordering==='without-place') items.sort((a,b)=>Number(b.missing)-Number(a.missing))
    const result:WorkProposal={approval:sign(req,['approved',token,index]),index,ordering,mode,
      due,owner:req.user.name,tasks:items.map(({id,existing})=>({id,existing}))}
    res.json(result)
  })

  router.post('/planning/callback',...assistant,async(req,res)=>{
    const {plan,index,token,expiresAt,approval,appointmentId}=callback.parse(req.body)
    if(!timingSafeEqual(Buffer.from(approval),Buffer.from(sign(req,['approved',token,index])))) throw stale()
    const result=await writeOnce(req,pool,async db=>{
      // Lock in the calendar editor's order. All proposed moves stay on the
      // source day with the same practitioner. Recalculate under that day lock.
      const {rows:[current]}=await db.query(`SELECT user_id,to_char(day,'YYYY-MM-DD') AS date
        FROM appointments WHERE id=$1 AND cancelled_at IS NULL FOR UPDATE`,[appointmentId])
      if(!current) throw stale()
      await lockPractitioner(db,current.user_id)
      await db.query('SELECT pg_advisory_xact_lock_shared(1103,1)')
      await db.query('SELECT pg_advisory_xact_lock(1101,hashtext($1))',[current.date])
      const {comparison,bookings,due}=await compare(db,req,plan,expiresAt,token)
      const step=comparison.variants[index].affected.find(s=>s.id===appointmentId)
      const b=bookings.get(appointmentId)
      if(!step || step.blocked || !b) throw stale()
      if((await existing(db,[b])).size) return {created:false}
      await audit(db,req.user.id,'planning.callback',reference(b),b.patient)
      const event=transactionEvents(db).at(-1)!
      const title='Rückruf zum Termin am '+b.date.split('-').reverse().join('.')+' um '+b.start+' Uhr · Ersatz prüfen'
      await db.query(`INSERT INTO workflow_tasks(event_id,patient_id,owner_id,source,title,due,notify)
        VALUES($1,$2,$3,'Wochenvergleich',$4,$5,true)`,[event.id,b.patient,req.user.id,title,due])
      return {created:true}
    })
    res.json(result)
  })
  return router
}
