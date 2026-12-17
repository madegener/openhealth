// SPDX-License-Identifier: AGPL-3.0-only
// Personal coordination. No references to appointments, household devices or
// descriptive names of participants cross the file boundary.
import {z} from 'zod'
import {decoded,demand,encoded,hex,parseFile} from './portfolio-copy.js'
import {instant} from './household-rules.js'
import {wishFileSchema,type WishFile} from './household-office.js'

const day=z.iso.date().refine(day=>day>='1970-01-01'&&day<='9998-12-31')
const time=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const label=(max:number)=>z.string().min(1).max(max).refine(v=>v.trim()===v&&
  !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(v))
const interval=z.strictObject({start:time,end:time}).refine(w=>w.start<w.end)
export type Interval=z.infer<typeof interval>
const ordered=(v:Interval[])=>v.every((w,i)=>!i||v[i-1].end<=w.start)
const slots=z.array(interval).min(1).max(8).refine(ordered)
const volunteered=z.array(interval).max(8).refine(ordered)
const tripSchema=z.strictObject({id:label(120),revision:z.int().nonnegative(),day,time})
export type Trip=z.infer<typeof tripSchema>
const identity=z.uuid().refine(id=>id===id.toLowerCase())
const codeSchema=z.string().regex(/^[0-9a-f]{64}$/)
const privateFields={id:identity,code:codeSchema,person:label(60)}
const meeting=label(140)
const rideSchema=z.strictObject({...privateFields,trip:tripSchema,point:meeting,
  status:z.enum(['pending','accepted','declined','cancelled','changed']),
  via:z.enum(['spoken','file']).optional(),
}).refine(v=>v.status!=='pending'||!v.via)
export type Ride=z.infer<typeof rideSchema>
const comparisonSchema=z.strictObject({...privateFields,day,own:slots,other:volunteered.optional()})
export type Comparison=z.infer<typeof comparisonSchema>
const active=(r:Ride)=>r.status==='pending'||r.status==='accepted'
export const ridesSchema=z.strictObject({
  rides:z.array(rideSchema).max(500),comparison:comparisonSchema.optional(),
}).refine(({rides,comparison})=>{
  const all=comparison?[...rides,comparison]:rides
  const open=rides.filter(active)
  return new Set(all.map(r=>r.id)).size===all.length && new Set(all.map(r=>r.code)).size===all.length &&
    new Set(open.map(r=>r.trip.id)).size===open.length
})
export type RideState=z.infer<typeof ridesSchema>
export const emptyRides=():RideState=>({rides:[]})
export function orderedIntervals(input:Interval[]):Interval[] {
  const result=slots.safeParse([...input].sort((a,b)=>a.start.localeCompare(b.start)))
  demand(result.success,'Bis zu acht Zeitfenster am selben Tag wählen. Beginn vor Ende, ohne Überschneidungen.')
  return result.data
}
export function commonTimes(a:Interval[],b:Interval[]) {
  const result:Interval[]=[]
  const targets=b.length?orderedIntervals(b):[]
  for(const left of orderedIntervals(a))for(const right of targets) {
    const start=left.start>right.start?left.start:right.start
    const end=left.end<right.end?left.end:right.end
    if(start>=end)continue
    const last=result.at(-1)
    if(last?.end===start)last.end=end
    else result.push({start,end})
  }
  return result
}
export function wishFor(c:Comparison,window:Interval):WishFile {
  demand(c.other&&commonTimes(c.own,c.other).some(w=>w.start<=window.start&&window.end<=w.end),
    'Der Wunsch muss in einem gemeinsamen Zeitfenster liegen.')
  const wish=wishFileSchema.safeParse({format:'openhealth-wish-v1',synthetic:true,day:c.day,start:window.start,end:window.end})
  demand(wish.success,'Beginn und Ende des Terminwunsches prüfen.')
  checkTimes(c.day,[wish.data])
  return wish.data
}
function checkTimes(day:string,windows:Interval[]) {
  for(const {start,end} of windows){
    instant({day,time:start})
    instant({day,time:end})
  }
}
function pair(person:string){
  return {person:person.trim(),id:crypto.randomUUID(),code:hex(crypto.getRandomValues(new Uint8Array(32)))}
}
export function compare(day:string,person:string,own:Interval[]):Comparison {
  const result=comparisonSchema.safeParse({...pair(person),day,own:orderedIntervals(own)})
  demand(result.success,'Tag und private Bezeichnung der Begleitperson prüfen.')
  checkTimes(day,result.data.own)
  return result.data
}
function sameTrip(a:Trip,b:Trip){
  return a.id===b.id&&a.revision===b.revision&&a.day===b.day&&a.time===b.time
}
export function currentRide(state:RideState,trip:Trip) {
  return state.rides.find(r=>active(r)&&sameTrip(r.trip,trip))
}
// Call on every committed change, even if a subsequent edit restores the old time.
export function syncRides(state:RideState,trips:Trip[]):RideState {
  const stale=state.rides.filter(r=>active(r)&&!trips.some(t=>sameTrip(r.trip,t)))
  if(!stale.length)return state
  return {...state,rides:state.rides.map(r=>stale.includes(r)?{...r,status:'changed'}:r)}
}
export function rideSummary(state:RideState,trip:Trip) {
  const r=state.rides.find(v=>v.trip.id===trip.id)
  if(!r)return 'Keine Begleitung angefragt'
  if(!sameTrip(r.trip,trip)||r.status==='changed')return 'Neu anfragen'
  if(r.status==='cancelled')return 'Fahrt aufgehoben'
  return ({pending:'Angefragt',accepted:'Zugesagt',declined:'Abgesagt'})[r.status]+' · '+r.person
}
export function requestRide(state:RideState,trip:Trip,person:string,point:string):RideState {
  demand(state.rides.length<500,'Die Mappe enthält bereits 500 Fahrtanfragen.')
  demand(!state.rides.some(r=>active(r)&&r.trip.id===trip.id),'Vor einer Ersatzanfrage zuerst die bisherige Fahrt aufheben.')
  instant(trip)
  const result=rideSchema.safeParse({...pair(person),trip:{id:trip.id,revision:trip.revision,day:trip.day,time:trip.time},
    point:point.trim(),status:'pending'})
  demand(result.success,'Abholzeit, Treffpunkt und private Bezeichnung prüfen.')
  return {...state,rides:[result.data,...state.rides]}
}
export function cancelRide(state:RideState,id:string):RideState {
  const r=state.rides.find(v=>v.id===id)
  demand(r&&active(r),'Diese Fahrt ist nicht mehr offen.')
  return {...state,rides:state.rides.map(v=>v===r?{...r,status:'cancelled'}:v)}
}

