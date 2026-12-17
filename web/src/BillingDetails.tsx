import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { Download, FilePenLine, ReceiptText, RotateCcw, WalletCards } from 'lucide-react'
import { euro, invoiceRevision, methods, type Draft, type Invoice, type InvoiceData, type Payment } from '../../shared/billing'
import { calendarDate } from '../../shared/dates'
import type { Patient } from '../../shared/types'
import { formatTimestamp, padDate } from './common'
import { BillingDialog, decimal, FeeAdvisories, hundredths } from './BillingCommon'

export type Booking =
  | {action:'issue'|'discard',draft:Draft}
  | {action:'pay'|'refund'|'cancel',invoice:Invoice}
  | {action:'correct',invoice:Invoice,payment:Payment}

export type DownloadDocument = (id:string,name:string)=>void
const titles = {
  issue:['Rechnung ausstellen','Ausstellung bestätigen'],
  discard:['Entwurf verwerfen','Verwerfen bestätigen'],
  pay:['Zahlung erfassen','Zahlung buchen'],
  refund:['Erstattung erfassen','Erstattung buchen'],
  cancel:['Rechnung stornieren','Storno bestätigen'],
  correct:['Buchung korrigieren','Korrektur buchen'],
}

export function BillStatus({record}:{record:Draft|Invoice}) {
  const tone=record.status==='Bezahlt'?'green':record.status==='Teilbezahlt'?'blue':
    record.status==='Erstattung offen' || record.status==='Offen'?'orange':''
  return <Badge className={tone}>{record.status}</Badge>
}

function BillSummary({data,review=false}:{data:InvoiceData,review?:boolean}) {
  return <div className="bill-summary">
    <Disclosure open={review}>
      <DisclosureTrigger>Rechnungsdaten</DisclosureTrigger>
      <dl className="bill-info">
        <div><dt>Empfänger</dt><dd>{data.recipient}<br/>{data.recipientAddress}</dd></div>
        <div><dt>Rechnungssteller</dt><dd>{data.issuer}<br/>{data.issuerAddress}<br/>{data.taxId}</dd></div>
        <div><dt>Behandelte Person</dt><dd>{data.patientName} · {padDate(data.birthDate)}</dd></div>
        <div><dt>Zahlungsziel</dt><dd>{padDate(data.due)}</dd></div>
        <div className="wide"><dt>Zahlungshinweise</dt><dd>{data.terms}</dd></div>
        {data.note && <div className="wide"><dt>Rechnungstext</dt><dd>{data.note}</dd></div>}
      </dl>
    </Disclosure>
    <FeeAdvisories items={data.items}/>
    <div className="bill-table" role="table" aria-label="Rechnungspositionen">
      <div role="row" className="bill-tr bill-heading">
        <span role="columnheader">Leistung</span><span role="columnheader">Anzahl</span>
        <span role="columnheader">Einzelpreis</span><span role="columnheader">Netto</span>
      </div>
      {data.items.map((item,index)=><div key={index} role="row" className="bill-tr">
        <div role="cell">
          <small>{padDate(item.date)} · {item.scheme} {item.code}</small>
          <div>{item.analog && <>{item.analog} · entsprechend </>}{item.description}</div>
          <small>{item.version}{item.section && ' · Abschnitt '+item.section}
            {item.points && ' · '+item.points+' Punkte'}{item.factor && ' · Faktor '+decimal(item.factor)}
            {item.minutes && ' · '+item.minutes+' Min.'}{item.requested && ' · Auf Verlangen'}
            {item.serviceId && ' · Leistung '+item.serviceId.slice(0,8)}
          </small>
          {item.reason && <div className="pre">Begründung · {item.reason}</div>}
        </div>
        <span role="cell">{item.quantity}</span><span role="cell">{euro(item.amount)}</span><b role="cell">{euro(item.total)}</b>
      </div>)}
    </div>
    <dl className="bill-totals">
      <div><dt>Netto</dt><dd>{euro(data.net)}</dd></div>
      <div><dt>Umsatzsteuer {data.taxRate} %</dt><dd>{euro(data.tax)}</dd></div>
      <div><dt>Gesamt</dt><dd>{euro(data.total)}</dd></div>
    </dl>
    {data.exemption && <small className="pre">Steuerbefreiung · {data.exemption}</small>}
  </div>
}

