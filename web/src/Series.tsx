import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SectionHeader } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Label } from '@/components/ui/field'
import { ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { useEffect, useRef, useState } from 'react'
import {
  CalendarPlus, Check, ChevronDown, ClipboardList, FileCheck2, FilePenLine, FileText,
  ListChecks, NotebookPen, Plus, RefreshCw, Repeat2,
} from 'lucide-react'
import { can } from '../../shared/access'
import { calendarDate } from '../../shared/dates'
import { featureEnabled } from '../../shared/features'
import { formPermission } from '../../shared/permissions'
import { seriesSummary, type SeriesState } from '../../shared/series'
import type { ModuleEntry, ModuleInfo } from '../../shared/modules'
import type { Practice } from '../../shared/practice'
import type { Appointment, Patient, User } from '../../shared/types'
import { Empty, formatTimestamp, Loading, padDate, statusLabels, useQuery } from './common'
import { RecordHistory, useAmendments } from './RecordHistory'
import { SeriesBooking } from './SeriesBooking'
import { appointmentLabel, evidenceLabel, SeriesEditor, type Case, type EntryDialog } from './SeriesEditor'
import { Progress, Exceptions } from './SeriesWorklist'
import { SeriesExercises } from './SeriesExercises'
import { SeriesVoice } from './SeriesVoice'
import './series.css'

export { SeriesWorklist } from './SeriesWorklist'

interface Props {
  me:User
  module:ModuleInfo
  patient:Patient
  practice:Practice
  users:User[]
  initialId?:string
  replacementId?:string
  refresh:()=>void
  revision:number
}
type Booking={form:'booking',appointment?:Appointment,replaces?:Appointment}
type Dialog=EntryDialog|Booking
type OpenDialog={action:Dialog,record?:Case}
type Controls={
  record:Case
  show:(dialog:Dialog)=>void
  write:(form:string)=>boolean
  manage:boolean
  users:User[]
}

function readCase(series:ModuleEntry,state:SeriesState):Case {
  const entries=state.entries.filter(e=>e.values.series===series.id)
  const appointments=state.appointments.filter(a=>a.seriesId===series.id)
  const sessions=entries.filter(e=>e.formId==='session')
  const proofs=new Map(entries.filter(e=>e.formId==='proof').map(e=>[String(e.values.session),e]))
  // Entries arrive newest first. Further documentation requires a new report.
  const current=entries.find(e=>['session','plan','interim','report'].includes(e.formId))
  return {series,entries,appointments,sessions,proofs,report:current?.formId==='report'?current:undefined,
    summary:seriesSummary(series,entries,appointments)}
}

export function SeriesTab(props:Props) {
  return <SeriesRecord key={props.patient.id+'/'+props.module.id+'/'+props.initialId} {...props}/>
}

function SeriesRecord({module,me,patient,initialId,replacementId,practice,users,refresh,revision}:Props) {
  const path='/modules/'+module.id+'/patients/'+patient.id
  const {data,error}=useQuery<SeriesState>(path+'/series',revision)
  const [picked,select]=useState(initialId)
  const [editor,setEditor]=useState<OpenDialog>()
  const [message,notify]=useState('')
  const close=()=>setEditor(undefined)
  function saved(message:string,id:string) {
    close()
    select(id)
    notify(message)
    refresh()
  }
  const manage=can(me,'core.calendar.manage')
  const plan=can(me,module.id+'.series.schedule') && manage
  const write=(form:string)=>!!data?.clinical && can(me,'core.records.write') &&
    module.permissions.includes('entries:write') && can(me,formPermission(module.id,form,'write'))
  const intake=write('series') || plan
  const orders=data?.entries.filter(e=>e.formId==='series') ?? []
  const closed=new Set(data?.entries.filter(e=>e.formId==='close').map(e=>e.values.series))
  const selected=picked ? orders.find(s=>s.id===picked) : orders.find(s=>!closed.has(s.id)) ?? orders[0]
  const record=selected && data && readCase(selected,data)
  const active=record?.summary.status==='Offen'
  const pending=useRef(replacementId)
  useEffect(()=>{
    if (!pending.current || !data) return
    const id=pending.current
    pending.current=undefined
    const replaces=record?.appointments.find(a=>a.id===id && a.cancelledAt)
    if (plan && active && record && replaces && !record.appointments.some(a=>a.replacesId===id)) {
      setEditor({action:{form:'booking',replaces},record})
    } else notify('Die Absage ist nicht mehr offen. Bitte erneut prüfen.')
  },[data,record,plan,active])
  const dialog=editor?.action
  const target=editor?.record
  function show(action:Dialog) {
    // Keep the exact series and appointment revisions that the operator
    // chose, even if a background refresh changes the list's first row.
    if (record) select(record.series.id)
    setEditor({action,record})
  }
  return <section className="series">
    <SectionHeader>
      <h2>{module.name}</h2>
      <div className="record-buttons">
        {message && <small className="series-success" role="status"><Check size={16}/>{message}</small>}
        <Button variant="outline" className="square" title="Aktualisieren" aria-label="Serie aktualisieren" onPress={()=>{notify('');refresh()}}><RefreshCw/></Button>
        {data && intake && <Button variant={record ? 'outline' : 'default'} onPress={()=>show({form:'series'})}>
          <Plus/>Verordnung anlegen
        </Button>}
      </div>
    </SectionHeader>
    {!data ? <Loading error={error}/> : !orders.length ? <Empty icon={ClipboardList}>Noch keine Verordnung für diese Person.</Empty> :
      <>
        <div className="series-order">
          <div className="series-overview">
            <Label>Verordnung
              <NativeSelect aria-label="Verordnung auswählen" value={selected?.id ?? ''} onChange={event=>{select(event.target.value);notify('')}}>
                {!selected && <option value="" disabled>Bitte Verordnung wählen</option>}
                {orders.map(s=><option key={s.id} value={s.id}>
                  {s.values.title} · {padDate(String(s.values.prescribed))} · {s.values.number ? s.values.number+' · ' : ''}{s.id.slice(0,8)}{closed.has(s.id)?' · Beendet':''}
                </option>)}
              </NativeSelect>
            </Label>
            {record && <>
              <div><small>Leistung</small><b>{record.series.values.treatment}</b></div>
              {data.clinical ? <Progress item={record.summary}/> : <div><small>Verordnet</small><b>{record.summary.units} Einheiten</b></div>}
              <Badge className={active?'blue':record.summary.status==='Abgeschlossen'?'green':''}>{record.summary.status}</Badge>
            </>}
          </div>
          {record && <>
            <div className="series-badges">
              {data.clinical && <Exceptions item={record.summary}/>}
              {record.series.values.number && <small>Nr. {record.series.values.number}</small>}
              {record.series.values.issuer && <small>{record.series.values.issuer}</small>}
              <small>Kennung {record.series.id.slice(0,8)}</small>
            </div>
            {data.clinical && record.series.values.goal && <p className="pre"><b>Therapieziel</b> · {record.series.values.goal}</p>}
          </>}
        </div>
        {record ? <>
          {data.clinical && active && <div className="series-toolbar">
            {manage && write('session') && <Button onPress={()=>show({form:'session'})}><NotebookPen/>Sitzung dokumentieren</Button>}
            {write('plan') && <Button variant="outline" onPress={()=>show({form:'plan'})}><ListChecks/>Übungsplan</Button>}
            {write('interim') && <Button variant="outline" onPress={()=>show({form:'interim'})}><FilePenLine/>Zwischenbefund</Button>}
            {write('report') && <Button variant="outline" onPress={()=>show({form:'report'})}><FileText/>Bericht</Button>}
            {write('close') && <Button variant="outline" onPress={()=>show({form:'finish'})}><FileCheck2/>Serie abschließen</Button>}
          </div>}
          {data.clinical && featureEnabled(me,'exercises') && <SeriesExercises key={'exercises/'+record.series.id}
            path={path+'/series/'+record.series.id+'/exercises'} record={record} patient={patient}
            patientApp={featureEnabled(me,'patientApp')}
            writable={write('plan')} canRelease={write('plan') && !me.coverageOnly} revision={revision} refresh={refresh}/>}
          {data.clinical && featureEnabled(me,'voice') && <SeriesVoice key={'voice/'+record.series.id}
            path={path+'/series/'+record.series.id+'/voice'} record={record} me={me}
            writable={write('session')} revision={revision} refresh={refresh}/>}
          <div key={record.series.id} className={'series-sections'+(data.clinical?' clinical':'')}>
            <Appointments record={record} users={users} plan={plan && active} show={show} write={write} manage={manage} clinical={data.clinical}/>
            {data.clinical && <History record={record} module={module} patient={patient} revision={revision}
              show={show} write={write} manage={manage} saved={()=>saved('Änderung gespeichert',record.series.id)}/>}
          </div>
          {active && write('close') && <Button variant="link" className="danger series-stop" onPress={()=>show({form:'stop'})}>Serie abbrechen</Button>}
        </> : <p role="status" className="hint">Die ausgewählte Verordnung ist noch nicht verfügbar. Bitte aktualisieren.</p>}
      </>}
    {dialog?.form==='booking' && target && <SeriesBooking practice={practice} patient={patient} users={users}
      seriesId={target.series.id} appointmentType={module.series!.appointmentType} appointment={dialog.appointment} replaces={dialog.replaces}
      close={close} saved={()=>saved('Planung gespeichert',target.series.id)}/>}
    {dialog && dialog.form!=='booking' && data && <SeriesEditor dialog={dialog} module={module}
      record={target} users={users} patient={patient} practice={practice} path={path}
      clinical={data.clinical && (dialog.form!=='series' || write('series'))} close={close} saved={saved}/>}
  </section>
}

function Appointments({record,users,plan,show,write,manage,clinical}:Controls & {plan:boolean,clinical:boolean}) {
  const {appointments,summary,proofs,sessions}=record
  const byId=new Map(appointments.map(a=>[a.id,a]))
  const replaces=new Map(appointments.filter(a=>a.replacesId).map(a=>[a.replacesId,a]))
  const staff=new Map(users.map(u=>[u.id,u.name]))
  const links=new Map(sessions.map(e=>[e.values.appointment ?? proofs.get(e.id)?.values.appointment,e]))
  const today=calendarDate()
  return <section>
    <div className="series-tools">
      <h3>Termine <small>({appointments.length})</small></h3>
      {plan && <Button variant={clinical ? 'outline' : 'default'} onPress={()=>show({form:'booking'})}><CalendarPlus/>Termine planen</Button>}
    </div>
    {!appointments.length ? <Empty icon={CalendarPlus}>Noch keine Termine geplant.</Empty> :
      <ItemGroup as="ol" className="series-appointments">{appointments.map(a=>{
        const linked=links.get(a.id)
        const extra=a.replacesId && byId.get(a.replacesId)
        const replacement=replaces.get(a.id)
        const booked=a.locked || !!linked
        const editable=!a.cancelledAt && !booked
        const available=editable && today>=a.date && a.date>=summary.prescribed
        const evidence=linked && evidenceLabel(linked,proofs)
        const status=a.cancelledAt?'Abgesagt':evidence ?? (booked?'Dokumentiert':statusLabels[a.status])
        const tone=a.cancelledAt?'':evidence==='Bestätigt'?'green':evidence?'orange':'blue'
        return <li key={a.id} className={a.cancelledAt?'series-cancelled':''}>
          <div className="series-tools">
            <b>{appointmentLabel(a)}</b>
            <Badge className={tone}>{status}</Badge>
          </div>
          <small>{staff.get(a.userId) ?? 'Ehemaliges Teammitglied'}{a.room?' · '+a.room:''}</small>
          {extra && <small className="series-reference"><Repeat2 size={14}/>Ersatz für {appointmentLabel(extra)}</small>}
          {a.cancelledAt && <Disclosure>
            <DisclosureTrigger>Absage vom {formatTimestamp(a.cancelledAt)}</DisclosureTrigger>
            <p className="pre">{a.cancellationReason}</p>
            {replacement && <small>Ersatz am {appointmentLabel(replacement)}</small>}
          </Disclosure>}
          <div className="series-row-actions">
            {available && manage && write('session') && summary.status==='Offen' &&
              <Button variant="link" onPress={()=>show({form:'session',appointment:a})}>Dokumentieren</Button>}
            {plan && editable && <Button variant="link" onPress={()=>show({form:'booking',appointment:a})}>Bearbeiten</Button>}
            {plan && a.cancelledAt && !replacement && <Button variant="link" onPress={()=>show({form:'booking',replaces:a})}>Ersatztermin</Button>}
            {linked && <Button variant="link" onPress={()=>{
              const element=document.getElementById('series-'+linked.id) as HTMLDetailsElement|null
              if(element){element.open=true;element.querySelector('summary')?.focus()}
            }}>Zur Sitzung</Button>}
          </div>
        </li>
      })}</ItemGroup>}
  </section>
}

interface HistoryProps extends Omit<Controls,'users'> {
  module:ModuleInfo
  patient:Patient
  revision:number
  saved:()=>void
}

function History({record,module,patient,revision,show,write,manage,saved}:HistoryProps) {
  const changes=useAmendments(patient,revision,module.id)
  const {proofs,series,summary}=record
  const forms=new Map(module.forms.map(f=>[f.id,f]))
  const entries=[...record.entries.filter(e=>e.formId!=='proof'),series]
  const byId=new Map(record.appointments.map(a=>[a.id,a]))
  const editable=summary.status==='Offen'
  function history(e:ModuleEntry) {
    return <RecordHistory patient={patient} entry={e} moduleId={module.id}
      label={forms.get(e.formId)!.name+' · '+String(e.values.date ?? e.values.title ?? e.values.kind ?? series.values.title)}
      changes={changes.forEntry(e.id)} writable={write(e.formId)} saved={saved}/>
  }
  return <section>
    <div className="series-tools"><h3>Verlauf</h3><small>{summary.confirmed} bestätigt · {summary.planned} offen</small></div>
    {!changes.data ? <Loading error={changes.error}/> : <ItemGroup className="series-history">
      {entries.map((e,index)=>{
        const form=forms.get(e.formId)!
        const proof=proofs.get(e.id)
        const session=form.id==='session'
        const evidence=session && evidenceLabel(e,proofs)
        const missed=session && !proof && !e.values.review && e.values.evidence!=='Bestätigt'
        const appointment=byId.get(String(e.values.appointment ?? proof?.values.appointment))
        const date=e.values.date || e.values.prescribed
        const dateText=date?padDate(String(date)):formatTimestamp(e.createdAt)
        const amendments=changes.forEntry(e.id).length+(proof?changes.forEntry(proof.id).length:0)
        return <Disclosure key={e.id} id={'series-'+e.id} open={index===0 || missed}>
          <DisclosureTrigger>
            <span>
              <b>{form.id==='close'?e.values.kind:form.name} · {appointment?appointmentLabel(appointment):dateText}</b>
              <small>{e.authorName} · {formatTimestamp(e.createdAt)}</small>
              {(evidence || amendments>0) && <span className="series-badges">
                {evidence && <Badge className={evidence==='Bestätigt'?'green':'orange'}>{evidence}</Badge>}
                {amendments>0 && <Badge variant="blue">{amendments===1?'1 Änderung':amendments+' Änderungen'}</Badge>}
              </span>}
            </span>
            <ChevronDown size={16}/>
          </DisclosureTrigger>
          <div className="series-detail">
            <dl>{form.fields.map(field=>{
              const value=e.values[field.id]
              if (value===undefined || field.type==='reference' || ['date','appointment','appointmentRevision','kind'].includes(field.id)) return null
              return <div key={field.id}><dt>{field.label}</dt><dd className="pre">{field.type==='date'?padDate(String(value)):value}</dd></div>
            })}</dl>
            {history(e)}
            {proof && <div className="series-proof">
              <strong>Nachweis ergänzt</strong>
              <small>{proof.authorName} · {formatTimestamp(proof.createdAt)}</small>
              <p className="pre">{proof.values.notes}</p>
              {history(proof)}
            </div>}
            {missed && editable && write('proof') && (!!e.values.appointment || manage) && <div>
              <Button variant="outline" onPress={()=>show({form:'proof',session:e})}>Nachweis ergänzen</Button>
            </div>}
          </div>
        </Disclosure>
      })}
    </ItemGroup>}
  </section>
}
