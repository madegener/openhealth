import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, FormActions, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { useState } from 'react'
import { ClipboardCheck, TriangleAlert } from 'lucide-react'
import type { Amendment } from '../../shared/archive'
import type { ModuleEntry, ModuleInfo } from '../../shared/modules'
import type { Appointment, Patient, User } from '../../shared/types'
import type { SeriesState, WorkItem } from '../../shared/series'
import type { Practice } from '../../shared/practice'
import { calendarDate } from '../../shared/dates'
import { Actions, api, formatTimestamp, fullName, Loading, Modal, padDate, useAction, useQuery } from './common'
import { Progress, Exceptions } from './SeriesWorklist'

export type EntryDialog =
  | {form:'series'|'plan'|'interim'|'report'|'finish'|'stop'}
  | {form:'proof',session:ModuleEntry}
  | {form:'session',appointment?:Appointment}

const labels = {
  series:['Neue Verordnung','Verordnung speichern'],
  session:['Sitzung dokumentieren','Sitzung speichern'],
  plan:['Übungsplan','Übungsplan speichern'],
  interim:['Zwischenbefund','Zwischenbefund speichern'],
  report:['Bericht','Bericht speichern'],
  proof:['Nachweis ergänzen','Nachweis bestätigen'],
  finish:['Serie abschließen','Abschluss bestätigen'],
  stop:['Serie abbrechen','Abbruch bestätigen'],
}

type Summary=Omit<WorkItem,'patient'>
export interface Case {
  series:ModuleEntry
  entries:ModuleEntry[]
  appointments:Appointment[]
  summary:Summary
  sessions:ModuleEntry[]
  proofs:Map<string,ModuleEntry>
  report?:ModuleEntry
}

export function evidenceLabel(entry:ModuleEntry,proofs:Case['proofs']) {
  if(entry.values.review) return 'Zusätzlich'
  if(!entry.values.appointment && !proofs.get(entry.id)?.values.appointment) return 'Ohne Terminbezug'
  if(entry.values.evidence==='Bestätigt' || proofs.has(entry.id)) return 'Bestätigt'
  return 'Nachweis fehlt'
}

export function appointmentLabel(a:Appointment) {
  return padDate(a.date)+' · '+a.start+'–'+a.end
}

function Ledger({record,users,changes,module}:{record:Case,users:User[],changes:Amendment[],module:ModuleInfo}) {
  const {summary,sessions,appointments,proofs}=record
  const byId=new Map(appointments.map(a=>[a.id,a]))
  const entries=new Map([record.series,...record.entries].map(e=>[e.id,e]))
  const amendments=changes.filter(a=>entries.has(a.entryId))
  const rows=sessions.map(e=>({entry:e,appointment:byId.get(String(e.values.appointment ?? proofs.get(e.id)?.values.appointment))}))
    .sort((a,b)=>(a.appointment?.date ?? String(a.entry.values.date)).localeCompare(b.appointment?.date ?? String(b.entry.values.date)) ||
      (a.appointment?.start ?? '').localeCompare(b.appointment?.start ?? ''))
  return <section className="wide series-ledger">
    <div className="series-tools">
      <h3><ClipboardCheck size={17}/>Leistungsliste</h3>
      <Progress item={summary}/>
    </div>
    <div className="series-badges"><Exceptions item={summary}/></div>
    {rows.length>0 ? <ol>{rows.map(({entry,appointment})=>{
      const label=evidenceLabel(entry,proofs)
      const person=users.find(u=>u.id===appointment?.userId)
      return <li key={entry.id}>
        <div>
          <b>{appointment ? appointmentLabel(appointment) : padDate(String(entry.values.date))}</b>
          <small>{person?.name ?? 'Behandlungsperson nicht im Team'} · {record.series.values.treatment}</small>
        </div>
        <Badge className={label==='Bestätigt'?'green':'orange'}>{label}</Badge>
      </li>
    })}</ol> : <small>Noch keine dokumentierten Sitzungen.</small>}
    {amendments.length>0 && <Disclosure className="series-amendments" open>
      <DisclosureTrigger>Nachträge und Berichtigungen ({amendments.length})</DisclosureTrigger>
      {amendments.map(a=>{
        const entry=entries.get(a.entryId)!
        return <div key={a.id} className="record-change">
          <small><b>{a.kind==='correction'?'Berichtigung':'Nachtrag'}</b> · {a.authorName} · {formatTimestamp(a.createdAt)}</small>
          <small>{module.forms.find(f=>f.id===entry.formId)?.name} · {entry.values.date?padDate(String(entry.values.date)):formatTimestamp(entry.createdAt)}</small>
          <p className="pre">{a.content}</p>
          <small>Grund · {a.reason}</small>
        </div>
      })}
    </Disclosure>}
    {summary.planned>0 && <p className="series-attention">Bitte vor dem Beenden alle offenen Termine dokumentieren oder absagen.</p>}
  </section>
}

