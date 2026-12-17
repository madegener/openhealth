// SPDX-License-Identifier: AGPL-3.0-only
// Version-bound, closed test messages. There is deliberately no field for
// free text, identities, other plan lines or any recommendation.
import {z} from 'zod'

export type Station='practice'|'pharmacy'|'lab'
const planVersion=z.literal([1,2,3])
const labVersion=z.literal([1,2])
type PlanVersion=z.infer<typeof planVersion>

export const planLines={
  1:{reference:'PLAN-H9-1',source:'Praxis am Markt',author:'P. Muster',date:'2027-01-12',mark:'Kreis'},
  2:{reference:'PLAN-H9-2',source:'Klinik am Park',author:'K. Beispiel',date:'2027-01-14',mark:'Quadrat'},
  3:{reference:'PLAN-H9-3',source:'Klinik am Park',author:'K. Beispiel',date:'2027-01-15',mark:'Dreieck'},
} as const
const order='TEST-H9-41'
export const labLines={
  1:{reference:'BEF-H9-1',date:'2027-01-18',value:'7',corrects:null},
  2:{reference:'BEF-H9-2',date:'2027-01-19',value:'9',corrects:'BEF-H9-1'},
} as const
const planRef=z.enum(['PLAN-H9-1','PLAN-H9-2','PLAN-H9-3'])
const question=z.strictObject({
  kind:z.literal('planQuestion'),version:planVersion,reference:planRef,
  source:z.enum(['Praxis am Markt','Klinik am Park']),date:z.iso.date(),author:z.enum(['P. Muster','K. Beispiel']),
  product:z.literal('Testpräparat H'),mark:z.enum(['Kreis','Quadrat','Dreieck']),
  question:z.literal('Stimmt das Zeichen mit der Vorlage überein?'),
}).refine(m=>{
  const line=planLines[m.version]
  return m.reference===line.reference&&m.source===line.source&&m.author===line.author&&m.date===line.date&&m.mark===line.mark
})
const answer=z.strictObject({
  kind:z.literal('planAnswer'),version:planVersion,reference:planRef,source:z.literal('Apotheke am Tor'),
  author:z.literal('A. Beispiel'),date:z.literal('2027-01-15'),
  reply:z.literal('Zeichen auf der genannten Vorlage wiedergefunden.'),
}).refine(m=>m.reference===planLines[m.version].reference)
const labOrder=z.strictObject({kind:z.literal('labOrder'),order:z.literal(order)})
const result=z.strictObject({
  kind:z.literal('labResult'),order:z.literal(order),version:labVersion,source:z.literal('Labor West'),
  author:z.literal('L. Muster'),date:z.iso.date(),reference:z.enum(['BEF-H9-1','BEF-H9-2']),
  field:z.literal('Testfeld H'),value:z.enum(['7','9']),unit:z.literal('Testeinheiten'),corrects:z.literal('BEF-H9-1').nullable(),
}).refine(m=>{
  const line=labLines[m.version]
  return m.reference===line.reference&&m.corrects===line.corrects&&m.date===line.date&&m.value===line.value
})

export const evidenceMessageSchema=z.discriminatedUnion('kind',[question,answer,labOrder,result])
export type EvidenceMessage=z.infer<typeof evidenceMessageSchema>
export const evidenceActionSchema=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('askPlan'),version:planVersion}),
  z.strictObject({kind:z.literal('answerPlan'),version:planVersion}),
  z.strictObject({kind:z.literal('documentPlan'),version:planVersion}),
  z.strictObject({kind:z.literal('revisePlan'),version:z.literal(3)}),
  z.strictObject({kind:z.literal('orderLab')}),
  z.strictObject({kind:z.literal('issueLab'),version:labVersion}),
  z.strictObject({kind:z.literal('assignLab'),version:labVersion,record:z.enum(['H9-41','H9-14'])}),
  z.strictObject({kind:z.literal('reviewLab'),version:labVersion}),
  z.strictObject({kind:z.literal('informLab'),version:labVersion,channel:z.enum(['phone','personal'])}),
])
export type EvidenceAction=z.infer<typeof evidenceActionSchema>
type Inquiry={question:z.infer<typeof question>,answer?:z.infer<typeof answer>}
type Signoff={reviewer:string,checked:string}
type Finding={report:z.infer<typeof result>,assigned?:string,reviewed?:string,signoff?:Signoff,
  informed?:{team:string,channel:'phone'|'personal'}}
