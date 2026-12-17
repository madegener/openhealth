// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput,NativeCheckbox} from '@/components/ui/input'
import {useEffect,useRef,useState} from 'react'
import {AlarmClock,ArrowRight,Bell,CalendarDays,CarFront,Check as Tick,House,Lightbulb,LockKeyhole,Settings2} from 'lucide-react'
import {appointmentFileSchema,type AppointmentFile} from '../../shared/household-office'
import {buttonActive,isDue} from '../../shared/household-bridge'
import {actionFor,alertTime,manualAppointment,receiveAppointment,suppression,tripFor,trips,
  type Entry,type Household} from '../../shared/household'
import {timeLabel,wall} from '../../shared/household-rules'
import {rideSummary,syncRides} from '../../shared/household-rides'
import {demand,parseFile} from '../../shared/portfolio-copy'
import {Rides} from './Rides'
import {DevicePanel,RulePanel} from './HouseholdSettings'
import {Check,date,read,task,type Props} from './parts'

export type Save=(next:Household,message:string)=>boolean
function saveFor({folder,update}:Props):Save {
  return (household,message)=>update({...folder,household,rides:syncRides(folder.rides,trips(household))},message)
}
function speak(){
  const local=window.speechSynthesis?.getVoices().find(v=>v.localService&&/^de(-|_)/i.test(v.lang))
  if(!local)return false
  const utterance=new SpeechSynthesisUtterance('Ein Hinweis ist bereit.')
  utterance.voice=local
  utterance.lang=local.lang
  window.speechSynthesis.speak(utterance)
  return true
}
export function PersonalAlert(props:Props){
  const h=props.folder.household
  const [now,tick]=useState(Date.now)
  const [started]=useState(Date.now)
  const seen=useRef(new Set<string>())
  const [muted,notice]=useState(false)
  const enabled=!!h.appointments.length&&(h.rule.display||h.rule.voice)
  useEffect(()=>{
    if(!enabled)return
    tick(Date.now())
    const id=setInterval(()=>tick(Date.now()),5000)
    return ()=>clearInterval(id)
  },[enabled])
  useEffect(()=>{
    if(enabled&&h.rule.voice)window.speechSynthesis?.getVoices()
    return ()=>{if(h.rule.voice)window.speechSynthesis?.cancel()}
  },[enabled,h.rule.voice])
  const active=enabled?h.appointments.filter(e=>!suppression(h,e)&&
    (seen.current.has(e.signal.id)||isDue(alertTime(h,e),started,now))&&buttonActive(alertTime(h,e),now)):[]
  useEffect(()=>{
    for(const entry of active) {
      if(seen.current.has(entry.signal.id)||!isDue(alertTime(h,entry),started,now))continue
      seen.current.add(entry.signal.id)
      if(h.rule.voice)notice(!speak())
    }
  },[active,h,now,started])
  function respond(e:Entry,action:'ack'|'snooze'){
    const at=Date.now()
    tick(at)
    if(!buttonActive(alertTime(h,e),at))return
    saveFor(props)(actionFor(h,e.signal.id,action,new Date(at).toISOString()),
      action==='ack'?'Hinweis quittiert.':'Hinweis um fünf Minuten verschoben.')
  }
  return active.map(e=><section className="screen household-now" key={e.signal.id} aria-label="Persönlicher Hinweis">
    <strong role="status"><Bell/> Ein Hinweis ist bereit.</strong>
    {h.rule.voice&&muted&&<p>Keine lokale deutsche Stimme verfügbar. Der Hinweis bleibt hier sichtbar.</p>}
    <Disclosure><DisclosureTrigger>Einzelheiten auf diesem Gerät</DisclosureTrigger>
      <p>Abfahrt {timeLabel(tripFor(h,e))} · Termin {timeLabel(e.booking)}</p></Disclosure>
    <div className={h.rule.display?'row touch-controls':'row'}>
      <Button variant="plain" className="primary" onPress={()=>respond(e,'ack')}><Tick/>Quittieren</Button>
      <Button variant="plain" onPress={()=>respond(e,'snooze')}><AlarmClock/>5 Minuten später</Button>
    </div>
    <small>Ändert weder die Fahrt noch den Termin.</small>
  </section>)
}

