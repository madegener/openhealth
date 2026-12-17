// SPDX-License-Identifier: AGPL-3.0-only
// One state machine per independent training desk. An incoming packet can
// change only the addressed desk. A receipt can change only its send log.
import {z} from 'zod'
import {demand} from './portfolio-copy.js'
import {actEvidence,actionTopic,evidenceActionSchema,evidenceRoute,messageTopic,newEvidence,receiveEvidence,
  reviewedDetail,type EvidenceState} from './discharge-evidence.js'
import {correctedDue,deadlines,describe,eligible,identified,labels,names,receipt,references,reportVersion,
  returns,shifts,station,topic,topics,uuid,visitTimes,wire,wireSchema,
  type Body,type ReportVersion,type Role,type Stage,type Team,type Topic,type Wire} from './discharge-exchange.js'
import {overviewSchema,type Overview} from './discharge-personal.js'

export const commandSchema=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('start')}),
  z.strictObject({type:z.literal('request'),topic,target:station}),
  z.strictObject({type:z.literal('answer'),topic}),
  z.strictObject({type:z.literal('question'),topic,version:reportVersion.optional()}),
  z.strictObject({type:z.literal('accept'),topic,at:z.enum(visitTimes).optional()}),
  z.strictObject({type:z.literal('return'),topic,reason:z.enum(returns)}),
  z.strictObject({type:z.literal('confirmVisit')}),
  z.strictObject({type:z.literal('report'),version:reportVersion}),
  z.strictObject({type:z.literal('offerShift')}),
  z.strictObject({type:z.literal('takeShift')}),
  z.strictObject({type:z.literal('evidence'),action:evidenceActionSchema}),
])
export type Command=z.infer<typeof commandSchema>
export const recordId='H9-41'
export const recordChoices=[{id:recordId,birth:'18.06.1992'},{id:'H9-14',birth:'16.08.1992'}] as const
const channel=z.enum(['local','file','fallback'])
export type Channel=z.infer<typeof channel>
export const eventSchema=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('local'),id:uuid,command:commandSchema}),
  z.strictObject({type:z.literal('in'),id:uuid,message:wireSchema,via:channel,record:z.literal(recordId)}),
])
export type DeskEvent=z.infer<typeof eventSchema>
type Holder='hospital'|'careA'|'careB'|'practice'
type Subject=Exclude<Holder,'hospital'>
export type Point={
  topic:Topic,request:string,attempt:number,target:Subject,status:'pending'|'accepted'|'returned',
  version:number,sequence:number,stage:Stage,team:Team,reviewedBy?:Team,
  at?:typeof visitTimes[number],reason?:typeof returns[number],visitConfirmed?:boolean,
  question?:{id:string,version?:ReportVersion,answered:boolean},
}
export type Desk={
  caseId:string,role:Role,team:Team,shiftOffered:boolean,
  points:Partial<Record<Topic,Point>>,reports:ReportVersion[],evidence?:EvidenceState,
  inbound:Wire[],outbound:Wire[],receipts:Wire[],events:DeskEvent[],
}
export function emptyDesk(role:Role,caseId:string):Desk{
  return {role:station.parse(role),caseId:uuid.parse(caseId),team:'day',shiftOffered:false,points:{},reports:[],
    ...(role==='practice'||role==='pharmacy'||role==='lab'?{evidence:newEvidence(role)}:{}),
    inbound:[],outbound:[],receipts:[],events:[]}
}
export const teamName=(s:Desk)=>shifts[s.team]
export const currentReport=(s:Desk)=>s.reports[0]
export const done=(p:Point)=>p.topic==='visit'?!!p.visitConfirmed:p.stage==='done'
export const due=(p:Point)=>p.topic==='lab'&&p.version===2?correctedDue:deadlines[p.topic]
export const owner=(p:Point):Holder=>p.status==='accepted'?p.target:'hospital'
export const openCount=(s:Desk)=>Object.values(s.points).filter(p=>!done(p)).length
export const delivered=(s:Desk,m:Wire)=>s.receipts.some(r=>r.id===m.id)
export const pending=(s:Desk)=>s.outbound.filter(m=>!delivered(s,m))
export const already=(s:Desk,m:Wire)=>(m.body.kind==='receipt'?s.receipts:s.inbound).find(item=>item.id===m.id)
const badRoute='Anfrage und aktuelle Zuständigkeit stimmen nicht überein.'
const stale='Die Aufgabe hat sich geändert. Aktuelle Fassung abgleichen.'
type Send=(to:Role,body:Body)=>Wire

