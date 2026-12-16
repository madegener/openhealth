import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUpRight, Building2, CalendarCheck2, CalendarDays, Check, CheckCircle2,
  ChevronRight, Eye, EyeOff, Files, ListChecks, LockKeyhole, Plus, RefreshCw, Search, Undo2,
  UserRoundCheck, UserRoundPlus, type LucideIcon,
} from 'lucide-react'
import { can } from '../../shared/access'
import { calendarDate, localTime, plusDays } from '../../shared/dates'
import type { DeskOverview, OverviewAppointment, OverviewTask } from '../../shared/desk'
import type { User } from '../../shared/types'
import { api, canTreat, err, ErrorBox, formatDay, fullName, Loading, padDate, statusLabels, useQuery } from './common'
import { useLookup } from './directory'
import { tone } from './schedule'
import './start.css'

type Link = { label:string, icon:LucideIcon, open:()=>void }
type Props = {
  me:User
  users:User[]
  now:Date
  revision:string
  hideNames:boolean
  readOnly:boolean
  add?:()=>void
  addPatient?:()=>void
  openExample?:()=>void
  openPatient:(id:string)=>void
  openDay:(id?:string,day?:string)=>void
  tasks:()=>void
  search:()=>void
  links:Link[]
}

export function StartTools({practice, hideNames, toggleNames, refresh, lock}:{
  practice:string, hideNames:boolean, toggleNames?:()=>void, refresh:()=>void, lock?:()=>void,
}) {
  const title=hideNames?'Namen einblenden':'Namen ausblenden'
  return <div className="start-tools">
    <span><Building2 size={16}/><span title={practice}>{practice}</span></span>
    {toggleNames && <button className="icon" title={title} aria-label={title} onClick={toggleNames}>
      {hideNames?<Eye/>:<EyeOff/>}
    </button>}
    <button className="icon" title="Startseite aktualisieren" aria-label="Startseite aktualisieren" onClick={refresh}><RefreshCw/></button>
    {lock && <button className="icon" title="Arbeitsplatz sperren" aria-label="Bildschirm sperren" onClick={lock}><LockKeyhole/></button>}
  </div>
}

function greeting(time:string) {
  if(time<'05:00') return 'Hallo'
  if(time<'11:00') return 'Guten Morgen'
  if(time<'18:00') return 'Guten Tag'
  return 'Guten Abend'
}

function Shortcuts({links}: {links:Link[]}) {
  return <section className="start-panel start-links" aria-label="Schnellzugriff">
    <h2>Schnellzugriff</h2>
    {links.map(({label,icon:Icon,open})=>
      <button key={label} onClick={open}>
        <Icon size={18}/>{label}<ChevronRight size={16}/>
      </button>)}
  </section>
}

export function StartPage(props:Props) {
  const {me,now,add,addPatient,revision,search,links}=props
  const directory=can(me,'core.patients.read')
  const [stamp,reload]=useState(0)
  const refresh=()=>reload(r=>r+1)
  const day=calendarDate(now)
  const time=localTime(now)
  const overview=useQuery<DeskOverview>(directory ? '/desk/overview' : null, [day,revision,stamp].join('/'))
  useEffect(()=>{
    if(!directory) return
    const check=()=>{if(!document.hidden) refresh()}
    const timer=window.setInterval(check,60000)
    document.addEventListener('visibilitychange',check)
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',check)}
  },[directory])

  return <div className="page start-page">
    <div className="start-inner">
      <section className="start-welcome">
        <p><time dateTime={overview.data?.day ?? day}>{formatDay(overview.data?.day ?? day,{dateStyle:'full'})}</time>
          <span>{time} Uhr</span></p>
        <h2>{greeting(time)}, {me.name}</h2>
        <div>
          {add && <button className="btn primary" onClick={add}><Plus/>Neuer Termin</button>}
          {addPatient && <button className={'btn'+(!add?' primary':'')} onClick={addPatient}><UserRoundPlus/>Neuer Patient</button>}
          {props.openExample && <button className="btn primary" onClick={props.openExample}><Files/>Beispieldokumente</button>}
          {!add && !addPatient && <button className={props.openExample?'btn':'btn primary'} onClick={search}><Search/>{directory?'Patienten suchen':'Bereich suchen'}</button>}
        </div>
      </section>
      {!directory ? <Shortcuts links={links}/> : overview.error ?
        <section className="start-panel start-retry">
          <ErrorBox message={overview.error}/>
          <button className="btn" onClick={refresh}><RefreshCw/>Erneut versuchen</button>
        </section> : !overview.data ? <Loading/> :
        <Day key={overview.data.day} {...props} data={overview.data} refresh={refresh} stamp={stamp}/>}
    </div>
  </div>
}

