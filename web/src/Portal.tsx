import { Badge } from '@/components/ui/badge'
import { Button, LinkButton, Toggle } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Form, FormActions, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {useEffect,useRef,useState} from 'react'
import {CalendarCheck,ChevronRight,Clock3,KeyRound,Phone,Plus,RefreshCw} from 'lucide-react'
import {featureEnabled} from '../../shared/features'
import {can} from '../../shared/access'
import {calendarDate,plusDays} from '../../shared/dates'
import {appointmentTypes,type Appointment,type Patient,type User} from '../../shared/types'
import {matchesContact,portalHorizon,portalLabels,receiptDays,type PortalBoard,type PortalRequest,type PortalSlot,
  type PortalTime,type PublicSlot,type Receipt} from '../../shared/portal'
import type {Practice} from '../../shared/practice'
import type {ModuleInfo} from '../../shared/modules'
import type {SeriesState} from '../../shared/series'
import {api,Brand,canTreat,Empty,err,ErrorBox,formatDay,formatTimestamp,fullName,Loading,Modal,padDate,useAction,useQuery} from './common'
import {useDirectory} from './directory'
import {BookingReceipt,Bookings,WishPanel,moment,publicRequest,slotName} from './PortalAppointments'
import './portal.css'

const desk='/portal-staff'
const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('')
const entry=(form:FormData)=>({slotId:form.get('slotId'),contact:{firstName:form.get('firstName'),lastName:form.get('lastName'),
  birthDate:form.get('birthDate'),phone:form.get('phone')}})

function ContactFields() {
  return <>
    <Label>Vorname<Input name="firstName" required maxLength={100}/></Label>
    <Label>Nachname<Input name="lastName" required maxLength={100}/></Label>
    <Label>Geburtsdatum<Input type="date" name="birthDate" min="0001-01-01" max={calendarDate()} required/></Label>
    <Label>Rückrufnummer<Input type="tel" name="phone" minLength={3} maxLength={48} required/></Label>
  </>
}

function Secret({code}:{code:string}) {
  return <div className="portal-secret">
    <Label>Geheimer Abrufbeleg<Input readOnly value={code} onFocus={e=>e.target.select()}/></Label>
    <small>Den ganzen Code sicher aufbewahren. Wer ihn kennt, kann den Stand abrufen und auf einen Vorschlag antworten.</small>
  </div>
}

const messages:Record<Receipt['status'],string>={
  requested:'Ihre Anfrage ist eingegangen. Erst die Praxis bestätigt den Termin.',
  booked:'Die Praxis hat den Termin verbindlich eingetragen.',
  offered:'Passt dieser andere Zeitpunkt? Die Praxis prüft Ihre Antwort vor der Buchung.',
  agreed:'Ihre Zustimmung ist eingegangen. Die Bestätigung der Praxis steht noch aus.',
  conflict:'Die Praxis sieht Ihre Anfrage weiterhin und kann einen anderen Termin anbieten.',
  withdrawn:'Sie haben den Vorschlag abgelehnt. Es wurde kein Termin gebucht.',
  declined:'Die Praxis konnte die Anfrage nicht annehmen. Bitte wählen Sie bei Bedarf ein anderes Zeitfenster.',
  changed:'Die bisherige Zeit gilt nicht mehr. Bitte klären Sie die Änderung telefonisch mit der Praxis.',
  cancelled:'Die bisherige Bestätigung gilt nicht mehr. Bitte wenden Sie sich an die Praxis.',
}

export function Portal() {
  const [reset,restart]=useState(0)
  return <main className="portal-public">
    <header><Brand/><span>Terminportal · Labor</span></header>
    <PublicBooking key={reset} clear={()=>restart(n=>n+1)}/>
    <footer>Lokale Erprobung · Nur erfundene Angaben · Zeit in Deutschland</footer>
  </main>
}

