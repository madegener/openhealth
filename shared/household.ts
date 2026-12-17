// SPDX-License-Identifier: AGPL-3.0-only
// Personal calendar and delivery state. There are deliberately different
// revisions for the booking, pickup and device plan.
import {z} from 'zod'
import {demand} from './portfolio-copy.js'
import {appointmentFileSchema} from './household-office.js'
import {bridgeFeedbackSchema,bridgePlanSchema,buttonActive,type BridgePlan} from './household-bridge.js'
import {defaultRule,depart,instant,isQuiet,readRule,ruleSchema,wall,type Rule} from './household-rules.js'
import {syncRides,type RideState,type Trip} from './household-rides.js'

const id=z.uuid().refine(v=>v===v.toLowerCase())
const stamp=z.iso.datetime({precision:3})
const alert=z.strictObject({id,postponed:stamp.optional(),ack:stamp.optional()})
const entrySchema=z.strictObject({booking:appointmentFileSchema,source:z.enum(['office','manual']),
  pickupRevision:z.int().positive(),signal:alert,previous:appointmentFileSchema.optional()})
export type Entry=z.infer<typeof entrySchema>
const assignment=z.strictObject({light:z.boolean(),button:z.boolean()})
export type Assignment=z.infer<typeof assignment>
export const householdSchema=z.strictObject({
  appointments:z.array(entrySchema).max(500),rule:ruleSchema,
  assignment,channel:id.optional(),issued:bridgePlanSchema.optional(),outdated:z.boolean()
}).refine(h=>{
  const ids=h.appointments.flatMap(a=>[a.booking.id,a.signal.id])
  return ids.length===new Set(ids).size&&(!h.issued||h.issued.channel===h.channel)&&
    (!h.assignment.light||h.rule.light)&&(!h.assignment.button||h.rule.button)&&
    (!!h.channel||!h.assignment.light&&!h.assignment.button)
})
export type Household=z.infer<typeof householdSchema>
export function emptyHousehold():Household {
  return {appointments:[],rule:defaultRule(),assignment:{light:false,button:false},outdated:false}
}
export const tripFor=(h:Household,e:Entry):Trip=>({
  id:e.booking.id,revision:e.pickupRevision,...wall(depart(e.booking,h.rule.travelMinutes)),
})
export function trips(h:Household) {
  return h.appointments.filter(e=>e.booking.status!=='cancelled').map(e=>tripFor(h,e))
}
export function alertTime(h:Household,e:Entry) {
  return e.signal.postponed??depart(e.booking,h.rule.travelMinutes)
}
export function suppression(h:Household,e:Entry) {
  return e.booking.status==='cancelled'?'Abgesagt':e.signal.ack?'Quittiert':
    isQuiet(h.rule,alertTime(h,e))?'Ruhezeit':undefined
}
export function validateHousehold(h:Household,r:RideState){
  for(const entry of h.appointments){
    instant(entry.booking)
    if(entry.booking.proposal)instant(entry.booking.proposal)
    if(entry.previous)demand(entry.previous.id===entry.booking.id&&entry.previous.revision<entry.booking.revision,
      'Ungültige frühere Fassung.')
    if(entry.signal.postponed)demand(Date.parse(entry.signal.postponed)>Date.parse(depart(entry.booking,h.rule.travelMinutes)),
      'Ungültige Erinnerungszeit.')
  }
  demand(syncRides(r,trips(h))===r,'Diese Fahrt gehört zu einer veralteten Abholzeit.')
  if(h.issued&&!h.outdated){
    const checked=planFor(h,h.issued.signals.map(s=>s.id))
    demand(JSON.stringify(checked)===JSON.stringify(h.issued),'Signalplan passt nicht zu den bestätigten Terminen.')
  }
}
function changed(h:Household) {return h.issued?{...h,outdated:true}:h}
const fresh=()=>({id:crypto.randomUUID()})
export function receiveAppointment(h:Household,input:unknown,source:Entry['source']='office'):Household {
  const result=appointmentFileSchema.safeParse(input)
  demand(result.success,'Terminformat prüfen. Nur die Termindatei ohne Patientendaten auswählen.')
  const booking=result.data
  instant(booking)
  if(booking.proposal)instant(booking.proposal)
  const old=h.appointments.find(a=>a.booking.id===booking.id)
  if(old) {
    demand(old.source===source,'Quelle stimmt nicht mit dem ursprünglichen Termin überein.')
    if(booking.revision<old.booking.revision)return h
    if(booking.revision===old.booking.revision){
      demand(JSON.stringify(booking)===JSON.stringify(old.booking),'Widersprüchliche Angaben zur gleichen Terminfassung.')
      return h
    }
    demand(old.booking.status!=='cancelled','Für einen abgesagten Termin ist eine neue Buchung erforderlich.')
  }else demand(h.appointments.length<500,'Es sind bereits 500 Termine gespeichert.')
  const shifted=!!old&&(old.booking.day!==booking.day||old.booking.time!==booking.time)
  // A proposal can arrive after a missed intermediate confirmation. The
  // top-level slot is always confirmed, only booking.proposal is tentative.
  const replace=!old||shifted||booking.status==='cancelled'
  const entry:Entry={booking,source,signal:replace?fresh():old.signal,
    pickupRevision:(old?.pickupRevision??0)+Number(replace),
    ...(shifted&&old?{previous:old.booking}:old?.previous?{previous:old.previous}:{})}
  const next={...h,appointments:old?h.appointments.map(item=>item===old?entry:item):[entry,...h.appointments]}
  return replace?changed(next):next
}
export function manualAppointment(h:Household,day:string,time:string,old?:Entry,cancel=false) {
  demand(!old||old.source==='manual'&&h.appointments.includes(old),'Die Terminliste hat sich geändert.')
  return receiveAppointment(h,{format:'openhealth-appointment-v1',synthetic:true,day,time,
    id:old?.booking.id??crypto.randomUUID(),revision:(old?.booking.revision??0)+1,
    status:cancel?'cancelled':'confirmed'},'manual')
}
export function setRule(h:Household,input:unknown,fromFile=false):Household{
  const rule=readRule(input)
  const shifted=h.rule.travelMinutes!==rule.travelMinutes
  const assignment={light:!fromFile&&rule.light&&h.assignment.light,button:!fromFile&&rule.button&&h.assignment.button}
  // Imported settings never silently enable a voice in a shared room.
  if(fromFile)rule.voice=false
  if(!fromFile&&JSON.stringify(rule)===JSON.stringify(h.rule))return h
  return changed({...h,rule,assignment,appointments:h.appointments.map(e=>
    shifted&&e.booking.status!=='cancelled'?{...e,signal:fresh(),pickupRevision:e.pickupRevision+1}:e)})
}
export function portableRule(rule:Rule){
  const {travelMinutes,quiet,display,voice,light,button}=readRule(rule)
  return readRule({format:'openhealth-household-rule-v1',synthetic:true,travelMinutes,quiet,display,voice,light,button})
}
export function bind(h:Household,values:Assignment):Household{
  const next=assignment.parse(values)
  demand((!next.light||h.rule.light)&&(!next.button||h.rule.button),'Ausgabe zuerst in der Regel wählen.')
  if(next.light===h.assignment.light&&next.button===h.assignment.button)return h
  return changed({...h,assignment:next,channel:h.channel??crypto.randomUUID()})
}
export function unpair(h:Household):Household {
  demand(!h.issued||h.issued.signals.length===0,'Zuerst einen leeren Plan an die bisherige Steuerung übergeben.')
  return {rule:h.rule,appointments:h.appointments,assignment:{light:false,button:false},outdated:false}
}
export function planFor(h:Household,selected:string[]):BridgePlan {
  demand(h.channel,'Zuerst Geräte ausdrücklich zuordnen.')
  const {light,button}=h.assignment
  const signals=h.appointments.filter(e=>selected.includes(e.signal.id)&&!suppression(h,e))
    .map(e=>({id:e.signal.id,at:alertTime(h,e),light,button})).sort((a,b)=>a.at.localeCompare(b.at))
  demand(signals.length===selected.length&&(!signals.length||light||button),'Geräte und aktuelle Hinweise prüfen.')
  if(h.issued&&!h.outdated&&JSON.stringify(h.issued.signals)===JSON.stringify(signals))return h.issued
  return bridgePlanSchema.parse({format:'openhealth-signals-v1',synthetic:true,channel:h.channel,
    revision:(h.issued?.revision??0)+1,signals})
}
export function issuePlan(h:Household,plan:BridgePlan):Household {
  const checked=planFor(h,plan.signals.map(s=>s.id))
  demand(JSON.stringify(checked)===JSON.stringify(plan),'Hinweise geändert. Auswahl erneut prüfen.')
  return {...h,issued:checked,outdated:false}
}
export function actionFor(h:Household,signalId:string,action:'ack'|'snooze',at:string) {
  const item=h.appointments.find(e=>e.signal.id===signalId)
  demand(item&&!suppression(h,item)&&buttonActive(alertTime(h,item),Date.parse(at)),
    'Dieser Hinweis ist inzwischen abgelaufen oder geändert.')
  const signal=action==='ack'?{...item.signal,ack:at}:{...fresh(),postponed:new Date(Date.parse(at)+300000).toISOString()}
  return changed({...h,appointments:h.appointments.map(e=>e===item?{...e,signal}:e)})
}
export function applyFeedback(h:Household,input:unknown,now=Date.now()):Household {
  const result=bridgeFeedbackSchema.safeParse(input)
  demand(result.success&&result.data.actions.length,'Keine gültige Tasterrückmeldung.')
  const {channel,revision,actions}=result.data
  const plan=h.issued
  demand(plan&&!h.outdated&&plan.channel===channel&&plan.revision===revision,'Rückmeldung gehört nicht zum aktuellen Plan.')
  let value=h
  for(const a of actions){
    demand(Date.parse(a.at)<=now&&plan.signals.some(s=>s.id===a.id&&s.button),'Zeit oder Zuordnung der Taste prüfen.')
    value=actionFor(value,a.id,a.action,a.at)
  }
  return value
}