type Filter='all'|'arrived'|'completed'
const stats=[
  {id:'all',label:'Termine heute',icon:CalendarDays},
  {id:'arrived',label:'Eingetroffen',icon:UserRoundCheck},
  {id:'completed',label:'Abgeschlossen',icon:CalendarCheck2},
] as const
const batch=6

function Day({me,users,now,hideNames,readOnly,openDay,openPatient,tasks,links,data,refresh,stamp,revision}:Props & {
  data:DeskOverview, refresh:()=>void, stamp:number,
}) {
  const calendar=can(me,'core.calendar.read')
  const [own,showOwn]=useState(data.workspace==='treatment' && canTreat(me))
  const [filter,select]=useState<Filter>('all')
  const [limit,extend]=useState(batch)
  const agenda=useRef<HTMLHeadingElement>(null)
  const appointments=own ? data.appointments.filter(slot=>slot.userId===me.id) : data.appointments
  const rows=filter==='all' ? appointments : appointments.filter(slot=>slot.status===filter)
  // Start at the first open slot, but keep the earlier appointments reachable.
  const firstOpen=rows.findIndex(slot=>slot.status!=='completed')
  const [earlier,showEarlier]=useState(false)
  const offset=!earlier && firstOpen>0 ? firstOpen : 0
  const shown=rows.slice(offset,offset+limit)
  const pending=data.tasks.slice(0,4)
  const names=useLookup(hideNames?[]:[...shown,...pending].map(item=>item.patientId),revision+'/'+stamp)
  const people=new Map(names.data?.map(person=>[person.id,fullName(person)]))
  const duplicates=new Set<string>()
  const seen=new Set<string>()
  for(const name of people.values()) {
    if(seen.has(name)) duplicates.add(name)
    seen.add(name)
  }
  for(const person of names.data ?? []) {
    const name=fullName(person)
    if(duplicates.has(name)) people.set(person.id,name+' · '+padDate(person.birthDate))
  }
  const staff=new Map(users.map(user=>[user.id,user.name]))
  const patient=(id:string)=>hideNames?'Name verborgen':people.get(id) ?? (names.data || names.error?'Zuordnung prüfen':'Wird geladen …')
  const available=(id:string)=>!hideNames && people.has(id)
  function changeFilter(next:Filter) {
    select(next)
    extend(batch)
    showEarlier(false)
  }
  const time=localTime(now)

  return <>
    {calendar && <div role="group" aria-label={own?'Mein Tag':'Praxistag'} className="start-metrics">
      {stats.map(({id,icon:Icon,label})=><button key={id} className={'start-stat '+id}
        aria-pressed={filter===id} onClick={()=>{
          changeFilter(filter===id?'all':id)
          agenda.current?.focus({preventScroll:true})
          agenda.current?.scrollIntoView({block:'nearest'})
        }}>
        <span><Icon/></span>
        <span><b>{id==='all' ? appointments.length : appointments.filter(slot=>slot.status===id).length}</b>
          {own && id==='all'?'Meine Termine':label}</span>
      </button>)}
      <button className="start-stat outstanding" onClick={tasks}>
        <span><ListChecks/></span><span><b>{data.tasks.length}</b>Offene Aufgaben</span>
      </button>
    </div>}
    {hideNames && <p className="start-masked" role="status"><EyeOff size={16}/>Namen und Aufgabentexte sind auf der Startseite ausgeblendet.</p>}
    <ErrorBox message={names.error}/>
    <div className="start-columns">
      {calendar && <section className="start-panel start-agenda" aria-label="Tagesplan">
        <div className="start-heading">
          <h2 ref={agenda} tabIndex={-1}>Tagesplan</h2>
          {canTreat(me) && <div role="group" aria-label="Terminansicht" className="start-scope">
            <button aria-pressed={!own} onClick={()=>{showOwn(false);changeFilter('all')}}>Alle</button>
            <button aria-pressed={own} onClick={()=>{showOwn(true);changeFilter('all')}}>Meine</button>
          </div>}
          <button className="link" onClick={()=>openDay(own?me.id:undefined,data.day)}>Kalender öffnen<ArrowUpRight size={16}/></button>
        </div>
        {filter!=='all' && <div className="start-filter">{statusLabels[filter]}
          <button className="link" onClick={()=>changeFilter('all')}>Alle Termine zeigen</button></div>}
        {offset>0 && <button className="start-more" onClick={()=>{extend(limit+offset);showEarlier(true)}}>
          {offset===1?'Einen früheren Termin anzeigen':offset+' frühere Termine anzeigen'}
        </button>}
        {!rows.length && <div className="start-empty"><CalendarDays/>
          {filter!=='all'?'Keine Termine mit diesem Status.':own?'Heute keine eigenen Termine.':'Für heute sind keine Termine eingetragen.'}
          {own && !!data.appointments.length && <button className="link" onClick={()=>{showOwn(false);changeFilter('all')}}>Zum gesamten Team</button>}
        </div>}
        {shown.map(slot=><Slot key={slot.id} slot={slot} person={patient(slot.patientId)}
          clinician={staff.get(slot.userId)} time={time}
          open={available(slot.patientId)?()=>openPatient(slot.patientId):undefined}/>)}
        {rows.length>offset+limit && <button className="start-more" onClick={()=>extend(n=>n+batch)}>
          Weitere Termine anzeigen ({rows.length-offset-limit})</button>}
      </section>}
      <MyTasks items={pending} day={data.day} openPatient={openPatient} hidden={hideNames} more={tasks} readOnly={readOnly}
        name={patient} available={available} refresh={refresh}/>
      <Shortcuts links={links.slice(0,4)}/>
    </div>
  </>
}