export function PublicBooking({clear}:{clear:()=>void}) {
  const [lookup,toggle]=useState(false)
  const [slots,show]=useState<PublicSlot[]>()
  const [problem,warn]=useState('')
  const [revision,reload]=useState(0)
  const [chosen,select]=useState<PublicSlot|PortalTime>()
  const [wish,filter]=useState<PortalTime>()
  const freeWish=chosen&&!('id' in chosen)
  const matches=slots?.filter(slot=>!wish||slot.date===wish.date&&slot.start>=wish.start&&slot.end<=wish.end)
  const [code,keep]=useState('')
  const [receipt,set]=useState<Receipt>()
  const action=useAction()
  const reset=useRef(clear)
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    let current=true
    publicRequest<PublicSlot[]>('slots').then(list=>{if(current)show(list)}).catch(e=>{if(current)warn(err(e))})
    return ()=>{current=false}
  },[revision])
  useEffect(()=>{
    const hide=()=>reset.current()
    window.addEventListener('pagehide',hide)
    const timer=window.setTimeout(hide,5*60000)
    return ()=>{window.removeEventListener('pagehide',hide);window.clearTimeout(timer)}
  },[code,chosen,receipt])
  useEffect(()=>{if(code || chosen) heading.current?.focus()},[code,chosen,receipt])
  async function check(value:string) {
    const current=await publicRequest<Receipt>('status',{code:value})
    keep(value)
    set(current)
  }
  return <div className="portal-public-body" inert={action.busy}>
    {!code && <div className="portal-tabs">
      <Toggle isSelected={!lookup} onPress={()=>{toggle(false);select(undefined);action.clear()}}><CalendarCheck/>Termin anfragen</Toggle>
      <Toggle isSelected={lookup} onPress={()=>{toggle(true);select(undefined);action.clear()}}><KeyRound/>Anfrage abrufen</Toggle>
    </div>}
    {code ? <Card as="article">
      <h2 tabIndex={-1} ref={heading}>{receipt?portalLabels[receipt.status]:'Noch keine Rückmeldung'}</h2>
      {receipt && <>
        {!['cancelled','changed'].includes(receipt.status) && <h3>{moment(receipt.slot)}</h3>}
        <p>{messages[receipt.status]}</p>
        {receipt.status==='offered' && <div className="portal-buttons">
          {[true,false].map(accept=><Button variant={accept ? 'default' : 'outline'} key={String(accept)}
            onPress={()=>action.run(async()=>set(await publicRequest<Receipt>('respond',{code,revision:receipt.revision,accept})))}>
            {accept?'Vorschlag annehmen':'Vorschlag ablehnen'}</Button>)}
        </div>}
      </>}
      {receipt&&<BookingReceipt key={receipt.status+receipt.revision} receipt={receipt} code={code} show={set}/>}
      <Secret code={code}/>
      <small>Der Beleg gilt bis {receiptDays} Tage nach dem zuletzt angefragten Termin. Diese Ansicht schließt nach fünf Minuten.</small>
      <div className="portal-buttons">
        <Button variant="outline" onPress={()=>action.run(()=>check(code))}><RefreshCw/>Stand prüfen</Button>
        <Button onPress={clear}>Ansicht schließen</Button>
      </div>
    </Card> : lookup ? <Form layout="card" className="portal-stack" autoComplete="off" onSubmit={action.submit(async form=>{
      await check(String(form.get('code')).trim().toLowerCase())
    })}>
      <h2>Anfrage wiederfinden</h2>
      <Label>Abrufbeleg<Input required name="code" autoCapitalize="none" spellCheck={false} minLength={48} maxLength={48}/></Label>
      <Button type="submit">Stand abrufen</Button>
      <small>Beleg verloren? Bitte direkt bei der Praxis nachfragen.</small>
    </Form> : chosen ? <Card as="article">
      <h2 ref={heading} tabIndex={-1}>{moment(chosen)}</h2>
      <p>Wir benötigen Ihren Namen und Ihr Geburtsdatum für den Abgleich am Empfang sowie eine Telefonnummer für Rückfragen.</p>
      <Form layout="grid" autoComplete="off" onSubmit={action.submit(async form=>{
        const value=secret()
        try {
          const result=freeWish
            ?await publicRequest<Receipt>('wishes',{code:value,contact:entry(form).contact,wish:chosen,confirmed:form.has('checked')})
            :await publicRequest<Receipt>('requests',{...entry(form),code:value})
          keep(value);set(result)
        } catch(e) {
          // A lost response must not make the user submit a second request.
          if(e instanceof TypeError || e instanceof DOMException || e instanceof SyntaxError) {
            keep(value)
            throw new Error('Übertragung unklar. Abrufbeleg sichern und den Stand vor einer neuen Anfrage prüfen.')
          }
          throw e
        }
      })}>
        {'id' in chosen&&<Input type="hidden" name="slotId" value={chosen.id}/>}
        <ContactFields/>
        {wish&&<Label className="portal-check wide"><NativeCheckbox required name="checked"/>
          Ich möchte {freeWish?'diesen Wunschzeitraum':'nur den gewählten Platz'} und meine Kontaktdaten an den Empfang senden.</Label>}
        <small className="wide">Keine Behandlungsangaben eintragen. Diese Anfrage reserviert noch keinen Termin.</small>
        <div className="wide portal-buttons">
          <Button variant="outline" type="button" onPress={()=>{select(undefined);action.clear();reload(n=>n+1)}}>Zurück</Button>
          <Button type="submit">Anfrage senden</Button>
        </div>
      </Form>
    </Card> : <>
      <h1>Wann passt es Ihnen?</h1>
      <p>Wählen Sie ein Zeitfenster. Der Empfang bestätigt den Termin oder schlägt eine Alternative vor. Sie können auch anrufen.</p>
      <WishPanel wish={wish} set={filter} choose={()=>{if(wish)select(wish)}}/>
      {wish&&<b>Passende freie Zeiten für {moment(wish)}</b>}
      <ErrorBox message={problem}/>
      {!problem && (!matches?<Loading/>:!matches.length?<Empty icon={Clock3}>{wish?'Kein passender Platz. Sie können den Zeitraum selbst anfragen.':'Zurzeit sind keine Zeiten freigegeben.'}</Empty>:
        <div className="portal-list">{matches.map(s=><Button variant="plain" key={s.id} onPress={()=>select(s)}>
          <span>{formatDay(s.date,{weekday:'long',day:'numeric',month:'long'})}</span>
          <b>{s.start} – {s.end}</b><ChevronRight size={17}/>
        </Button>)}</div>)}
      <Button variant="link" onPress={()=>{warn('');show(undefined);reload(n=>n+1)}}><RefreshCw size={15}/>Zeiten aktualisieren</Button>
    </>}
    <ErrorBox message={action.error}/>
  </div>
}