function newPoint(t:Topic,id:string,target:Role,attempt:number):Point{
  demand(eligible(t,target),badRoute)
  return {topic:t,request:id,attempt,target:target as Subject,status:'pending',team:'day',
    version:t==='lab'?0:t==='plan'?2:1,sequence:0,stage:'waiting'}
}
function assign(s:Desk,t:Topic,to:Role,send:Send){
  const old=s.points[t]
  demand(s.role==='hospital'&&eligible(t,to)&&(!old||old.status==='returned'),badRoute)
  const attempt=(old?.attempt??0)+1
  demand(attempt<=10,'Die Übung erlaubt zehn Anfragen je Punkt.')
  const req=send(to,{kind:'request',topic:t,due:deadlines[t],ref:references[t],attempt})
  s.points[t]=newPoint(t,req.id,to,attempt)
}
function update(s:Desk,p:Point,send:Send){
  demand(p.status==='accepted'&&p.target===s.role,badRoute)
  p.team=s.team
  p.sequence++
  send('hospital',{kind:'update',topic:p.topic,request:p.request,team:p.team,
    version:p.version,sequence:p.sequence,stage:p.stage,...(p.reviewedBy?{reviewedBy:p.reviewedBy}:{})})
}
// Status is derived from evidence, never from a generic "done" checkbox.
// Retain the reviewer when responsibility is handed to another shift.
function publishProgress(s:Desk,t:'plan'|'lab',send:Send){
  const e=s.evidence,p=s.points[t]
  demand(p?.status==='accepted'&&e?.station==='practice',badRoute)
  const f=e.findings[0]
  const decision=e.documents.find(d=>d.version===e.version)
  const version=t==='plan'?e.version:f?.report.version??0
  const stage:Stage=t==='plan'?decision?'done':'waiting':
    f?.informed?'done':f?.reviewed?'reviewed':f?.assigned?'assigned':f?'received':'waiting'
  if(p.version===version&&p.stage===stage)return
  p.version=version
  p.stage=stage
  if(stage==='done')p.reviewedBy=(t==='plan'?decision?.team:f?.reviewed)===shifts.late?'late':'day'
  else delete p.reviewedBy
  update(s,p,send)
}
function registerReport(s:Desk,v:ReportVersion) {
  if(!s.reports.includes(v))s.reports=[...s.reports,v].sort((a,b)=>b-a)
}
function decide(s:Desk,c:Command,send:Send){
  const p='topic' in c?s.points[c.topic]:undefined
  switch(c.type){
    case 'start':
      demand(s.role==='hospital'&&!Object.keys(s.points).length,'Die Entlassungsprobe wurde bereits begonnen.')
      registerReport(s,1)
      send('practice',{kind:'report',version:1,ref:'KLINIK-H9'})
      for(const t of topics)assign(s,t,t==='visit'?'careA':'practice',send)
      return
    case 'request':
      demand(p?.status==='returned',stale)
      return assign(s,c.topic,c.target,send)
    case 'report':
      demand(s.role==='hospital'&&s.reports.length>0&&(c.version===2||s.reports.includes(c.version)),badRoute)
      registerReport(s,c.version)
      send('practice',{kind:'report',version:c.version,ref:'KLINIK-H9'})
      return
    case 'question':{
      demand(p&&s.role===p.target&&p.status==='pending'&&!p.question,stale)
      demand(p.topic==='visit'?!c.version:!!c.version&&s.reports.includes(c.version),'Zuerst die passende Berichtsquelle einlesen.')
      const q=send('hospital',{kind:'question',topic:p.topic,request:p.request,version:c.version})
      p.question={id:q.id,version:c.version,answered:false}
      return
    }
    case 'answer':
      demand(s.role==='hospital'&&p?.question&&!p.question.answered&&p.status==='pending',stale)
      send(p.target,{kind:'answer',topic:p.topic,request:p.request,question:p.question.id})
      p.question.answered=true
      return
    case 'accept':case 'return':{
      demand(p&&p.target===s.role&&p.status==='pending'&&(!p.question||p.question.answered),stale)
      const accept=c.type==='accept'
      demand(!accept||!!c.at===(p.topic==='visit'),'Für den Besuch die bestätigte Zeit wählen.')
      p.status=accept?'accepted':'returned'
      p.team=s.team
      if(c.type==='return')p.reason=c.reason
      else if(c.at)p.at=c.at
      send('hospital',{kind:'decision',topic:p.topic,request:p.request,team:s.team,accept,reason:p.reason,at:p.at})
      return
    }
    case 'confirmVisit':{
      const v=s.points.visit
      demand(s.role==='hospital'&&v?.status==='accepted'&&v.at&&!v.visitConfirmed,'Zuerst die Zusage des Pflegediensts abgleichen.')
      v.visitConfirmed=true
      return
    }
    case 'offerShift':case 'takeShift':
      demand((s.role==='practice'||s.role==='careA'||s.role==='careB')&&Object.keys(s.points).length&&s.team==='day',badRoute)
      demand(s.shiftOffered===(c.type==='takeShift'),stale)
      s.shiftOffered=!s.shiftOffered
      if(c.type==='takeShift'){
        s.team='late'
        for(const row of Object.values(s.points))if(row.status==='accepted')update(s,row,send)
      }
      return
    case 'evidence':{
      const t=actionTopic(c.action)
      demand(s.evidence&&(s.role!=='practice'||s.points[t]?.status==='accepted'),'Die Praxis muss den Auftrag zuerst annehmen.')
      const next=actEvidence(s.evidence,c.action,teamName(s))
      s.evidence=next.state
      if(next.message)send(evidenceRoute(next.message)[1],{kind:'evidence',data:next.message})
      if(s.role==='practice')publishProgress(s,t,send)
      return
    }
  }
}

