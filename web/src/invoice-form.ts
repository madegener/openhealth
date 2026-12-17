import { z } from 'zod'
import { calculateInvoice, type InvoiceInput } from '../../shared/billing'
import { billingDay, invoiceHeader } from '../../shared/billing-schema'
import { calendarDate } from '../../shared/dates'
import { calculateFee, feeCatalog, privateVersion, type FeeInput } from '../../shared/fees'
import type { ModuleEntry } from '../../shared/modules'

export const decimal = (n:number)=>(n/100).toFixed(2).replace('.',',')

// German input, no float rounding, exponent or ambiguous thousands separator.
export function hundredths(value:string) {
  const match=/^(\d{1,10})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  if (!match) throw new Error('Zahlen mit höchstens zwei Nachkommastellen ohne Tausendertrennzeichen eingeben.')
  return Number(match[1])*100+Number((match[2] ?? '').padEnd(2,'0'))
}

export const recordingOnly = (scheme:string)=>scheme==='EBM' || scheme==='§ 302 SGB V'
export const serviceForm = z.object({
  date:billingDay.refine(day=>day<=calendarDate(),'Das Leistungsdatum muss spätestens heute sein.'),
  scheme:z.enum(['Sonstige','GOÄ','GOP','EBM','§ 302 SGB V']),
  code:z.string().trim().min(1,'Bitte die Leistungsziffer eingeben.').max(500),
  quantity:z.int().min(1).max(999),
  amount:z.string().transform((text,ctx)=>{
    try { return hundredths(text) }
    catch {
      ctx.addIssue({code:'custom',message:'Bitte einen Betrag mit höchstens zwei Nachkommastellen eingeben.'})
      return z.NEVER
    }
  }).pipe(z.int().max(10000000,'Der Einzelpreis darf höchstens 100.000 € betragen.')),
  notes:z.string().trim().max(10000),
}).transform(({notes,...service},ctx)=>{
  const {code,scheme,amount}=service
  if (!recordingOnly(scheme)) {
    if (!amount) ctx.addIssue({code:'custom',path:['amount'],message:'Der Einzelpreis für die Privatabrechnung muss mindestens 0,01 € betragen.'})
    if (code.length>32) ctx.addIssue({code:'custom',path:['code'],message:'Die Leistungsziffer darf höchstens 32 Zeichen haben.'})
    else if (scheme!=='Sonstige' && !/^[1-9]\d{0,3}[a-z]?$/.test(code)) {
      ctx.addIssue({code:'custom',path:['code'],message:'Bitte die Leistungsziffer prüfen.'})
    }
  }
  return notes ? {...service,notes} : service
})

// Drafts keep partial decimal input as text. Never put a full record into form state.
const draftLine = z.object({
  serviceId:z.string().optional(), originAmount:z.number().optional(),
  scheme:z.enum(['GOÄ','GOP','Privat']), catalog:z.boolean(), date:billingDay,
  quantity:z.string(), code:z.string(), description:z.string(), amount:z.string(),
  version:z.string(), section:z.string(), points:z.string(), factor:z.string(),
  minutes:z.string(), reason:z.string(), requested:z.boolean(), analog:z.string(),
})
export type Line = z.infer<typeof draftLine>
export type Scheme = FeeInput['scheme']
export const preset = (scheme:Scheme,code:string)=>feeCatalog.find(f=>f.scheme===scheme && f.code===code)
export const base = (scheme:Scheme):FeeInput=>({
  scheme, code:'', description:'', quantity:1, date:calendarDate(),
  version:scheme==='Privat' ? privateVersion : '',
})

export function editLine(input:FeeInput=base('Privat'),origin?:ModuleEntry):Line {
  const match=preset(input.scheme,input.code)
  return {
    originAmount:origin ? Number(origin.values.amount) : undefined,serviceId:input.serviceId ?? origin?.id,scheme:input.scheme,catalog:!!match && match.version===input.version,
    date:input.date,quantity:String(input.quantity),code:input.code,description:input.description,
    amount:input.amount===undefined?'':decimal(input.amount),version:input.version,
    section:input.section ?? 'B',points:input.points===undefined?'':String(input.points),
    factor:decimal(input.factor ?? 230),minutes:input.minutes===undefined?'':String(input.minutes),
    reason:input.reason ?? '',requested:input.requested ?? false,analog:input.analog ?? '',
  }
}

