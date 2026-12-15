import {useEffect,useRef,useState} from 'react'
import {ArrowRight,CalendarRange,ChevronLeft,ChevronRight,PhoneCall} from 'lucide-react'
import {can} from '../../shared/access'
import {calendarDate,monday,plusDays} from '../../shared/dates'
import {featureEnabled} from '../../shared/features'
import type {Comparison,Displacement,Place,PlanInput,Restriction,WorkProposal} from '../../shared/planning'
import type {Practice} from '../../shared/practice'
import type {User} from '../../shared/types'
import {api,ApiError,canTreat,ErrorBox,Loading,padDate,useAction,useQuery} from './common'
import './planning.css'

type Props={me:User,users:User[],refresh:()=>void}
const letter=(i:number)=>i===0?'A':'B'
const count=(n:number)=>n.toLocaleString('de-DE')

function RestrictionFields({value,rooms,staff,change,index}:{
  value:Restriction,rooms:string[],staff:User[],change:(v:Restriction)=>void,index:number
}) {
  return <fieldset>
    <legend>Variante {letter(index)}</legend>
    <select aria-label={'Einschränkung '+letter(index)} value={value.kind} onChange={e=>change(
      e.target.value==='room'?{kind:'room',room:rooms[0]}:{kind:'morning',userId:staff[0].id,until:'12:00'})}>
      <option value="room" disabled={!rooms.length}>Raum fällt aus</option>
      <option value="morning" disabled={!staff.length}>Arbeitszeit verkürzen</option>
    </select>
    {value.kind==='room'?<select aria-label={'Raum '+letter(index)} value={value.room} required
      onChange={e=>change({...value,room:e.target.value})}>
      {rooms.map(r=><option key={r}>{r}</option>)}
    </select>:<div className="wp-staff">
      <select aria-label={'Fachkraft '+letter(index)} value={value.userId} required
        onChange={e=>change({...value,userId:e.target.value})}>
        {staff.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <label>bis<input type="time" aria-label={'Arbeitsende '+letter(index)} value={value.until}
        required onChange={e=>change({...value,until:e.target.value})}/></label>
    </div>}
  </fieldset>
}

function position(p:Place) {
  return [padDate(p.date),p.start+'–'+p.end,p.room || 'ohne Raum',p.location].filter(Boolean).join(' · ')
}

function Appointment({step}:{step:Displacement}) {
  return <div className="wp-appointment">
    <strong>{step.patientName}</strong> · {step.staff}
    <div>Kalender · {position(step.source)}</div>
    <div className={step.alternative?'wp-alternative':'wp-warning'}>
      {step.alternative?'Vorschlag · '+position(step.alternative):step.blocked || 'Kein freier Ersatz am selben Tag'}
    </div>
  </div>
}

export function Planning(props:Props) {
  const {data,error}=useQuery<Practice>('/practice')
  if(!data) return <Loading error={error}/>
  return <Workspace {...props} practice={data}/>
}

function Workspace({me,users,refresh,practice}:Props & {practice:Practice}) {
  const staff=users.filter(canTreat)
  const rooms=practice.locations.flatMap(l=>l.rooms)
  const assistant=featureEnabled(me,'assistant') && can(me,'core.workflows.manage')
  const allowModel=assistant && can(me,'core.ai.use')
  const model=useQuery<{model:string|null}>(allowModel?'/ai':null)
  const [useModel,enableModel]=useState(false)
  const [date,setDate]=useState(()=>plusDays(monday(calendarDate()),7))
  const [variants,setVariants]=useState<PlanInput['variants']>(()=>{
    const room:Restriction={kind:'room',room:rooms[0] ?? ''}
    const morning:Restriction={kind:'morning',userId:staff[0]?.id ?? '',until:'12:00'}
    return [rooms.length?room:morning,staff.length?morning:{...room,room:rooms[1] ?? room.room}]
  })
  const [result,setResult]=useState<Comparison>()
  const [work,setWork]=useState<WorkProposal>()
  const [stale,block]=useState(false)
  const [saved,setSaved]=useState<string[]>([])
  const {submit,run,error,busy,clear}=useAction()
  const heading=useRef<HTMLHeadingElement>(null)
  const week=date?monday(date):''
  const plan:PlanInput={week,variants}
  const reset=()=>{
    setResult(undefined)
    setWork(undefined)
    block(false)
    clear()
  }
  useEffect(()=>{
    if(!result) return
    const timer=setTimeout(()=>block(true),Math.max(0,result.expiresAt-Date.now()))
    return ()=>clearTimeout(timer)
  },[result])
  useEffect(()=>{if(work) heading.current?.focus()},[work])
  function act(mutation:()=>Promise<void>) {
    void run(async()=>{
      try {await mutation()}
      catch(e) {
        if(e instanceof ApiError && e.status===409) block(true)
        throw e
      }
    })
  }
  const decision=(index:number)=>({plan,token:result!.token,expiresAt:result!.expiresAt,index,confirmed:true})
  const prepare=(index:number)=>act(async()=>{
    setWork(undefined)
    setSaved([])
    setWork(await api<WorkProposal>('/planning/prepare','POST',{...decision(index),useModel}))
  })
  const call=(proposal:WorkProposal,appointmentId:string)=>act(async()=>{
    await api('/planning/callback','POST',{...decision(proposal.index),approval:proposal.approval,appointmentId})
    setSaved(list=>[...list,appointmentId])
    refresh()
  })
  const steps=new Map(result?.variants[work?.index ?? 0].affected.map(a=>[a.id,a]))
  if(!rooms.length && !staff.length) return <div className="page">Bitte zuerst Räume oder Fachkräfte einrichten.</div>

  return <div className="page"><div className="week-planning">
    <div className="wp-intro">
      <h2>Was ändert sich in der Woche?</h2>
      <p>Beide Varianten verwenden denselben Kalenderstand. Die Vorschau verändert keine Termine.</p>
    </div>
    <form className="card" onSubmit={submit(async()=>{
      reset()
      setResult(await api<Comparison>('/planning/compare','POST',plan))
    })}>
      <fieldset disabled={busy}>
        <div className="wp-date">
          <button type="button" className="icon" aria-label="Vorige Woche" disabled={!week}
            onClick={()=>{reset();setDate(plusDays(week,-7))}}><ChevronLeft/></button>
          <input type="date" aria-label="Tag in der Vergleichswoche" value={date} required min="0001-01-01" max="9999-12-25"
            onChange={e=>{reset();setDate(e.target.value)}}/>
          <button type="button" className="icon" aria-label="Nächste Woche" disabled={!week}
            onClick={()=>{reset();setDate(plusDays(week,7))}}><ChevronRight/></button>
          {week && <b>{padDate(week)} – {padDate(plusDays(week,6))}</b>}
        </div>
        <div className="wp-columns">{variants.map((v,i)=>
          <RestrictionFields key={i} index={i} value={v} rooms={rooms} staff={staff} change={next=>{
            reset()
            setVariants(i===0?[next,variants[1]]:[variants[0],next])
          }}/>)}</div>
        <button className="btn primary"><CalendarRange/>{result?'Woche neu vergleichen':'Woche vergleichen'}</button>
      </fieldset>
    </form>
    {result && <>
      <div className="wp-baseline">
        <b>Ausgangslage</b> {count(result.total)} {result.total===1?'Termin':'Termine'} · {count(result.freeRoomMinutes)} {result.freeRoomMinutes===1?'freie Raumminute':'freie Raumminuten'}
        {' · '}{count(result.travelMinutes)} {result.travelMinutes===1?'Minute':'Minuten'} Wegezeit
      </div>
      {assistant && model.data?.model && <label className="wp-model">
        <input type="checkbox" checked={useModel} disabled={busy || stale} onChange={e=>{
          enableModel(e.target.checked)
          setWork(undefined)
        }}/>
        Rückrufe mit lokalem Modell priorisieren. Es erhält nur die Anzahl der Rückrufe mit und ohne Ersatz.
      </label>}
      <div className="wp-columns">{result.variants.map((v,i)=>
        <section key={i} className={'card'+(work?.index===i?' wp-selected':'')}>
          <h3>{letter(i)} · {v.label}</h3>
          <p><strong>{v.kept} von {result.total}</strong> unverändert</p>
          <meter min={0} max={Math.max(result.total,1)} value={v.kept} aria-label={'Unverändert in Variante '+letter(i)}/>
          <dl>
            <div><dt>Verdrängt</dt><dd>{v.affected.length}</dd></div>
            <div><dt>Davon mit Ersatzvorschlag</dt><dd>{v.replaceable}</dd></div>
            <div><dt>Freie Raumminuten</dt><dd>{count(v.freeRoomMinutes)}</dd></div>
            <div><dt>Zusätzliche Wegezeit</dt><dd>{v.extraTravelMinutes} min</dd></div>
          </dl>
          {!!v.affected.length && <details>
            <summary>Betroffene Termine ({v.affected.length})</summary>
            {v.affected.map(step=><Appointment key={step.id} step={step}/>)}
          </details>}
          {assistant && v.affected.some(a=>!a.blocked) &&
            <button type="button" className="btn" disabled={busy || stale} onClick={()=>prepare(i)}>
              Variante {letter(i)} bestätigen und prüfen <ArrowRight/>
            </button>}
        </section>)}</div>
      <details className="wp-method">
        <summary>Wie kommen die Zahlen zustande?</summary>
        <p>Verdrängt sind alle Termine, die der Einschränkung widersprechen. Bereits begonnene und gesperrte
          Termine bleiben belegt. Für verschiebbare Termine suchen wir am selben Tag die nächste Zeit gleicher
          Dauer bei derselben Fachkraft. Die Vorschläge reservieren keinen Platz.</p>
        <p>Freie Raumminuten liegen innerhalb der Öffnungszeit, nach Abzug der Belegung und mit den vorgeschlagenen
          Ersatzplätzen. Sie garantieren keine freie Fachkraft. Zusätzliche Wegezeit ist der Anstieg gegenüber
          der Ausgangswoche aus Standortwechseln und reservierten Wegen.</p>
      </details>
    </>}
    {stale && <div role="alert" className="wp-warning">Die Vorschläge sind gesperrt. Bitte die Woche neu vergleichen.</div>}
    <ErrorBox message={error}/>
    {assistant && work && result && <section className="card wp-work">
      <h3 ref={heading} tabIndex={-1}>Arbeitsvorschlag für Variante {letter(work.index)}</h3>
      <p>{result.variants[work.index].label}. Jede Bestätigung legt eine Rückrufaufgabe an.
        Buchungen und Nachrichten müssen separat freigegeben werden.</p>
      <p>{work.mode==='local'?'Lokales Modell':work.mode==='fallback'?'Modell nicht verfügbar oder ungültige Antwort, lokale Regeln':'Lokale Regeln'}
        {' · '}{work.ordering==='without-place'?'Zuerst Termine ohne Ersatz':'Nach Kalenderzeit sortiert'}</p>
      {work.tasks.map(({id,existing})=><div className="wp-task" key={id}>
        <div>
          <Appointment step={steps.get(id)!}/>
          <small>Zuständig für neue Aufgabe · {work.owner} · fällig am {padDate(work.due)}</small>
        </div>
        {existing || saved.includes(id)?<strong role="status">Aufgabe vorhanden</strong>:
          <button type="button" className="btn primary" disabled={busy || stale}
            onClick={()=>call(work,id)}><PhoneCall/> Rückrufaufgabe anlegen</button>}
      </div>)}
    </section>}
  </div></div>
}