const payload=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('pickup'),day,time,point:meeting}),
  z.strictObject({kind:z.literal('withdrawn'),day,time}),
  z.strictObject({kind:z.literal('availability'),day}),
  z.strictObject({kind:z.literal('decision'),answer:z.enum(['accepted','declined'])}),
  z.strictObject({kind:z.literal('times'),times:volunteered}),
])
type Payload=z.infer<typeof payload>
export type Request=Extract<Payload,{kind:'pickup'|'availability'|'withdrawn'}>
export type Reply=Extract<Payload,{kind:'decision'|'times'}>
export function invitation(item:Comparison|Ride):Request {
  if(!('trip' in item)){
    demand(!item.other,'Dieser Zeitvergleich ist abgeschlossen.')
    return {kind:'availability',day:item.day}
  }
  const {day,time}=item.trip
  if(item.status==='cancelled'||item.status==='changed')return {kind:'withdrawn',day,time}
  demand(item.status==='pending','Diese Anfrage wurde bereits beantwortet.')
  return {kind:'pickup',day,time,point:item.point}
}
export function applyReply(state:RideState,trips:Trip[],id:string,reply:Reply,via:'spoken'|'file'):RideState {
  demand(payload.safeParse(reply).success&&(reply.kind==='times'||reply.kind==='decision'),'Ungültige Rückmeldung.')
  if(reply.kind==='times'){
    const c=state.comparison
    demand(c?.id===id,'Diese Antwort gehört zu einem anderen Zeitvergleich.')
    checkTimes(c.day,reply.times)
    if(c.other){
      demand(JSON.stringify(c.other)===JSON.stringify(reply.times),'Für geänderte Zeiten einen neuen Vergleich beginnen.')
      return state
    }
    return {...state,comparison:{...c,other:reply.times}}
  }
  const ride=state.rides.find(r=>r.id===id)
  demand(ride&&trips.some(t=>sameTrip(t,ride.trip)),'Die Anfrage gehört zu einer anderen oder früheren Abholung.')
  if(ride.status===reply.answer)return state
  // A decline may withdraw an earlier acceptance. It is final even after a delayed replay.
  demand(active(ride),'Die Anfrage ist beendet. Eine neue Fahrt braucht eine eigene Zusage.')
  return {...state,rides:state.rides.map(r=>r===ride?{...ride,status:reply.answer,via}:r)}
}

