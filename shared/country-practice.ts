// SPDX-License-Identifier: AGPL-3.0-only
// Local journal for the two synthetic desks. Never take counts, past receipts
// or a current licence from an imported file. Rebuild them by replay.
import {z} from 'zod'
import {equalData,issueReceipt,referenceSeries,requireLab,type CountryReceipt} from './country-lab.js'
import {regionAt,ruleFor,type CountryRule} from './country-profile.js'
import type {Country,VerifiedRelease} from './country-release.js'

const step=z.enum(['plan','cancel','replace','confirm','upgrade','issue','restore'])
export type Step=z.infer<typeof step>
const archive=z.strictObject({format:z.literal('openhealth-country-journal-v1'),synthetic:z.literal(true),
  country:z.enum(['DE','XZ']),chain:z.array(z.string().regex(/^[a-f0-9]{64}$/)).length(3),steps:z.array(step).max(100)})
export type Catalogue=Record<Country,VerifiedRelease[]>
type Line={start:string,minutes:number,replaces?:string,status:'planned'|'cancelled'|'confirmed',rule?:CountryRule}
export type Book={country:Country,index:number,steps:Step[],rows:Line[],receipts:CountryReceipt[]}
export function emptyBook(country:Country):Book{return {country,index:0,steps:[],rows:[],receipts:[]}}
export const completed=(b:Book)=>b.rows.filter(r=>r.status==='confirmed').length
export function nextStep(b:Book):Step|undefined{
  if(!b.rows.length)return 'plan'
  if(!b.rows.some(r=>r.status==='cancelled'))return 'cancel'
  if(!b.rows.some(r=>r.replaces))return 'replace'
  if(completed(b)===3&&b.index===0)return 'upgrade'
  if(b.rows.some(r=>r.status==='planned'))return 'confirm'
  if(!b.receipts.length)return 'issue'
  return undefined
}

export function series(b:Book){
  return b.rows.map(r=>{
    requireLab(r.status!=='planned','Die Serie ist noch nicht abgeschlossen.')
    return {start:r.start,minutes:r.minutes,status:r.status,...(r.replaces?{replaces:r.replaces}:{})}
  })
}
export function practiceReceipt(book:Book,source:VerifiedRelease){
  requireLab(book.country===source.profile.country,'Das Profil gehört zu einer anderen Praxis.')
  const receipt=issueReceipt(source.profile,series(book))
  for(const line of receipt.sessions){
    const original=book.rows.find(row=>row.start===line.start)
    requireLab(equalData(original?.rule,line.rule),'Der neue Stand verändert einen bestätigten Eintrag.')
  }
  return receipt
}
export function advance(b:Book,action:Step,all:Catalogue):Book{
  requireLab(b.steps.length<100,'Die Übung ist auf 100 Schritte begrenzt.')
  const chain=all[b.country]
  const current=chain[b.index]
  const after:Book={...b,steps:[...b.steps,action]}
  const allowed=nextStep(b)
  if(action==='upgrade'||action==='restore'){
    const restore=action==='restore'
    requireLab(restore?b.index===2:allowed==='upgrade'||b.index===1&&b.receipts.length>0,
      'Der Wechsel ist für diesen Stand nicht möglich.')
    const index=b.index+(restore?-1:1)
    const from=restore?chain[index]:current,to=restore?current:chain[index]
    requireLab(from&&to&&to.data.previous===from.digest&&to.profile.country===b.country,'Vorgänger prüfen.')
    if(b.receipts.length)practiceReceipt(b,chain[index])
    after.index=index
    return after
  }
  requireLab(action===allowed,'Dieser Schritt passt nicht zum aktuellen Stand.')
  switch(action){
    case 'plan':
      after.rows=referenceSeries().filter(r=>!r.replaces).map(({start,minutes})=>({start,minutes,status:'planned'}))
      break
    case 'cancel':
      after.rows=b.rows.map((r,i)=>i===2?{...r,status:'cancelled'}:r)
      break
    case 'replace':{
      const replacement=referenceSeries().find(r=>r.replaces)!
      after.rows=b.rows.slice()
      after.rows.splice(3,0,{...replacement,status:'planned'})
      break
    }
    case 'confirm':{
      const first=b.rows.find(r=>r.status==='planned')!
      const rule=ruleFor(current.profile,regionAt(current.profile,first.start).day)
      after.rows=b.rows.map(r=>r===first?{...r,status:'confirmed',rule:{...rule}}:r)
      break
    }
    case 'issue':
      after.receipts=[...b.receipts,practiceReceipt(b,current)]
      break
  }
  return after
}
export function journal(b:Book,all:Catalogue){
  return archive.parse({format:'openhealth-country-journal-v1',synthetic:true,country:b.country,
    chain:all[b.country].map(r=>r.digest),steps:b.steps})
}
export function reopen(input:unknown,all:Catalogue){
  const result=archive.safeParse(input)
  requireLab(result.success,'Das ist kein Übungsstand für Landesmodule.')
  const {country,chain,steps}=result.data
  requireLab(equalData(all[country].map(r=>r.digest),chain),'Die Landesmodule stimmen nicht mit der Sicherung überein.')
  return steps.reduce((state,action)=>advance(state,action,all),emptyBook(country))
}
