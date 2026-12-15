import {plusDays,plusMonths} from './dates.js'
import type {ModuleManifest} from './modules.js'

// The trusted adapter also checks the entire installed manifest on the server.
export function isRemedies(m:ModuleManifest) {
  return m.id==='remedies' && m.version==='1.3.0' && m.explicitAccess && m.forms[0]?.id==='review' &&
    m.dependencies.some(d=>d.id==='physiotherapy' && d.version==='1.1.0')
}

// Price and co-pay columns, in cents. These are separate published amounts.
// See docs/heilmittel.md for the source and deliberately limited laboratory period.
export const schedule={
  id:'Physiotherapie § 125 · Anlage 2 · 2026-01-01',from:'2026-01-01',through:'2026-12-31',
  rules:'HeilM-RL 2025-08-05 · §§ 15, 16 · Physio § 7 · Labor 1',
  items:[
    {code:'X0501',treatment:'Krankengymnastik',label:'KG einzeln',price:2963,part:296},
    {code:'X1201',treatment:'Manuelle Therapie',label:'Manuelle Therapie',price:3559,part:356},
    {code:'X0106',treatment:'Klassische Massagetherapie',label:'Klassische Massage',price:2163,part:216},
    {code:'X0205',treatment:'Manuelle Lymphdrainage',label:'MLD 30 Minuten',price:3597,part:360},
    {code:'X0201',treatment:'Manuelle Lymphdrainage',label:'MLD 45 Minuten',price:5394,part:539},
    {code:'X0202',treatment:'Manuelle Lymphdrainage',label:'MLD 60 Minuten',price:7194,part:719},
  ],
  visits:[
    {code:'X9950',label:'Hausbesuch im häuslichen Umfeld',price:2278,part:228},
    {code:'X9951',label:'Besuch in sozialer Einrichtung',price:1309,part:131},
  ],
}
export const coverageOptions=['Pflichtig','Befreit','Unter 18'] as const
export const prescriptionOptions=['Regulär','Dringlich'] as const
export interface ReviewInput {
  type:typeof prescriptionOptions[number]
  code:string
  copay:typeof coverageOptions[number]
  visit:string
  visitDays:string[]
  interruption?:string
  evidence?:string
  correction?:string
}
export interface SourceSeries {
  id:string
  title:string
  prescribed:string
  treatment:string
  dates:string[]
  units:number
  complete:boolean
  amendments:number
  revision:string
}
export interface PriceLine {
  day:string
  code:string
  amount:number
  share:number
}
export interface Calculation {
  lines:PriceLine[]
  fixed:number
  subtotal:number
  copay:number
  payer:number
}
export type Stage='Freigegeben'|'Ausgegeben'|'Abgewiesen'|'Angenommen'|'Zurückgezogen'
export interface Review {
  id:string
  stage:Stage
  version:number
  ticket:string
  reason?:string
  details:string
  createdAt:string
  authorName:string
  input:ReviewInput
  calculation:Calculation
  checksum:string
}
export interface RemedyCase extends SourceSeries {history:Review[]}
export type SamplePacket={
  format:'openhealth-heilmittel-test/1'
  synthetic:true
  version:number
  ticket:string
  schedule:string
  rules:string
  type:string
  prescribed:string
  coverage:string
  calculation:Calculation
}

// Same checks in the interactive preview and again inside the release transaction.
export function priceSeries(s:SourceSeries,birthDate:string,input:ReviewInput) {
  const issues:string[]=[]
  const item=schedule.items.find(p=>p.code===input.code && p.treatment===s.treatment)
  const visit=schedule.visits.find(p=>p.code===input.visit)
  if(!s.complete || s.units!==s.dates.length || !s.dates.length) issues.push('Zuerst die Serie mit vollständigen Nachweisen und Bericht abschließen.')
  if(!item) issues.push('Keine passende Einzelposition ausgewählt oder im Katalog verfügbar.')
  if(s.dates.length>30 || new Set(s.dates).size!==s.dates.length) issues.push('Nur bis zu 30 Einheiten an verschiedenen Tagen sind im Prüflauf möglich.')
  const deadline=plusDays(s.prescribed,input.type==='Dringlich'?14:28)
  if(s.dates[0]>deadline || s.dates[0]<s.prescribed) issues.push('Beginn außerhalb der geprüften Frist. Verordnung klären.')
  if(s.dates.length && s.dates[s.dates.length-1]>plusMonths(s.dates[0],s.units<=6?3:6)) {
    issues.push('Behandlungsdauer außerhalb des geprüften Zeitraums. Gültigkeit ab dem ersten Behandlungstag klären.')
  }
  if(s.dates.some(d=>d<schedule.from || d>schedule.through)) issues.push('Für mindestens einen Behandlungstag fehlt der geprüfte Preisstand.')
  const breaks=s.dates.filter((d,i)=>i>0 && d>plusDays(s.dates[i-1],15))
  if(breaks.length && !input.interruption?.trim()) issues.push('Unterbrechung auf der Verordnung prüfen und begründen.')
  if((input.visit && !visit) || (!!visit!==!!input.visitDays.length) ||
    new Set(input.visitDays).size!==input.visitDays.length || input.visitDays.some(d=>!s.dates.includes(d))) {
    issues.push('Für Hausbesuche die Position und die tatsächlich bestätigten Tage auswählen.')
  }
  const adult=String(Number(birthDate.slice(0,4))+18).padStart(4,'0')+birthDate.slice(4)
  if(s.dates.some(d=>d<birthDate)) issues.push('Behandlung vor dem Geburtsdatum.')
  if(s.dates.some(d=>d<adult) && s.dates.some(d=>d>=adult)) issues.push('Alterswechsel in der Serie separat prüfen.')
  else if(s.dates.length && (input.copay==='Unter 18')!==(s.dates[0]<adult)) issues.push('Zuzahlungsstatus und Alter am Behandlungstag abgleichen.')
  if(input.copay==='Befreit' && !input.evidence?.trim()) issues.push('Gültigkeit der Befreiung für alle Tage dokumentieren.')
  const charged=input.copay==='Pflichtig'
  const fixed=charged?1000:0
  const lines:PriceLine[]=[]
  if(item) for(const day of s.dates) {
    lines.push({day,code:item.code,amount:item.price,share:charged?item.part:0})
    if(visit && input.visitDays.includes(day)) lines.push({day,code:visit.code,amount:visit.price,share:charged?visit.part:0})
  }
  const subtotal=lines.reduce((n,r)=>n+r.amount,0)
  const copay=lines.reduce((n,r)=>n+r.share,fixed)
  const payer=subtotal-copay
  if(payer<0) issues.push('Gesamtbetrag und Zuzahlung prüfen.')
  return {issues,breaks,deadline,calculation:{lines,fixed,subtotal,copay,payer}}
}