export function BookingDialog({patient,booking,save,close}:{
  patient:Patient,booking:Booking,save:(command:object)=>Promise<void>,close:()=>void,
}) {
  const {action}=booking
  const invoice='invoice' in booking ? booking.invoice : undefined
  const draft='draft' in booking ? booking.draft : undefined
  const payment='payment' in booking ? booking.payment : undefined
  const money=action==='pay' || action==='refund'
  const today=calendarDate()
  const earliest=invoice && [invoice.cancellation?.date ?? invoice.date,...invoice.payments.map(p=>p.date)].sort().at(-1)
  const amount=Math.abs(invoice?.balance ?? 0)
  return <BillingDialog title={titles[action][0]} label={titles[action][1]} patient={patient} close={close}
    large={action==='issue'} submit={async form=>{
      const reason=String(form.get('reason') ?? '').trim()
      if (['correct','cancel','refund'].includes(action) && !reason) throw new Error('Bitte eine Begründung angeben.')
      if (draft) return save({action,draftId:draft.id,...(action==='issue' && {confirmed:true})})
      const command={action,invoiceId:invoice!.id,expectedRevision:invoiceRevision(invoice!)}
      if (action==='cancel') return save({...command,reason,confirmed:true})
      if (payment) return save({...command,reason,paymentId:payment.id})
      const cents=hundredths(String(form.get('amount')))
      if (cents<1 || cents>amount) throw new Error('Betrag zwischen 0,01 € und '+euro(amount)+' eingeben.')
      const reference=String(form.get('reference') ?? '').trim()
      await save({...command,amount:cents,date:form.get('date'),method:form.get('method'),
        ...(reference && {reference}),...(reason && {reason})})
    }}>
    {draft && <div className="wide">
      <div className="bill-row"><b>Entwurf · Version {draft.revision}</b><span className="grow"/>{euro(draft.data.total)}</div>
      {action==='issue' && <>
        <p>Rechnungsdatum {padDate(today)} · Mit der Freigabe wird die Nummer vergeben. Korrekturen erfolgen über Storno und Neuausstellung.</p>
        <BillSummary data={draft.data} review/>
      </>}
      {action==='discard' && <p>Verknüpfte Leistungen werden wieder für andere Entwürfe verfügbar. Der verworfene Entwurf bleibt einsehbar.</p>}
    </div>}
    {invoice && <div className="bill-box wide">
      <div className="bill-row"><b>{invoice.number}</b><span className="grow"/>{euro(invoice.data.total)}</div>
      {money && <div>{action==='pay'?'Noch offen':'Zu erstatten'} · {euro(amount)}</div>}
      {action==='cancel' && <p>Die Rechnung wird vollständig storniert. Ein eigener Stornobeleg verweist auf das Original.
        {invoice.paid>0 && ' Nach dem Storno bleiben '+euro(invoice.paid)+' zu erstatten.'}</p>}
      {payment && <p>{payment.kind} vom {padDate(payment.date)} · {payment.method} · {euro(payment.amount)}<br/>
        Beleg {payment.id.slice(0,8)}{payment.reference && ' · '+payment.reference}<br/>
        Die Gegenbuchung beträgt {euro(-payment.amount)}. Der ursprüngliche Eintrag bleibt erhalten.</p>}
    </div>}
    {money && <>
      <Label>Betrag (€)<Input name="amount" inputMode="decimal" defaultValue={decimal(amount)} required data-focus/></Label>
      <Label>Buchungsdatum<Input name="date" type="date" required min={earliest} max={today} defaultValue={today}/></Label>
      <Label>Zahlungsart<NativeSelect name="method">{methods.map(m=><option key={m}>{m}</option>)}</NativeSelect></Label>
      <Label>Referenz (optional)<Input name="reference" maxLength={120}/></Label>
    </>}
    {['correct','cancel','refund'].includes(action) && <Label className="wide">Begründung
      <Textarea name="reason" maxLength={600} required rows={3} data-focus={!money || undefined}/></Label>}
    {(money || payment || action==='cancel') && <small className="wide">
      {action==='pay'?'Die Referenz erscheint':action==='refund'?'Referenz und Begründung erscheinen':'Die Begründung erscheint'} auf dem PDF-Beleg.
      {' '}Die Buchung wird lokal dokumentiert und löst keine Banktransaktion aus.
    </small>}
    <Label className="checkbox wide"><NativeCheckbox required/>
      {action==='issue'?'Empfänger, Leistungen, Gebühren, Steuerangaben und Betrag geprüft':
        action==='discard'?'Diesen Entwurf verwerfen':action==='cancel'?'Storno und Zahlungsstand geprüft':
        action==='correct'?'Gegenbuchung geprüft':'Betrag und Zahlungsweg geprüft'}
    </Label>
  </BillingDialog>
}

