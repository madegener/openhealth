import type {Carriers} from './coverage.js'
import {z} from 'zod'

export const areas=['Physiotherapie','Podologische Therapie','Stimm-, Sprech-, Sprach- und Schlucktherapie','Ergotherapie','Ernährungstherapie']
export const units={einheiten_pro_woche:'pro Woche',einheiten_pro_tag:'pro Tag',wochen_zwischen_einheiten:'Wochen Abstand'}
const text=z.string().max(500).regex(/^[^\0]*$/)
const code=text.max(12)
const day=z.union([z.iso.date(),z.literal('')])
const rate=z.number().positive().max(999).multipleOf(0.1)
const frequency=z.strictObject({unit:z.enum(['einheiten_pro_woche','einheiten_pro_tag','wochen_zwischen_einheiten']),
  low:rate,high:rate.nullable(),default:z.boolean().optional()})
const line=z.strictObject({name:text.min(1),qty:z.int().min(0).max(999),note:text.max(120)})
export const approvalSchema=z.strictObject({carrier:text.min(1),codes:z.array(code.min(1)).min(1).max(2),
  group:text.min(1),until:day,remedies:z.array(text).max(30),note:text})
const qualifier=z.strictObject({certainty:z.enum(['','G','V','A','Z']),side:z.enum(['','L','R','B'])})
export const basisNames={'00':'Regelfall','01':'ASV','04':'Entlassmanagement','06':'Tagesstationär','07':'TSS',
  '10':'Ersatzverordnung','11':'ASV · Ersatz','14':'Entlassmanagement · Ersatz','17':'TSS · Ersatz'}
export const orderSchema=z.strictObject({
  memo:text.optional(),qualifiers:z.tuple([qualifier,qualifier]).optional(),
  context:z.strictObject({basis:z.enum(['00','01','04','06','07','10','11','14','17']),
    team:z.string().regex(/^(?:\d{9})?$/),specialty:z.string().regex(/^(?:\d{9})?$/)}).optional(),
  date:z.iso.date(),area:z.int().min(-1).max(4),codes:z.tuple([code,code]),diagnosis:z.string().max(800).regex(/^[^\0]*$/),group:code,
  symptoms:z.array(z.enum(['a','b','c','i'])).max(4),description:text,blank:z.boolean().nullable(),
  primary:z.array(line).max(3),extra:line.nullable(),combo:line.nullable(),parts:z.array(text),
  frequency:frequency.nullable(),acute:z.tuple([day,day]),visit:z.boolean().nullable(),report:z.boolean(),
  urgent:z.boolean(),goal:text,prices:z.record(z.string().regex(/^[A-Z0-9]\d{4}$/),z.int().min(0).max(999999))})
export type Order=z.infer<typeof orderSchema>
export type Line=z.infer<typeof line>
export type Frequency=z.infer<typeof frequency>
export type Approval=z.infer<typeof approvalSchema>
export type Age={min:number|null,max:number|null}
export type Remedy=Age & {name:string,order:number,massage:boolean,symptom:string,codes:string[],positions:string[]}
export type Group={id:string,name:string,area:number,symptoms:Record<string,string>,individual:boolean,codes:string[],
  notes:string[],primary:Remedy[],extra:Remedy[],combo:Remedy[],frequencies:Frequency[],limit:number|null,
  orient:number|null,age:number|null,young:number|null,exceptions:string[],special:number|null,massage:number|null,standard:number|null}
type Pair=Age & {first:string,second:string}
export type Need=Pair & {groups:string[],kind:'BVB'|'LHM',note:string,region:string,months:number|null}
export type UpdateStatus={automatic:boolean,releases:{from:string,until:string,hash:string}[],checkedAt?:string,ok?:boolean,lastAttempt?:string}
export type Catalog={profile:string,version?:string,tariff?:string,priceSource?:string,validFrom?:string,validUntil?:string,carriers?:Carriers,versions:Record<string,string>,groups:Group[],icd:Record<string,string>,
  blank:(Pair & {group:string})[],needs:Need[],prices:Record<string,number>}
