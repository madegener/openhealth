// SPDX-License-Identifier: AGPL-3.0-only
import {z} from 'zod'

// Closed vocabularies throughout. Files can never supply executable expressions,
// names, free text, local record identifiers or an arbitrary destination.
export const partnerFileLimit=32*1024
function encode<T>(schema:z.ZodType<T>,value:unknown) {
  const parsed=schema.safeParse(value)
  if (!parsed.success) throw new Error('Ungültige Testdaten. Bitte die Eingaben prüfen.')
  return JSON.stringify(parsed.data,null,2)+'\n'
}

function decode<T>(schema:z.ZodType<T>,text:string) {
  if (new TextEncoder().encode(text).length>partnerFileLimit) throw new Error('Die Datei darf höchstens 32 KiB groß sein.')
  try {
    const data=schema.parse(JSON.parse(text))
    // Canonical files also make duplicate JSON keys unambiguous.
    if (JSON.stringify(data,null,2)===text.replaceAll('\r\n','\n').trim()) return data
  } catch { /* Do not echo arbitrary file content. */ }
  throw new Error('Datei abgelehnt. Bitte eine unveränderte JSON-Datei aus dem passenden Labor wählen.')
}

export const slots=['2027-01-12T10:00','2027-01-14T16:00'] as const
export type Slot=typeof slots[number]
export type Team='A'|'B'
export const partner=(team:Team)=>team==='A'?'B':'A'
export const connectLabels={
  request:'Ist ein Platz frei?',
  question:'Wird der Platz noch benötigt?',
  confirm:'Ja, der Platz wird noch benötigt.',
  available:'Ein Platz ist frei.',
  full:'Alle Plätze sind belegt.',
  withdraw:'Die Anfrage wurde zurückgenommen.',
}
export type ConnectKind=keyof typeof connectLabels
const key=z.uuidv4().regex(/^[0-9a-f-]+$/)
const packet=z.strictObject({
  format:z.literal('openhealth-connect-lab-v1'),
  synthetic:z.literal(true),
  id:key,thread:key,previous:key.nullable(),
  from:z.enum(['A','B']),slot:z.enum(slots),
  kind:z.enum(['request','question','confirm','available','full','withdraw']),
}).refine(m=>m.kind==='request'
  ? m.thread===m.id && m.previous===null
  : m.thread!==m.id && m.previous!==null && m.previous!==m.id &&
    (!['withdraw','question'].includes(m.kind) || m.previous===m.thread))
export type ConnectMessage=z.infer<typeof packet>
export const encodeConnect=(m:ConnectMessage)=>encode(packet,m)
export const decodeConnect=(text:string)=>decode(packet,text)

export interface Inbox {
  team:Team
  assignment?:string
  log:ConnectMessage[]
}
export function newInbox(team:Team):Inbox { return {team,log:[]} }
export function choices(team:Team) { return [team+'-01',team+'-02'] }

export function actionsFor(inbox:Inbox,team:Team):ConnectKind[] {
  const first=inbox.log[0],last=inbox.log.at(-1)
  if (!last) return ['request']
  if (last.kind==='withdraw') return []
  if (first.from===team) return last.kind==='question'?['confirm','withdraw']:['withdraw']
  if (last.kind==='request') return ['available','full','question']
  if (last.kind==='confirm') return ['available','full']
  return []
}

type Receipt={inbox:Inbox,status:'recorded'|'duplicate'|'late'}
function record(inbox:Inbox,message:ConnectMessage,assignment:string):Receipt {
  if (!choices(inbox.team).includes(assignment) || (inbox.assignment && inbox.assignment!==assignment))
    throw new Error('Bitte den passenden lokalen Vorgang auswählen.')
  const first=inbox.log[0],last=inbox.log.at(-1)
  const existing=inbox.log.find(item=>item.id===message.id)
  if (existing) {
    if (encodeConnect(existing)!==encodeConnect(message)) throw new Error('Diese Nachrichtenkennung ist bereits anders belegt.')
    return {inbox,status:'duplicate'}
  }
  if (first && (first.thread!==message.thread || first.slot!==message.slot))
    throw new Error('Die Datei gehört zu einer anderen Anfrage oder Gruppe.')
  if (last?.kind==='withdraw') return {inbox,status:'late'}
  // Withdrawal references the original request, even if a reply is in transit.
  // It can overtake the request. Record a terminal marker in that case as well.
  if (message.kind==='withdraw') {
    if (first && first.from!==message.from) throw new Error('Nur die anfragende Praxis kann zurückziehen.')
  } else {
    if (!actionsFor(inbox,message.from).includes(message.kind) || message.previous!==(last?.id??null))
      throw new Error('Vorgänger fehlt oder Antwort passt nicht zum aktuellen Stand.')
  }
  return {inbox:{team:inbox.team,assignment,log:[...inbox.log,message]},status:'recorded'}
}

