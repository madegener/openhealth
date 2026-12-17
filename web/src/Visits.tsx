import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { FieldSet, Form, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useEffect,useRef,useState} from 'react'
import {CarFront,CheckCircle2,LockKeyhole,MapPin,RefreshCw,ShieldCheck,WifiOff} from 'lucide-react'
import {can} from '../../shared/access'
import {featureEnabled} from '../../shared/features'
import {calendarDate,clock,minutes} from '../../shared/dates'
import type {User} from '../../shared/types'
import {visitFields,visitLabels,visitMinutes,type VisitContent,type VisitDraft,type VisitField,
  type VisitPacket,type VisitResult,type VisitStop} from '../../shared/visits'
import {api,Empty,ErrorBox,fullName,Loading,padDate,useAction,useQuery} from './common'
import './visits.css'

interface Props {me:User,lock:()=>void,refresh:()=>void}
type Bundle={packets:VisitPacket[],until:number,expires:number}
const endpoint=(id:string)=>'/visits/'+id
const stamp=(stop:VisitStop)=>({appointmentRevision:stop.appointmentRevision,revision:stop.revision,confirmed:true})
const name=(stop:VisitStop)=>fullName(stop.patient)+' · '+padDate(stop.patient.birthDate)

export function Visits(props:Props) {
  const {me}=props
  if(!featureEnabled(me,'visits') || !['core.patients.read','core.records.read','core.records.write',
    'core.calendar.read','core.calendar.manage'].every(p=>can(me,p))) return <ErrorBox message="Kein Zugriff auf Hausbesuche."/>
  return <Day key={me.id} {...props}/>
}

function Day({lock,refresh,me}:Props) {
  const [date,choose]=useState(calendarDate)
  const [revision,reload]=useState(0)
  const [bundle,open]=useState<Bundle>()
  const [offline,network]=useState(!navigator.onLine)
  const [review,check]=useState<VisitResult>()
  const locking=useRef(lock)
  locking.current=lock
  useEffect(()=>{
    function update(){network(!navigator.onLine)}
    window.addEventListener('offline',update)
    window.addEventListener('online',update)
    return ()=>{
      window.removeEventListener('offline',update)
      window.removeEventListener('online',update)
    }
  },[])
  useEffect(()=>{
    if(!bundle) return
    const close=()=>{open(undefined);locking.current()}
    const timer=window.setTimeout(close,Math.max(0,bundle.until-performance.now()))
    const visibility=()=>{if(document.hidden || performance.now()>=bundle.until || Date.now()>=bundle.expires) close()}
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true}
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('beforeunload',warn)
    window.addEventListener('focus',visibility)
    return ()=>{
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('beforeunload',warn)
      window.removeEventListener('focus',visibility)
    }
  },[bundle])
  function back(){
    if(bundle && !window.confirm('Tagesausschnitt schließen? Noch nicht abgeglichene Entwürfe gehen verloren.')) return
    check(undefined);open(undefined);reload(n=>n+1)
  }
  return <section className="page visits">
    <div className="visits-wrap">
      <SectionHeader>
        <div><h2>{bundle?'Unterwegs':review?'Abgleich':'Meine Tagesroute'}</h2><small>Physiotherapie · Labor mit Testdaten</small></div>
        <div className="visits-tools">
          {bundle || review ? <Button variant="outline" onPress={back}>Zur Route</Button> : <>
            <Label>Besuchstag<Input type="date" value={date} onChange={e=>choose(e.target.value)}/></Label>
            <Button variant="outline" type="button" onPress={back}><RefreshCw/>Aktualisieren</Button>
          </>}
          <Button variant="outline" type="button" onPress={lock}><LockKeyhole/>Tablet sperren</Button>
        </div>
      </SectionHeader>
      {offline && <div className="visits-warning" role="status"><WifiOff/>Offline · Nur mitgenommene Inhalte nutzen. Nach der Rückkehr abgleichen.</div>}
      {bundle ? <>
        <p className="visits-warning">Nur in diesem Tab bis höchstens {new Date(bundle.expires).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})} Uhr.
          Bei Sperre, Wechsel oder Ablauf gehen lokale Eingaben verloren. Vorher mit dem Server abgleichen.</p>
        {bundle.packets.map(packet=><MobileVisit key={packet.receipt.id} packet={packet} refresh={refresh}/>)}
      </> : !offline && review ? <Review initial={review} refresh={refresh}/> :
        !offline && date && <Plan key={date+'/'+revision} date={date} open={open} review={check}
          update={()=>{reload(n=>n+1);refresh()}} canPlan={can(me,'physiotherapy.series.schedule')}/>}
    </div>
  </section>
}