export type EvidenceState=
  | {station:'practice',version:2|3,inquiries:Inquiry[],documents:({version:PlanVersion,team:string}&Signoff)[],
      order?:z.infer<typeof labOrder>,findings:Finding[]}
  | {station:'pharmacy',inquiries:Inquiry[]}
  | {station:'lab',order?:z.infer<typeof labOrder>,reports:z.infer<typeof result>[]}

export function newEvidence(station:Station):EvidenceState {
  if(station==='practice')return {station,version:2,inquiries:[],documents:[],findings:[]}
  if(station==='pharmacy')return {station,inquiries:[]}
  return {station,reports:[]}
}
export function actionTopic(a:EvidenceAction):'plan'|'lab' {
  return ['askPlan','answerPlan','documentPlan','revisePlan'].includes(a.kind)?'plan':'lab'
}
export function messageTopic(m:EvidenceMessage):'plan'|'lab' {
  return m.kind==='planQuestion'||m.kind==='planAnswer'?'plan':'lab'
}
export function evidenceRoute(m:EvidenceMessage):[Station,Station] {
  switch(m.kind){
    case 'planQuestion':return ['practice','pharmacy']
    case 'planAnswer':return ['pharmacy','practice']
    case 'labOrder':return ['practice','lab']
    case 'labResult':return ['lab','practice']
  }
}
export function evidenceSummary(m:EvidenceMessage):string {
  switch(m.kind){
    case 'planQuestion':return 'Rückfrage · '+m.reference
    case 'planAnswer':return 'Antwort der Apotheke · '+m.reference
    case 'labOrder':return 'Befund anfordern · '+m.order
    case 'labResult':return (m.corrects?'Berichtigung':'Befund')+' · '+m.reference
  }
}
export const evidenceSteps:{station:Station,action:EvidenceAction}[]=[
  {station:'practice',action:{kind:'askPlan',version:2}},
  {station:'pharmacy',action:{kind:'answerPlan',version:2}},
  {station:'practice',action:{kind:'documentPlan',version:2}},
  {station:'practice',action:{kind:'orderLab'}},
  {station:'lab',action:{kind:'issueLab',version:1}},
  {station:'practice',action:{kind:'assignLab',version:1,record:'H9-41'}},
  {station:'practice',action:{kind:'reviewLab',version:1}},
  {station:'practice',action:{kind:'informLab',version:1,channel:'phone'}},
  {station:'lab',action:{kind:'issueLab',version:2}},
  {station:'practice',action:{kind:'assignLab',version:2,record:'H9-41'}},
  {station:'practice',action:{kind:'reviewLab',version:2}},
  {station:'practice',action:{kind:'informLab',version:2,channel:'phone'}},
]

// Each exercise shift has a single simulated reviewer. These names are
// private to the practice and never appear in messages to the clinic.
export function reviewer(team:string){
  ensure(team==='Team Morgen'||team==='Team Abend','Zuständiges Praxisteam prüfen.')
  return team==='Team Morgen'?'M. Probe':'A. Probe'
}
function signoff(topic:'plan'|'lab',version:number,team:string):Signoff{
  return {reviewer:reviewer(team),checked:reviewedDetail(topic,version,team).checked}
}

// The patient receives only the explicitly reviewed reference. Source and
// review dates are independent, including for a late review after handover.
export function reviewedDetail(topic:'plan'|'lab',version:number,team:string):{
  value:string,source:string,checked:string,unit?:string
} {
  ensure(team==='Team Morgen'||team==='Team Abend','Zuständiges Praxisteam prüfen.')
  if(topic==='plan'){
    ensure(version===2||version===3,'Nur einen geklärten Planstand ausgeben.')
    const line=planLines[version]
    return {value:'Testpräparat H · '+line.mark,source:line.source+' · '+line.reference+' · '+line.date,
      checked:team==='Team Abend'?'2027-01-19':'2027-01-15'}
  }
  ensure(version===1||version===2,'Nur eine geprüfte Befundfassung ausgeben.')
  const line=labLines[version]
  return {value:line.value,source:'Labor West · '+line.reference+' · '+line.date,unit:'Testeinheiten',
    checked:team==='Team Abend'?'2027-01-19':line.date}
}