function OrderFields({module,clinical}:{module:ModuleInfo,clinical:boolean}) {
  const fields=module.forms.find(f=>f.id==='series')!.fields
  const treatment=fields.find(f=>f.id==='treatment')
  const units=fields.find(f=>f.id==='units')
  return <>
    <Label className="wide">{fields.find(f=>f.id==='title')?.label}<Input name="title" data-focus required maxLength={500}
      placeholder="Kurze Bezeichnung ohne Befund"/></Label>
    <Label>Verordnung vom<Input name="prescribed" type="date" required min="0001-01-01" max={calendarDate()} defaultValue={calendarDate()}/></Label>
    <Label>{units?.label}<Input name="units" type="number" step={1} required
      min={units?.type==='number'?units.min:1} max={units?.type==='number'?units.max:999}/></Label>
    <Label className="wide">{treatment?.label ?? 'Leistung'}
      <NativeSelect name="treatment" required defaultValue="">
        <option value="" disabled>Bitte auswählen</option>
        {treatment?.type==='select' && treatment.options.map(value=><option key={value}>{value}</option>)}
      </NativeSelect>
    </Label>
    <Label>Verordnungsnummer (optional)<Input name="number" maxLength={500}/></Label>
    <Label>Ausgestellt von (optional)<Input name="issuer" maxLength={500}/></Label>
    {clinical && <Label className="wide">Therapieziel (optional)<Textarea name="goal" rows={2} maxLength={10000}/></Label>}
    <small className="wide">Planungsangaben sind für den Empfang sichtbar. Keine klinischen Angaben in Bezeichnung oder Verordnungsnummer eintragen.</small>
    <Label className="wide practice-check"><NativeCheckbox name="checked" required/>
      Name, Geburtsdatum und Verordnung abgeglichen</Label>
  </>
}

function Notes({module,practice,title}:{module:ModuleInfo,practice:Practice,title:string}) {
  const [text,change]=useState('')
  const templates=[...(module.series?.templates ?? []),...practice.templates.map(t=>({name:t.name,notes:t.text}))]
  return <div className="wide series-notes">
    <div className="series-tools">
      <Label htmlFor="series-text">{title}</Label>
      {!!templates.length && <NativeSelect aria-label="Textvorlage" value="" onChange={event=>{
        if (!event.target.value) return
        const insert=templates[Number(event.target.value)].notes
        change([text,insert].filter(Boolean).join('\n\n'))
      }}>
        <option value="">Vorlage einfügen …</option>
        {templates.map((t,i)=><option key={i} value={i} disabled={text.length+t.notes.length+(text?2:0)>10000}>{t.name}</option>)}
      </NativeSelect>}
    </div>
    <Textarea id="series-text" rows={4} required name="notes" value={text} onChange={e=>change(e.target.value)} maxLength={10000}/>
  </div>
}

type Props = {
  dialog:EntryDialog
  record?:Case
  module:ModuleInfo
  patient:Patient
  practice:Practice
  users:User[]
  clinical:SeriesState['clinical']
  path:string
  close:()=>void
  saved:(message:string,id:string)=>void
}