function Plan({date,open,review,update,canPlan}:{date:string,open:(b:Bundle)=>void,review:(r:VisitResult)=>void,update:()=>void,canPlan:boolean}) {
  const {data,error}=useQuery<{items:VisitStop[]}>('/visits?date='+date)
  const [choice,choose]=useState<Record<string,VisitField[]>>({})
  const [confirmed,confirm]=useState(false)
  const action=useAction()
  if(!data) return <Loading error={error}/>
  if(!data.items.length) return <Empty icon={MapPin}>Keine eigenen Physiotherapietermine für diesen Tag. Im Kalender eine Behandlung mit Verordnung eintragen.</Empty>
  const selected=data.items.filter(s=>choice[s.id])
  function set(id:string,fields?:VisitField[]) {
    const next={...choice}
    if(fields) next[id]=fields
    else delete next[id]
    choose(next);confirm(false)
  }
  async function take(){
    const packets:VisitPacket[]=[]
    let until=Infinity,expires=Infinity
    for(const stop of selected) {
      const now=performance.now(), wall=Date.now()
      const packet=await api<VisitPacket>(endpoint(stop.id)+'/prepare','POST',{...stamp(stop),include:choice[stop.id]})
      packets.push(packet)
      until=Math.min(until,now+packet.remaining)
      expires=Math.min(expires,wall+packet.remaining)
    }
    if(!packets.length || until<=performance.now() || document.hidden) throw Error('Bitte neu vorbereiten.')
    open({packets,until,expires})
  }
  return <>
    <p className="visits-help">Für Hausbesuche zuerst die Wegezeit vor oder nach dem Termin reservieren. Nur heutige, ausdrücklich ausgewählte Besuche und Unterlagen mitnehmen.</p>
    {data.items.map(stop=><Card as="article" key={stop.id}>
      <Stop stop={stop}/>
      {stop.pending ? <Button isDisabled={action.busy} onPress={()=>action.run(async()=>{
        review(await api<VisitResult>(endpoint(stop.id)+'/resume','POST',{}))
      })}>Gespeicherten Entwurf abgleichen</Button> :
        stop.documented ? <Badge variant="green">Dokumentiert</Badge> : <>
          {canPlan && <Travel stop={stop} update={update} disabled={action.busy}/>}
          {!!(stop.before || stop.after) && date===calendarDate() && <div className="visits-pick">
            <Label className="checkbox"><NativeCheckbox checked={!!choice[stop.id]} disabled={action.busy}
              onChange={e=>set(stop.id,e.target.checked?[]:undefined)}/>Diesen Besuch mitnehmen</Label>
            {choice[stop.id] && <FieldSet disabled={action.busy}>
              <legend>Zusätzlich zu Name, Geburtsdatum und Termin</legend>
              {visitFields.map(field=><Label key={field} className="checkbox">
                <NativeCheckbox checked={choice[stop.id].includes(field)} onChange={e=>set(stop.id,e.target.checked?
                  [...choice[stop.id],field]:choice[stop.id].filter(i=>i!==field))}/>{visitLabels[field]}
              </Label>)}
            </FieldSet>}
          </div>}
        </>}
    </Card>)}
    {selected.length>0 && <Card as="section">
      <h3>Tagesausschnitt · {selected.length} ausgewählt</h3>
      <p className="visits-help">Höchstens {visitMinutes} Minuten im geöffneten Tab, längstens bis zur Sitzungs- oder Zugriffsgrenze.
        Bei Inaktivität, Wechsel in den Hintergrund oder Sperre endet die lokale Ansicht.
        Unabgeglichene Eingaben gehen verloren. Bei eingeschränkten Konten kann bereits der Verbindungsverlust sperren.</p>
      <Label className="checkbox"><NativeCheckbox checked={confirmed} disabled={action.busy}
        onChange={e=>confirm(e.target.checked)}/>Personen, Termine und mitgenommene Unterlagen geprüft</Label>
      <Button isDisabled={!confirmed || action.busy} onPress={()=>action.run(take)}>Tagesausschnitt öffnen</Button>
    </Card>}
    <ErrorBox message={action.error}/>
  </>
}

