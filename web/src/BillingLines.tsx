import { Plus, Trash2 } from 'lucide-react'
import { calendarDate } from '../../shared/dates'
import { euro } from '../../shared/billing'
import { calculateFee, feeCatalog, feeLimits, feeSections, privateVersion, type FeeInput } from '../../shared/fees'
import type { ModuleEntry } from '../../shared/modules'
import { err, padDate } from './common'
import { decimal, hundredths } from './BillingCommon'

// Keep partially typed prices and factors as strings. Convert to integers once
// the whole decimal notation is valid. Only computed totals are ever displayed.
type Scheme = FeeInput['scheme']
type Line = {
  key:string, serviceId?:string, origin?:ModuleEntry, scheme:Scheme, catalog:boolean, date:string, quantity:string,
  code:string, description:string, amount:string, version:string, section:string, points:string,
  factor:string, minutes:string, reason:string, requested:boolean, analog:string,
}
const preset = (scheme:Scheme,code:string)=>feeCatalog.find(f=>f.scheme===scheme && f.code===code)
const base = (scheme:Scheme):FeeInput=>({
  scheme, code:'', description:'', quantity:1, date:calendarDate(),
  version:scheme==='Privat' ? privateVersion : '',
})

export function editLine(input:FeeInput=base('Privat'),origin?:ModuleEntry):Line {
  const match=preset(input.scheme,input.code)
  return {
    key:crypto.randomUUID(),origin,serviceId:input.serviceId ?? origin?.id,scheme:input.scheme,catalog:!!match && match.version===input.version,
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

export function checkedLine(item:Line,index:number) {
  try {
    const input=feeInput(item)
    const fee=calculateFee(input)
    if(item.origin && item.origin.values.amount!==fee.amount) {
      throw new Error('Der Preis pro Einheit weicht von der erfassten Leistung ab.')
    }
    return input
  } catch(e) { throw new Error('Position '+(index+1)+' · '+err(e)) }
}

function switchFee(line:Line,source:FeeInput) {
  const updated=editLine(source,line.origin)
  return {...updated,key:line.key,serviceId:line.serviceId,date:line.date,quantity:line.quantity}
}

function FeeFields({item,index,update,remove}:{
  item:Line,index:number,update:(value:Line)=>void,remove:()=>void,
}) {
  const set=(change:Partial<Line>)=>update({...item,...change})
  const privateFee=item.scheme==='Privat'
  const fixed=item.catalog || !!item.origin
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
      {item.origin && <small>Erfasste Leistung · {euro(Number(item.origin.values.amount))} je Einheit</small>}
      <span className="grow"/>
      {price && <b>{euro(price.total)}</b>}
      <button type="button" className="icon danger" onClick={remove} aria-label={'Position '+(index+1)+' entfernen'}><Trash2/></button>
    </div>
    <div className="bill-fields">
      <label>Grundlage
        <select name="scheme" value={item.scheme} disabled={!!item.origin} onChange={e=>{
          const scheme=e.target.value as Scheme
          update(switchFee(item,base(scheme)))
        }}>
          <option value="Privat">Privatvereinbarung</option><option>GOÄ</option><option>GOP</option>
        </select>
      </label>
      <label>Leistungsdatum<input name="date" type="date" required min="0001-01-01" max={calendarDate()} readOnly={!!item.origin}
        value={item.date} onChange={e=>set({date:e.target.value})}/></label>
      <label>Anzahl<input name="quantity" type="number" min={1} max={999} required readOnly={!!item.origin}
        value={item.quantity} onChange={e=>set({quantity:e.target.value})}/></label>
      {privateFee && <label>Einzelpreis netto (€)<input name="amount" inputMode="decimal" placeholder="0,00" required readOnly={!!item.origin}
        value={item.amount} onChange={e=>set({amount:e.target.value})}/></label>}
      {!privateFee && !item.origin && <label className="wide">Leistung auswählen
        <select name="catalog" value={item.catalog?item.code:''}
          onChange={e=>update(switchFee(item,preset(item.scheme,e.target.value) ?? base(item.scheme)))}>
          <option value="">Weitere Ziffer manuell erfassen</option>
          {options.map(f=><option key={f.code} value={f.code}>{f.code} · {f.description}</option>)}
        </select>
      </label>}
      <label>Leistungsziffer<input name="code" maxLength={32} required readOnly={fixed}
        value={item.code} onChange={e=>set({code:e.target.value})}/></label>
      <label className="bill-triple">Bezeichnung{item.catalog ?
        <textarea name="description" value={item.description} rows={2} readOnly/> :
        <input name="description" maxLength={300} required value={item.description} onChange={e=>set({description:e.target.value})}/>}</label>
      {!privateFee && <>
        <label>Abschnitt<select name="section" value={item.section} disabled={item.catalog} onChange={e=>set({section:e.target.value})}>
          {feeSections.filter(s=>item.scheme!=='GOP' || s==='B' || s==='G').map(s=><option key={s}>{s}</option>)}
        </select></label>
        <label>Punkte<input name="points" type="number" min={1} max={100000} required readOnly={item.catalog}
          value={item.points} onChange={e=>set({points:e.target.value})}/></label>
        <label>Faktor<input name="factor" inputMode="decimal" required value={item.factor} onChange={e=>set({factor:e.target.value})}/></label>
        <label>Dauer (Min.)<input name="minutes" type="number" min={minutes ?? 1} max={1440} required={!!minutes}
          value={item.minutes} onChange={e=>set({minutes:e.target.value})}/></label>
        <small className="wide">
          {price && euro(price.amount)+' je Einheit · '}Begründung über {decimal(limits.threshold)} · Höchstens {decimal(limits.max)}
          {minutes && ' · Mindestens '+minutes+' Minuten'}
        </small>
        {price && item.origin && price.amount!==item.origin.values.amount &&
          <div className="error wide">Der Einzelpreis stimmt nicht mit der erfassten Leistung überein. Bitte die Angaben prüfen.</div>}
      </>}
      <label className="wide">Preisgrundlage und Version<input name="version" maxLength={100} required readOnly={item.catalog}
        value={item.version} onChange={e=>set({version:e.target.value})}/></label>
      {!privateFee && <>
        <label className="wide">Begründung und ggf. Uhrzeit{!reasonRequired && ' (optional)'}
          <input name="reason" maxLength={500} required={reasonRequired} value={item.reason} onChange={e=>set({reason:e.target.value})}/></label>
        <label className="wide">Analogleistung (nur bei Analogansatz)<input name="analog" maxLength={300}
          value={item.analog} onChange={e=>set({analog:e.target.value})}/></label>
        <label className="checkbox wide"><input type="checkbox" name="requested" checked={item.requested}
          onChange={e=>set({requested:e.target.checked})}/>Auf Verlangen erbracht</label>
      </>}
    </div>
  </section>
}

export function FeeFieldsList({items,services,change}:{
  items:Line[],services:ModuleEntry[],change:(next:Line[])=>void,
}) {
  const available=services.filter(e=>canBill(e) && !items.some(i=>i.origin?.id===e.id))
  const atLimit=items.length>=50
  return <div className="bill-lines wide">
    <h3>Rechnungspositionen</h3>
    {items.map((item,index)=><FeeFields key={item.key} item={item} index={index}
      update={next=>change(items.map(old=>old===item?next:old))} remove={()=>change(items.filter(i=>i!==item))}/>)}
    <div className="bill-row">
      <button type="button" className="btn" disabled={atLimit} onClick={()=>change([...items,editLine()])}>
        <Plus/>Position hinzufügen
      </button>
      {available.length>0 && <select aria-label="Erfasste Leistung übernehmen" value="" disabled={atLimit} onChange={e=>{
        const item=available.find(i=>i.id===e.target.value)
        if (!item) return
        const first=items[0]
        const blank=items.length===1 && !first.origin && !first.code && !first.description && !first.amount && first.scheme==='Privat'
        change([...(blank ? [] : items),fromService(item)])
      }}>
        <option value="">Erfasste Leistung übernehmen …</option>
        {available.map(e=><option key={e.id} value={e.id}>{padDate(String(e.values.date))} · {e.values.scheme} {e.values.code} · {e.values.quantity} × {euro(Number(e.values.amount))} · {e.id.slice(0,8)}</option>)}
      </select>}
    </div>
    {items.some(i=>i.scheme!=='Privat') && <small>Der lokale Katalog enthält eine Auswahl. Bitte Ziffern, Kombinationen und Faktoren vor dem Ausstellen fachlich prüfen.</small>}
    {(available.length>0 || items.some(i=>i.origin)) && <small>Für übernommene Leistungen gelten die ursprünglich erfassten Werte. Bitte Nachträge im Bereich „Leistungen“ prüfen.</small>}
  </div>
}