function Slot({slot,person,clinician,time,open}:{
  slot:OverviewAppointment, person:string, clinician?:string, time:string, open?:()=>void,
}) {
  const current=slot.start<=time && time<slot.end && slot.status!=='completed'
  return <button className={'start-slot '+tone(slot.type)+(current?' current':'')} disabled={!open} onClick={open}
    title={open?'Patient öffnen':undefined}>
    <span className="start-time"><b>{slot.start}</b><small>{slot.end}</small></span>
    <span className="start-person"><b>{person}</b><small>{slot.type}</small></span>
    <span className="start-room">{clinician}<small>{slot.room}</small></span>
    <span className={'start-status '+slot.status}>{statusLabels[slot.status]}</span>
    {open && <ChevronRight className="start-caret" size={16}/>}
  </button>
}

function MyTasks({items,day,openPatient,hidden,more,name,available,refresh,readOnly}:{
  items:OverviewTask[], day:string, openPatient:Props['openPatient'], hidden:boolean, more:()=>void,
  name:(id:string)=>string, available:(id:string)=>boolean, refresh:()=>void, readOnly:boolean,
}) {
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const [undo,setUndo]=useState<OverviewTask>()
  async function change(item:OverviewTask,done:boolean) {
    if (readOnly) return
    setBusy(true)
    warn('')
    try {
      await api('/tasks/'+item.id,'PATCH',{done,revision:item.revision})
      setUndo(done?{...item,revision:item.revision+1}:undefined)
    } catch(e) {
      warn(err(e))
      setUndo(undefined)
    } finally {
      setBusy(false)
      refresh()
    }
  }
  return <section className="start-panel start-tasks" aria-label="Meine Aufgaben">
    <div className="start-heading"><h2>Meine Aufgaben</h2><button className="link" onClick={more}>Alle Aufgaben<ArrowRight size={16}/></button></div>
    <ErrorBox message={error}/>
    {!hidden && undo && <div className="start-undo" role="status">Aufgabe erledigt
      <button className="link" disabled={busy} onClick={()=>change(undo,false)}><Undo2 size={15}/>Rückgängig</button>
    </div>}
    {!items.length && <div className="start-empty"><CheckCircle2/>Keine offenen Aufgaben</div>}
    {items.map(item=><div key={item.id} className="start-task">
      {!readOnly && <button className="start-tick" disabled={busy || !available(item.patientId)}
        aria-label={hidden?'Aufgabe verborgen':'Aufgabe erledigen · '+item.title+' · '+name(item.patientId)}
        onClick={()=>change(item,true)}><Check size={14}/></button>}
      <button className="start-task-patient" disabled={!available(item.patientId)} onClick={()=>openPatient(item.patientId)}>
        <b>{hidden?'Aufgabe verborgen':item.title}</b><small>{name(item.patientId)}</small>
      </button>
      <time dateTime={item.due} title={padDate(item.due)} className={item.due<day?'late':item.due===day?'due':''}>
        {item.due<day?'Überfällig':item.due===day?'Heute':item.due===plusDays(day,1)?'Morgen':formatDay(item.due,{day:'numeric',month:'short'})}
      </time>
    </div>)}
  </section>
}