function receive(s:Desk,m:Wire,send:Send){
  const b=m.body
  if(b.kind==='receipt'){
    demand(s.outbound.some(row=>row.id===m.id&&row.to===m.from),'Dieser Beleg hat keinen zugehörigen Ausgang.')
    s.receipts.push(m)
    return
  }
  s.inbound.push(m)
  if(b.kind==='report')return registerReport(s,b.version)
  if(b.kind==='evidence'){
    const t=messageTopic(b.data)
    demand(s.evidence&&(s.role!=='practice'||s.points[t]?.status==='accepted'),badRoute)
    s.evidence=receiveEvidence(s.evidence,b.data)
    if(s.role==='practice')publishProgress(s,t,send)
    return
  }
  const p=s.points[b.topic]
  if(b.kind==='request'){
    demand(!p||p.status==='returned'&&b.attempt>p.attempt,stale)
    s.points[b.topic]=newPoint(b.topic,m.id,m.to,b.attempt)
    return
  }
  demand(p&&p.request===b.request&&p.target===(s.role==='hospital'?m.from:s.role),badRoute)
  if(b.kind==='question'){
    demand(p.status==='pending'&&!p.question&&(!b.version||s.reports.includes(b.version)),stale)
    p.question={version:b.version,id:m.id,answered:false}
  }else if(b.kind==='answer'){
    demand(p.question?.id===b.question&&!p.question.answered&&p.status==='pending',stale)
    p.question.answered=true
  }else if(b.kind==='decision'){
    demand(p.status==='pending'&&(!p.question||p.question.answered),stale)
    p.status=b.accept?'accepted':'returned'
    p.team=b.team
    if(b.reason)p.reason=b.reason
    if(b.at)p.at=b.at
  }else{
    demand(p.status==='accepted','Zuerst die ausdrückliche Annahme der Aufgabe zustellen.')
    if(b.sequence<p.sequence)return
    if(b.sequence===p.sequence){
      demand(b.version===p.version&&b.team===p.team&&b.stage===p.stage&&b.reviewedBy===p.reviewedBy,stale)
      return
    }
    const order=['waiting','received','assigned','reviewed','done']
    demand(b.version>p.version||b.version===p.version&&order.indexOf(b.stage)>=order.indexOf(p.stage),stale)
    demand(p.team!=='late'||b.team==='late',stale)
    if(b.version===p.version&&p.reviewedBy)demand(p.reviewedBy===b.reviewedBy,stale)
    p.sequence=b.sequence
    p.stage=b.stage
    p.team=b.team
    p.version=b.version
    if(b.reviewedBy)p.reviewedBy=b.reviewedBy
    else delete p.reviewedBy
  }
}
export function act(command:Command):DeskEvent{return {type:'local',id:crypto.randomUUID(),command}}
export function incoming(message:Wire,via:Channel='local',record:string=recordId):DeskEvent {
  demand(record===recordId,'Kennung und Geburtsdatum passen nicht zum Übungsfall. Keine Übernahme.')
  return {type:'in',id:crypto.randomUUID(),message,via,record}
}
export function evolve(before:Desk,input:DeskEvent):Desk{
  const result=eventSchema.safeParse(input)
  demand(result.success,'Eingabe nicht für diese Probe vorgesehen.')
  const event=result.data
  if(event.type==='in'){
    const m=event.message
    demand(m.caseId===before.caseId&&m.to===before.role,'Die Nachricht gehört zu einem anderen Fall oder einer anderen Stelle.')
    const old=already(before,m)
    if(old){
      demand(JSON.stringify(old)===JSON.stringify(m),'Widersprüchliche Lieferung mit derselben Kennung.')
      return before
    }
  }
  demand(before.events.length<500,'Dieser Bestand hat die Grenze von 500 Vorgängen erreicht.')
  demand(!before.events.some(e=>e.id===event.id),'Die Vorgangskennung wurde bereits verwendet.')
  // Copy local mutable records only. Evidence functions return immutable replacements.
  const s:Desk={...before,points:structuredClone(before.points),events:[...before.events,event],
    outbound:[...before.outbound],inbound:[...before.inbound],receipts:[...before.receipts]}
  let n=0
  const send:Send=(to,body)=>{
    const msg=wire({format:'openhealth-discharge-v1',synthetic:true,caseId:s.caseId,
      id:event.id+'.'+(++n),from:s.role,to,body})
    s.outbound.push(msg)
    return msg
  }
  if(event.type==='in')receive(s,event.message,send)
  else decide(s,event.command,send)
  return s
}
export function describeCommand(c:Command){
  switch(c.type){
    case 'start':return 'Vorläufigen Bericht und drei Aufträge ausgeben'
    case 'request':return labels[c.topic]+' · '+names[c.target]+' anfragen'
    case 'accept':return labels[c.topic]+' · Verantwortung annehmen'
    case 'return':return labels[c.topic]+' · '+c.reason
    case 'confirmVisit':return 'Besuch als vereinbart bestätigen'
    case 'report':return c.version===2?'Endgültigen Bericht ausgeben':'Vorläufige Kopie erneut ausgeben'
    case 'question':return 'Rückfrage · '+labels[c.topic]
    case 'answer':return 'Antwort · '+labels[c.topic]
    case 'offerShift':return 'Übergabe anbieten'
    case 'takeShift':return 'An Team Abend übergeben'
    case 'evidence':return ({askPlan:'Planausschnitt anfragen',answerPlan:'Apothekenantwort vorbereiten',
      documentPlan:'Klärung dokumentieren',revisePlan:'Neue Planfassung einspielen',orderLab:'Befund anfordern',
      issueLab:'Befund ausgeben',assignLab:'Befund zuordnen',reviewLab:'Kenntnisnahme dokumentieren',
      informLab:'Rückmeldung dokumentieren'})[c.action.kind]
  }
}
export function eventLabel(e:DeskEvent) {
  return e.type==='local'?describeCommand(e.command):names[e.message.from]+' · '+describe(e.message.body)
}