function Stop({stop:s}:{stop:VisitStop}) {
  return <div className="visits-stop">
    <strong>{s.start} – {s.end}</strong>
    <div><b>{name(s)}</b><small>{padDate(s.date)} · Terminstand {s.appointmentRevision}{s.cancelled?' · Abgesagt':''}</small></div>
    {!!(s.before || s.after) && !s.cancelled && <span><CarFront/>Mit Weg {clock(minutes(s.start)-s.before)} – {clock(minutes(s.end)+s.after)}</span>}
  </div>
}

function Travel({stop,update,disabled}:{stop:VisitStop,update:()=>void,disabled:boolean}) {
  const action=useAction()
  const busy=disabled || action.busy
  const save=async(before:number,after:number)=>{
    await api(endpoint(stop.id)+'/travel','POST',{...stamp(stop),before,after})
    update()
  }
  return <>
    <Form className="visits-tools" onSubmit={action.submit(async form=>{
      const before=Number(form.get('before')),after=Number(form.get('after'))
      if(!before && !after) throw Error('Mindestens einen Weg in Minuten angeben.')
      await save(before,after)
    })}>
      <Label>Anfahrt in Min.<Input type="number" name="before" required min={0} max={240} defaultValue={stop.before} disabled={busy}/></Label>
      <Label>Rückweg in Min.<Input type="number" name="after" required min={0} max={240} defaultValue={stop.after} disabled={busy}/></Label>
      <Button variant="outline" type="submit" isDisabled={busy}><CarFront/>Wegezeit reservieren</Button>
      {!!(stop.before || stop.after) && <Button variant="outline" isDisabled={busy} type="button"
        onPress={()=>action.run(()=>save(0,0))}>Wegezeit freigeben</Button>}
    </Form>
    <ErrorBox message={action.error}/>
  </>
}

function Contents({items}:{items:VisitContent[]}) {
  return <dl className="visits-content">{items.map(item=><div key={item.label}>
    <dt>{item.label}</dt><dd>{item.text}</dd>
    {item.changes.map((change,i)=><dd key={i} className="visits-warning">{change}</dd>)}
  </div>)}</dl>
}

function MobileVisit({packet,refresh}:{packet:VisitPacket,refresh:()=>void}) {
  const [draft,set]=useState<VisitDraft>({notes:'',exercises:'',evidence:'Offen'})
  const [result,display]=useState<VisitResult>()
  const action=useAction()
  if(result) return <Review initial={result} refresh={refresh}/>
  return <Card as="article">
    <Stop stop={packet.stop}/>
    <Contents items={packet.content}/>
    <h3>Unbestätigter Entwurf · nur auf diesem Gerät</h3>
    <Form layout="grid" onSubmit={action.submit(async()=>{
      display(await api<VisitResult>(endpoint(packet.stop.id)+'/review','POST',{receipt:packet.receipt,...draft},AbortSignal.timeout(10000)))
    })}>
      <Label className="wide">Behandlungsverlauf<Textarea required rows={4} disabled={action.busy} value={draft.notes} autoComplete="off"
        maxLength={8000} onChange={e=>set({...draft,notes:e.target.value})}/></Label>
      <Label className="wide">Übungen für zu Hause<Textarea disabled={action.busy} rows={2} value={draft.exercises} autoComplete="off"
        maxLength={8000} onChange={e=>set({...draft,exercises:e.target.value})}/></Label>
      <Label>Leistungsnachweis<NativeSelect value={draft.evidence} disabled={action.busy}
        onChange={e=>set({...draft,evidence:e.target.value as VisitDraft['evidence']})}>
        <option>Offen</option><option>Bestätigt</option>
      </NativeSelect></Label>
      <small>Erst beim Abgleich wird der Entwurf verschlüsselt auf dem Praxisserver gespeichert. Die Sitzung danach getrennt bestätigen.</small>
      <ErrorBox message={action.error}/>
      <Button type="submit" className="wide" isDisabled={action.busy || !draft.notes.trim()}>Entwurf mit Praxisserver abgleichen</Button>
    </Form>
  </Card>
}

