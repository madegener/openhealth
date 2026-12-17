// SPDX-License-Identifier: AGPL-3.0-only
// Only fixed, synthetic messages can cross a training desk boundary.
// Never forward a patient's chart, contact record, free text or another desk's journal.
import {z} from 'zod'
import {demand,parseFile} from './portfolio-copy.js'
import {evidenceMessageSchema,evidenceRoute,evidenceSummary} from './discharge-evidence.js'
import {contacts} from './discharge-personal.js'

export const stations=['hospital','practice','careA','careB','pharmacy','lab'] as const
export const names={...contacts,pharmacy:'Apotheke am Tor',lab:'Labor West'}
export const station=z.enum(stations)
export type Role=z.infer<typeof station>
export const shifts={day:'Team Morgen',late:'Team Abend'}
export const team=z.enum(['day','late'])
export type Team=z.infer<typeof team>
export const topics=['visit','plan','lab'] as const
export const topic=z.enum(topics)
export type Topic=z.infer<typeof topic>
export const labels={visit:'Erster Pflegebesuch',plan:'Planstände klären',lab:'Ausstehender Befund'}
export const references={visit:'BESUCH-H9',plan:'PLAN-H9',lab:'TEST-H9-41'}
export const identified={name:'Lea Testfall Hafen',birthDate:'1992-06-18'} as const
export const deadlines={visit:'2027-01-14T16:00:00.000Z',plan:'2027-01-15T15:00:00.000Z',lab:'2027-01-18T13:00:00.000Z'}
export const correctedDue='2027-01-19T13:00:00.000Z'
export const visitTimes=['2027-01-15T08:00:00.000Z','2027-01-15T10:00:00.000Z'] as const
export const returns=['Keine Kapazität','Außerhalb des Gebiets','Zuständigkeit fehlt'] as const
export const questions={
  visit:'Ist das Zeitfenster am Vormittag weiterhin passend?',
  plan:'Auf welche Planstände bezieht sich die Rückfrage?',
  lab:'Welche Auftragskennung gehört zur Nachverfolgung?',
}
export const answers={
  visit:'Ja, den ersten Besuch am 15. Januar vormittags vereinbaren.',
  plan:'Die beiden Vorlagen PLAN-H9-1 und PLAN-H9-2 abgleichen.',
  lab:'Bitte TEST-H9-41 nachverfolgen.',
}
export const reports={
  1:{title:'Vorläufiger Bericht',date:'14.01.2027',author:'K. Beispiel',
    release:'Rückkehr am Nachmittag vorgesehen',follow:'Rückrufzeit noch offen',missing:'Endbericht und Befund TEST-H9-41'},
  2:{title:'Endgültiger Bericht',date:'14.01.2027',author:'K. Beispiel',
    release:'Rückkehr am 14.01. um 15:00 Uhr vereinbart',follow:'Rückfragen bis 17:00 Uhr an die Klinik',missing:'Befund TEST-H9-41'},
} as const
export const reportVersion=z.literal([1,2])
export type ReportVersion=z.infer<typeof reportVersion>
export const uuid=z.uuidv4().refine(v=>v===v.toLowerCase())
const mid=z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[1-6]$/)
const order={topic,request:mid}
export const stages={waiting:'Ausstehend',received:'Eingegangen',assigned:'Zugeordnet',reviewed:'Zur Kenntnis genommen',done:'Rückmeldung dokumentiert'}
export const stage=z.enum(['waiting','received','assigned','reviewed','done'])
export type Stage=z.infer<typeof stage>
const content=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('request'),topic,ref:z.string().max(20),due:z.iso.datetime(),attempt:z.int().min(1).max(10)})
    .refine(v=>v.ref===references[v.topic]&&v.due===deadlines[v.topic]),
  z.strictObject({kind:z.literal('decision'),...order,team,accept:z.boolean(),
    reason:z.enum(returns).optional(),at:z.enum(visitTimes).optional()})
    .refine(v=>v.accept?!v.reason&&!!v.at===(v.topic==='visit'):!!v.reason&&!v.at),
  z.strictObject({kind:z.literal('question'),...order,version:reportVersion.optional()})
    .refine(v=>v.topic==='visit'?!v.version:!!v.version),
  z.strictObject({kind:z.literal('answer'),...order,question:mid}),
  z.strictObject({kind:z.literal('report'),version:reportVersion,ref:z.literal('KLINIK-H9')}),
  z.strictObject({kind:z.literal('update'),...order,team,sequence:z.int().positive(),
    version:z.int().nonnegative(),stage,reviewedBy:team.optional()})
    .refine(v=>{
      if(!!v.reviewedBy!==(v.topic!=='visit'&&v.stage==='done'))return false
      if(v.topic==='visit')return v.version===1&&v.stage==='waiting'
      if(v.topic==='plan')return [2,3].includes(v.version)&&['waiting','done'].includes(v.stage)
      return v.version===0?v.stage==='waiting':v.version<=2&&v.stage!=='waiting'
    }),
  z.strictObject({kind:z.literal('evidence'),data:evidenceMessageSchema}),
  z.strictObject({kind:z.literal('receipt'),original:mid}),
])
export type Body=z.infer<typeof content>
export function eligible(t:Topic,r:Role){
  return t==='visit'?r==='careA'||r==='careB':r==='practice'
}
export const wireSchema=z.strictObject({format:z.literal('openhealth-discharge-v1'),synthetic:z.literal(true),
  caseId:uuid,id:mid,from:station,to:station,body:content}).refine(m=>{
  if(m.from===m.to)return false
  const b=m.body
  switch(b.kind){
    case 'request':case 'answer':return m.from==='hospital'&&eligible(b.topic,m.to)
    case 'decision':case 'question':case 'update':return m.to==='hospital'&&eligible(b.topic,m.from)
    case 'report':return m.from==='hospital'&&m.to==='practice'
    case 'evidence':{
      const [from,to]=evidenceRoute(b.data)
      return m.from===from&&m.to===to
    }
    case 'receipt':return m.id===b.original
  }
})
export type Wire=z.infer<typeof wireSchema>
export function wire(input:unknown):Wire{
  const result=wireSchema.safeParse(input)
  demand(result.success,'Empfänger, Kennung, Inhalt und Fassung der Testnachricht prüfen.')
  return result.data
}
export function readMessage(raw:string){
  demand(new TextEncoder().encode(raw).length<=16384,'Testnachricht zu groß.')
  return wire(parseFile(raw))
}
export function receipt(message:Wire){
  demand(message.body.kind!=='receipt','Für einen Beleg ist keine weitere Quittung vorgesehen.')
  return wire({...message,to:message.from,from:message.to,body:{kind:'receipt',original:message.id}})
}
export function describe(b:Body){
  switch(b.kind){
    case 'request':return labels[b.topic]+' · Anfrage '+b.attempt
    case 'decision':return labels[b.topic]+' · '+(b.accept?'Angenommen':'Zurückgegeben · '+b.reason)
    case 'question':return questions[b.topic]+(b.version?' · KLINIK-H9 / '+b.version:'')
    case 'answer':return answers[b.topic]
    case 'report':return reports[b.version].title+' · KLINIK-H9 / '+b.version
    case 'evidence':return evidenceSummary(b.data)
    case 'receipt':return 'Technischer Empfangsbeleg'
    case 'update':return labels[b.topic]+' · '+shifts[b.team]+' · '+(b.topic==='visit'?'Übergabe':
      b.topic==='plan'?b.stage==='done'?'Geprüft':'Klärung offen':stages[b.stage])+' · Fassung '+b.version
  }
}