export function canBill(entry:ModuleEntry) {
  const {scheme,code,amount,date}=entry.values
  const validCode=scheme==='Sonstige' ? String(code).length<=32 :
    (scheme==='GOÄ'||scheme==='GOP') && /^[1-9]\d{0,3}[a-z]?$/.test(String(code))
  return validCode && Number(amount)>0 && String(date)<=calendarDate()
}

export function fromService(entry:ModuleEntry) {
  const {code,quantity,date,scheme,amount}=entry.values
  const type=scheme==='GOP' || scheme==='GOÄ'?scheme:'Privat'
  // Legacy notes are internal, never use them to populate the description.
  return editLine({
    ...(preset(type,String(code)) ?? base(type)),
    code:String(code),date:String(date),quantity:Number(quantity),
    ...(type==='Privat' && {amount:Number(amount)}),
  },entry)
}

export function feeInput(item:Line):FeeInput {
  const input:FeeInput={
    scheme:item.scheme,code:item.code.trim(),description:item.description.trim(),
    date:item.date,quantity:Number(item.quantity),version:item.version.trim(),
    ...(item.serviceId && {serviceId:item.serviceId}),
  }
  if (item.scheme==='Privat') return {...input,amount:hundredths(item.amount)}
  return {...input,section:item.section,points:Number(item.points),factor:hundredths(item.factor),
    ...(item.minutes && {minutes:Number(item.minutes)}),
    ...(item.requested && {requested:true}),
    ...(item.analog.trim() && {analog:item.analog.trim()}),
    ...(item.reason.trim() && {reason:item.reason.trim()}),
  }
}

export function checkedLine(item:Line):FeeInput {
  const input=feeInput(item)
  const fee=calculateFee(input)
  if (item.serviceId && item.originAmount!==fee.amount) {
    throw new Error('Der Preis pro Einheit weicht von der erfassten Leistung ab.')
  }
  return input
}

export function invoiceForm(today:string, available:ModuleEntry[]) {
  const line=draftLine.transform((item,ctx)=>{
    try {
      if (item.date>today) throw new Error('Das Leistungsdatum muss spätestens heute sein.')
      if (item.serviceId && !available.some(service=>service.id===item.serviceId)) {
        throw new Error('Diese Leistung ist nicht mehr verfügbar. Bitte entfernen.')
      }
      return checkedLine(item)
    } catch (error) {
      ctx.addIssue({code:'custom',message:error instanceof Error ? error.message : 'Bitte die Position prüfen.'})
      return z.NEVER
    }
  })
  return invoiceHeader.extend({
    items:z.array(line).min(1,'Bitte mindestens eine Position erfassen.').max(50,'Höchstens 50 Positionen möglich.'),
    due:billingDay.refine(day=>day>=today,'Das Zahlungsziel liegt in der Vergangenheit.'),
    note:z.string().trim().pipe(invoiceHeader.shape.note.unwrap()),
    exemption:z.string(),
  }).transform(({exemption,note,...rest},ctx):InvoiceInput=>{
    const values:InvoiceInput={...rest,...(note && {note})}
    if (values.taxRate===0) {
      const result=invoiceHeader.shape.exemption.safeParse(exemption)
      if (!result.success || !result.data) {
        ctx.addIssue({code:'custom',path:['exemption'],message:'Bitte einen gültigen Grund für die Steuerbefreiung angeben.'})
      } else values.exemption=result.data
    }
    try { calculateInvoice(values) }
    catch (error) {
      ctx.addIssue({code:'custom',path:['items'],message:error instanceof Error ? error.message : 'Bitte die Positionen prüfen.'})
    }
    return values
  })
}
export type InvoiceForm = z.input<ReturnType<typeof invoiceForm>>
