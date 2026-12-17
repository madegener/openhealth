// SPDX-License-Identifier: AGPL-3.0-only
// Pure rule evaluation. The same code runs in the offline reader and the SDK.
import {z} from 'zod'
import type {AppointmentFile} from './household-office.js'

export const clockTime=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const quiet=z.strictObject({start:clockTime,end:clockTime}).refine(q=>q.start!==q.end)
export const ruleSchema=z.strictObject({
  format:z.literal('openhealth-household-rule-v1'),synthetic:z.literal(true),
  travelMinutes:z.int().min(0).max(720),quiet:quiet.nullable(),
  display:z.boolean(),voice:z.boolean(),light:z.boolean(),button:z.boolean(),
})
export type Rule=z.infer<typeof ruleSchema>
export function defaultRule():Rule {
  return {format:'openhealth-household-rule-v1',synthetic:true,travelMinutes:30,
    quiet:{start:'22:00',end:'07:00'},display:true,voice:false,light:false,button:false}
}
export const outputs={display:'Große Schaltfläche',voice:'Lokale Stimme',light:'Lichtsignal',button:'Persönlicher Taster'}
export type Output=keyof typeof outputs
export function requested(rule:Rule){return (Object.keys(outputs) as Output[]).filter(key=>rule[key])}
export type WallTime={day:string,time:string}
const berlin=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',hourCycle:'h23',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
export function wall(iso:string):WallTime {
  const values=Object.fromEntries(berlin.formatToParts(new Date(iso)).map(p=>[p.type,p.value]))
  return {day:[values.year,values.month,values.day].join('-'),time:values.hour+':'+values.minute}
}
export function instant({day,time}:WallTime) {
  // For the supported modern German calendar, reject skipped and ambiguous clock hours.
  if(day<'1970-01-01'||day>'9998-12-31'||!z.iso.date().safeParse(day).success||!clockTime.safeParse(time).success)
    throw Error('Datum und Uhrzeit prüfen. Unterstützt werden die Jahre 1970 bis 9998.')
  const matches=['+01:00','+02:00'].map(offset=>new Date(day+'T'+time+':00'+offset).toISOString())
    .filter(iso=>{const t=wall(iso);return t.day===day&&t.time===time})
  if(matches.length!==1)throw Error('Uhrzeit bei der Zeitumstellung unklar. Bitte eine eindeutige Zeit vereinbaren.')
  return matches[0]
}
export const depart=(event:WallTime,minutes:number)=>new Date(Date.parse(instant(event))-minutes*60000).toISOString()
export function isQuiet(rule:Rule,iso:string) {
  const q=rule.quiet
  if(!q)return false
  const {time}=wall(iso)
  return q.start<q.end?time>=q.start&&time<q.end:time>=q.start||time<q.end
}
export function timeLabel(t:WallTime){return t.day.split('-').reverse().join('.')+' · '+t.time+' Uhr'}

export const exampleDay='2026-12-18'
function sample(id:number,time:string,revision=1):AppointmentFile {
  return {format:'openhealth-appointment-v1',synthetic:true,id:'96ac577a-2efc-452e-8255-c306aa8cfb0'+id,
    revision,status:'confirmed',day:exampleDay,time}
}
export const originalSlot=sample(1,'10:30')
export const proposal:AppointmentFile={...originalSlot,revision:2,status:'proposed',proposal:{day:exampleDay,time:'11:30'}}
export const moved=sample(1,'11:30',4)
export const cancelled:AppointmentFile={...moved,revision:5,status:'cancelled'}

// No IDs, appointments, paths, execution hooks or free text in a portable rule.
export function readRule(input:unknown):Rule{
  const result=ruleSchema.safeParse(input)
  if(!result.success)throw Error('Vorlage ungültig. Wegezeit, Ruhezeiten und Ausgabekanäle prüfen.')
  return result.data
}
export function rehearseRule(input:unknown){
  const rule=readRule(input)
  const evaluate=(event:AppointmentFile,reason?:string)=>{
    const at=depart(event,rule.travelMinutes)
    const skipped=reason??(event.status==='cancelled'?'Abgesagt':isQuiet(rule,at)?'Ruhezeit':
      requested(rule).length===0?'Keine Ausgabe gewählt':null)
    return {appointment:timeLabel(event),departure:timeLabel(wall(at)),skipped}
  }
  const scenarios=[evaluate(originalSlot,'Durch Umbuchung ersetzt'),evaluate(moved),
    evaluate({...sample(2,'14:00',2),status:'cancelled'}),evaluate(sample(3,'06:30'))]
  return {format:'openhealth-rule-check-v1',synthetic:true,scenarios,
    pending:scenarios.filter(r=>!r.skipped).length,unassigned:requested(rule),deviceCalls:0,liveApproval:false}
}