function Schedule({entry,props,edit,rides}:{entry:Entry,props:Props,edit:(v:Entry)=>void,rides:()=>void}){
  const h=props.folder.household
  const {booking:b}=entry
  const trip=tripFor(h,entry)
  const inactive=b.status==='cancelled'
  const why=suppression(h,entry)
  return <article className="sheet trip-sheet">
    <div className="row"><h2><CalendarDays/>{date(b.day)}</h2>
      <span className="pill">{inactive?'Abgesagt':b.proposal?'Vorschlag offen':'Bestätigt'}</span></div>
    <div className="trip-times">
      <div><small>{inactive?'Entfallene Abfahrt':'Abfahrt'}</small><strong>{trip.time}</strong>{trip.day!==b.day&&<small>{date(trip.day)}</small>}</div>
      <span><CarFront/>{h.rule.travelMinutes} min<ArrowRight/></span>
      <div><small>{inactive?'Entfallener Termin':'Termin'}</small><strong>{b.time}</strong></div>
    </div>
    {b.proposal&&<div className="reason"><b>Vorschlag · {timeLabel(b.proposal)}</b>
      <p>Bis die Praxis die Umbuchung bestätigt, gelten die bisherigen Zeiten und die bisherige Fahrt.</p></div>}
    {entry.previous&&!inactive&&<small>Umbuchung · Der bisherige Termin am {timeLabel(entry.previous)} ist ersetzt.</small>}
    {!inactive&&<div className="line"><b><CarFront/> Abholung</b><span>{rideSummary(props.folder.rides,trip)}</span></div>}
    <div className="line"><b><Bell/> Hinweis</b><span>{why??timeLabel(wall(alertTime(h,entry)))}</span></div>
    <div className="row">
      {!inactive&&<Button variant="plain" onPress={rides}>Fahrt organisieren</Button>}
      {entry.source==='manual'&&!inactive&&<Button variant="plain" onPress={()=>edit(entry)}>Eintrag ändern</Button>}
      <small>{entry.source==='manual'?'Selbst erfasst':'Praxisdatei'} · Stand {b.revision}</small>
    </div>
  </article>
}

type Edit={entry?:Entry}
function ScheduleEditor({h,save,edit,close}:{h:Household,save:Save,edit:Edit,close:()=>void}){
  const {entry}=edit
  const [cancel,set]=useState(false)
  const {error,run,busy}=task()
  return <section className="sheet">
    <h2>{entry?'Eintrag ändern':'Selbst eintragen'}</h2>
    <p>Nur für die persönliche Liste. Buchung oder Absage vorher mit der Praxis klären.</p>
    <Form onSubmit={e=>{
      e.preventDefault()
      const fields=new FormData(e.currentTarget)
      run(()=>{
        const next=manualAppointment(h,cancel?entry!.booking.day:String(fields.get('day')),
          cancel?entry!.booking.time:String(fields.get('time')),entry,cancel)
        if(save(next,'Persönliche Liste aktualisiert.'))close()
      })
    }}>
      {!cancel&&<>
        <Label>Termindatum<Input type="date" name="day" required defaultValue={entry?.booking.day}/></Label>
        <Label>Terminzeit<Input type="time" name="time" required defaultValue={entry?.booking.time}/></Label>
      </>}
      {entry&&<Label className="check"><NativeCheckbox checked={cancel} onChange={e=>set(e.target.checked)}/>Als abgesagt markieren</Label>}
      <Check key={String(cancel)}>Diese Angabe ist bestätigt. Bei Änderungen muss ich die Begleitung selbst informieren.</Check>
      <div className="row"><Button variant="plain" type="submit" className="primary" isDisabled={busy}>Eintrag übernehmen</Button>
        <Button variant="plain" type="button" onPress={close}>Abbrechen</Button></div>
    </Form>{error}
  </section>
}

