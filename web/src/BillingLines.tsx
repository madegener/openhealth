import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { Plus, Trash2 } from 'lucide-react'
import { useFieldArray, type UseFormReturn } from 'react-hook-form'
import { calendarDate } from '../../shared/dates'
import { euro, type InvoiceInput } from '../../shared/billing'
import { calculateFee, feeCatalog, feeLimits, feeSections, type FeeInput } from '../../shared/fees'
import type { ModuleEntry } from '../../shared/modules'
import { padDate } from './common'
import { base, canBill, decimal, editLine, feeInput, fromService, hundredths, preset, type InvoiceForm, type Line, type Scheme } from './invoice-form'

function switchFee(line:Line,source:FeeInput) {
  const updated=editLine(source)
  return {...updated,originAmount:line.originAmount,serviceId:line.serviceId,date:line.date,quantity:line.quantity}
}

function FeeFields({item,index,update,remove,error}:{
  item:Line,index:number,update:(value:Line)=>void,remove:()=>void,error?:string,
}) {
  const set=(change:Partial<Line>)=>update({...item,...change})
  const privateFee=item.scheme==='Privat'
  const fixed=item.catalog || !!item.serviceId
  const limits=feeLimits(item.section,item.code)
  const options=feeCatalog.filter(f=>f.scheme===item.scheme)
  const minutes=item.catalog ? preset(item.scheme,item.code)?.minutes : undefined
  let price,reasonRequired=false
  try {
    reasonRequired=!privateFee && hundredths(item.factor)>limits.threshold
    price=calculateFee(feeInput(item))
  } catch { /* An incomplete line cannot contribute to an invoice total. */ }
  return <section className="bill-item">
    <div className="bill-row">
      <b>Position {index+1}</b>
      {item.originAmount!==undefined && <small>Erfasste Leistung · {euro(item.originAmount)} je Einheit</small>}
      <span className="grow"/>
      {price && <b>{euro(price.total)}</b>}
      <Button variant="ghost" type="button" className="danger" onPress={remove} aria-label={'Position '+(index+1)+' entfernen'}><Trash2/></Button>
    </div>
    {error && <Alert icon={false}>Position {index+1} · {error}</Alert>}
    <div className="bill-fields">
      <Label>Grundlage
        <NativeSelect name="scheme" value={item.scheme} disabled={!!item.serviceId} onChange={e=>{
          const scheme=e.target.value as Scheme
          update(switchFee(item,base(scheme)))
        }}>
          <option value="Privat">Privatvereinbarung</option><option>GOÄ</option><option>GOP</option>
        </NativeSelect>
      </Label>
      <Label>Leistungsdatum<Input name="date" type="date" required min="0001-01-01" max={calendarDate()} readOnly={!!item.serviceId}
        value={item.date} onChange={e=>set({date:e.target.value})}/></Label>
      <Label>Anzahl<Input name="quantity" type="number" min={1} max={999} required readOnly={!!item.serviceId}
        value={item.quantity} onChange={e=>set({quantity:e.target.value})}/></Label>
      {privateFee && <Label>Einzelpreis netto (€)<Input name="amount" inputMode="decimal" placeholder="0,00" required readOnly={!!item.serviceId}
        value={item.amount} onChange={e=>set({amount:e.target.value})}/></Label>}
      {!privateFee && !item.serviceId && <Label className="wide">Leistung auswählen
        <NativeSelect name="catalog" value={item.catalog?item.code:''}
          onChange={e=>update(switchFee(item,preset(item.scheme,e.target.value) ?? base(item.scheme)))}>
          <option value="">Weitere Ziffer manuell erfassen</option>
          {options.map(f=><option key={f.code} value={f.code}>{f.code} · {f.description}</option>)}
        </NativeSelect>
      </Label>}
      <Label>Leistungsziffer<Input name="code" maxLength={32} required readOnly={fixed}
        value={item.code} onChange={e=>set({code:e.target.value})}/></Label>
      <Label className="bill-triple">Bezeichnung{item.catalog ?
        <Textarea name="description" value={item.description} rows={2} readOnly/> :
        <Input name="description" maxLength={300} required value={item.description} onChange={e=>set({description:e.target.value})}/>}</Label>
      {!privateFee && <>
        <Label>Abschnitt<NativeSelect name="section" value={item.section} disabled={item.catalog} onChange={e=>set({section:e.target.value})}>
          {feeSections.filter(s=>item.scheme!=='GOP' || s==='B' || s==='G').map(s=><option key={s}>{s}</option>)}
        </NativeSelect></Label>
        <Label>Punkte<Input name="points" type="number" min={1} max={100000} required readOnly={item.catalog}
          value={item.points} onChange={e=>set({points:e.target.value})}/></Label>
        <Label>Faktor<Input name="factor" inputMode="decimal" required value={item.factor} onChange={e=>set({factor:e.target.value})}/></Label>
        <Label>Dauer (Min.)<Input name="minutes" type="number" min={minutes ?? 1} max={1440} required={!!minutes}
          value={item.minutes} onChange={e=>set({minutes:e.target.value})}/></Label>
        <small className="wide">
          {price && euro(price.amount)+' je Einheit · '}Begründung über {decimal(limits.threshold)} · Höchstens {decimal(limits.max)}
          {minutes && ' · Mindestens '+minutes+' Minuten'}
        </small>
        {price && item.serviceId && price.amount!==item.originAmount &&
          <Alert icon={false} className="wide">Der Einzelpreis stimmt nicht mit der erfassten Leistung überein. Bitte die Angaben prüfen.</Alert>}
      </>}
      <Label className="wide">Preisgrundlage und Version<Input name="version" maxLength={100} required readOnly={item.catalog}
        value={item.version} onChange={e=>set({version:e.target.value})}/></Label>
      {!privateFee && <>
        <Label className="wide">Begründung und ggf. Uhrzeit{!reasonRequired && ' (optional)'}
          <Input name="reason" maxLength={500} required={reasonRequired} value={item.reason} onChange={e=>set({reason:e.target.value})}/></Label>
        <Label className="wide">Analogleistung (nur bei Analogansatz)<Input name="analog" maxLength={300}
          value={item.analog} onChange={e=>set({analog:e.target.value})}/></Label>
        <Label className="checkbox wide"><NativeCheckbox name="requested" checked={item.requested}
          onChange={e=>set({requested:e.target.checked})}/>Auf Verlangen erbracht</Label>
      </>}
    </div>
  </section>
}