export function evidenceProgress(s:EvidenceState):{
  planDone:boolean,labDone:boolean,labVersion:number,planVersion:number,
  planValue?:string,planSource?:string,planDate?:string,planUnit?:string,
  labValue?:string,labSource?:string,labDate?:string,labUnit?:string
} {
  if(s.station!=='practice')return {planDone:false,labDone:false,labVersion:0,planVersion:0}
  const doc=s.documents.find(d=>d.version===s.version)
  const line=doc&&reviewedDetail('plan',doc.version,doc.team)
  const current=s.findings[0]
  const report=current?.informed&&current.reviewed&&reviewedDetail('lab',current.report.version,current.reviewed)
  return {planDone:!!doc,labDone:!!report,planVersion:s.version,labVersion:current?.report.version??0,
    ...(line&&{planValue:line.value,planSource:line.source,planDate:line.checked}),
    ...(report&&{labValue:report.value,labUnit:report.unit,labSource:report.source,labDate:report.checked})}
}

function ensure(condition:unknown,message:string):asserts condition {
  if(!condition)throw Error(message)
}
export function receiveEvidence(s:EvidenceState,input:unknown):EvidenceState {
  const valid=evidenceMessageSchema.safeParse(input)
  ensure(valid.success,'Nur den vorgesehenen Ausschnitt und die unveränderte Quellfassung übernehmen.')
  const m=valid.data
  ensure(evidenceRoute(m)[1]===s.station,'Diese Nachricht gehört zu einer anderen Stelle.')
  if(s.station==='pharmacy'&&m.kind==='planQuestion'){
    if(s.inquiries.some(q=>q.question.reference===m.reference))return s
    return {...s,inquiries:[{question:m},...s.inquiries]}
  }
  if(s.station==='practice'&&m.kind==='planAnswer'){
    const found=s.inquiries.find(q=>q.question.reference===m.reference)
    ensure(found,'Keine Rückfrage zu dieser Planfassung.')
    if(found.answer)return s
    return {...s,inquiries:s.inquiries.map(q=>q===found?{...q,answer:m}:q)}
  }
  if(s.station==='lab'&&m.kind==='labOrder')return s.order?s:{...s,order:m}
  if(s.station==='practice'&&m.kind==='labResult'){
    ensure(s.order?.order===m.order,'Ohne passenden Auftrag ist kein Befundeingang möglich.')
    if(s.findings.some(f=>f.report.reference===m.reference))return s
    // A correction may arrive first. Only the highest source version is actionable.
    return {...s,findings:[{report:m},...s.findings].sort((a,b)=>b.report.version-a.report.version)}
  }
  throw Error('Nachricht und Empfänger stimmen nicht überein.')
}

