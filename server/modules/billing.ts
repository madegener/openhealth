import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../../shared/access.js'
import {calculateInvoice,canBill,invoiceRevision,methods,toInput,type BillingState,type Draft,type Invoice,
  type InvoiceData,type InvoiceInput,type LedgerRow} from '../../shared/billing.js'
import {calendarDate} from '../../shared/dates.js'
import {formPermission,type ModuleEntry} from '../../shared/modules.js'
import type {Patient,User} from '../../shared/types.js'
import {allowedPatients} from '../coverage.js'
import {ApiError,audit,checkReadSession,identifier,requirePatient,requirePermission,snapshotTransaction,transaction} from '../helpers.js'
import {writeOnce} from '../operations.js'
import {decodePatient} from '../patients.js'
import {activeModule,insertModuleEntry} from './entries.js'
import {readEntries} from './series.js'
import {billingState} from './billing-state.js'
import {billingPdf} from './billing-pdf.js'

const text=(max:number)=>z.string().trim().min(1).max(max).regex(/^[^\0-\x09\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]+$/)
const day=z.iso.date().refine(value=>value>='0001-01-01')
const inputSchema=z.strictObject({
  issuer:text(150),issuerAddress:text(350),taxId:text(60),recipient:text(150),recipientAddress:text(350),
  terms:text(600),note:z.union([text(1000),z.literal('')]).optional(),due:day,
  taxRate:z.union([z.literal(0),z.literal(7),z.literal(19)]),exemption:z.union([text(350),z.literal('')]).optional(),
  items:z.array(z.unknown()).min(1).max(50),
})
const target={invoiceId:identifier,expectedRevision:z.int().nonnegative().optional()}
const booking={...target,date:day,amount:z.int().min(1).max(999999999),
  method:z.enum(methods),reference:z.union([text(120),z.literal('')]).optional()}
const commands=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('draft'),previous:identifier.optional(),input:inputSchema}),
  z.strictObject({action:z.literal('discard'),draftId:identifier}),
  z.strictObject({action:z.literal('issue'),draftId:identifier,confirmed:z.literal(true)}),
  z.strictObject({action:z.literal('cancel'),...target,reason:text(600),confirmed:z.literal(true)}),
  z.strictObject({action:z.literal('pay'),...booking}),
  z.strictObject({action:z.literal('refund'),...booking,reason:text(600)}),
  z.strictObject({action:z.literal('correct'),...target,paymentId:identifier,reason:text(600)}),
])
type Command=z.infer<typeof commands>
const actions={
  draft:['draft','billing.drafted'],discard:['draft','billing.discarded'],issue:['invoice','billing.issued'],
  cancel:['cancellation','billing.cancelled'],pay:['payment','billing.paid'],refund:['payment','billing.refunded'],
  correct:['payment','billing.corrected'],
} as const

async function access(db:PoolClient,user:User,id:string,form?:string) {
  const manifest=await activeModule(db,id,form?'entries:write':'entries:read')
  if(!manifest.invoicing) throw new ApiError(409,'Für diese Fassung ist keine Privatabrechnung verfügbar.')
  if(!manifest.permissions.includes('entries:read') || !canBill(user,id) ||
      (form && (!can(user,'core.records.write') || !can(user,formPermission(id,form,'write'))))) {
    throw new ApiError(403,'Keine Berechtigung für diesen Abrechnungsvorgang.')
  }
}

