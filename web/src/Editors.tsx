import { Button } from '@/components/ui/button'
import { Form, FormActions, Label } from '@/components/ui/field'
import { PopoverContent } from '@/components/ui/popover'
import { SearchInput } from '@/components/ui/search-input'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {featureEnabled} from '../../shared/features'
import { DuplicateNotice, useIdentityCheck } from './Identity'
import { useDirectory, useLookup } from './directory'
import { RevisionConflict, type Conflict } from './RevisionConflict'
import { useState, type KeyboardEvent } from 'react'
import { ArrowUpRight, Trash2, UserRoundPlus, X } from 'lucide-react'
import type { Practice } from '../../shared/practice'
import { can } from '../../shared/access'
import { appointmentTypes, type Appointment, type Patient, type PatientSummary, type User } from '../../shared/types'
import { calendarDate, clock, minutes, plusDays } from '../../shared/dates'
import { maxBookings, maxInterval, repeatDates } from '../../shared/calendar'
import './booking.css'
import { Actions, api, ApiError, Avatar, Loading, canTreat, ErrorBox, fullName, Modal, formatTimestamp, padDate, statusLabels, useAction } from './common'
import type { AppointmentDraft } from './Calendar'

type Close = {close: () => void}

export function PatientEditor({patient:initial, close, saved,open}: Close & {patient?: Patient, open?:(id:string)=>void, saved: (patient: Patient) => void}) {
  const action = useAction()
  const identity=useIdentityCheck()
  const [patient,setPatient] = useState(initial)
  const [base,setBase] = useState(initial)
  const [conflict,compare] = useState<Conflict<Patient>>()
  if (conflict && base) return <RevisionConflict versions={conflict} base={base} finish={(value,accept)=>{
    if (accept) setBase(conflict.current)
    setPatient(value)
    compare(undefined)
  }}/>
  const cancel=()=>{if(!action.busy)close()}
  return <Modal title={patient ? 'Stammdaten bearbeiten' : 'Neuer Patient'} onClose={cancel}>
    <Form layout="grid" inert={action.busy} onInput={e=>{if ((e.target as HTMLInputElement).name) identity.reset()}} onSubmit={action.submit(async fields => {
      const url = '/patients' + (patient ? '/' + patient.id : '')
      const values = Object.fromEntries(fields)
      const input = {...values,duplicateToken:identity.review?.token}
      try {
        if (!patient) return saved(await api<Patient>(url,'POST',input))
        saved(await api<Patient>(url,'PATCH',{...input,revision:patient.revision}))
      } catch (e) {
        if (identity.check(e)) return
        if (!patient || !(e instanceof ApiError && e.status===409 && e.current)) throw e
        identity.reset()
        compare({current:e.current as Patient,mine:{...patient,...values} as Patient})
      }
    })}>
      <Label>Vorname<Input data-focus required name="firstName" defaultValue={patient?.firstName} maxLength={100}/></Label>
      <Label>Nachname<Input required name="lastName" defaultValue={patient?.lastName} maxLength={100}/></Label>
      <Label>Geburtsdatum<Input type="date" name="birthDate" max={calendarDate()} required defaultValue={patient?.birthDate}/></Label>
      <Label>Versicherung<Input name="insurance" list="insurance" defaultValue={patient?.insurance} maxLength={200} placeholder="Optional"/>
        <datalist id="insurance"><option>Gesetzlich</option><option>Privat</option><option>Selbstzahler</option></datalist>
      </Label>
      <Label>Telefon<Input name="phone" type="tel" defaultValue={patient?.phone} maxLength={80}/></Label>
      <Label>E-Mail-Adresse<Input name="email" type="email" defaultValue={patient?.email} maxLength={254}/></Label>
      <Label className="wide">Anschrift<Input name="address" defaultValue={patient?.address} maxLength={500}/></Label>
      <DuplicateNotice review={identity.review} open={open}/>
      <Actions onClose={cancel} action={action} label={patient ? 'Speichern' : 'Patient anlegen'}/>
    </Form>
  </Modal>
}