export function SeriesEditor({dialog,record,module,patient,practice,users,clinical,path,close,saved}:Props) {
  const action=useAction()
  const [dirty,mark]=useState(false)
  const [discard,ask]=useState(false)
  function cancel(){
    if (action.busy) return
    if (dirty && !discard) return ask(true)
    close()
  }
  const {form}=dialog
  const [title,submit]=labels[form]
  const end=form==='finish' || form==='stop'
  const reviewing=end || form==='report'
  const changes=useQuery<Amendment[]>(reviewing?'/patients/'+patient.id+'/amendments?moduleId='+module.id:null)
  const summary=record?.summary
  const today=calendarDate()
  const reconcile=dialog.form==='proof' && !dialog.session.values.appointment
  const chooseAppointment=form==='session' || reconcile
  const appointments=(record?.appointments ?? []).filter(a=>!a.cancelledAt && !a.locked && a.date<=today &&
    a.date>=String(record?.series.values.prescribed) && (!reconcile || a.date===dialog.session.values.date))
  const extra=summary && summary.confirmed+summary.missing>=summary.units
  const [appointmentId,pick]=useState(dialog.form==='session' ? dialog.appointment?.id : undefined)
  const appointment=appointments.find(a=>a.id===appointmentId)
  const latest=record?.entries.filter(e=>['session','plan','interim'].includes(e.formId)).map(e=>String(e.values.date)).sort().at(-1)
  const reportRequired=!!module.series?.requireReport
  const ready=(!reviewing || !!changes.data) && (!end || !!summary && summary.planned===0 && (form==='stop' ||
    ((!reportRequired || !!record?.report) && summary.confirmed===summary.units && !summary.missing)))
  return <Modal title={title} className="series-editor" onClose={cancel}>
    <Form layout="grid" autoComplete="off" inert={action.busy}
      onChange={()=>{mark(true);ask(false)}} onSubmit={action.submit(async data=>{
        if (!ready) return
        const values:ModuleEntry['values']={}
        for (const [field,raw] of data) {
          const value=String(raw).trim()
          if (field==='checked' || !value) continue
          values[field]=field==='units' ? Number(value) : value
        }
        if (form!=='series' && record) values.series=record.series.id
        if (dialog.form==='proof') values.session=dialog.session.id
        if (chooseAppointment) {
          if (!appointment) throw new Error('Bitte einen offenen Termin wählen.')
          values.appointmentRevision=appointment.revision
          if (form==='session') values.date=appointment.date
        }
        if (end && record) {
          values.kind=form==='finish'?'Abgeschlossen':'Abgebrochen'
          values.checked=record.summary.confirmed
          if (form==='finish' && record.report) values.report=record.report.id
        }
        const order=form==='series' && !clinical
        const result=await api<{id:string}>(path+(order?'/series':'/entries'),'POST',order?values:{formId:end?'close':form,values})
        saved(form==='series'?'Verordnung gespeichert':form==='finish'?'Serie abgeschlossen':form==='stop'?'Serie abgebrochen':
          form==='proof'?'Nachweis ergänzt':form==='session'?'Sitzung gespeichert':title+' gespeichert',form==='series'?result.id:record!.series.id)
      })}>
      <div className="wide series-identity">
        <b>{fullName(patient)} · {padDate(patient.birthDate)}</b>
        {record && form!=='series' && <small>{record.series.values.title} · {padDate(summary!.prescribed)} · {record.series.id.slice(0,8)}</small>}
      </div>
      {form==='series' && <OrderFields module={module} clinical={clinical}/>}
      {chooseAppointment && record && <>
        <Label className="wide">Termin
          <NativeSelect name="appointment" required data-focus value={appointmentId ?? ''} onChange={e=>pick(e.target.value)}>
            <option value="" disabled>Offenen Termin auswählen</option>
            {appointments.map(a=><option key={a.id} value={a.id}>{appointmentLabel(a)} · {users.find(u=>u.id===a.userId)?.name}
              {a.room?' · '+a.room:''}{a.replacesId?' · Ersatztermin':''}</option>)}
          </NativeSelect>
        </Label>
        {!appointments.length && <small className="wide">{reconcile?
          'Bitte zuerst einen freien Termin für den Behandlungstag in dieser Serie planen.':
          'Zuerst einen offenen Termin in dieser Serie planen. Die Dokumentation ist ab dem Behandlungstag möglich.'}</small>}
      </>}
      {form==='session' && record && appointments.length>0 && <>
        {extra && <div className="wide series-attention">
          <strong><TriangleAlert size={16}/>Einheiten ausgeschöpft</strong>
          <p>Dieser zusätzliche Kontakt wird dokumentiert und bleibt außerhalb der Zählung. Bitte Anlass und Zuordnung prüfen.</p>
          <Label>Grund für den zusätzlichen Kontakt<Textarea rows={2} name="review" maxLength={500} required/></Label>
        </div>}
        <Label className="wide">Ziel der Sitzung (optional)<Textarea name="goal" maxLength={10000} rows={2}/></Label>
        <Notes module={module} practice={practice} title="Behandlungsverlauf"/>
        <Label className="wide">Übungen für zu Hause (optional)<Textarea name="exercises" rows={2} maxLength={10000}/></Label>
        <Label className="wide">Leistungsnachweis
          <NativeSelect required name="evidence" defaultValue="">
            <option value="" disabled>Bitte auswählen</option>
            <option value="Bestätigt">Bestätigt</option><option value="Offen">Offen</option>
          </NativeSelect>
        </Label>
        {!extra && <small className="wide">Eine Sitzung zählt erst nach Bestätigung des Nachweises. Offene Nachweise können Sie später ergänzen.</small>}
      </>}
      {dialog.form==='proof' && (!reconcile || appointments.length>0) && <>
        <div className="wide series-attention">
          <strong>Sitzung vom {padDate(String(dialog.session.values.date))}</strong>
          <p className="pre">{dialog.session.values.notes}</p>
          <small>{dialog.session.authorName} · {formatTimestamp(dialog.session.createdAt)}</small>
        </div>
        <Label className="wide">Nachweisvermerk<Textarea data-focus required rows={3} name="notes" maxLength={10000}/></Label>
        <Label className="wide practice-check"><NativeCheckbox name="checked" required/>Leistung geprüft und Nachweis liegt vor</Label>
      </>}
      {record && reviewing && (changes.data ? <Ledger record={record} users={users} changes={changes.data} module={module}/> :
        <div className="wide"><Loading error={changes.error}/></div>)}
      {record && (form==='plan' || form==='interim' || (form==='report' && changes.data)) && <>
        <Label className="wide">Datum<Input data-focus required type="date" name="date" defaultValue={today}
          min={form==='report' && latest ? latest : record.summary.prescribed} max={today}/></Label>
        {form==='plan' ? <>
          <Label className="wide">Individueller Übungsplan<Textarea name="exercises" rows={5} required maxLength={10000}/></Label>
          <Label className="wide">Häufigkeit (optional)<Input name="frequency" maxLength={500}/></Label>
        </> : <Notes module={module} practice={practice} title={form==='interim'?'Zwischenbefund':'Berichtstext'}/>}
      </>}
      {end && record && changes.data && <>
        {form==='finish' && (record.report ? <div className="wide series-report">
          <b>Bericht vom {padDate(String(record.report.values.date))}</b>
          <p className="pre">{record.report.values.notes}</p>
          <small>{record.report.authorName} · {formatTimestamp(record.report.createdAt)}</small>
        </div> : reportRequired && <p className="wide series-attention">Bitte zuerst einen aktuellen Bericht zum Verlauf speichern.</p>)}
        {form==='finish' && (record.summary.confirmed!==record.summary.units || record.summary.missing>0) &&
          <p className="wide series-attention">Für den Abschluss müssen alle verordneten Einheiten bestätigt sein.</p>}
        {form==='stop' && ready && <Label className="wide">Abbruchgrund<Textarea required name="reason" maxLength={500} rows={3}/></Label>}
        {ready && <Label className="wide practice-check">
          <NativeCheckbox required name="checked"/>{form==='stop'?'Leistungsliste geprüft und Abbruch bestätigt':record.report?'Bericht und Leistungsliste abgeglichen':'Leistungsliste abgeglichen'}
        </Label>}
        <small className="wide">Die Serie wird beendet. Berichtigungen bleiben möglich. Es wird nichts versendet.</small>
      </>}
      {discard && <div role="alert" className="wide series-attention">Eingaben verwerfen? Zum Verwerfen erneut abbrechen.</div>}
      {ready && (!chooseAppointment||appointments.length>0)
        ? <Actions action={action} onClose={cancel} label={submit}/>
        : <FormActions><span/><Button variant="outline" type="button" onPress={cancel}>Zurück</Button></FormActions>}
    </Form>
  </Modal>
}
