// SPDX-License-Identifier: AGPL-3.0-only
// One fixed synthetic series. No chart identifiers or clinician names enter the comparison.
import {z} from 'zod'
import {formatAddress,formatNumber,parseProfile,regionalId,regionAt,ruleFor,type CountryProfile} from './country-profile.js'

export function requireLab(condition:unknown,message:string):asserts condition{
  if(!condition)throw Error(message)
}
export function canonical(value:unknown,level=0):string{
  requireLab(level<20,'Die Datei ist zu tief verschachtelt.')
  if(Array.isArray(value))return '['+value.map(v=>canonical(v,level+1)).join(',')+']'
  if(value!==null&&typeof value==='object'){
    const obj=value as Record<string,unknown>
    return '{'+Object.keys(obj).sort().map(key=>JSON.stringify(key)+':'+canonical(obj[key],level+1)).join(',')+'}'
  }
  requireLab(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value),
    'Die Datei enthält nicht unterstützte Angaben.')
  return JSON.stringify(value)
}
export const equalData=(a:unknown,b:unknown)=>canonical(a)===canonical(b)
export const labPerson={name:'Nora Testfall Ufer',number:'0042',
  address:{street:'Probeweg',house:'7',postalCode:'00042',city:'Testort'}}
export const appointmentDays=[11,12,13,14,15,18,19] as const
const instant=(d:number)=>'2027-01-'+d+'T09:00:00.000Z'
const sessionSchema=z.strictObject({start:z.iso.datetime(),minutes:z.int().positive(),
  status:z.enum(['confirmed','cancelled']),replaces:z.iso.datetime().optional()})
export type CountrySession=z.infer<typeof sessionSchema>
export function referenceSeries():CountrySession[]{
  return appointmentDays.map(day=>({start:instant(day),minutes:30,status:day===13?'cancelled':'confirmed',
    ...(day===14?{replaces:instant(13)}:{})}))
}

// Calendar invariants are independent of any regional installation.
export function confirmedSeries(input:unknown){
  const result=z.array(sessionSchema).length(7).safeParse(input)
  requireLab(result.success,'Sieben Kalendereinträge einschließlich der Absage sind erforderlich.')
  const rows=result.data.sort((a,b)=>a.start.localeCompare(b.start))
  const confirmed=rows.filter(s=>s.status==='confirmed')
  requireLab(new Set(rows.map(s=>s.start)).size===7&&confirmed.length===6,'Sechs verschiedene bestätigte Termine erforderlich.')
  const cancelled=rows.find(s=>s.status==='cancelled')!
  const replacements=confirmed.filter(s=>s.replaces)
  requireLab(replacements.length===1&&replacements[0].replaces===cancelled.start&&replacements[0].start>cancelled.start,
    'Der Ersatztermin muss genau die ausgefallene Sitzung ersetzen.')
  requireLab(equalData(rows,referenceSeries()),'Zeitpunkt, Dauer oder Ersatz weichen vom veröffentlichten Testfall ab.')
  return confirmed
}

export function issueReceipt(profile:CountryProfile,input:CountrySession[]){
  const p=parseProfile(profile)
  const rows=confirmedSeries(input)
  const sessions=rows.map(({start,minutes,replaces})=>{
    const {day,date,time}=regionAt(p,start)
    return {start,minutes,replaces:replaces??null,date,time,rule:{...ruleFor(p,day)}}
  })
  const totalMinutes=sessions.reduce((sum,row)=>sum+row.minutes,0)
  return {format:'openhealth-country-receipt-v1' as const,synthetic:true as const,
    service:'physiotherapy' as const,series:'SERIE-10' as const,
    module:{country:p.country,id:p.id,version:p.version},title:p.labels.de.receipt,
    regionalId:regionalId(p,labPerson.number),address:formatAddress(p,labPerson.address),
    timeZone:p.timeZone,sessions,totalMinutes,hours:formatNumber(p,totalMinutes/60)}
}
export type CountryReceipt=ReturnType<typeof issueReceipt>

// Every leaf outside this list must agree, including rule versions, validity dates,
// the cancelled date referenced by the replacement and all canonical instants.
export const receiptDifferences=['module','title','regionalId','address','timeZone','hours','sessions.date',
  'sessions.time','sessions.rule.id','sessions.rule.source','sessions.rule.code'] as const
function comparable(r:CountryReceipt){
  const {module,title,regionalId,address,timeZone,hours,sessions,...same}=r
  const lines=sessions.map(({date,time,rule,...fixed})=>{
    const {id,code,source,...window}=rule
    return {fixed:{...fixed,...window},date,time,id,code,source}
  })
  return {fixed:{...same,lines:lines.map(row=>row.fixed)},distinct:{module,title,regionalId,address,timeZone,hours,
    'sessions.date':lines.map(row=>row.date),'sessions.time':lines.map(row=>row.time),
    'sessions.rule.id':lines.map(row=>row.id),'sessions.rule.source':lines.map(row=>row.source),
    'sessions.rule.code':lines.map(row=>row.code)}}
}
export function compareReceipts(de:CountryReceipt,xz:CountryReceipt){
  requireLab(de.module.country==='DE'&&xz.module.country==='XZ','Ein Beleg je Landesprofil ist erforderlich.')
  const a=comparable(de),b=comparable(xz)
  requireLab(equalData(a.fixed,b.fixed),'Die gemeinsamen Belegdaten stimmen nicht überein.')
  const fields=receiptDifferences.filter(key=>!equalData(a.distinct[key],b.distinct[key]))
  requireLab(fields.length===receiptDifferences.length,'Eine angekündigte regionale Abweichung fehlt.')
  return fields
}

// The portable result deliberately omits address, local patient number and the receipt itself.
// The receiving side rebuilds the reference using its own verified copy of the peer profile.
export function resultFor(p:CountryProfile,input:CountrySession[]){
  const receipt=issueReceipt(p,input)
  return {format:'openhealth-country-comparison-v1' as const,synthetic:true as const,module:receipt.module,
    series:receipt.series,totalMinutes:receipt.totalMinutes,
    sessions:receipt.sessions.map(({start,minutes,replaces,rule})=>({start,minutes,replaces,code:rule.code,version:rule.version}))}
}
export type CountryResult=ReturnType<typeof resultFor>
export function validateResult(input:unknown,p:CountryProfile):CountryReceipt{
  const rows=referenceSeries()
  requireLab(equalData(resultFor(p,rows),input),'Profil, Einheiten oder Regeln stimmen nicht mit der Gegenprobe überein.')
  return issueReceipt(p,rows)
}