export function overview(s:Desk):Overview{
  demand(s.role==='hospital'&&currentReport(s)&&s.points.visit,'Zuerst den Bericht mit allen Aufgaben vorbereiten.')
  // The clinic projects only what it has actually received. No reader looks into another journal.
  const day=s.inbound.reduce((latest,{body:b})=>{
    if((b.kind==='decision'||b.kind==='update')&&b.team==='late')return 19
    if(b.kind==='update'&&b.topic==='lab'&&b.version>0)return Math.max(latest,b.version===2?19:18)
    if(b.kind==='update'&&b.topic==='plan'&&(b.stage==='done'||b.version===3))return Math.max(latest,15)
    return latest
  },14)
  const issuedAt=new Date(Date.UTC(2027,0,day,10,0,s.events.length)).toISOString()
  return overviewSchema.parse({format:'openhealth-overview-v1',synthetic:true,caseId:s.caseId,
    revision:s.events.length,issuedAt,person:identified,report:{id:'KLINIK-H9',date:'2027-01-14',version:currentReport(s)},
    tasks:topics.map(t=>{
      const p=s.points[t]!
      return {topic:t,ref:references[t],version:p.version,due:due(p),done:done(p),owner:owner(p),
        team:p.status==='accepted'?p.team:'day',
        ...(t!=='visit'&&p.reviewedBy&&done(p)?reviewedDetail(t,p.version,shifts[p.reviewedBy]):{})}
    }),...(s.points.visit.visitConfirmed?{visitAt:s.points.visit.at}:{})})
}