const format='openhealth-companion-v1'
const envelope=z.strictObject({format:z.literal(format),synthetic:z.literal(true),id:identity,
  iv:z.base64().length(16),data:z.base64().min(24).max(2048)})
type Packet=z.infer<typeof envelope>
type Access={id:string,code:string}
const utf=new TextEncoder()
function additionalData(id:string){return utf.encode(JSON.stringify([format,true,id]))}
async function secret(code:string){
  demand(codeSchema.safeParse(code).success,'Den getrennt übergebenen 64-stelligen Code prüfen.')
  const key=Uint8Array.from(code.match(/../g)!,pair=>parseInt(pair,16))
  return crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt','decrypt'])
}
async function seal({id,code}:Access,body:Payload):Promise<Packet> {
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const clear=utf.encode(JSON.stringify(payload.parse(body)))
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:additionalData(id)},await secret(code),clear)
  return envelope.parse({format,synthetic:true,id,iv:encoded(iv),data:encoded(new Uint8Array(data))})
}
function packet(input:unknown) {
  const result=envelope.safeParse(input)
  demand(result.success,'Eine verschlüsselte Datei für die Begleitung auswählen.')
  return result.data
}
async function reveal(file:Packet,code:string):Promise<Payload>{
  const key=await secret(code)
  try {
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:decoded(file.iv),additionalData:additionalData(file.id)},
      key,decoded(file.data))
    return payload.parse(parseFile(new TextDecoder('utf-8',{fatal:true}).decode(data)))
  }catch{throw new Error('Datei beschädigt oder Code unpassend.')}
}
export function sendInvitation(item:Ride|Comparison){return seal(item,invitation(item))}
export async function receiveInvitation(input:unknown,code:string){
  const file=packet(input)
  const request=await reveal(file,code)
  demand(request.kind==='pickup'||request.kind==='availability'||request.kind==='withdrawn','Bitte die Anfrage öffnen.')
  return {id:file.id,code,request}
}
export function sendReply(access:Access&{request:Request},reply:Reply) {
  demand(access.request.kind==='pickup'&&reply.kind==='decision'||access.request.kind==='availability'&&reply.kind==='times',
    'Antwort und Anfrage stimmen nicht überein.')
  if(reply.kind==='times')checkTimes(access.request.day,reply.times)
  return seal(access,reply)
}
export async function receiveReply(state:RideState,trips:Trip[],id:string,input:unknown){
  const file=packet(input)
  demand(file.id===id,'Die Antwort gehört zu einer anderen oder früheren Anfrage.')
  const item=state.comparison?.id===id?state.comparison:state.rides.find(r=>r.id===id)
  demand(item,'Diese Anfrage liegt nicht mehr vor.')
  const reply=await reveal(file,item.code)
  demand(reply.kind==='decision'||reply.kind==='times','Bitte die Antwort der Begleitperson öffnen.')
  return applyReply(state,trips,id,reply,'file')
}
export function exampleRides(trip:Trip):RideState {
  const state=requestRide(emptyRides(),trip,'Bruder','Am Tor')
  const c=compare(trip.day,'Bruder',[{start:'09:00',end:'12:00'}])
  state.comparison={...c,other:[{start:'11:00',end:'14:00'}]}
  return applyReply(state,[trip],state.rides[0].id,{kind:'decision',answer:'accepted'},'spoken')
}