function PatientChoice({select, add}: {
  select: (p: PatientSummary) => void, add?: () => void,
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const {data,error} = useDirectory(query,0,20,open)
  const matches = data?.items ?? []
  return <div className="wide patient-choice" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }}>
    <div><Label htmlFor="find-patient">Patient</Label>
      {add && <Button variant="link" type="button" onPress={add}><UserRoundPlus size={14}/>Neu anlegen</Button>}</div>
    <SearchInput id="find-patient" maxLength={120} placeholder="Name oder Geburtsdatum suchen" value={query} required
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
      onChange={e => {setQuery(e.target.value); setIndex(0); setOpen(true)}}
      onKeyDown={e => {
        if (e.key === 'Enter') {e.preventDefault(); if (matches[index]) select(matches[index])}
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          setOpen(true)
          const next = Math.max(0, Math.min(matches.length-1, index + (e.key === 'ArrowDown' ? 1 : -1)))
          setIndex(next)
          document.getElementById('opt-' + next)?.scrollIntoView({block:'nearest'})
        }
      }}/>
    {open && <PopoverContent aria-label="Patientenvorschläge" className="results">
      {matches.map((p,i) => <Button variant="plain" preventFocusOnPress type="button" key={p.id} id={'opt-' + i}
        className={index === i ? 'chosen' : ''} onPress={() => select(p)}>
        {fullName(p)} <small>{padDate(p.birthDate)}</small>
      </Button>)}
      {error && <ErrorBox message={error}/>}
      {data && !matches.length && <small>Keine Treffer</small>}
      {data && !matches.length && add && <Button variant="plain" type="button" onPress={add}><UserRoundPlus/>Neuen Patienten anlegen</Button>}
    </PopoverContent>}
  </div>
}

type EditorProps = Close & {
  draft: AppointmentDraft, practice:Practice, users: User[], me?: User, saved: (apt?: Appointment,message?:string) => void,
  openPatient?: (id:string) => void, refresh?: () => void, fixedPatient?:Patient,
}

export function AppointmentEditor(props:EditorProps) {
  const {draft,users,openPatient,close}=props
  const [replacement,replace]=useState(false)
  const lookup=useLookup(!props.fixedPatient && (draft.cancelledAt || draft.locked) && draft.patientId ? [draft.patientId] : [])
  if (draft.cancelledAt || draft.locked) {
    const patient=props.fixedPatient || lookup.data?.[0]
    if (replacement) return <BookingForm {...props} draft={{patientId:draft.patientId,userId:draft.userId,room:draft.room,
      type:draft.type,seriesId:draft.seriesId,replacesId:draft.id,date:draft.date,start:draft.start,end:draft.end}}/>
    return <Modal title={draft.cancelledAt ? 'Abgesagter Termin':'Dokumentierter Termin'} onClose={close}>
      {!patient ? <Loading error={lookup.error}/> : <div className="booking-history">
        <b>{fullName(patient)} · {padDate(patient.birthDate)}</b>
        <p>{draft.type} · {padDate(draft.date!)} · {draft.start} – {draft.end}</p>
        <p>{users.find(u=>u.id===draft.userId)?.name} {draft.room && '· '+draft.room}</p>
        {draft.notes && <p className="pre">{draft.notes}</p>}
        {draft.cancelledAt ? <>
          <small>Abgesagt am {formatTimestamp(draft.cancelledAt)} · {users.find(u=>u.id===draft.cancelledBy)?.name || 'Ehemaliges Teammitglied'}</small>
          <p className="pre">{draft.cancellationReason}</p>
        </> : <small>Zu diesem Termin liegt eine Dokumentation vor. Die Buchung bleibt unverändert.</small>}
        <FormActions>
          {openPatient && <Button variant="link" onPress={()=>openPatient(patient.id)}>Zur Akte</Button>}
          <span className="grow"/>
          <Button variant="outline" onPress={close}>Schließen</Button>
          {draft.cancelledAt && <Button onPress={()=>replace(true)}>Ersatztermin planen</Button>}
        </FormActions>
      </div>}
    </Modal>
  }
  return <BookingForm {...props}/>
}

