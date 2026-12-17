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
    <label>Vorname<input name="firstName" required maxLength={100}/></label>
    <label>Nachname<input name="lastName" required maxLength={100}/></label>
    <label>Geburtsdatum<input type="date" name="birthDate" min="0001-01-01" max={calendarDate()} required/></label>
    <label>Rückrufnummer<input type="tel" name="phone" minLength={3} maxLength={48} required/></label>
  </>
}

function Secret({code}:{code:string}) {
  return <div className="portal-secret">
    <label>Geheimer Abrufbeleg<input readOnly value={code} onFocus={e=>e.target.select()}/></label>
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
      <button className="btn" aria-pressed={!lookup} onClick={()=>{toggle(false);select(undefined);action.clear()}}><CalendarCheck/>Termin anfragen</button>
      <button className="btn" aria-pressed={lookup} onClick={()=>{toggle(true);select(undefined);action.clear()}}><KeyRound/>Anfrage abrufen</button>
    </div>}
    {code ? <article className="card">
      <h2 tabIndex={-1} ref={heading}>{receipt?portalLabels[receipt.status]:'Noch keine Rückmeldung'}</h2>
      {receipt && <>
        {!['cancelled','changed'].includes(receipt.status) && <h3>{moment(receipt.slot)}</h3>}
        <p>{messages[receipt.status]}</p>
        {receipt.status==='offered' && <div className="portal-buttons">
          {[true,false].map(accept=><button className={'btn'+(accept?' primary':'')} key={String(accept)}
            onClick={()=>action.run(async()=>set(await publicRequest<Receipt>('respond',{code,revision:receipt.revision,accept})))}>
            {accept?'Vorschlag annehmen':'Vorschlag ablehnen'}</button>)}
        </div>}
      </>}
      {receipt&&<BookingReceipt key={receipt.status+receipt.revision} receipt={receipt} code={code} show={set}/>}
      <Secret code={code}/>
      <small>Der Beleg gilt bis {receiptDays} Tage nach dem zuletzt angefragten Termin. Diese Ansicht schließt nach fünf Minuten.</small>
      <div className="portal-buttons">
        <button className="btn" onClick={()=>action.run(()=>check(code))}><RefreshCw/>Stand prüfen</button>
        <button className="btn primary" onClick={clear}>Ansicht schließen</button>
      </div>
    </article> : lookup ? <form className="card portal-stack" autoComplete="off" onSubmit={action.submit(async form=>{
      await check(String(form.get('code')).trim().toLowerCase())
    })}>
      <h2>Anfrage wiederfinden</h2>
      <label>Abrufbeleg<input required name="code" autoCapitalize="none" spellCheck={false} minLength={48} maxLength={48}/></label>
      <button className="btn primary">Stand abrufen</button>
      <small>Beleg verloren? Bitte direkt bei der Praxis nachfragen.</small>
    </form> : chosen ? <article className="card">
      <h2 ref={heading} tabIndex={-1}>{moment(chosen)}</h2>
      <p>Wir benötigen Ihren Namen und Ihr Geburtsdatum für den Abgleich am Empfang sowie eine Telefonnummer für Rückfragen.</p>
      <form className="form-grid" autoComplete="off" onSubmit={action.submit(async form=>{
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
        {'id' in chosen&&<input type="hidden" name="slotId" value={chosen.id}/>}
        <ContactFields/>
        {wish&&<label className="portal-check wide"><input required type="checkbox" name="checked"/>
          Ich möchte {freeWish?'diesen Wunschzeitraum':'nur den gewählten Platz'} und meine Kontaktdaten an den Empfang senden.</label>}
        <small className="wide">Keine Behandlungsangaben eintragen. Diese Anfrage reserviert noch keinen Termin.</small>
        <div className="wide portal-buttons">
          <button type="button" className="btn" onClick={()=>{select(undefined);action.clear();reload(n=>n+1)}}>Zurück</button>
          <button className="btn primary">Anfrage senden</button>
        </div>
      </form>
    </article> : <>
      <h1>Wann passt es Ihnen?</h1>
      <p>Wählen Sie ein Zeitfenster. Der Empfang bestätigt den Termin oder schlägt eine Alternative vor. Sie können auch anrufen.</p>
      <WishPanel wish={wish} set={filter} choose={()=>{if(wish)select(wish)}}/>
      {wish&&<b>Passende freie Zeiten für {moment(wish)}</b>}
      <ErrorBox message={problem}/>
      {!problem && (!matches?<Loading/>:!matches.length?<Empty icon={Clock3}>{wish?'Kein passender Platz. Sie können den Zeitraum selbst anfragen.':'Zurzeit sind keine Zeiten freigegeben.'}</Empty>:
        <div className="portal-list">{matches.map(s=><button key={s.id} onClick={()=>select(s)}>
          <span>{formatDay(s.date,{weekday:'long',day:'numeric',month:'long'})}</span>
          <b>{s.start} – {s.end}</b><ChevronRight size={17}/>
        </button>)}</div>)}
      <button className="link" onClick={()=>{warn('');show(undefined);reload(n=>n+1)}}><RefreshCw size={15}/>Zeiten aktualisieren</button>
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
    <div className="section-head">
      <div><h2>Terminportal</h2><small>Anfragen und Telefon · <a href="/terminportal/" className="link" target="_blank" rel="noreferrer">/terminportal/</a>
        {featureEnabled(me,'patientApp') && ' oder /patienten-app/'} im getrennten Browser öffnen</small></div>
      <div className="portal-buttons">
        <button className="btn square" title="Aktualisieren" aria-label="Anfragen aktualisieren" disabled={busy}
          onClick={()=>{action.clear();update('Ansicht aktualisiert.')}}><RefreshCw/></button>
        <button className="btn" disabled={!choices.length || busy} onClick={()=>launch('phone')}><Phone/>Telefonanfrage</button>
        <button className="btn primary" disabled={busy} onClick={()=>launch('release')}><Plus/>Zeitfenster freigeben</button>
      </div>
    </div>
    <div className="portal-tabs">
      <button className="btn" aria-pressed={view==='requests'} onClick={()=>mode('requests')}>Anfragen ({requests.length})</button>
      <button className="btn" aria-pressed={view==='slots'} onClick={()=>mode('slots')}>Freigaben ({active.length})</button>
      <button className="btn" aria-pressed={view==='bookings'} onClick={()=>mode('bookings')}>Buchungen</button>
    </div>
    <div role="status">{notice}</div>
    {!sheet && <ErrorBox message={action.error}/>}
    {view==='bookings'?<Bookings key={revision} {...{slots,users,revision,update}}/>:view==='slots'?<><p>Eine Freigabe reserviert keine Zeit. Die Praxis kann weiter direkt im Kalender buchen.</p>
      {!active.length?<Empty icon={Clock3}>Keine aktuellen Freigaben.</Empty>:active.map(s=><article className="card portal-row" key={s.id}>
        <div><b>{slotName(s,users)}</b><p>{s.type} · {s.available?'Für Anfragen offen':'Belegt oder nicht mehr verfügbar'}</p></div>
        <button className="btn" disabled={busy} onClick={()=>action.run(async()=>{
          await api(desk+'/slots/'+s.id+'/close','POST',{revision:s.revision})
          update('Freigabe beendet. Offene Anfragen bleiben erhalten.')
        })}>Freigabe beenden</button>
      </article>)}</>:
      !requests.length?<Empty icon={CalendarCheck}>Keine offenen Anfragen. {choices.length?'Über Telefonanfrage einen Anruf erfassen.':'Zuerst ein Zeitfenster freigeben.'}</Empty>:
      requests.map(r=>{
        const slot=label(r.slotId)
        return <article className="card portal-row" key={r.id}>
          <div>
            <small>{r.channel==='phone'?'Telefon':'Portal'} · {formatTimestamp(r.createdAt)}</small>
            <h3>{fullName(r.contact)} · {padDate(r.contact.birthDate)}</h3>
            <p>{slot?slotName(slot,users):r.wish?'Wunschzeitraum · '+moment(r.wish):'Zeitfenster abgelaufen'}</p>
          </div>
          <div className="portal-buttons">
            <span className={'chip'+(r.conflict?' orange':'')}>{portalLabels[r.conflict?'conflict':r.status]}</span>
            <button className="btn" disabled={busy} onClick={()=>launch(r)}>Anfrage prüfen</button>
          </div>
        </article>
      })}
    {code && <Modal title="Telefonanfrage erfasst" onClose={()=>keep('')}>
      <p>Für eine spätere Rückfrage den Beleg nur der anrufenden Person mitteilen. Die Praxis kann auch telefonisch antworten.</p>
      <Secret code={code}/><button className="btn" onClick={()=>keep('')}>Schließen</button>
    </Modal>}
    {typeof sheet==='string' && <Modal title={release?'Zeitfenster freigeben':'Telefonanfrage'} onClose={close}>
      <form className="form-grid" autoComplete="off" inert={busy} onSubmit={action.submit(async form=>{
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
          <label>Datum<input data-focus required name="date" type="date" min={calendarDate()} max={plusDays(calendarDate(),portalHorizon)} defaultValue={plusDays(calendarDate(),1)}/></label>
          <label>Terminart<select name="type" defaultValue="Behandlung">{appointmentTypes.map(t=><option key={t}>{t}</option>)}</select></label>
          <label>Von<input type="time" required name="start" defaultValue="09:00"/></label>
          <label>Bis<input type="time" required name="end" defaultValue="09:30"/></label>
          <label>Behandlung durch<select required name="userId">
            {users.filter(canTreat).map(u=><option value={u.id} key={u.id}>{u.name}</option>)}
          </select></label>
          {sites?<label>Standort und Raum<select name="room" required defaultValue="">
            <option value="">Raum wählen</option>
            {locations.map(l=><optgroup key={l.name} label={l.name}>
              {l.rooms.map(r=><option key={r} value={r}>{l.name} · {r}</option>)}
            </optgroup>)}
          </select></label>:<label>Raum<input name="room" list="portal-rooms" maxLength={100} placeholder="Optional"/>
            <datalist id="portal-rooms">{practice.data.locations.flatMap(l=>l.rooms.map(r=><option key={r}>{r}</option>))}</datalist></label>}
          <small className="wide">Außen sichtbar sind Datum und Uhrzeit. Die Praxis prüft jede Anfrage vor der Buchung.</small>
        </>:<>
          <label className="wide">Freier Platz<select name="slotId" data-focus required>
            {choices.map(s=><option value={s.id} key={s.id}>{slotName(s,users)}</option>)}
          </select></label>
          <ContactFields/>
        </>}
        <ErrorBox message={action.error}/>
        <footer className="actions"><button type="button" className="btn" onClick={close}>Abbrechen</button>
          <button className="btn primary">{release?'Jetzt freigeben':'Anruf erfassen'}</button></footer>
      </form>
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
        {slot && !request.conflict && <button className="btn" aria-pressed={mode==='confirm'} onClick={()=>choose('confirm')}>
          {status==='offered'?'Antwort':'Bestätigen'}</button>}
        <button className="btn" aria-pressed={mode==='counter'} onClick={()=>choose('counter')}>Gegenvorschlag</button>
        <button className="btn" aria-pressed={mode==='decline'} onClick={()=>choose('decline')}>Ablehnen</button>
      </div>
      {mode==='confirm' && status==='offered' && (channel==='phone'?<>
        <p>Wie hat die Person am Telefon auf den Vorschlag geantwortet?</p>
        <div className="portal-buttons">
          <button className="btn" onClick={()=>act('respond','Telefonische Absage erfasst.',{accept:false})}>Telefonisch abgelehnt</button>
          <button className="btn primary" onClick={()=>act('respond','Zustimmung erfasst. Bitte jetzt die Buchung prüfen.',{accept:true})}>Telefonisch zugestimmt</button>
        </div>
      </>:<p>Die Antwort auf den Vorschlag steht aus. Die Person kann über den Abrufbeleg antworten.</p>)}
      {mode==='confirm' && canBook && (!patientId ? <>
        <label>Zur Akte zuordnen<input type="search" maxLength={120} value={query} onChange={e=>search(e.target.value)}/></label>
        <small>Name und Geburtsdatum müssen mit der Anfrage übereinstimmen. Fehlt die Person, zuerst in der Patientenverwaltung aufnehmen.</small>
        <div className="portal-list">
          {!patients.data?<Loading error={patients.error}/>:!patients.data.items.length?<span>Keine Treffer</span>:
            patients.data.items.map(p=><button key={p.id} disabled={!matchesContact(p,contact)} onClick={()=>pick(p.id)}>
              <b>{fullName(p)}</b><span>{padDate(p.birthDate)}</span><ChevronRight size={16}/>
            </button>)}
        </div>
      </>:!patient.data?<Loading error={patient.error}/>:<form className="portal-stack" onSubmit={action.submit(async form=>{
        const booked=await api<Appointment>(path+'accept','POST',{revision,patientId,patientRevision:patient.data!.revision,
          identityConfirmed:form.has('identity'),seriesId:form.get('seriesId')||undefined})
        update('Verbindlich gebucht · '+moment(booked))
      })}>
        <div>
          <h3>Gewählte Akte · {fullName(patient.data)}</h3>
          <p>{padDate(patient.data.birthDate)} · {patient.data.phone || 'Keine Telefonnummer'} · {patient.data.id.slice(0,8)}</p>
          <button type="button" className="link" onClick={()=>{pick('');link('')}}>Zuordnung ändern</button>
        </div>
        {options && options.length>0 && <label>Serienbindung<select value={moduleId} onChange={e=>link(e.target.value)}>
          <option value="">Ohne Serie</option>
          {options.map(m=><option value={m.id} key={m.id}>{m.name}</option>)}
        </select></label>}
        {moduleId && (!series?<Loading error={state.error}/>:<label>Offene Serie<select name="seriesId" key={moduleId} defaultValue="" required>
          <option value="">{series.length?'Serie wählen':'Keine passende offene Serie'}</option>
          {series.map(s=><option key={s.id} value={s.id}>{s.values.title} · {s.id.slice(0,8)}</option>)}
        </select></label>)}
        <label className="portal-check"><input name="identity" required type="checkbox"/>
          Identität, Rückruf und Termin persönlich geprüft</label>
        <button className="btn primary" disabled={!matchesContact(patient.data,contact) || (!!moduleId && !series?.length)}>
          Verbindlich buchen</button>
      </form>)}
      {mode==='counter' && (!alternatives.length?<p>Zuerst ein weiteres Zeitfenster freigeben.</p>:
        <form className="portal-stack" onSubmit={action.submit(async form=>{
          await api(path+'counter','POST',{revision,slotId:form.get('slotId')})
          update('Gegenvorschlag hinterlegt. Die Rückmeldung steht aus.')
        })}>
          <label>Anderes Zeitfenster<select name="slotId" required defaultValue="">
            <option value="">Zeitfenster wählen</option>
            {alternatives.map(s=><option key={s.id} value={s.id}>{slotName(s,users)}</option>)}
          </select></label>
          <small>Der Vorschlag ist mit dem Beleg abrufbar. Er reserviert keinen Platz und löst keine Nachricht aus.</small>
          <button className="btn primary">Vorschlag hinterlegen</button>
        </form>)}
      {mode==='decline' && <>
        <p>Die Anfrage wird ohne Buchung beendet. Die Person kann die Ablehnung mit ihrem Beleg abrufen.</p>
        <button className="btn danger" onClick={()=>act('decline','Anfrage abgelehnt.')}>Anfrage endgültig ablehnen</button>
      </>}
      <ErrorBox message={action.error}/>
      <div className="portal-buttons">
        <button className="btn" onClick={close}>Schließen</button>
        {action.error && <button className="link" onClick={()=>update('Anfragen neu geladen.')}>Anfragen neu laden</button>}
      </div>
    </div>
  </Modal>
}