function Review({initial,refresh}:{initial:VisitResult,refresh:()=>void}) {
  const [result,set]=useState(initial)
  const [checked,confirm]=useState(false)
  const [discarded,discard]=useState(false)
  const action=useAction()
  if(discarded) return <Card as="article" role="status">Entwurf verworfen.</Card>
  if(result.state==='applied') return <Card as="article" className="visits-success" role="status"><CheckCircle2/>Sitzung übernommen · {result.sessionId.slice(0,8)}</Card>
  const path=endpoint(result.stop.id)
  async function decide(kind:'apply'|'rebase'|'discard'|'resume') {
    if(result.state==='applied') return
    const body=kind==='resume'?{}:{id:result.id,revision:result.revision,confirmed:true,
      ...(kind==='rebase'?{token:result.token}:{})}
    const response=await api<VisitResult>(path+'/'+kind,'POST',body,AbortSignal.timeout(10000))
    if(kind==='discard') discard(true)
    else set(response)
    confirm(false)
    if(kind==='apply' || kind==='discard') refresh()
  }
  return <Card as="article">
    <Stop stop={result.stop}/>
    <h3>{result.state==='conflict'?'Konflikt · Klärung erforderlich':'Abgleich ohne Abweichung'}</h3>
    {result.changes.length>0 && <div className="visits-warning" role="alert">
      {result.changes.join(' · ')}. Ursprünglicher Termin {padDate(result.original.date)}, {result.original.start} – {result.original.end}.
      {!result.token && ' Die Übernahme ist gesperrt.'}
    </div>}
    <Contents items={result.current}/>
    <p className="visits-help">Gespeicherter Entwurf · Nachweis {result.draft.evidence}</p>
    <p className="visits-text">{result.draft.notes}</p>
    {result.draft.exercises && <p className="visits-text">{result.draft.exercises}</p>}
    <Label className="checkbox"><NativeCheckbox checked={checked} disabled={action.busy} onChange={e=>confirm(e.target.checked)}/>
      Identität, aktuellen Stand, Entwurf und Nachweis geprüft</Label>
    <div className="visits-tools">
      {result.state==='ready' && <Button isDisabled={!checked || action.busy}
        onPress={()=>action.run(()=>decide('apply'))}><ShieldCheck/>Sitzung verbindlich übernehmen</Button>}
      {result.token && <Button isDisabled={!checked || action.busy}
        onPress={()=>action.run(()=>decide('rebase'))}>Geänderten Stand für erneute Prüfung übernehmen</Button>}
      <Button variant="outline" type="button" isDisabled={action.busy} onPress={()=>action.run(()=>decide('resume'))}>Erneut abgleichen</Button>
      <Button variant="outline" type="button" isDisabled={action.busy} onPress={()=>{
        if(window.confirm('Gespeicherten Entwurf ohne Übernahme verwerfen?')) void action.run(()=>decide('discard'))
      }}>Entwurf verwerfen</Button>
    </div>
    <ErrorBox message={action.error}/>
  </Card>
}