export function RecordDetails({record,write,edit,book,download,busy}:{
  record:Draft|Invoice,write:(form:string)=>boolean,edit:()=>void,book:(booking:Booking)=>void,
  download?:DownloadDocument,busy:boolean,
}) {
  const invoice='number' in record ? record : undefined
  const draft='root' in record ? record : undefined
  const cancellation=invoice?.cancellation
  const active=draft?.status==='Entwurf'
  const corrected=new Set(invoice?.payments.map(p=>p.corrects))
  return <Card as="article" className="bill-detail">
    <header className="bill-row">
      <h3>{invoice?.number ?? 'Entwurf · Version '+draft!.revision}</h3>
      <BillStatus record={record}/>
      {invoice?.overdue && <Badge variant="orange">Überfällig</Badge>}
      <span className="grow"/>
      <b>{euro(record.data.total)}</b>
    </header>
    <small>{invoice ? padDate(invoice.date):formatTimestamp(draft!.createdAt)} · {record.authorName}</small>
    {invoice && <dl className="bill-balance">
      <div><dt>Zahlungsziel</dt><dd>{padDate(invoice.data.due)}</dd></div>
      <div><dt>Bezahlt</dt><dd>{euro(invoice.paid)}</dd></div>
      <div><dt>{cancellation?'Zu erstatten':'Offen'}</dt><dd>{euro(Math.abs(invoice.balance))}</dd></div>
    </dl>}
    {invoice && cancellation && <div className="bill-box">
      <b>Storno {cancellation.number} · {padDate(cancellation.date)} · {euro(-invoice.data.total)}</b>
      <p className="pre">{cancellation.reason}</p>
    </div>}
    <div className="bill-row bill-actions">
      {draft && active && <>
        {write('invoice') && <Button onPress={()=>book({action:'issue',draft})}><ReceiptText/>Rechnung ausstellen</Button>}
        {write('draft') && <>
          <Button variant="outline" onPress={edit}><FilePenLine/>Entwurf bearbeiten</Button>
          <Button variant="link" className="danger" onPress={()=>book({action:'discard',draft})}>Entwurf verwerfen</Button>
        </>}
      </>}
      {invoice && <>
        {write('payment') && invoice.balance!==0 && <Button
          onPress={()=>book({action:cancellation?'refund':'pay',invoice})}><WalletCards/>{cancellation?'Erstattung erfassen':'Zahlung erfassen'}</Button>}
        {download && <>
          <Button variant="outline" isDisabled={busy} onPress={()=>download(invoice.id,invoice.number)}><Download/>Rechnung als PDF</Button>
          {cancellation && <Button variant="outline" isDisabled={busy} onPress={()=>download(cancellation.id,cancellation.number)}><Download/>Storno als PDF</Button>}
        </>}
        {cancellation && write('draft') && <Button variant="outline" onPress={edit}><RotateCcw/>Neu berechnen</Button>}
        {!cancellation && write('cancellation') && <Button variant="link" className="danger" onPress={()=>book({action:'cancel',invoice})}>Rechnung stornieren</Button>}
      </>}
    </div>
    {invoice && invoice.payments.length>0 && <section className="bill-transactions">
      <h3>Buchungen</h3>
      {invoice.payments.map(p=>{
        const reversed=corrected.has(p.id)
        const remaining=invoice.paid-p.amount
        return <div className="bill-payment" key={p.id}>
          <div className="bill-row">
            <b>{p.kind}</b>
            {reversed && <Badge>Korrigiert</Badge>}
            <small>{padDate(p.date)} · {p.method} · {p.authorName}</small>
            <span className="grow"/>
            <b>{euro(p.amount)}</b>
          </div>
          <small>Beleg {p.id.slice(0,8)}{p.corrects && ' · Zu Beleg '+p.corrects.slice(0,8)}{p.reference && ' · '+p.reference}</small>
          {p.reason && <p className="pre">{p.reason}</p>}
          <div className="bill-row">
            {download && <Button variant="link" isDisabled={busy} onPress={()=>download(p.id,'Beleg-'+p.id.slice(0,8))}>Beleg als PDF</Button>}
            {!reversed && !p.corrects && write('payment') && (remaining<0 || remaining>invoice.data.total
              ? <small>Für eine Korrektur zuerst die davon abhängige Buchung korrigieren.</small>
              : <Button variant="link" onPress={()=>book({action:'correct',invoice,payment:p})}>Buchung korrigieren</Button>)}
          </div>
        </div>
      })}
    </section>}
    <BillSummary data={record.data}/>
    {invoice && download && <small>Heruntergeladene PDFs sind unverschlüsselt.</small>}
  </Card>
}