function Inbox({h,save}:{h:Household,save:Save}){
  const [incoming,show]=useState<AppointmentFile>()
  const {run,error,busy}=task()
  const old=h.appointments.find(e=>e.booking.id===incoming?.id)
  return <section className="sheet">
    <h2>Termin abgleichen</h2>
    <p>Die aktuelle Termindatei aus der Patienten-App laden. Name und Beleg bleiben außerhalb der Datei.</p>
    <Label>Termindatei<FileInput accept=".json" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0]
      show(undefined);e.target.value=''
      if(file)run(async()=>{
        const result=appointmentFileSchema.safeParse(parseFile(await read(file,8192)))
        demand(result.success,'Eine Termindatei der Praxis auswählen.')
        if(receiveAppointment(h,result.data)===h)throw Error('Diese oder eine neuere Fassung liegt bereits vor.')
        show(result.data)
      })
    }}/></Label>
    {error}
    {incoming&&<Form key={incoming.id+incoming.revision} onSubmit={e=>{
      e.preventDefault()
      run(()=>{
        const value=receiveAppointment(h,incoming)
        if(save(value,'Termin abgeglichen. Die Praxis erhält keine Haushaltsdaten.'))show(undefined)
      })
    }}>
      <div className="note">
        {old&&<small>Bisher · {timeLabel(old.booking)}</small>}
        <strong>{incoming.status==='cancelled'?'Abgesagt':'Bestätigt'} · {timeLabel(incoming)}</strong>
        {incoming.proposal&&old&&(old.booking.time!==incoming.time||old.booking.day!==incoming.day)&&
          <p>Die bestätigte Zeit hat sich bereits geändert. Frühere Steuerung anhalten und die neue Buchung mit der Praxis abgleichen.</p>}
        {incoming.proposal&&<p>Vorgeschlagen · {timeLabel(incoming.proposal)}. Bis zur Umbuchung gilt die oben bestätigte Zeit.</p>}
        <small>Stand {incoming.revision} · {incoming.id}</small>
      </div>
      <p>Die Datei ist unsigniert. Bitte mit der Praxis abgleichen. Nach einer Änderung der Abfahrt muss die Begleitung neu zusagen.</p>
      <Check>Quelle, Kennung und Uhrzeit stimmen.</Check>
      <div className="row"><Button variant="plain" type="submit" className="primary" isDisabled={busy}>Termin übernehmen</Button>
        <Button variant="plain" type="button" onPress={()=>show(undefined)}>Verwerfen</Button></div>
    </Form>}
  </section>
}
const sections={'Tagesplan':CalendarDays,'Begleitung':CarFront,'Regeln':Settings2,'Geräte':Lightbulb}
export function HouseholdPanel(props:Props){
  const [tab,go]=useState<keyof typeof sections>('Tagesplan')
  const [edit,change]=useState<Edit>()
  const [selectedTrip,selectTrip]=useState<string>()
  const h=props.folder.household,save=saveFor(props)
  const sorted=h.appointments.slice().sort((a,b)=>
    Number(a.booking.status==='cancelled')-Number(b.booking.status==='cancelled')||
    (a.booking.day+a.booking.time).localeCompare(b.booking.day+b.booking.time))
  return <section className="domestic screen" aria-label="Mein Haushalt">
    <div className="row">
      <div className="row" role="group" aria-label="Haushaltsbereiche">
        {(Object.keys(sections) as (keyof typeof sections)[]).map(name=>{
          const Icon=sections[name]
          return <Toggle variant="plain" isSelected={tab===name} key={name} onPress={()=>{go(name);change(undefined);selectTrip(undefined)}}><Icon/>{name}</Toggle>
        })}
      </div>
      <span className="pill"><LockKeyhole/>Privat · Zeit in Deutschland</span>
    </div>
    {h.outdated&&<div className="reason"><b>Alten Signalplan ersetzen</b>
      <p>Die bisherige Steuerung erfährt Änderungen erst beim Einlesen. Bis dahin ausschalten und den aktuellen Plan abgleichen.</p></div>}
    {tab==='Begleitung'?<Rides {...props} trips={trips(h)} initialTrip={selectedTrip}/>:tab==='Regeln'?<RulePanel {...{h,save}}/>:
      tab==='Geräte'?<DevicePanel {...{h,save}}/>:
      <div className="domestic-list">
        <div className="domestic">
          {!sorted.length?<section className="sheet"><h2><House/>Meine Abfahrten</h2>
            <p>Einen bestätigten Termin eintragen oder eine Datei aus der Patienten-App auswählen. Eine gemeinsame Zeit finden Sie unter „Begleitung“.</p>
          </section>:sorted.map(entry=><Schedule key={entry.booking.id} entry={entry} props={props} edit={entry=>change({entry})} rides={()=>{selectTrip(entry.booking.id);go('Begleitung')}}/>)}
        </div>
        <div className="domestic">
          {edit?<ScheduleEditor key={edit.entry?.booking.id} {...{h,save,edit}} close={()=>change(undefined)}/>:<>
            <Inbox {...{h,save}}/>
            <Button variant="plain" onPress={()=>change({})}>Termin selbst eintragen</Button>
            <small>Die Liste funktioniert unabhängig von der Haussteuerung. Änderungen vor dem Schließen über „Mappe sichern“ herunterladen.</small>
          </>}
        </div>
      </div>}
  </section>
}