export type Network=Partial<Record<Role,Desk>>
export function createNetwork(caseId:string=crypto.randomUUID()):Network{
  return Object.fromEntries(station.options.map(r=>[r,emptyDesk(r,caseId)]))
}
export function deliver(net:Network,m:Wire,via:Channel='local',returnReceipt=true):Network{
  const origin=net[m.from],recipient=net[m.to]
  demand(origin&&recipient&&origin.outbound.some(w=>w.id===m.id&&JSON.stringify(m)===JSON.stringify(w)),
    'Gegenstelle fehlt. Nur eigene Ausgänge zustellen.')
  const next=evolve(recipient,incoming(m,via))
  const sender=returnReceipt?evolve(origin,incoming(receipt(m),via)):origin
  return {...net,[m.to]:next,[m.from]:sender}
}
// Delivery is ordered per sender. A reply is always addressed to its exact
// request. Technical receipts never cause another receipt to be issued.
export function synchronize(net:Network){
  let current=net
  for(let n=0;n<12;n++){
    let count=0
    for(const role of station.options){
      const sender=current[role]
      if(sender)for(const m of pending(sender))if(current[m.to]){
        current=deliver(current,m)
        count++
      }
    }
    if(!count)return current
  }
  throw Error('Zu viele Folgeübergaben. Bestände einzeln abgleichen.')
}
export function run(net:Network,role:Role,command:Command,online=true):Network{
  const desk=net[role]
  demand(desk,'Stelle nicht verfügbar.')
  const next={...net,[role]:evolve(desk,act(command))}
  return online?synchronize(next):next
}
