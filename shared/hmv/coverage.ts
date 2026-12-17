import type {Approval,Catalog,Order,Person} from './model.js'

export type Carriers={
  iks:Record<string,{key:string,valid:string}>
  plans:Record<string,{valid:string,end:string,successor:string,last:string,exclusions:string[],
    areas:Record<string,{name:string,valid:string}>}>
}
export const quarter=(day:string)=>day.slice(0,4)+Math.ceil(+day.slice(5,7)/3)
const inside=(range:string,date:string)=>{
  const [start,end]=range.split('..')
  return (!start||start<=date)&&(!end||date<=end)
}
type CarrierStatus={key?:string,name?:string,reason?:string,fatal?:boolean}
export function carrierStatus(index:Carriers|undefined,ik:string,date:string,region:string,area='00'):CarrierStatus {
  if(!ik) return {reason:'Kostenträger fehlt.'}
  if(!index) return {key:ik} // Historical receipts are readable without a current directory.
  const link=Object.hasOwn(index.iks,ik)?index.iks[ik]:undefined
  if(!link) return {reason:'Kostenträgerkennung im gewählten Stand unbekannt.'}
  let key=link.key
  const seen=new Set<string>()
  while(key&&!seen.has(key)) {
    seen.add(key)
    const plan=index.plans[key]
    if(!plan) break
    const end=plan.valid.split('..')[1]
    if(plan.end==='F'&&end&&date>end) {key=plan.successor;continue}
    if(plan.end==='A'&&(!inside(plan.valid,date)||plan.last&&quarter(date)>plan.last))
      return {reason:'Kostenträger aufgelöst. Versicherungsnachweis prüfen.',fatal:true}
    const billing=plan.areas[area]
    if(!inside(plan.valid,date)||plan.exclusions.includes(region)||!billing?.name||!inside(billing.valid,date))
      return {reason:'Kostenträger für Datum, KV oder Abrechnungsbereich nicht zulässig.',fatal:true}
    if(!inside(link.valid,date)) return {name:billing.name,reason:'Kostenträgerkennung ungültig oder abgelaufen.'}
    return {key,name:billing.name}
  }
  return {reason:'Fusionsbeziehung ist unvollständig oder zyklisch.',fatal:true}
}
export function approvalStatus(a:Approval,p:Person,date:string,data:Catalog) {
  if(a.until&&a.until<=date) return 'abgelaufen'
  const original=carrierStatus(data.carriers,a.carrier,date,p.region,p.card.KTAB)
  const current=carrierStatus(data.carriers,p.card.Kostentraegerkennung,date,p.region,p.card.KTAB)
  return original.reason||current.reason||(original.key!==current.key?'Kasse gewechselt':'')
}
export function validOn(data:Catalog,date:string) {
  return (!data.validFrom||data.validFrom<=date)&&(!data.validUntil||date<=data.validUntil)
}
export function proofValid(p:Person,date:string) {
  const c=p.card
  const day=date.replaceAll('-','')
  return !!(c.Versicherten_ID||c.SKT4124)&&!!p.proof&&quarter(p.proof)===quarter(date)&&
    (!c.Beginn||day>=c.Beginn)&&(!c.Ende||day<=c.Ende)
}
export function proofFor(p:Person,proofs:string[]|undefined,date:string) {
  const proof=proofs?.find(day=>quarter(day)===quarter(date))??p.proof
  return {...p,proof}
}
const pad=(s:string|undefined,n:number)=>String(s||'').slice(0,n).padEnd(n)
const two=(s:string|undefined)=>String(s||'').padStart(2,'0').slice(-2)
const join=(...items:string[])=>items.filter(Boolean).join(' ')
const shortDate=(s:string)=>s?s.slice(8,10)+'.'+s.slice(5,7)+'.'+s.slice(2,4):''
// Anlage 4a, Tabelle 13. Each space occupies one of 30 fixed columns.
export function personalRows(p:Person,o:Order) {
  const c=p.card
  const ik=c.Kostentraegerkennung||''
  const street=c.Strasse?join(c.Strasse.slice(0,30-(c.Hausnummer?c.Hausnummer.length+1:0)),c.Hausnummer):
    c.Postfach?'Postfach '+c.Postfach:''
  const town=!c.Strasse&&c.Postfach?join(c.PostfachWohnsitzlaendercode,c.PostfachPostleitzahl,c.PostfachOrt):
    join(c.Wohnsitzlaendercode,c.Postleitzahl,c.Ort)
  const basis=o.context?.basis||'00'
  const asv=['01','11'].includes(basis)
  const id=asv?o.context?.team:p.bsnr
  const lanr=asv&&o.context?.specialty||p.lanr
  return [
    pad(c.Bedruckungsname,24)+'    '+pad(c.WOP,2).trim().padStart(2),
    pad(c.Nachname||p.last,30),
    pad(join(c.Titel,c.Vorname||p.first,c.Namenszusatz,c.Vorsatzwort),21)+' '+pad(shortDate(c.birth||p.birth),8),
    pad(street,30),
    pad(town,24)+' '+(c.Ende?c.Ende.slice(4,6)+'/'+c.Ende.slice(2,4):'     '),
    pad(ik&&ik.length<9?'10'+ik:ik,9)+' '+pad(c.SKT4124||c.Versicherten_ID,12)+' '+pad(c.Versichertenart,1)+
      two(c.BesonderePersonengruppe)+two(c.DMP_Kennzeichnung)+basis,
    pad(id,9)+' '+pad(lanr,9)+'  '+shortDate(o.date)+' '
  ]
}
export function diagnosisLine(order:Order,n:number) {
  return [order.codes[n],order.qualifiers?.[n]?.certainty,order.qualifiers?.[n]?.side].filter(Boolean).join(' ')
}
