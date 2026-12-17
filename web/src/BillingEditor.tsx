import { Alert } from '@/components/ui/alert'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { FormField } from './components/form-field'
import { calculateInvoice, euro, toInput, type BillingState, type Draft, type Invoice, type InvoiceInput } from '../../shared/billing'
import { calendarDate, plusDays } from '../../shared/dates'
import type { ModuleEntry } from '../../shared/modules'
import type { Practice } from '../../shared/practice'
import type { Patient } from '../../shared/types'
import { fullName, useAction } from './common'
import { BillingFormDialog, FeeAdvisories } from './BillingCommon'
import { FeeFieldsList } from './BillingLines'
import { checkedLine, editLine, fromService, invoiceForm, recordingOnly, serviceForm, type InvoiceForm } from './invoice-form'

type Props={patient: Patient, close:()=>void}

export function ServiceDialog({patient,close,save}:Props & {save:(values:ModuleEntry['values'])=>Promise<void>}) {
  const action=useAction()
  const {register,handleSubmit,watch,formState:{errors,isDirty}}=useForm<z.input<typeof serviceForm>,unknown,z.output<typeof serviceForm>>({
    resolver:zodResolver(serviceForm),
    defaultValues:{date:calendarDate(),scheme:'Sonstige',code:'',quantity:1,amount:'',notes:''},
  })
  const onlyRecord=recordingOnly(watch('scheme'))
  return <BillingFormDialog title="Leistung erfassen" label="Leistung speichern" patient={patient} close={close}
    action={action} dirty={isDirty} onSubmit={handleSubmit(values=>action.run(()=>save(values)))}>
    <FormField label="Leistungsdatum" {...register('date')} type="date" required min="0001-01-01" max={calendarDate()} error={errors.date?.message}/>
    <FormField label="Verzeichnis" as="select" {...register('scheme')} error={errors.scheme?.message}>
      <optgroup label="Privatabrechnung"><option value="Sonstige">Privatvereinbarung</option><option>GOÄ</option><option>GOP</option></optgroup>
      <optgroup label="Nur Erfassung und CSV"><option>EBM</option><option>§ 302 SGB V</option></optgroup>
    </FormField>
    <FormField wide label="Leistungsziffer" {...register('code')} maxLength={onlyRecord?500:32} required data-focus error={errors.code?.message}/>
    <FormField label="Anzahl" {...register('quantity',{valueAsNumber:true})} type="number" min={1} max={999} required error={errors.quantity?.message}/>
    <FormField label="Einzelpreis netto (€)" {...register('amount')} inputMode="decimal" placeholder="0,00" required error={errors.amount?.message}/>
    <FormField wide label="Interne Notiz (optional)" as="textarea" {...register('notes')} maxLength={10000} rows={3} error={errors.notes?.message}/>
    <small className="wide">{onlyRecord ? 'Nur zur Dokumentation und zum CSV-Export. Keine Abrechnung über dieses Modul.' :
      'Die Leistung wird für eine spätere Rechnung vorgemerkt. Vor der Abrechnung nach GOÄ oder GOP den Einzelpreis mit dem Faktor abgleichen.'}
      {' '}Der CSV-Export enthält auch interne Notizen.
    </small>
  </BillingFormDialog>
}

export type EditSource={draft?:Draft, original?:Invoice, service?:ModuleEntry}

export function BillingEditor({patient,practice,state,source,close,save}:Props & {
  state:BillingState, practice:Practice, source:EditSource, save:(input:InvoiceInput)=>Promise<void>,
}) {
  const {draft,original,service}=source
  const prior=draft?.data ?? original?.data
  const available=useMemo(()=>state.services.filter(entry=>{
    const assignment=state.reserved[entry.id]
    return !assignment || assignment===draft?.id
  }),[state.services,state.reserved,draft?.id])
  const today=calendarDate()
  const action=useAction()
  const [defaultValues]=useState<InvoiceForm>(()=>({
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
    items:prior ? toInput(prior).items.map(input=>editLine(input,state.services.find(e=>e.id===input.serviceId)))
      : [service?fromService(service):editLine()],
  }))
  const schema=useMemo(()=>invoiceForm(today,available),[today,available])
  const form=useForm({defaultValues,resolver:zodResolver(schema)})
  const {register,handleSubmit,formState:{errors,isDirty}}=form
  const [items,taxRate]=form.watch(['items','taxRate'])
  const field=(key:Exclude<keyof InvoiceForm,'items'|'taxRate'>)=>({
    ...register(key),error:errors[key]?.message,
  })
  const blocked=items.some(item=>item.serviceId && !available.some(service=>service.id===item.serviceId))
  let amounts
  try {
    if (!blocked) amounts=calculateInvoice({...defaultValues,taxRate,items:items.map(checkedLine)})
  } catch { /* An incomplete line cannot contribute to the preview. */ }
  return <BillingFormDialog title={draft?'Entwurf bearbeiten':original?'Neu berechnen':'Rechnung anlegen'} label="Entwurf speichern"
    patient={patient} close={close} large dirty={isDirty} action={action}
    onSubmit={handleSubmit(values=>action.run(()=>save(values)))}
    footer={amounts && <div className="bill-editor-total" aria-live="polite">
      <small>Netto {euro(amounts.net)} · USt. {euro(amounts.tax)}</small>
      <b>Gesamt {euro(amounts.total)}</b>
    </div>}>
    {original && <p className="wide">Vorlage ist die stornierte Rechnung {original.number}. Alle Angaben für den neuen Entwurf erneut prüfen.</p>}
    <FormField label="Rechnungsempfänger" {...field('recipient')} maxLength={150} data-focus required/>
    <FormField label="Rechnungssteller" {...field('issuer')} maxLength={150} required/>
    <FormField label="Empfängeranschrift" as="textarea" {...field('recipientAddress')} maxLength={350} rows={2} required/>
    <FormField label="Praxisanschrift" as="textarea" {...field('issuerAddress')} maxLength={350} rows={2} required/>
    <FormField label="Zahlungsziel" {...field('due')} type="date" min={today} required/>
    <FormField label="Steuernummer oder USt-IdNr." {...field('taxId')} maxLength={60} required/>
    <FeeFieldsList form={form} items={items} services={available}/>
    {amounts && <FeeAdvisories items={amounts.items}/>}
    {blocked && <Alert icon={false} className="wide">Eine übernommene Leistung ist bereits in einem anderen Vorgang reserviert. Bitte entfernen.</Alert>}
    <FormField label="Umsatzsteuer" as="select" {...register('taxRate',{valueAsNumber:true})} error={errors.taxRate?.message}>
      <option value="0">Steuerfrei</option><option value="7">7 %</option><option value="19">19 %</option>
    </FormField>
    {taxRate===0 && <FormField label="Grund der Steuerbefreiung" {...field('exemption')} maxLength={350} required/>}
    <FormField wide as="textarea" label="Zahlungshinweise und Bankverbindung" {...field('terms')} maxLength={600} rows={2} required/>
    <FormField wide as="textarea" label="Rechnungstext auf dem PDF (optional)" {...field('note')} maxLength={1000} rows={2}/>
    <small className="wide">Der Entwurf reserviert verknüpfte Leistungen. Die Rechnungsnummer wird erst beim Ausstellen vergeben.</small>
  </BillingFormDialog>
}