export function FeeFieldsList({form,items,services}:{
  form:UseFormReturn<InvoiceForm,unknown,InvoiceInput>,items:Line[],services:ModuleEntry[],
}) {
  const {fields,append,remove,replace}=useFieldArray({control:form.control,name:'items'})
  const {errors,isSubmitted}=form.formState
  const available=services.filter(e=>canBill(e) && !items.some(i=>i.serviceId===e.id))
  const atLimit=items.length>=50
  return <div className="bill-lines wide">
    <h3>Rechnungspositionen</h3>
    {(errors.items?.root || errors.items?.message) && <Alert icon={false}>
      {errors.items.root?.message ?? errors.items.message}
    </Alert>}
    {fields.map((field,index)=><FeeFields key={field.id} item={items[index] ?? field} index={index}
      error={errors.items?.[index]?.message ?? errors.items?.[index]?.date?.message}
      update={next=>form.setValue(`items.${index}`,next,{shouldDirty:true,shouldValidate:isSubmitted})}
      remove={()=>remove(index)}/>)}
    <div className="bill-row">
      <Button variant="outline" type="button" isDisabled={atLimit} onPress={()=>append(editLine())}>
        <Plus/>Position hinzufügen
      </Button>
      {available.length>0 && <NativeSelect aria-label="Erfasste Leistung übernehmen" value="" disabled={atLimit} onChange={e=>{
        const item=available.find(i=>i.id===e.target.value)
        if (!item) return
        const first=items[0]
        const blank=items.length===1 && !first.serviceId && !first.code && !first.description && !first.amount && first.scheme==='Privat'
        if (blank) replace([fromService(item)])
        else append(fromService(item))
      }}>
        <option value="">Erfasste Leistung übernehmen …</option>
        {available.map(e=><option key={e.id} value={e.id}>{padDate(String(e.values.date))} · {e.values.scheme} {e.values.code} · {e.values.quantity} × {euro(Number(e.values.amount))} · {e.id.slice(0,8)}</option>)}
      </NativeSelect>}
    </div>
    {items.some(i=>i.scheme!=='Privat') && <small>Der lokale Katalog enthält eine Auswahl. Bitte Ziffern, Kombinationen und Faktoren vor dem Ausstellen fachlich prüfen.</small>}
    {(available.length>0 || items.some(i=>i.serviceId)) && <small>Für übernommene Leistungen gelten die ursprünglich erfassten Werte. Bitte Nachträge im Bereich „Leistungen“ prüfen.</small>}
  </div>
}