export function receiveConnect(inbox:Inbox,message:ConnectMessage,assignment:string):Receipt {
  const parsed=packet.parse(message)
  if (parsed.from!==partner(inbox.team)) throw new Error('Die Nachricht stammt aus der eigenen Praxis.')
  return record(inbox,parsed,assignment)
}

export function composeConnect(inbox:Inbox,kind:ConnectKind,assignment:string,slot:Slot) {
  if (!actionsFor(inbox,inbox.team).includes(kind)) throw new Error('Diese Antwort ist jetzt nicht möglich.')
  const first=inbox.log[0],last=inbox.log.at(-1)
  const id=crypto.randomUUID()
  const message=packet.parse({
    format:'openhealth-connect-lab-v1',synthetic:true,id,thread:first?.id??id,
    previous:kind==='withdraw'?first.id:last?.id??null,
    from:inbox.team,slot:first?.slot??slot,kind,
  })
  return record(inbox,message,assignment).inbox
}

// Each synthetic example is one released seat. Its outcome is assessed at
// the start of the session. A missing observation never means "vacant".
const question='Wie viele kurzfristig frei gewordene Plätze wurden neu besetzt?'
const method='Jeden freigewordenen Platz mit bestätigter Neubesetzung bei Gruppenbeginn einmal zählen.'
const sample=z.strictObject({
  seat:z.int().min(1).max(100),
  minutesBefore:z.int().min(0).max(525600).nullable(),
  outcome:z.enum(['rebooked','vacant','unknown']),
})
const planSchema=z.strictObject({
  format:z.literal('openhealth-research-lab-v1'),synthetic:z.literal(true),
  question:z.literal(question),method:z.literal(method),
  inclusion:z.literal('Absage zwischen Gruppenbeginn und der angegebenen Stundengrenze, beide Grenzen eingeschlossen.'),
  hours:z.int().min(1).max(168),
  examples:z.array(sample).min(1).max(100).refine(rows=>new Set(rows.map(r=>r.seat)).size===rows.length),
})
export type ResearchPlan=z.infer<typeof planSchema>
export const encodePlan=(plan:ResearchPlan)=>encode(planSchema,plan)
export const decodePlan=(text:string)=>decode(planSchema,text)
export function examplePlan():ResearchPlan {
  return {
    format:'openhealth-research-lab-v1',synthetic:true,question,method,
    inclusion:'Absage zwischen Gruppenbeginn und der angegebenen Stundengrenze, beide Grenzen eingeschlossen.',
    hours:24,
    examples:[
      {seat:1,minutesBefore:30,outcome:'rebooked'},
      {seat:2,minutesBefore:1440,outcome:'rebooked'},
      {seat:3,minutesBefore:90,outcome:'vacant'},
      {seat:4,minutesBefore:1441,outcome:'rebooked'},
      {seat:5,minutesBefore:180,outcome:'unknown'},
      {seat:6,minutesBefore:null,outcome:'rebooked'},
    ],
  }
}

export function classify(row:ResearchPlan['examples'][number],hours:number) {
  if (row.minutesBefore===null) return 'missingTime'
  if (row.minutesBefore>hours*60) return 'outside'
  return row.outcome
}

export function runResearch(input:ResearchPlan) {
  const plan=planSchema.parse(input)
  const counts={rebooked:0,vacant:0,unknown:0,missingTime:0,outside:0}
  let maximum=0
  for (const row of plan.examples) {
    const group=classify(row,plan.hours)
    counts[group]++
    if (group!=='outside' && row.outcome!=='vacant') maximum++
  }
  const {examples,format,...rules}=plan
  const report={format:'openhealth-research-result-v1',...rules,total:examples.length,
    eligible:counts.rebooked+counts.vacant+counts.unknown,...counts,maximum}
  return {source:encodePlan(plan),report}
}
export type ResearchRun=ReturnType<typeof runResearch>

// Bind approval to the complete local input and displayed report, even
// when an edited example happens to leave the aggregate numbers unchanged.
export function reviewedResult(plan:ResearchPlan,run:ResearchRun,approved:boolean) {
  const current=runResearch(plan)
  if (!approved || current.source!==run.source || JSON.stringify(current.report)!==JSON.stringify(run.report))
    throw new Error('Bitte die aktuelle Auswertung erneut prüfen.')
  return JSON.stringify({...current.report,reviewed:true},null,2)+'\n'
}