function review(input:InvoiceInput,patient:Patient,state:BillingState,today:string,previous?:string):InvoiceData {
  if(input.due<today) throw new ApiError(400,'Das Zahlungsziel liegt in der Vergangenheit.')
  if(input.taxRate===0 && !input.exemption) throw new ApiError(400,'Bitte den Grund für die Steuerbefreiung angeben.')
  if(input.taxRate && input.exemption) throw new ApiError(400,'Bei einem Steuersatz darf keine Steuerbefreiung eingetragen sein.')
  let result:ReturnType<typeof calculateInvoice>
  try {result=calculateInvoice(input)}
  catch(e) {throw new ApiError(400,e instanceof Error ? e.message : 'Bitte die Leistungspositionen prüfen.')}
  const used=new Set<string>()
  for(const item of result.items) {
    if(item.date>today || item.date<'0001-01-01') throw new ApiError(400,'Das Leistungsdatum muss spätestens heute sein.')
    const key=item.serviceId
    if(!key) continue
    const original=state.services.find(e=>e.id===key)?.values
    if(!original || original.date!==item.date || original.code!==item.code ||
       original.scheme!==(item.scheme==='Privat'?'Sonstige':item.scheme) ||
       original.quantity!==item.quantity || original.amount!==item.amount) {
      throw new ApiError(400,'Leistung gehört nicht zu dieser Akte oder weicht von der erfassten Leistung ab.')
    }
    if(used.has(key) || (state.reserved[key] && state.reserved[key]!==previous)) {
      throw new ApiError(409,'Die Leistung ist bereits in einem Entwurf oder einer Rechnung enthalten.')
    }
    used.add(key)
  }
  return {...input,...result,patientName:patient.firstName+' '+patient.lastName,birthDate:patient.birthDate}
}

// The encrypted module ledger is append-only. A practice-wide transaction
// lock serializes the numbered documents in all invoicing modules. Counting
// permanent originals and cancellation records also survives a rollback.
async function number(db:PoolClient,date:string,cancel:boolean) {
  await db.query('SELECT pg_advisory_xact_lock(1119,hashtext(current_schema()))')
  const {rows:[row]}=await db.query(`SELECT count(*)+1 AS n FROM module_entries e
    JOIN module_installations m ON m.id=e.module_id
    WHERE m.manifest ? 'invoicing' AND e.form_id IN ('invoice','cancellation')`)
  return (cancel?'ST-':'RE-')+date.slice(0,4)+'-'+String(row.n).padStart(6,'0')
}

function currentDraft(state:BillingState,id:string):Draft {
  const draft=state.drafts.find(d=>d.id===id && d.status==='Entwurf')
  if(!draft) throw new ApiError(409,'Der Entwurf ist nicht mehr aktuell. Bitte neu laden.')
  return draft
}