type Sheet='release'|'phone'|PortalRequest
export function PortalDesk({refresh,me}:{refresh:()=>void,me:User}) {
  const [revision,reload]=useState(0)
  const [sheet,open]=useState<Sheet>()
  const [notice,show]=useState('')
  const [code,keep]=useState('')
  const action=useAction()
  const board=useQuery<PortalBoard>(desk,revision)
  const staff=useQuery<User[]>('/users',revision)
  const practice=useQuery<Practice>('/practice',revision)
  const [view,mode]=useState<'requests'|'slots'|'bookings'>('requests')
  function update(text:string) {
    open(undefined)
    show(text)
    reload(n=>n+1)
    refresh()
  }
  function launch(next:Sheet) {
    show('')
    action.clear()
    open(next)
  }
  if(!board.data || !staff.data || !practice.data) return <Loading error={board.error||staff.error||practice.error}/>
  const {requests}=board.data
  const sites=featureEnabled(me,'sites') && practice.data.travelMinutes!==undefined
  const locations=practice.data.locations
  const slots=board.data.slots.map(s=>({...s,site:sites?locations.find(l=>l.rooms.some(r=>r.toLowerCase()===s.room.toLowerCase()))?.name:undefined}))
  const active=slots.filter(s=>s.state==='open').filter(s=>s.date>=calendarDate())
  const choices=active.filter(s=>s.available)
  const users=staff.data
  const label=(id:string)=>slots.find(s=>s.id===id)
  const close=()=>{if(!action.busy)open(undefined)}
  const busy=action.busy
  const release=sheet==='release'
  return <div className="page portal-desk">
    <SectionHeader>
      <div><h2>Terminportal</h2><small>Anfragen und Telefon · <LinkButton variant="link" href="/terminportal/" target="_blank" rel="noreferrer">/terminportal/</LinkButton>
        {featureEnabled(me,'patientApp') && ' oder /patienten-app/'} im getrennten Browser öffnen</small></div>
      <div className="portal-buttons">
        <Button variant="outline" className="square" title="Aktualisieren" aria-label="Anfragen aktualisieren" isDisabled={busy}
          onPress={()=>{action.clear();update('Ansicht aktualisiert.')}}><RefreshCw/></Button>
        <Button variant="outline" isDisabled={!choices.length || busy} onPress={()=>launch('phone')}><Phone/>Telefonanfrage</Button>
        <Button isDisabled={busy} onPress={()=>launch('release')}><Plus/>Zeitfenster freigeben</Button>
      </div>
    </SectionHeader>
    <div className="portal-tabs">
      <Toggle isSelected={view==='requests'} onPress={()=>mode('requests')}>Anfragen ({requests.length})</Toggle>
      <Toggle isSelected={view==='slots'} onPress={()=>mode('slots')}>Freigaben ({active.length})</Toggle>
      <Toggle isSelected={view==='bookings'} onPress={()=>mode('bookings')}>Buchungen</Toggle>
    </div>
    <div role="status">{notice}</div>
    {!sheet && <ErrorBox message={action.error}/>}
    {view==='bookings'?<Bookings key={revision} {...{slots,users,revision,update}}/>:view==='slots'?<><p>Eine Freigabe reserviert keine Zeit. Die Praxis kann weiter direkt im Kalender buchen.</p>
      {!active.length?<Empty icon={Clock3}>Keine aktuellen Freigaben.</Empty>:active.map(s=><Card as="article" className="portal-row" key={s.id}>
        <div><b>{slotName(s,users)}</b><p>{s.type} · {s.available?'Für Anfragen offen':'Belegt oder nicht mehr verfügbar'}</p></div>
        <Button variant="outline" isDisabled={busy} onPress={()=>action.run(async()=>{
          await api(desk+'/slots/'+s.id+'/close','POST',{revision:s.revision})
          update('Freigabe beendet. Offene Anfragen bleiben erhalten.')
        })}>Freigabe beenden</Button>
      </Card>)}</>:
      !requests.length?<Empty icon={CalendarCheck}>Keine offenen Anfragen. {choices.length?'Über Telefonanfrage einen Anruf erfassen.':'Zuerst ein Zeitfenster freigeben.'}</Empty>:
      requests.map(r=>{
        const slot=label(r.slotId)
        return <Card as="article" className="portal-row" key={r.id}>
          <div>
            <small>{r.channel==='phone'?'Telefon':'Portal'} · {formatTimestamp(r.createdAt)}</small>
            <h3>{fullName(r.contact)} · {padDate(r.contact.birthDate)}</h3>
            <p>{slot?slotName(slot,users):r.wish?'Wunschzeitraum · '+moment(r.wish):'Zeitfenster abgelaufen'}</p>
          </div>
          <div className="portal-buttons">
            <Badge className={r.conflict?'orange':''}>{portalLabels[r.conflict?'conflict':r.status]}</Badge>
            <Button variant="outline" isDisabled={busy} onPress={()=>launch(r)}>Anfrage prüfen</Button>
          </div>
        </Card>
      })}
    {code && <Modal title="Telefonanfrage erfasst" onClose={()=>keep('')}>
      <p>Für eine spätere Rückfrage den Beleg nur der anrufenden Person mitteilen. Die Praxis kann auch telefonisch antworten.</p>
      <Secret code={code}/><Button variant="outline" onPress={()=>keep('')}>Schließen</Button>
    </Modal>}
    {typeof sheet==='string' && <Modal title={release?'Zeitfenster freigeben':'Telefonanfrage'} onClose={close}>
      <Form layout="grid" autoComplete="off" inert={busy} onSubmit={action.submit(async form=>{
        if(release) {
          await api(desk+'/slots','POST',Object.fromEntries(form))
          mode('slots')
          update('Zeitfenster freigegeben.')
        } else {
          const code=secret()
          await api(desk+'/phone','POST',{...entry(form),code})
          mode('requests')
          update('Telefonanfrage erfasst.')
          keep(code)
        }
      })}>
        {release?<>
          <Label>Datum<Input data-focus required name="date" type="date" min={calendarDate()} max={plusDays(calendarDate(),portalHorizon)} defaultValue={plusDays(calendarDate(),1)}/></Label>
          <Label>Terminart<NativeSelect name="type" defaultValue="Behandlung">{appointmentTypes.map(t=><option key={t}>{t}</option>)}</NativeSelect></Label>
          <Label>Von<Input type="time" required name="start" defaultValue="09:00"/></Label>
          <Label>Bis<Input type="time" required name="end" defaultValue="09:30"/></Label>
          <Label>Behandlung durch<NativeSelect required name="userId">
            {users.filter(canTreat).map(u=><option value={u.id} key={u.id}>{u.name}</option>)}
          </NativeSelect></Label>
          {sites?<Label>Standort und Raum<NativeSelect name="room" required defaultValue="">
            <option value="">Raum wählen</option>
            {locations.map(l=><optgroup key={l.name} label={l.name}>
              {l.rooms.map(r=><option key={r} value={r}>{l.name} · {r}</option>)}
            </optgroup>)}
          </NativeSelect></Label>:<Label>Raum<Input name="room" list="portal-rooms" maxLength={100} placeholder="Optional"/>
            <datalist id="portal-rooms">{practice.data.locations.flatMap(l=>l.rooms.map(r=><option key={r}>{r}</option>))}</datalist></Label>}
          <small className="wide">Außen sichtbar sind Datum und Uhrzeit. Die Praxis prüft jede Anfrage vor der Buchung.</small>
        </>:<>
          <Label className="wide">Freier Platz<NativeSelect name="slotId" data-focus required>
            {choices.map(s=><option value={s.id} key={s.id}>{slotName(s,users)}</option>)}
          </NativeSelect></Label>
          <ContactFields/>
        </>}
        <ErrorBox message={action.error}/>
        <FormActions><Button variant="outline" type="button" onPress={close}>Abbrechen</Button>
          <Button type="submit">{release?'Jetzt freigeben':'Anruf erfassen'}</Button></FormActions>
      </Form>
    </Modal>}
    {typeof sheet==='object' && <Review me={me} request={sheet} slot={label(sheet.slotId)} original={label(sheet.originalId)}
      choices={choices} users={users} update={update} close={close}/>}
  </div>
}

