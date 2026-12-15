import {can} from './access.js'
import {calculateFee, type FeeInput, type FeeLine} from './fees.js'
import type {ModuleEntry} from './modules.js'
import {formPermission} from './permissions.js'
import type {PatientSummary,User} from './types.js'

export interface InvoiceInput {
  issuer:string
  issuerAddress:string
  taxId:string
  recipient:string
  recipientAddress:string
  terms:string
  note?:string
  due:string
  taxRate:0|7|19
  exemption?:string
  items:FeeInput[]
}

export interface InvoiceData extends Omit<InvoiceInput,'items'> {
  items:FeeLine[]
  net:number
  tax:number
  total:number
  patientName:string
  birthDate:string
}
export interface Draft {
  id:string
  root:string
  revision:number
  data:InvoiceData
  status:'Entwurf'|'Verworfen'
  createdAt:string
  authorName:string
}
export const methods=['Überweisung','Bar','Karte','Sonstige'] as const
export interface Payment {
  id:string
  date:string
  amount:number
  kind:'Zahlung'|'Erstattung'|'Korrektur'
  method:typeof methods[number]
  reference?:string
  reason?:string
  corrects?:string
  authorName:string
}
export interface Invoice {
  id:string
  number:string
  date:string
  data:InvoiceData
  paid:number
  balance:number
  status:'Offen'|'Teilbezahlt'|'Bezahlt'|'Storniert'|'Erstattung offen'
  overdue:boolean
  cancellation?:{id:string,number:string,date:string,reason:string}
  payments:Payment[]
  authorName:string
}
// Each booking and each cancellation appends exactly one immutable event.
export const invoiceRevision=(invoice:Invoice)=>invoice.payments.length+Number(!!invoice.cancellation)

export interface BillingState {
  services:ModuleEntry[]
  drafts:Draft[]
  invoices:Invoice[]
  reserved:Record<string,string>
}
export interface LedgerRow {
  id:string
  patient:PatientSummary
  number:string
  date:string
  due:string
  status:Invoice['status']|'Entwurf'
  overdue:boolean
  total:number
  paid:number
  balance:number
  cancellation?:string
}
export function canBill(user:User,id:string) {
  return can(user,'core.records.read') && ['service','draft','invoice','cancellation','payment']
    .every(form=>can(user,formPermission(id,form,'read')))
}

const formatter=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'})
export const euro=(cents:number)=>formatter.format(cents/100)

// Net unit amounts are rounded per service. One uniform tax treatment per
// invoice, applied once to the total of the already rounded net amounts.
export function calculateInvoice(input:InvoiceInput) {
  if (!input.items.length || input.items.length>50) throw new Error('Bitte 1 bis 50 Positionen angeben.')
  if (![0,7,19].includes(input.taxRate)) throw new Error('Bitte den Steuersatz prüfen.')
  const items=input.items.map(line=>calculateFee(line))
  const net=items.reduce((sum,line)=>sum+line.total,0)
  const tax=Math.floor((net*input.taxRate+50)/100)
  const total=net+tax
  if (!Number.isSafeInteger(total) || total<1 || total>999999999) throw new Error('Der Rechnungsbetrag muss zwischen 0,01 € und 9.999.999,99 € liegen.')
  return {items,net,tax,total}
}

export function toInput(data:InvoiceData):InvoiceInput {
  const {patientName,birthDate,net,tax,total,items,...input}=data
  return {...input,items:items.map(({amount,total,...line})=>line.scheme==='Privat'?{...line,amount}:line)}
}

// Shared plain text for the record copy, its review and the read-only module archive.
export function invoiceText(json:string) {
  const d:InvoiceData=JSON.parse(json)
  return [d.issuer,d.issuerAddress,'Steuerangabe  '+d.taxId,'An  '+d.recipient,d.recipientAddress,
    'Behandelt  '+d.patientName+' · '+d.birthDate,
    ...d.items.map((item,i)=>[
      (i+1)+'. '+item.date,item.scheme+' '+item.code,item.description,item.version,
      item.section && 'Abschnitt '+item.section,item.points && item.points+' Punkte',
      item.factor && 'Faktor '+(item.factor/100).toFixed(2).replace('.',','),
      item.minutes && item.minutes+' Min.',item.reason && 'Begründung  '+item.reason,
      item.analog && 'Analog  '+item.analog,item.requested && 'Auf Verlangen',
      item.quantity+' × '+euro(item.amount)+' = '+euro(item.total),item.serviceId && 'Leistung '+item.serviceId,
    ].filter(Boolean).join(' · ')),
    'Netto  '+euro(d.net)+' · USt. '+d.taxRate+' %  '+euro(d.tax)+' · Gesamt  '+euro(d.total),
    d.exemption,'Zahlungsziel  '+d.due,d.terms,d.note].filter(Boolean).join('\n')
}
