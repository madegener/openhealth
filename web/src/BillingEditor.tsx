import { useState } from 'react'
import { calculateInvoice, euro, toInput, type BillingState, type Draft, type Invoice, type InvoiceInput } from '../../shared/billing'
import { calendarDate, plusDays } from '../../shared/dates'
import type { ModuleEntry } from '../../shared/modules'
import type { Practice } from '../../shared/practice'
import type { Patient } from '../../shared/types'
import { fullName } from './common'
import { BillingDialog, FeeAdvisories, hundredths } from './BillingCommon'
import { checkedLine, editLine, FeeFieldsList, fromService } from './BillingLines'

type Props={patient: Patient, close:()=>void}
const text=(data:FormData,key:string)=>String(data.get(key) ?? '').trim()

export function ServiceDialog({patient,close,save}:Props & {save:(values:ModuleEntry['values'])=>Promise<void>}) {
  const [scheme,setScheme]=useState('Sonstige')
  const recordingOnly=scheme==='EBM' || scheme==='§ 302 SGB V'
  return <BillingDialog title="Leistung erfassen" label="Leistung speichern" patient={patient} close={close} submit={async form=>{
    const amount=hundredths(text(form,'amount'))
    if (amount>10000000) throw new Error('Der Einzelpreis darf höchstens 100.000 € betragen.')
    if (!recordingOnly && !amount) throw new Error('Der Einzelpreis für die Privatabrechnung muss mindestens 0,01 € betragen.')
    const code=text(form,'code')
    if (!recordingOnly && code.length>32) throw new Error('Die Leistungsziffer darf höchstens 32 Zeichen haben.')
    if ((scheme==='GOÄ'||scheme==='GOP') && !/^[1-9]\d{0,3}[a-z]?$/.test(code)) throw new Error('Bitte die Leistungsziffer prüfen.')
    const notes=text(form,'notes')
    await save({date:text(form,'date'),scheme,code,quantity:Number(form.get('quantity')),
      amount,...(notes && {notes})})
  }}>
    <label>Leistungsdatum<input name="date" type="date" required min="0001-01-01" max={calendarDate()} defaultValue={calendarDate()}/></label>
    <label>Verzeichnis<select name="scheme" value={scheme} onChange={event=>setScheme(event.target.value)}>
      <optgroup label="Privatabrechnung"><option value="Sonstige">Privatvereinbarung</option><option>GOÄ</option><option>GOP</option></optgroup>
      <optgroup label="Nur Erfassung und CSV"><option>EBM</option><option>§ 302 SGB V</option></optgroup>
    </select></label>
    <label className="wide">Leistungsziffer<input name="code" maxLength={recordingOnly?500:32} required data-focus/></label>
    <label>Anzahl<input name="quantity" type="number" defaultValue={1} min={1} max={999} required/></label>
    <label>Einzelpreis netto (€)<input name="amount" inputMode="decimal" placeholder="0,00" required/></label>
    <label className="wide">Interne Notiz (optional)<textarea name="notes" maxLength={10000} rows={3}/></label>
    <small className="wide">{recordingOnly ? 'Nur zur Dokumentation und zum CSV-Export. Keine Abrechnung über dieses Modul.' :
      'Die Leistung wird für eine spätere Rechnung vorgemerkt. Vor der Abrechnung nach GOÄ oder GOP den Einzelpreis mit dem Faktor abgleichen.'}
      {' '}Der CSV-Export enthält auch interne Notizen.
    </small>
  </BillingDialog>
}

export type EditSource={draft?:Draft, original?:Invoice, service?:ModuleEntry}

