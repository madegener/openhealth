import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { FormField } from '@/components/form-field'
import { useFormDialog } from '@/components/use-form-dialog'
import { patientInput } from '../../shared/patient-input'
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
import { useRef, useState, type KeyboardEvent } from 'react'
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

function patientValues(patient?:Patient) {
  return {
    firstName:patient?.firstName ?? '', lastName:patient?.lastName ?? '', birthDate:patient?.birthDate ?? '',
    insurance:patient?.insurance ?? '', phone:patient?.phone ?? '', email:patient?.email ?? '', address:patient?.address ?? '',
  }
}

export function PatientEditor({patient:initial, close, saved,open}: Close & {patient?: Patient, open?:(id:string)=>void, saved: (patient: Patient) => void}) {
  const action = useAction()
  const identity=useIdentityCheck()
  const [base,setBase] = useState(initial)
  const [conflict,compare] = useState<Conflict<Patient>>()
  const {register,handleSubmit,reset,formState:{isDirty,errors}} = useForm({
    defaultValues:patientValues(initial), resolver:zodResolver(patientInput),
  })
  const {cancel,edited,warning}=useFormDialog(action,isDirty,close)
  if (conflict && base) return <RevisionConflict versions={conflict} base={base} finish={(value,accept)=>{
    if (accept) {
      setBase(conflict.current)
      reset(patientValues(conflict.current))
      reset(patientValues(value),{keepDefaultValues:true})
    }
    compare(undefined)
  }}/>
  return <Modal title={base ? 'Stammdaten bearbeiten' : 'Neuer Patient'} onClose={cancel} guardEscape={isDirty || action.busy}>
    <Form layout="grid" inert={action.busy} onChange={e=>{
      edited()
      if (e.target.name) identity.reset()
    }} onInvalidCapture={edited} onSubmitCapture={edited} onSubmit={handleSubmit(values => action.run(async () => {
      const url = '/patients' + (base ? '/' + base.id : '')
      const input = {...values,duplicateToken:identity.review?.token}
      try {
        if (!base) return saved(await api<Patient>(url,'POST',input))
        saved(await api<Patient>(url,'PATCH',{...input,revision:base.revision}))
      } catch (e) {
        if (identity.check(e)) return
        if (!base || !(e instanceof ApiError && e.status===409 && e.current)) throw e
        identity.reset()
        compare({current:e.current as Patient,mine:{...base,...values}})
      }
    }))}>
      <FormField label="Vorname" data-focus required {...register('firstName')} error={errors.firstName?.message} maxLength={100}/>
      <FormField label="Nachname" required {...register('lastName')} error={errors.lastName?.message} maxLength={100}/>
      <FormField label="Geburtsdatum" type="date" {...register('birthDate')} error={errors.birthDate?.message} max={calendarDate()} required/>
      <FormField label="Versicherung" {...register('insurance')} error={errors.insurance?.message} list="insurance" maxLength={200} placeholder="Optional"/>
      <datalist id="insurance"><option>Gesetzlich</option><option>Privat</option><option>Selbstzahler</option></datalist>
      <FormField label="Telefon" type="tel" {...register('phone')} error={errors.phone?.message} maxLength={80}/>
      <FormField label="E-Mail-Adresse" type="email" {...register('email')} error={errors.email?.message} maxLength={254}/>
      <FormField wide label="Anschrift" {...register('address')} error={errors.address?.message} maxLength={500}/>
      <DuplicateNotice review={identity.review} open={open}/>
      <ErrorBox message={warning}/>
      <Actions onClose={cancel} action={action} label={base ? 'Speichern' : 'Patient anlegen'}/>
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

const bookingSchema=z.object({
  patientId:z.string(), userId:z.string(), type:z.enum(appointmentTypes), status:z.enum(['planned','arrived','completed']),
  date:z.iso.date(), start:z.iso.time({precision:-1}), end:z.iso.time({precision:-1}),
  room:z.string().max(100), notes:z.string().max(2000),
  frequency:z.enum(['single','weekly','waiting']), count:z.string(), intervalWeeks:z.string(),
  until:z.string(), duration:z.string(), preferredStaff:z.string(), preferredRoom:z.string(),
})
type BookingValues=z.infer<typeof bookingSchema>

function bookingValues(draft:AppointmentDraft,defaultStaff:string):BookingValues {
  const date=draft.date || calendarDate()
  const start=draft.start || '09:00'
  return {
    patientId:draft.patientId ?? '', userId:draft.userId || defaultStaff, type:draft.type ?? appointmentTypes[0],
    date,start,end:draft.end || clock(Math.min(1439, minutes(start) + 30)),
    room:draft.room ?? '', notes:draft.notes ?? '', status:draft.status ?? 'planned',
    frequency:draft.addWait?'waiting':'single', count:'6', intervalWeeks:'1',
    until:plusDays(date,28), duration:'', preferredStaff:'', preferredRoom:'',
  }
}

function BookingForm({draft:initial, users, me, practice, close, saved, openPatient, refresh, fixedPatient}:EditorProps) {
  const [base,setBase] = useState(initial)
  const [conflict,compare] = useState<Conflict<Appointment>>()
  const [chosen,setPatient] = useState<PatientSummary|undefined>(fixedPatient)
  const [newPatient, setNewPatient] = useState(false)
  const [confirm, setConfirm] = useState<'cancel'|'delete'>()
  const staff = users.filter(canTreat)
  const defaultStaff = me && canTreat(me) ? me.id : staff[0]?.id ?? ''
  const {register,handleSubmit,reset,watch,setValue,getValues,formState:{isDirty,errors}}=useForm({
    defaultValues:bookingValues(initial,defaultStaff),resolver:zodResolver(bookingSchema),
  })
  const [patientId,date,start,end,frequency,count,intervalWeeks,userId]=watch([
    'patientId','date','start','end','frequency','count','intervalWeeks','userId',
  ])
  const reference = useLookup(!chosen && patientId ? [patientId] : [])
  const patient = chosen ?? (patientId ? reference.data?.find(p=>p.id===patientId) : undefined)
  const waiting=frequency==='waiting'
  const weekly=frequency==='weekly'
  const fromList=initial.waiting
  const fixed=!!(fixedPatient || base.seriesId || base.replacesId || fromList)
  const flexible=!base.id && !base.replacesId && !fromList
  const preview=weekly && date && Number.isInteger(+count) && +count>=2 && +count<=maxBookings &&
    Number.isInteger(+intervalWeeks) && +intervalWeeks>=1 && +intervalWeeks<=maxInterval
    ? repeatDates(date,+count,+intervalWeeks) : []
  // Preserve a separate draft note for each person when switching patients.
  const notes=useRef(new Map<string,string>())
  const action = useAction()
  const {cancel,navigate,edited,warning}=useFormDialog(action,isDirty,close)
  const url = '/appointments' + (base.id ? '/' + base.id : '')
  function change(name:'date'|'start'|'end'|'patientId'|'notes',value:string) {
    edited()
    setValue(name,value,{shouldDirty:true})
  }
  function selectPatient(next?:PatientSummary) {
    if (patientId) notes.current.set(patientId,getValues('notes'))
    change('patientId',next?.id ?? '')
    change('notes',next ? notes.current.get(next.id) ?? '' : '')
    setPatient(next)
    setConfirm(undefined)
  }
  if (conflict) return <RevisionConflict versions={conflict} users={users} base={base as Appointment} finish={(value,accept)=>{
    if (accept) {
      // Only the latest server version is clean. A merge can still contain local edits.
      setBase(conflict.current)
      reset(bookingValues(conflict.current,defaultStaff))
      reset(bookingValues(value,defaultStaff),{keepDefaultValues:true})
      setPatient(fixedPatient)
    }
    compare(undefined)
  }}/>
  function move(e:KeyboardEvent<HTMLFormElement>) {
    if (!e.altKey || e.ctrlKey || e.metaKey || waiting || !e.key.startsWith('Arrow')) return
    e.preventDefault()
    if (e.key==='ArrowRight' || e.key==='ArrowLeft') {
      if (!date) return
      const next=plusDays(date,e.key==='ArrowRight'?1:-1)
      if (/^\d{4}-\d{2}-\d{2}$/.test(next) && next>='0001-01-01') change('date',next)
    } else {
      const by=e.key==='ArrowUp'?-15:15
      if (!start || !end || minutes(start)+by<0 || minutes(end)+by>=1440) return
      change('start',clock(minutes(start)+by))
      change('end',clock(minutes(end)+by))
    }
  }
  async function save(fields:BookingValues) {
    if (!patient) throw new Error('Bitte wählen Sie einen Patienten aus der Liste aus.')
    if (end <= start) throw new Error('Die Endzeit muss nach dem Beginn liegen.')
    const data={patientId:patient.id,date,start,end,type:fields.type,
      room:fields.room,notes:fields.notes,userId:fields.userId,status:fields.status}
    if(waiting) {
      if(fields.until<date) throw new Error('Bitte den gewünschten Zeitraum prüfen.')
      await api('/appointments/waitlist','POST',{patientId:patient.id,type:data.type,seriesId:base.seriesId,from:date,to:fields.until,start,end,
        duration:Number(fields.duration)||undefined,preferredStaff:fields.preferredStaff||undefined,
        preferredRoom:String(fields.preferredRoom||'').trim()||undefined})
      return saved(undefined,'Auf Warteliste gesetzt')
    }
    try {
      if(weekly) {
        const batch=await api<Appointment[]>('/appointments/repeat','POST',{
          ...data,seriesId:base.seriesId,count:+count,intervalWeeks:+intervalWeeks})
        return saved(batch[0],batch.length+' Termine angelegt')
      }
      saved(await api<Appointment>(url,base.id?'PATCH':'POST',base.id?{...data,revision:base.revision}:
        {...data,seriesId:base.seriesId,replacesId:base.replacesId,waitlistId:fromList?.id}))
    } catch (e) {
      if (!(e instanceof ApiError && e.status===409 && e.current)) throw e
      compare({current:e.current as Appointment,mine:{...base,...data} as Appointment})
    }
  }
  const sites=me && featureEnabled(me,'sites') && practice.travelMinutes!==undefined
  const title=base.id ? 'Termin bearbeiten' : waiting ? 'Wartelistenwunsch' : base.replacesId ? 'Ersatztermin planen' : 'Neuer Termin'
  const submit=base.id?'Speichern':waiting?'Auf Warteliste setzen':weekly?'Termine anlegen':base.replacesId?'Ersatztermin anlegen':'Termin anlegen'
  const permitRemoval=base.id && !!patient && patient.id===base.patientId
  return <>
    <Modal title={title} onClose={cancel} guardEscape={isDirty || action.busy} className="booking-modal">
      <Form layout="grid" onKeyDown={move} inert={action.busy} onChange={edited} onInvalidCapture={edited}
        onSubmitCapture={edited} onSubmit={handleSubmit(values=>action.run(()=>save(values)))}>
        {!chosen && patientId && !reference.data ? <Loading error={reference.error}/> :
        patient ? <div className="selected-patient wide">
          <Avatar name={fullName(patient)} size={40}/>
          <div className="grow"><b>{fullName(patient)}</b><small>{padDate(patient.birthDate)}{base.seriesId && ' · Serie '+base.seriesId.slice(0,8)}</small></div>
          {openPatient && <Button type="button" variant="link" onPress={() => navigate(()=>openPatient(patient.id))}>Zur Akte<ArrowUpRight size={14}/></Button>}
          {!fixed && <Button type="button" variant="ghost" size="icon-xs" aria-label="Patienten wechseln" onPress={()=>selectPatient()}><X/></Button>}
        </div> : <PatientChoice select={selectPatient} add={me && can(me,'core.patients.write') ? () => setNewPatient(true) : undefined}/>}
        <Label>Terminart<NativeSelect {...register('type')} disabled={fixed}>{appointmentTypes.map(t => <option key={t}>{t}</option>)}</NativeSelect></Label>
        {flexible ? <Label>Planung<NativeSelect {...register('frequency')}>
          <option value="single">Einzeltermin</option><option value="weekly">Wöchentlich wiederholen</option>
          <option value="waiting">Warteliste</option>
        </NativeSelect></Label> :
          <Label>Status<NativeSelect {...register('status')} disabled={!base.id}>{Object.entries(statusLabels).map(([v,label]) => <option key={v} value={v}>{label}</option>)}</NativeSelect></Label>}
        {!initial.id && initial.replacesId && initial.seriesId && initial.date && initial.start &&
          <small className="wide booking-tip">Ersatz für {padDate(initial.date)} · {initial.start} · Serie {initial.seriesId.slice(0,8)}</small>}
        {fromList && <small className="wide booking-tip">Wunsch · {padDate(fromList.from)} – {padDate(fromList.to)} · {fromList.start} – {fromList.end} Uhr
          {fromList.duration && ' · '+fromList.duration+' Min.'}{fromList.preferredRoom && ' · '+fromList.preferredRoom}
          {fromList.preferredStaff && ' · '+(staff.find(u=>u.id===fromList.preferredStaff)?.name || 'Person inaktiv')}</small>}
        <FormField label={waiting?'Frühestens':weekly?'Erster Termin':'Datum'} {...register('date')} type="date"
          min={fromList?.from || '0001-01-01'} max={fromList?.to || '9999-12-31'} required error={errors.date?.message}/>
        {waiting && <FormField label="Spätestens" {...register('until')} type="date" required min={date} max="9999-12-31"/>}
        <div className={waiting?'wide pair':'pair'}>
          <FormField label={waiting?'Wunschzeit von':'Von'} type="time" required min={fromList?.start} max={fromList?.end}
            error={errors.start?.message} {...register('start',{onChange:e=>{
              const next = e.target.value
              if (next && !waiting) change('end',clock(Math.min(1439, minutes(next) + (end > start && start ? minutes(end) - minutes(start) : 30))))
            }})}/>
          <FormField label="Bis" {...register('end')} type="time" min={fromList?.start} max={fromList?.end} required error={errors.end?.message}/>
        </div>
        {weekly && <>
          <FormField label="Anzahl der Termine" {...register('count')} type="number" step={1} required min={2} max={maxBookings}/>
          <FormField label="Abstand in Wochen" {...register('intervalWeeks')} type="number" step={1} required min={1} max={maxInterval}/>
          <small className="wide booking-tip" aria-live="polite">
            {preview.length>0 && preview.every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)) ? preview.map(padDate).join(' · ') : 'Bitte Terminfolge prüfen.'}
            <br/>Bei einer Überschneidung bleibt die gesamte Folge ungebucht.
          </small>
        </>}
        {waiting ? <>
          <Label>Dauer in Minuten<Input type="number" {...register('duration')} min={1} max={1439} placeholder="Flexibel"/></Label>
          <Label>Behandlung durch<NativeSelect {...register('preferredStaff')}>
            <option value="">Freie Wahl</option>
            {staff.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
          </NativeSelect></Label>
          <Label className="wide">Raum<Input {...register('preferredRoom')} list="wish-rooms" maxLength={100} placeholder="Freie Wahl"/>
            <datalist id="wish-rooms">{practice.locations.map(l=>l.rooms.map(r=><option key={r} value={r}>{l.name}</option>))}</datalist>
          </Label>
          <small className="wide">Dauer, Person und Raum sind optional. Jede Angabe schränkt die Buchung ein. Der Wunsch reserviert keinen Platz.</small>
        </> : <>
          <Label>Behandlung durch<NativeSelect {...register('userId')} required>
            {staff.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            {!staff.some(u => u.id === userId) && <option value={userId} disabled>Inaktiv – neu wählen</option>}
          </NativeSelect></Label>
          {sites ? <Label>Standort und Raum<NativeSelect {...register('room')} required>
            <option value="">Bitte auswählen</option>
            {practice.locations.map(l=><optgroup key={l.name} label={l.name}>{l.rooms.map(room=><option key={room} value={room}>{l.name} · {room}</option>)}</optgroup>)}
          </NativeSelect></Label> : <Label>Raum<Input {...register('room')} list="rooms" maxLength={100} placeholder="Optional"/>
            <datalist id="rooms">{practice.locations.map(l => l.rooms.map(r => <option key={r} value={r}>{l.name}</option>))}</datalist>
          </Label>}
          {sites && !base.id && !weekly && <div className="wide">
            <Button type="button" variant="link" isDisabled={!patient || action.busy} onPress={()=>{
              void action.run(async()=>{
                const result=await api<{start:string,end:string}>('/appointments/suggest','POST',{
                  patientId:patient?.id,userId,room:getValues('room'),date,start,end})
                change('start',result.start);change('end',result.end)
              })
            }}>Nächste freie Zeit einsetzen</Button>
            <small>Ab der gewählten Uhrzeit am selben Tag · {practice.travelMinutes} Min. für Standortwechsel</small>
          </div>}
          <FormField wide label="Terminhinweis" as="textarea" {...register('notes')} disabled={!patient}
            placeholder={patient ? 'Für Personen mit Kalenderzugriff sichtbar' : 'Bitte zuerst einen Patienten auswählen'}
            rows={2} maxLength={2000} error={errors.notes?.message}/>
          <small className="wide booking-keys">Alt + ← / → verschiebt um einen Tag, Alt + ↑ / ↓ um 15 Minuten.</small>
        </>}
        <ErrorBox message={warning}/>
        <Actions action={action} onClose={cancel} label={submit}>
          {permitRemoval && <>
            <Button type="button" variant="link" className="danger" onPress={()=>setConfirm('cancel')}>Termin absagen</Button>
            {!fixed && <Button type="button" variant="ghost" className="danger" onPress={()=>setConfirm('delete')} title="Termin löschen" aria-label="Termin löschen"><Trash2/></Button>}
          </>}
        </Actions>
      </Form>
    </Modal>
    {newPatient && <PatientEditor close={() => setNewPatient(false)} saved={p => {refresh?.(); selectPatient(p); setNewPatient(false)}}/>}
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
