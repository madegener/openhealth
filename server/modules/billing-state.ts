import {calendarDate} from '../../shared/dates.js'
import type {BillingState, Draft, Invoice, InvoiceData, Payment} from '../../shared/billing.js'
import type {ModuleEntry} from '../../shared/modules.js'

// Rebuild balances from signed integer amounts, independent of the current
// price schedule. Rows arrive in descending database creation order.
export function billingState(entries:ModuleEntry[],today=calendarDate()):BillingState {
  const services:ModuleEntry[]=[]
  const drafts=new Map<string,Draft>()
  const issued=new Set<string>()
  const payments=new Map<string,Payment[]>()
  const cancellations=new Map<string,NonNullable<Invoice['cancellation']>>()
  const invoices:Invoice[]=[]
  const reserved:Record<string,string>={}
  for (const entry of entries) {
    const {id,createdAt,authorName,values:v}=entry
    switch (entry.formId) {
      case 'service': services.push(entry); break
      case 'draft': {
        const root=String(v.root)
        if (!drafts.has(root) || drafts.get(root)!.revision<Number(v.revision)) {
          drafts.set(root,{id,root,createdAt,authorName,revision:Number(v.revision),
            status:v.status as Draft['status'],data:JSON.parse(String(v.data))})
        }
        break
      }
      case 'invoice':
        issued.add(String(v.draft))
        break
      case 'cancellation':
        cancellations.set(String(v.invoice),{id,number:String(v.number),date:String(v.date),reason:String(v.reason)})
        break
      case 'payment': {
        const key=String(v.invoice)
        const list=payments.get(key) ?? []
        const {invoice,...booking}=v
        list.push({...booking,id,authorName} as Payment)
        payments.set(key,list)
        break
      }
    }
  }
  function reserve(data:InvoiceData,id:string) {
    for(const item of data.items) if (item.serviceId) reserved[item.serviceId]=id
  }
  for(const entry of entries) {
    if (entry.formId!=='invoice') continue
    const {id,values,authorName}=entry
    const data:InvoiceData=JSON.parse(String(values.data))
    const cancellation=cancellations.get(id)
    const bookings=payments.get(id) ?? []
    const paid=bookings.reduce((sum,p)=>sum+p.amount,0)
    const balance=(cancellation ? 0 : data.total)-paid
    const status=cancellation ? (paid?'Erstattung offen':'Storniert')
      : !balance ? 'Bezahlt' : paid ? 'Teilbezahlt' : 'Offen'
    invoices.push({id,date:String(values.date),number:String(values.number),authorName,
      data,cancellation,paid,balance,status,payments:bookings,overdue:balance>0 && data.due<today})
    if (!cancellation) reserve(data,id)
  }
  const current=[...drafts.values()].filter(d=>!issued.has(d.id))
  for (const draft of current) if (draft.status==='Entwurf') reserve(draft.data,draft.id)
  return {services,drafts:current,invoices,reserved}
}