export function BillingEditor({patient,practice,state,source,close,save}:Props & {
  state:BillingState, practice:Practice, source:EditSource, save:(input:InvoiceInput)=>Promise<void>,
}) {
  const {draft,original,service}=source
  const prior=draft?.data ?? original?.data
  const available=state.services.filter(entry=>{
    const assignment=state.reserved[entry.id]
    return !assignment || assignment===draft?.id
  })
  const today=calendarDate()
  const originalDraft=prior && toInput(prior)
  const [lines,setLines]=useState(()=>originalDraft
    ? originalDraft.items.map(input=>editLine(input,state.services.find(e=>e.id===input.serviceId)))
    : [service?fromService(service):editLine()])
  const [head,setHead]=useState<Omit<InvoiceInput,'items'>>(()=>({
    issuer:prior?.issuer ?? practice.name,
    issuerAddress:prior?.issuerAddress ?? practice.locations[0]?.address ?? '',
    taxId:prior?.taxId ?? '',
    recipient:prior?.recipient ?? fullName(patient),
    recipientAddress:prior?.recipientAddress ?? patient.address,
    due:draft?.data.due ?? plusDays(today,14),
    terms:prior?.terms ?? '',
    note:prior?.note ?? '',
    taxRate:prior?.taxRate ?? 0,
    exemption:prior?.exemption ?? '',
  }))
  const [edited,mark]=useState(false)
  const field=(key:Exclude<keyof typeof head,'taxRate'>)=>({
    name:key,value:head[key] ?? '',onChange:(e:{target:{value:string}})=>setHead({...head,[key]:e.target.value}),
  })
  const blocked=lines.some(item=>item.serviceId && (!item.origin || !available.includes(item.origin)))
  function input():InvoiceInput {
    const {exemption,note,...rest}=head
    if(!lines.length) throw new Error('Bitte mindestens eine Position erfassen.')
    if(blocked) throw new Error('Mindestens eine Leistung ist bereits reserviert. Bitte die Position prüfen.')
    return {...rest,...(note?.trim() && {note:note.trim()}),...(head.taxRate===0 && {exemption:exemption?.trim()}),
      items:lines.map(checkedLine)}
  }
  let amounts
  try { amounts=calculateInvoice(input()) } catch { /* Validation messages are shown on save. */ }
  return <BillingDialog title={draft?'Entwurf bearbeiten':original?'Neu berechnen':'Rechnung anlegen'} label="Entwurf speichern"
    patient={patient} close={close} large edited={edited} submit={async()=>{
      const values=input()
      calculateInvoice(values)
      await save(values)
    }} footer={amounts && <div className="bill-editor-total" aria-live="polite">
      <small>Netto {euro(amounts.net)} · USt. {euro(amounts.tax)}</small>
      <b>Gesamt {euro(amounts.total)}</b>
    </div>}>
    {original && <p className="wide">Vorlage ist die stornierte Rechnung {original.number}. Alle Angaben für den neuen Entwurf erneut prüfen.</p>}
    <label>Rechnungsempfänger<input {...field('recipient')} maxLength={150} data-focus required/></label>
    <label>Rechnungssteller<input {...field('issuer')} maxLength={150} required/></label>
    <label>Empfängeranschrift<textarea {...field('recipientAddress')} maxLength={350} rows={2} required/></label>
    <label>Praxisanschrift<textarea {...field('issuerAddress')} maxLength={350} rows={2} required/></label>
    <label>Zahlungsziel<input {...field('due')} type="date" min={today} required/></label>
    <label>Steuernummer oder USt-IdNr.<input {...field('taxId')} maxLength={60} required/></label>
    <FeeFieldsList items={lines} services={available} change={items=>{mark(true);setLines(items)}}/>
    {amounts && <FeeAdvisories items={amounts.items}/>}
    {blocked && <div role="alert" className="wide error">Eine übernommene Leistung ist bereits in einem anderen Vorgang reserviert. Bitte entfernen.</div>}
    <label>Umsatzsteuer
      <select name="taxRate" value={head.taxRate} onChange={e=>setHead({...head,taxRate:Number(e.target.value) as InvoiceInput['taxRate']})}>
        <option value="0">Steuerfrei</option><option value="7">7 %</option><option value="19">19 %</option>
      </select>
    </label>
    {head.taxRate===0 && <label>Grund der Steuerbefreiung<input {...field('exemption')} maxLength={350} required/></label>}
    <label className="wide">Zahlungshinweise und Bankverbindung<textarea {...field('terms')} maxLength={600} rows={2} required/></label>
    <label className="wide">Rechnungstext auf dem PDF (optional)<textarea {...field('note')} maxLength={1000} rows={2}/></label>
    <small className="wide">Der Entwurf reserviert verknüpfte Leistungen. Die Rechnungsnummer wird erst beim Ausstellen vergeben.</small>
  </BillingDialog>
}