const field=z.string().trim().max(80).regex(/^[^\u0000-\u001f]*$/)
export const manualSchema=z.strictObject({
  type:z.enum(['KVK','SKT']),Kostentraegerkennung:z.string().regex(/^\d{9}$/),
  Versicherten_ID:z.string().regex(/^[0-9A-Za-z]{0,12}$/),SKT4124:field,WOP:z.string().regex(/^\d{2}$/),
  Versichertenart:z.enum(['1','3','5']),Strasse:field,Hausnummer:field,Postleitzahl:field,Ort:field,
  Vorname:field,Nachname:field
}).refine(v=>v.type==='KVK'?v.Versicherten_ID!==''&&!v.SKT4124:!!v.SKT4124&&!v.Versicherten_ID)
export type ManualCard=z.infer<typeof manualSchema>
export type Person={id:string,proof?:string,birth:string,first:string,last:string,card:Record<string,string>,region:string,lanr:string,bsnr:string}
export type Receipt={order:Order,person:Person,version:string,profile:string,versions:Catalog['versions'],
  approval?:Approval,bvb:boolean,lhm:boolean,cases:string[],qty:number,massage:number,cents:number|null,
  lines:{title:string,qty:number,positions:string[],cents:number|null,extra:boolean}[],warnings:string[]}
export type Issue=Receipt & {id:string,author:string,authorId:string,canceled?:string}
export type Legacy={date:string,content:string,source:string}
export type RecordState={automatic?:boolean,manual?:ManualCard,proofs?:string[],legacy?:Legacy[],person:Person,revision:string,history:Issue[],draft?:Order,approvals:(Approval & {id:string})[],version:string}
export function fresh(date:string):Order {
  return {date,area:-1,codes:['',''],diagnosis:'',group:'',symptoms:[],description:'',blank:null,
    primary:[],extra:null,combo:null,parts:[],frequency:null,acute:['',''],visit:null,report:false,urgent:false,goal:'',prices:{}}
}
export const emptyLine=(name:string,qty=0):Line=>({name,qty,note:''})
export function frequencyText(f:Frequency|null) {
  if(!f) return ''
  const range=(f.low+(f.high?'-'+f.high:'')).replaceAll('.',',')
  return f.unit==='wochen_zwischen_einheiten'?'alle '+range+' Wochen':range+'x '+(f.unit==='einheiten_pro_woche'?'wöch.':'tägl.')
}
export const money=(cents:number|null)=>cents===null?'–':(cents/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
export const costNote='Die möglichen Kosten für Hausbesuche oder Therapieberichte oder die Erstbefundung durch den Heilmitteltherapeuten werden nicht berücksichtigt.'
export const physician='Dr. med. Hans Topp-Glücklich'
export function repeat(previous:Order,date:string,prices:Order['prices']):Order {
  return {...previous,date,prices,blank:previous.blank?true:null}
}
export function diagnosisText(codes:string[],data:Catalog) {
  return codes.map(c=>Object.hasOwn(data.icd,c)?data.icd[c].trim():'').filter(Boolean).join('; ')
}
export function symptomText(o:Order,group:Group,symptoms:Order['symptoms']) {
  const previous=o.symptoms.map(s=>group.symptoms[s]).filter(Boolean)
  const catalog=previous.join('; ')
  const selected=symptoms.map(s=>group.symptoms[s]).filter(Boolean)
  if(o.description===catalog) return selected.join('; ')
  // Keep free text when the physician changes an additional checkbox.
  const retained=o.description.split('; ').filter(s=>!previous.includes(s)||selected.includes(s))
  return [...retained,...selected.filter(s=>!previous.includes(s)&&!retained.includes(s))].filter(Boolean).join('; ')
}
export function changeGroup(order:Order,group?:Group):Order {
  const clean=fresh(order.date)
  return {...clean,...(order.context&&{context:order.context}),...(order.qualifiers&&{qualifiers:order.qualifiers}),...(order.memo&&{memo:order.memo}),codes:order.codes,area:group?.area??order.area,diagnosis:order.diagnosis,group:group?.id??'',
    visit:order.visit,report:order.report,urgent:order.urgent,goal:order.goal,prices:order.prices,
    frequency:group?.frequencies.find(f=>f.default)??null}
}