async function change(db:PoolClient,cmd:Command,state:BillingState,patient:Patient,
    key:string,today:string):Promise<ModuleEntry['values']> {
  if(cmd.action==='draft') {
    const old=cmd.previous && currentDraft(state,cmd.previous)
    const data=review(cmd.input as InvoiceInput,patient,state,today,cmd.previous)
    return {root:old?old.root:key,revision:old?old.revision+1:1,status:'Entwurf',data:JSON.stringify(data),total:data.total}
  }
  if(cmd.action==='discard' || cmd.action==='issue') {
    const draft=currentDraft(state,cmd.draftId)
    const {root,revision,data}=draft
    if(cmd.action==='discard') return {root,revision:revision+1,status:'Verworfen',data:JSON.stringify(data),total:data.total}
    // No implicit repricing or silent identity substitution between review and issue.
    const checked=review(toInput(data),patient,state,today,draft.id)
    if(!isDeepStrictEqual(data,checked)) throw new ApiError(409,'Stammdaten oder Leistungsgrundlage geändert. Entwurf erneut prüfen.')
    return {draft:draft.id,date:today,number:await number(db,today,false),due:data.due,total:data.total,data:JSON.stringify(data)}
  }
  const invoice=state.invoices.find(i=>i.id===cmd.invoiceId)
  if(!invoice) throw new ApiError(404,'Rechnung in dieser Akte nicht gefunden.')
  if(cmd.expectedRevision!==undefined && cmd.expectedRevision!==invoiceRevision(invoice)) {
    throw new ApiError(409,'Der Buchungsstand hat sich geändert. Bitte die Abrechnung aktualisieren und erneut prüfen.')
  }
  const base={invoice:invoice.id}
  const earliest=invoice.payments[0]?.date ?? invoice.date
  if(today<earliest || today<(invoice.cancellation?.date ?? invoice.date)) throw new ApiError(409,'Bitte das Systemdatum prüfen.')
  if(cmd.action==='cancel') {
    if(invoice.cancellation) throw new ApiError(409,'Die Rechnung wurde bereits storniert.')
    return {...base,number:await number(db,today,true),date:today,reason:cmd.reason,total:-invoice.data.total}
  }
  if(cmd.action==='correct') {
    const target=invoice.payments.find(p=>p.id===cmd.paymentId)
    if(!target || target.kind==='Korrektur' || invoice.payments.some(p=>p.corrects===target.id)) {
      throw new ApiError(409,'Diese Buchung kann nicht korrigiert werden.')
    }
    if(invoice.paid-target.amount<0 || invoice.paid-target.amount>invoice.data.total) {
      throw new ApiError(409,'Bitte zuerst die davon abhängige Buchung korrigieren.')
    }
    return {...base,kind:'Korrektur',date:today,amount:-target.amount,method:target.method,reason:cmd.reason,corrects:target.id}
  }
  const refund=cmd.action==='refund'
  if(cmd.date>today || cmd.date<earliest || cmd.date<(invoice.cancellation?.date ?? invoice.date)) {
    throw new ApiError(400,'Buchungsdatum ab dem letzten Vorgang bis einschließlich heute wählen.')
  }
  if(refund ? !invoice.cancellation || cmd.amount>invoice.paid : !!invoice.cancellation || cmd.amount>invoice.balance) {
    throw new ApiError(409,refund?'Keine ausreichende Erstattung offen.':'Die Zahlung übersteigt den offenen Betrag oder die Rechnung ist storniert.')
  }
  return {...base,kind:refund?'Erstattung':'Zahlung',amount:refund?-cmd.amount:cmd.amount,date:cmd.date,method:cmd.method,
    ...(cmd.reference?{reference:cmd.reference}:{}),...(refund?{reason:cmd.reason}:{})}
}

async function overview(db:PoolClient,id:string,scope:string[]|null) {
  const rows:LedgerRow[]=[]
  const today=calendarDate()
  let after:string|null=null
  for (;;) {
    const people:{id:string,protected_data:Buffer}[]=(await db.query(`SELECT id,protected_data FROM patients p
      WHERE ($1::uuid IS NULL OR p.id>$1) AND ($2::uuid[] IS NULL OR p.id=ANY($2))
        AND EXISTS(SELECT 1 FROM module_entries WHERE module_id=$3 AND patient_id=p.id AND form_id='draft')
      ORDER BY p.id LIMIT 40`,[after,scope,id])).rows
    if(!people.length) break
    const entries=await readEntries(db,id,people.map(p=>p.id),true,['draft','invoice','cancellation','payment'])
    for(const row of people) {
      const {id:patientId,firstName,lastName,birthDate}=decodePatient(row)
      const patient={id:patientId,firstName,lastName,birthDate}
      const {drafts,invoices}=billingState(entries.filter(e=>e.patientId===patientId),today)
      for(const d of drafts) if(d.status==='Entwurf') rows.push({id:d.id,patient,number:'Entwurf',
        date:calendarDate(new Date(d.createdAt)),due:d.data.due,status:'Entwurf',overdue:false,total:d.data.total,paid:0,balance:0})
      for(const i of invoices) rows.push({id:i.id,patient,number:i.number,date:i.date,due:i.data.due,
        status:i.status,overdue:i.overdue,total:i.data.total,paid:i.paid,balance:i.balance,cancellation:i.cancellation?.number})
    }
    after=people.at(-1)!.id
  }
  return rows.sort((a,b)=>b.date.localeCompare(a.date)||b.number.localeCompare(a.number))
}