function Review({request,slot,original,choices,users,me,update,close}:{
  request:PortalRequest,slot?:PortalSlot,original?:PortalSlot,choices:PortalSlot[],users:User[],me:User,
  update:(message:string)=>void,close:()=>void,
}) {
  const {contact,revision,status,channel}=request
  const action=useAction()
  const [patientId,pick]=useState('')
  const [query,search]=useState(contact.lastName)
  const [moduleId,link]=useState('')
  const canBook=!!slot && !request.conflict && status!=='offered'
  const patients=useDirectory(query,0,20,canBook && !patientId)
  const patient=useQuery<Patient>(patientId?'/patients/'+patientId:null)
  const modules=useQuery<ModuleInfo[]>(patientId?'/modules':null)
  const state=useQuery<SeriesState>(patientId && moduleId?'/modules/'+moduleId+'/patients/'+patientId+'/series':null)
  const options=modules.data?.filter(m=>m.active && m.series && m.series.appointmentType===slot?.type && can(me,m.id+'.series.schedule'))
  const series=state.data?.entries.filter(e=>e.formId==='series' && e.values.prescribed<=slot!.date &&
    !state.data?.entries.some(c=>c.formId==='close' && c.values.series===e.id))
  const path=desk+'/requests/'+request.id+'/'
  const alternatives=choices.filter(s=>s.id!==slot?.id)
  const [mode,choose]=useState<'confirm'|'counter'|'decline'>(request.conflict||!slot?'counter':'confirm')
  function act(endpoint:string,message:string,fields:object={}) {
    return action.run(async()=>{
      await api(path+endpoint,'POST',{revision,...fields})
      update(message)
    })
  }
  return <Modal title="Anfrage prüfen" className="portal-review" onClose={()=>{if(!action.busy)close()}}>
    <div className="portal-stack" inert={action.busy}>
      <div className="portal-info">
        <small>{channel==='phone'?'Telefon':'Portal'} · {portalLabels[status]}</small>
        <h3>{fullName(contact)} · {padDate(contact.birthDate)}</h3>
        <span>Rückruf · {contact.phone}</span>
        {request.wish&&<b>Wunschzeitraum · {moment(request.wish)}</b>}
        {original && original.id!==slot?.id && <small>Ursprünglich · {moment(original)}</small>}
        {slot && <b>{slotName(slot,users)} · {slot.type}</b>}
        {request.conflict && <strong>Der Platz ist nicht mehr frei. Die Anfrage bleibt offen.</strong>}
      </div>
      <div className="portal-tabs">
        {slot && !request.conflict && <Toggle isSelected={mode==='confirm'} onPress={()=>choose('confirm')}>
          {status==='offered'?'Antwort':'Bestätigen'}</Toggle>}
        <Toggle isSelected={mode==='counter'} onPress={()=>choose('counter')}>Gegenvorschlag</Toggle>
        <Toggle isSelected={mode==='decline'} onPress={()=>choose('decline')}>Ablehnen</Toggle>
      </div>
      {mode==='confirm' && status==='offered' && (channel==='phone'?<>
        <p>Wie hat die Person am Telefon auf den Vorschlag geantwortet?</p>
        <div className="portal-buttons">
          <Button variant="outline" onPress={()=>act('respond','Telefonische Absage erfasst.',{accept:false})}>Telefonisch abgelehnt</Button>
          <Button onPress={()=>act('respond','Zustimmung erfasst. Bitte jetzt die Buchung prüfen.',{accept:true})}>Telefonisch zugestimmt</Button>
        </div>
      </>:<p>Die Antwort auf den Vorschlag steht aus. Die Person kann über den Abrufbeleg antworten.</p>)}
      {mode==='confirm' && canBook && (!patientId ? <>
        <Label>Zur Akte zuordnen<Input type="search" maxLength={120} value={query} onChange={e=>search(e.target.value)}/></Label>
        <small>Name und Geburtsdatum müssen mit der Anfrage übereinstimmen. Fehlt die Person, zuerst in der Patientenverwaltung aufnehmen.</small>
        <div className="portal-list">
          {!patients.data?<Loading error={patients.error}/>:!patients.data.items.length?<span>Keine Treffer</span>:
            patients.data.items.map(p=><Button variant="plain" key={p.id} isDisabled={!matchesContact(p,contact)} onPress={()=>pick(p.id)}>
              <b>{fullName(p)}</b><span>{padDate(p.birthDate)}</span><ChevronRight size={16}/>
            </Button>)}
        </div>
      </>:!patient.data?<Loading error={patient.error}/>:<Form className="portal-stack" onSubmit={action.submit(async form=>{
        const booked=await api<Appointment>(path+'accept','POST',{revision,patientId,patientRevision:patient.data!.revision,
          identityConfirmed:form.has('identity'),seriesId:form.get('seriesId')||undefined})
        update('Verbindlich gebucht · '+moment(booked))
      })}>
        <div>
          <h3>Gewählte Akte · {fullName(patient.data)}</h3>
          <p>{padDate(patient.data.birthDate)} · {patient.data.phone || 'Keine Telefonnummer'} · {patient.data.id.slice(0,8)}</p>
          <Button variant="link" type="button" onPress={()=>{pick('');link('')}}>Zuordnung ändern</Button>
        </div>
        {options && options.length>0 && <Label>Serienbindung<NativeSelect value={moduleId} onChange={e=>link(e.target.value)}>
          <option value="">Ohne Serie</option>
          {options.map(m=><option value={m.id} key={m.id}>{m.name}</option>)}
        </NativeSelect></Label>}
        {moduleId && (!series?<Loading error={state.error}/>:<Label>Offene Serie<NativeSelect name="seriesId" key={moduleId} defaultValue="" required>
          <option value="">{series.length?'Serie wählen':'Keine passende offene Serie'}</option>
          {series.map(s=><option key={s.id} value={s.id}>{s.values.title} · {s.id.slice(0,8)}</option>)}
        </NativeSelect></Label>)}
        <Label className="portal-check"><NativeCheckbox name="identity" required/>
          Identität, Rückruf und Termin persönlich geprüft</Label>
        <Button type="submit" isDisabled={!matchesContact(patient.data,contact) || (!!moduleId && !series?.length)}>
          Verbindlich buchen</Button>
      </Form>)}
      {mode==='counter' && (!alternatives.length?<p>Zuerst ein weiteres Zeitfenster freigeben.</p>:
        <Form className="portal-stack" onSubmit={action.submit(async form=>{
          await api(path+'counter','POST',{revision,slotId:form.get('slotId')})
          update('Gegenvorschlag hinterlegt. Die Rückmeldung steht aus.')
        })}>
          <Label>Anderes Zeitfenster<NativeSelect name="slotId" required defaultValue="">
            <option value="">Zeitfenster wählen</option>
            {alternatives.map(s=><option key={s.id} value={s.id}>{slotName(s,users)}</option>)}
          </NativeSelect></Label>
          <small>Der Vorschlag ist mit dem Beleg abrufbar. Er reserviert keinen Platz und löst keine Nachricht aus.</small>
          <Button type="submit">Vorschlag hinterlegen</Button>
        </Form>)}
      {mode==='decline' && <>
        <p>Die Anfrage wird ohne Buchung beendet. Die Person kann die Ablehnung mit ihrem Beleg abrufen.</p>
        <Button variant="outline" className="danger" onPress={()=>act('decline','Anfrage abgelehnt.')}>Anfrage endgültig ablehnen</Button>
      </>}
      <ErrorBox message={action.error}/>
      <div className="portal-buttons">
        <Button variant="outline" onPress={close}>Schließen</Button>
        {action.error && <Button variant="link" onPress={()=>update('Anfragen neu geladen.')}>Anfragen neu laden</Button>}
      </div>
    </div>
  </Modal>
}