type Frequency='single'|'weekly'|'waiting'
function BookingForm({draft:initial, users, me, practice, close, saved, openPatient, refresh, fixedPatient}:EditorProps) {
  const [draft,setDraft] = useState(initial)
  const [base,setBase] = useState(initial)
  const [conflict,compare] = useState<Conflict<Appointment>>()
  const [chosen,setPatient] = useState<PatientSummary|null|undefined>(fixedPatient)
  const reference = useLookup(chosen===undefined && draft.patientId ? [draft.patientId] : [])
  const patient = chosen===undefined ? reference.data?.[0] : chosen
  const [newPatient, setNewPatient] = useState(false)
  const [date,setDate]=useState(draft.date || calendarDate())
  const [start, setStart] = useState(draft.start || '09:00')
  const [end, setEnd] = useState(draft.end || clock(Math.min(1439, minutes(start) + 30)))
  const [confirm, setConfirm] = useState<'cancel'|'delete'>()
  const [frequency,setFrequency]=useState<Frequency>(initial.addWait?'waiting':'single')
  const [intervalWeeks,interval]=useState('1')
  const [count,total]=useState('6')
  const [until,setUntil]=useState(plusDays(date,28))
  const waiting=frequency==='waiting'
  const weekly=frequency==='weekly'
  const fromList=initial.waiting
  const fixed=!!(fixedPatient || draft.seriesId || draft.replacesId || fromList)
  const flexible=!draft.id && !draft.replacesId && !fromList
  const preview=weekly && date && Number.isInteger(+count) && +count>=2 && +count<=maxBookings &&
    Number.isInteger(+intervalWeeks) && +intervalWeeks>=1 && +intervalWeeks<=maxInterval
    ? repeatDates(date,+count,+intervalWeeks) : []
  const [notes,setNotes] = useState<Record<string,string>>(
    initial.patientId ? {[initial.patientId]:initial.notes ?? ''} : {})
  const action = useAction()
  const dismiss=()=>{if(!action.busy)close()}
  const url = '/appointments' + (draft.id ? '/' + draft.id : '')
  if (conflict) return <RevisionConflict versions={conflict} users={users} base={base as Appointment} finish={(value,accept)=>{
    if (accept) setBase(conflict.current)
    setStart(value.start)
    setEnd(value.end)
    setDate(value.date)
    setDraft(value)
    setNotes(previous=>({...previous,[value.patientId]:value.notes}))
    setPatient(fixedPatient)
    setConfirm(undefined)
    compare(undefined)
  }}/>
  function move(e:KeyboardEvent<HTMLFormElement>) {
    if (!e.altKey || e.ctrlKey || e.metaKey || waiting || !e.key.startsWith('Arrow')) return
    e.preventDefault()
    if (e.key==='ArrowRight' || e.key==='ArrowLeft') {
      if (!date) return
      const next=plusDays(date,e.key==='ArrowRight'?1:-1)
      if (/^\d{4}-\d{2}-\d{2}$/.test(next) && next>='0001-01-01') setDate(next)
    } else {
      const by=e.key==='ArrowUp'?-15:15
      if (!start || !end || minutes(start)+by<0 || minutes(end)+by>=1440) return
      setStart(clock(minutes(start)+by))
      setEnd(clock(minutes(end)+by))
    }
  }
  async function save(fields:FormData) {
    if (!patient) throw new Error('Bitte wählen Sie einen Patienten aus der Liste aus.')
    if (end <= start) throw new Error('Die Endzeit muss nach dem Beginn liegen.')
    const data={patientId:patient.id,date,start,end,type:fields.get('type') || draft.type,
      room:fields.get('room'),notes:notes[patient.id] ?? '',userId:fields.get('userId'),
      status:fields.get('status') ?? 'planned'}
    if(waiting) {
      if(until<date) throw new Error('Bitte den gewünschten Zeitraum prüfen.')
      await api('/appointments/waitlist','POST',{patientId:patient.id,type:data.type,seriesId:draft.seriesId,from:date,to:until,start,end,
        duration:Number(fields.get('duration'))||undefined,preferredStaff:fields.get('preferredStaff')||undefined,
        preferredRoom:String(fields.get('preferredRoom')||'').trim()||undefined})
      return saved(undefined,'Auf Warteliste gesetzt')
    }
    try {
      if(weekly) {
        const batch=await api<Appointment[]>('/appointments/repeat','POST',{
          ...data,seriesId:draft.seriesId,count:+count,intervalWeeks:+intervalWeeks})
        return saved(batch[0],batch.length+' Termine angelegt')
      }
      saved(await api<Appointment>(url,draft.id?'PATCH':'POST',draft.id?{...data,revision:draft.revision}:
        {...data,seriesId:draft.seriesId,replacesId:draft.replacesId,waitlistId:fromList?.id}))
    } catch (e) {
      if (!(e instanceof ApiError && e.status===409 && e.current)) throw e
      compare({current:e.current as Appointment,mine:{...draft,...data} as Appointment})
    }
  }
  const sites=me && featureEnabled(me,'sites') && practice.travelMinutes!==undefined
  const staff = users.filter(canTreat)
  const defaultStaff = draft.userId || (me && canTreat(me) ? me.id : staff[0]?.id)
  const title=draft.id ? 'Termin bearbeiten' : waiting ? 'Wartelistenwunsch' : draft.replacesId ? 'Ersatztermin planen' : 'Neuer Termin'
  const submit=draft.id?'Speichern':waiting?'Auf Warteliste setzen':weekly?'Termine anlegen':draft.replacesId?'Ersatztermin anlegen':'Termin anlegen'
  const permitRemoval=draft.id && !!patient && patient.id===base.patientId
  return <>
    <Modal title={title} onClose={dismiss} className="booking-modal">
      <Form layout="grid" onKeyDown={move} inert={action.busy} onSubmit={action.submit(save)}>
        {chosen===undefined && draft.patientId && !reference.data ? <Loading error={reference.error}/> :
        patient ? <div className="selected-patient wide">
          <Avatar name={fullName(patient)} size={40}/>
          <div className="grow"><b>{fullName(patient)}</b><small>{padDate(patient.birthDate)}{draft.seriesId && ' · Serie '+draft.seriesId.slice(0,8)}</small></div>
          {openPatient && <Button type="button" variant="link" onPress={() => openPatient(patient.id)}>Zur Akte<ArrowUpRight size={14}/></Button>}
          {!fixed && <Button type="button" variant="ghost" size="icon-xs" aria-label="Patienten wechseln" onPress={()=>{setConfirm(undefined);setPatient(null)}}><X/></Button>}
        </div> : <PatientChoice select={setPatient} add={me && can(me,'core.patients.write') ? () => setNewPatient(true) : undefined}/>}
        <Label>Terminart<NativeSelect name="type" disabled={fixed} defaultValue={draft.type}>{appointmentTypes.map(t => <option key={t}>{t}</option>)}</NativeSelect></Label>
        {flexible ? <Label>Planung<NativeSelect name="frequency" value={frequency} onChange={e=>setFrequency(e.target.value as Frequency)}>
          <option value="single">Einzeltermin</option><option value="weekly">Wöchentlich wiederholen</option>
          <option value="waiting">Warteliste</option>
        </NativeSelect></Label> :
          <Label>Status<NativeSelect name="status" disabled={!draft.id} defaultValue={draft.status}>{Object.entries(statusLabels).map(([v,label]) => <option key={v} value={v}>{label}</option>)}</NativeSelect></Label>}
        {!initial.id && initial.replacesId && initial.seriesId && initial.date && initial.start &&
          <small className="wide booking-tip">Ersatz für {padDate(initial.date)} · {initial.start} · Serie {initial.seriesId.slice(0,8)}</small>}
        {fromList && <small className="wide booking-tip">Wunsch · {padDate(fromList.from)} – {padDate(fromList.to)} · {fromList.start} – {fromList.end} Uhr
          {fromList.duration && ' · '+fromList.duration+' Min.'}{fromList.preferredRoom && ' · '+fromList.preferredRoom}
          {fromList.preferredStaff && ' · '+(staff.find(u=>u.id===fromList.preferredStaff)?.name || 'Person inaktiv')}</small>}
        <Label>{waiting?'Frühestens':weekly?'Erster Termin':'Datum'}<Input name="date" type="date" min={fromList?.from || '0001-01-01'} max={fromList?.to || '9999-12-31'} required value={date} onChange={e=>setDate(e.target.value)}/></Label>
        {waiting && <Label>Spätestens<Input name="until" type="date" required min={date} max="9999-12-31" value={until} onChange={e=>setUntil(e.target.value)}/></Label>}
        <div className={waiting?'wide pair':'pair'}>
          <Label>{waiting?'Wunschzeit von':'Von'}<Input name="start" type="time" required min={fromList?.start} max={fromList?.end} value={start} onChange={e => {
            const next = e.target.value
            if (next && !waiting) setEnd(clock(Math.min(1439, minutes(next) + (end > start && start ? minutes(end) - minutes(start) : 30))))
            setStart(next)
          }}/></Label>
          <Label>Bis<Input name="end" type="time" min={fromList?.start} max={fromList?.end} value={end} onChange={e => setEnd(e.target.value)} required/></Label>
        </div>
        {weekly && <>
          <Label>Anzahl der Termine<Input name="count" type="number" step={1} required min={2} max={maxBookings} value={count} onChange={e=>total(e.target.value)}/></Label>
          <Label>Abstand in Wochen<Input name="intervalWeeks" type="number" step={1} required min={1} max={maxInterval} value={intervalWeeks} onChange={e=>interval(e.target.value)}/></Label>
          <small className="wide booking-tip" aria-live="polite">
            {preview.length>0 && preview.every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)) ? preview.map(padDate).join(' · ') : 'Bitte Terminfolge prüfen.'}
            <br/>Bei einer Überschneidung bleibt die gesamte Folge ungebucht.
          </small>
        </>}
        {waiting ? <>
          <Label>Dauer in Minuten<Input type="number" name="duration" min={1} max={1439} placeholder="Flexibel"/></Label>
          <Label>Behandlung durch<NativeSelect name="preferredStaff" defaultValue="">
            <option value="">Freie Wahl</option>
            {staff.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
          </NativeSelect></Label>
          <Label className="wide">Raum<Input name="preferredRoom" list="wish-rooms" maxLength={100} placeholder="Freie Wahl"/>
            <datalist id="wish-rooms">{practice.locations.map(l=>l.rooms.map(r=><option key={r} value={r}>{l.name}</option>))}</datalist>
          </Label>
          <small className="wide">Dauer, Person und Raum sind optional. Jede Angabe schränkt die Buchung ein. Der Wunsch reserviert keinen Platz.</small>
        </> : <>
          <Label>Behandlung durch<NativeSelect name="userId" required defaultValue={defaultStaff}>
            {staff.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            {!staff.some(u => u.id === defaultStaff) && <option value={defaultStaff} disabled>Inaktiv – neu wählen</option>}
          </NativeSelect></Label>
          {sites ? <Label>Standort und Raum<NativeSelect name="room" required defaultValue={draft.room ?? ''}>
            <option value="">Bitte auswählen</option>
            {practice.locations.map(l=><optgroup key={l.name} label={l.name}>{l.rooms.map(room=><option key={room} value={room}>{l.name} · {room}</option>)}</optgroup>)}
          </NativeSelect></Label> : <Label>Raum<Input name="room" list="rooms" maxLength={100} defaultValue={draft.room} placeholder="Optional"/>
            <datalist id="rooms">{practice.locations.map(l => l.rooms.map(r => <option key={r} value={r}>{l.name}</option>))}</datalist>
          </Label>}
          {sites && !draft.id && !weekly && <div className="wide">
            <Button type="button" variant="link" isDisabled={!patient || action.busy} onPress={e=>{
              const fields=new FormData(e.target.closest('form')!)
              void action.run(async()=>{
                const result=await api<{start:string,end:string}>('/appointments/suggest','POST',{
                  patientId:patient?.id,userId:fields.get('userId'),room:fields.get('room'),date,start,end})
                setStart(result.start);setEnd(result.end)
              })
            }}>Nächste freie Zeit einsetzen</Button>
            <small>Ab der gewählten Uhrzeit am selben Tag · {practice.travelMinutes} Min. für Standortwechsel</small>
          </div>}
          <Label className="wide">Terminhinweis<Textarea name="notes" disabled={!patient}
            placeholder={patient ? 'Für Personen mit Kalenderzugriff sichtbar' : 'Bitte zuerst einen Patienten auswählen'}
            value={patient ? notes[patient.id] ?? '' : ''}
            onChange={e=>{if(patient) setNotes({...notes,[patient.id]:e.target.value})}} rows={2} maxLength={2000}/></Label>
          <small className="wide booking-keys">Alt + ← / → verschiebt um einen Tag, Alt + ↑ / ↓ um 15 Minuten.</small>
        </>}
        <Actions action={action} onClose={dismiss} label={submit}>
          {permitRemoval && <>
            <Button type="button" variant="link" className="danger" onPress={()=>setConfirm('cancel')}>Termin absagen</Button>
            {!fixed && <Button type="button" variant="ghost" className="danger" onPress={()=>setConfirm('delete')} title="Termin löschen" aria-label="Termin löschen"><Trash2/></Button>}
          </>}
        </Actions>
      </Form>
    </Modal>
    {newPatient && <PatientEditor close={() => setNewPatient(false)} saved={p => {refresh?.(); setPatient(p); setNewPatient(false)}}/>}
    {confirm && patient && <CancelBooking appointment={base as Appointment} patient={patient} remove={confirm==='delete'}
      close={()=>setConfirm(undefined)} saved={saved}/>}
  </>
}

function CancelBooking({appointment:a,patient,remove,close,saved}:Close & {
  appointment:Appointment,patient:PatientSummary,remove:boolean,saved:EditorProps['saved']
}) {
  const action=useAction()
  const dismiss=()=>{if(!action.busy)close()}
  const path='/appointments/'+a.id
  return <Modal title={remove?'Termin löschen?':'Termin absagen'} onClose={dismiss}>
    <Form layout="grid" inert={action.busy} onSubmit={action.submit(async fields=>{
      if(remove) {
        await api(path+'?revision='+a.revision,'DELETE')
        return saved()
      }
      saved(await api<Appointment>(path+'/cancel','POST',{revision:a.revision,reason:fields.get('reason')}),'Termin abgesagt')
    })}>
      <div className="wide booking-tip">
        <b>{fullName(patient)} · {padDate(patient.birthDate)}</b><br/>
        {padDate(a.date)} · {a.start} – {a.end} · {a.type}{a.room && ' · '+a.room}
      </div>
      {remove ? <p className="wide">Nur Fehleingaben löschen. Eine reguläre Absage lässt sich mit Begründung im Terminverlauf festhalten.</p> :
        <Label className="wide">Grund der Absage<Textarea data-focus name="reason" required rows={3} maxLength={500}
          placeholder="Für Personen mit Kalenderzugriff sichtbar"/></Label>}
      <Actions action={action} label={remove?'Löschen':'Absage bestätigen'} onClose={dismiss}/>
    </Form>
  </Modal>
}