function csv(rows:LedgerRow[]) {
  const cell=(value:string|number)=>{
    let text=String(value)
    if(typeof value==='string' && /^[\s\x00-\x1f]*[=+@-]/.test(value)) text="'"+text
    return '"'+text.replaceAll('"','""')+'"'
  }
  return '\uFEFF'+[['Nummer','Datum','Name','Zahlungsziel','Status','Überfällig','Rechnung Cent','Storno','Storno Cent','Gezahlt Cent','Saldo Cent'],
    ...rows.filter(r=>r.status!=='Entwurf').map(r=>[r.number,r.date,r.patient.firstName+' '+r.patient.lastName,
      r.due,r.status,r.overdue?'Ja':'Nein',r.total,r.cancellation??'',r.cancellation?-r.total:0,r.paid,r.balance])]
    .map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n'
}

export function billingRouter(pool:Pool) {
  const router=Router()
  const read=requirePermission('core.records.read','core.patients.read')
  const output=requirePermission('core.export.run')
  for(const exporting of [false,true]) router.get(exporting?'/:id/billing/export':'/:id/billing',read,
    ...(exporting?[output]:[]),async(req,res)=>{
      const id=z.string().parse(req.params.id)
      const result=await snapshotTransaction(pool,async db=>{
        await access(db,req.user,id)
        const rows=await overview(db,id,allowedPatients(req))
        await audit(db,req.user.id,exporting?'billing.exported':'billing.listed',id)
        return rows
      })
      await checkReadSession(pool,req)
      if(!exporting) {res.json(result); return}
      res.attachment('Rechnungsausgang.csv').type('text/csv').send(csv(result))
    })
  const path='/:id/patients/:patientId/billing'
  router.get(path,read,async(req,res)=>{
    const id=z.string().parse(req.params.id)
    const pid=identifier.parse(req.params.patientId)
    const state=await transaction(pool,async db=>{
      await access(db,req.user,id)
      await requirePatient(db,pid)
      const records=await readEntries(db,id,[pid],true)
      await audit(db,req.user.id,'billing.viewed',id,pid)
      return billingState(records)
    })
    await checkReadSession(pool,req)
    res.json(state)
  })
  router.post(path,read,requirePermission('core.records.write'),async(req,res)=>{
    const id=z.string().parse(req.params.id)
    const pid=identifier.parse(req.params.patientId)
    const cmd=commands.parse(req.body)
    const [form,event]=actions[cmd.action]
    const result=await writeOnce(req,pool,async db=>{
      await access(db,req.user,id,form)
      // One ledger per patient. Acquire the lock before reading any state.
      const {rows:[patient]}=await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1 FOR UPDATE',[pid])
      if(!patient) throw new ApiError(404,'Patient nicht gefunden.')
      const today=calendarDate()
      const state=billingState(await readEntries(db,id,[pid],true),today)
      const key=randomUUID()
      const fields=await change(db,cmd,state,decodePatient(patient),key,today)
      await insertModuleEntry(db,req.user,id,pid,form,fields,key)
      await audit(db,req.user.id,event,id+'.'+key,pid)
      return {id:key}
    },db=>access(db,req.user,id,form))
    res.status(201).json(result)
  })
  router.get(path+'/:documentId/print',read,output,async(req,res)=>{
    const id=z.string().parse(req.params.id)
    const pid=identifier.parse(req.params.patientId)
    const document=identifier.parse(req.params.documentId)
    const invoice:Invoice=await transaction(pool,async db=>{
      await access(db,req.user,id)
      await requirePatient(db,pid)
      const records=await readEntries(db,id,[pid],true)
      const bill=billingState(records).invoices.find(i=>i.id===document ||
        i.cancellation?.id===document || i.payments.some(p=>p.id===document))
      if(!bill) throw new ApiError(404,'Beleg nicht gefunden.')
      await audit(db,req.user.id,'billing.printed',id+'.'+document,pid)
      return bill
    })
    const pdf=await billingPdf(invoice,document)
    await checkReadSession(pool,req)
    res.set('Content-Security-Policy',"sandbox; default-src 'none'")
      .attachment('Beleg-'+document+'.pdf').type('application/pdf').send(pdf)
  })
  return router
}