export function actEvidence(s:EvidenceState,input:EvidenceAction,team:string):{state:EvidenceState,message?:EvidenceMessage} {
  const valid=evidenceActionSchema.safeParse(input)
  ensure(valid.success,'Ungültige Eingabe für die Fachprobe.')
  const a=valid.data
  if(a.kind==='answerPlan'){
    ensure(s.station==='pharmacy','Nur die Apotheke kann eine Planfrage beantworten.')
    const entry=s.inquiries.find(q=>q.question.version===a.version)
    ensure(entry&&!entry.answer,'Nur eine offene, zugestellte Frage beantworten.')
    const message=answer.parse({kind:'planAnswer',version:a.version,reference:entry.question.reference,
      source:'Apotheke am Tor',author:'A. Beispiel',date:'2027-01-15',reply:'Zeichen auf der genannten Vorlage wiedergefunden.'})
    return {state:{...s,inquiries:s.inquiries.map(q=>q===entry?{...q,answer:message}:q)},message}
  }
  if(a.kind==='issueLab'){
    ensure(s.station==='lab'&&s.order,'Zuerst die Anforderung zum Laborauftrag prüfen.')
    ensure(a.version===s.reports.length+1,'Nur die nächste Befundfassung ausgeben.')
    const message=result.parse({kind:'labResult',order:s.order.order,source:'Labor West',author:'L. Muster',
      version:a.version,field:'Testfeld H',unit:'Testeinheiten',...labLines[a.version]})
    return {state:{...s,reports:[...s.reports,message]},message}
  }
  ensure(s.station==='practice','Nur die zuständige Praxis kann diesen Schritt vornehmen.')
  ensure(team==='Team Morgen'||team==='Team Abend','Zuständiges Praxisteam prüfen.')
  if(a.kind==='askPlan'){
    ensure(!evidenceProgress(s).planDone&&a.version<=s.version,'Nur eine vorliegende, ungeklärte Planfassung auswählen.')
    ensure(!s.inquiries.some(q=>q.question.version===a.version),'Für diese Fassung wurde bereits angefragt.')
    const message=question.parse({kind:'planQuestion',version:a.version,product:'Testpräparat H',
      ...planLines[a.version],question:'Stimmt das Zeichen mit der Vorlage überein?'})
    return {state:{...s,inquiries:[{question:message},...s.inquiries]},message}
  }
  if(a.kind==='documentPlan'){
    ensure(a.version===s.version&&!evidenceProgress(s).planDone,'Nur die aktuelle Planfassung klären.')
    ensure(s.inquiries.some(q=>q.answer?.version===a.version),'Erst die Antwort zur aktuellen Fassung prüfen.')
    return {state:{...s,documents:[...s.documents,{version:a.version,team,...signoff('plan',a.version,team)}]}}
  }
  if(a.kind==='revisePlan'){
    ensure(s.version===2&&evidenceProgress(s).planDone,'Die bisherige Fassung ist noch offen oder bereits ersetzt.')
    return {state:{...s,version:3}}
  }
  if(a.kind==='orderLab'){
    ensure(!s.order,'Der Befund wurde bereits angefordert.')
    const message=labOrder.parse({kind:'labOrder',order})
    return {state:{...s,order:message},message}
  }
  const [f,...earlier]=s.findings
  ensure(f&&f.report.version===a.version,'Zuerst die aktuelle Befundfassung öffnen.')
  let current:Finding
  if(a.kind==='assignLab'){
    ensure(!f.assigned,'Dieser Befund wurde bereits zugeordnet.')
    ensure(a.record==='H9-41','Namensgleichheit. Kennung und Geburtsdatum passen nicht zum Auftrag. Keine Zuordnung.')
    current={...f,assigned:team}
  }else if(a.kind==='reviewLab'){
    ensure(f.assigned&&!f.reviewed,'Nur einen zugeordneten, ungeprüften Befund zur Kenntnis nehmen.')
    current={...f,reviewed:team,signoff:signoff('lab',a.version,team)}
  }else{
    ensure(f.reviewed&&!f.informed,'Erst die aktuelle Fassung prüfen. Eine dokumentierte Rückmeldung bleibt erhalten.')
    current={...f,informed:{team,channel:a.channel}}
  }
  return {state:{...s,findings:[current,...earlier]}}
}

// Narrow, read-only excerpts. The tests compare these with family-care.json.
// The three practice cases are never merged into any discharge message.
export const samplePlan={
  name:'Olga Testfall Verlauf',
  entries:[
    {key:'F1-medication-2',product:'Testpräparat A',source:'03.03.2026 · Testplan A1',status:'Begonnen'},
    {key:'F1-medication-3',product:'Testpräparat A',source:'06.03.2026 · Testplan A2',status:'Pausiert'},
  ],
} as const
export const sampleLab={
  name:'Nelli Testfall Verlauf',key:'F3-lab-15',number:'TEST-L3',
  origin:'Labor Süd · Muster L3-A',date:'2026-03-03',due:'2026-03-04',
  steps:[
    {key:'F3-review-16',date:'2026-03-03',state:'Rückfrage offen'},
    {key:'F3-review-17',date:'2026-03-04',state:'Zur Kenntnis genommen'},
    {key:'F3-resolution-19',date:'2026-03-11',state:'Erledigt'},
  ],
} as const
