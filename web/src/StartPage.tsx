import { Button, Toggle } from '@/components/ui/button'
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
    {toggleNames && <Button variant="ghost" title={title} aria-label={title} onPress={toggleNames}>
      {hideNames?<Eye/>:<EyeOff/>}
    </Button>}
    <Button variant="ghost" title="Startseite aktualisieren" aria-label="Startseite aktualisieren" onPress={refresh}><RefreshCw/></Button>
    {lock && <Button variant="ghost" title="Arbeitsplatz sperren" aria-label="Bildschirm sperren" onPress={lock}><LockKeyhole/></Button>}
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
      <Button variant="plain" key={label} onPress={open}>
        <Icon size={18}/>{label}<ChevronRight size={16}/>
      </Button>)}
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
          {add && <Button onPress={add}><Plus/>Neuer Termin</Button>}
          {addPatient && <Button variant={add ? 'outline' : 'default'} onPress={addPatient}><UserRoundPlus/>Neuer Patient</Button>}
          {props.openExample && <Button onPress={props.openExample}><Files/>Beispieldokumente</Button>}
          {!add && !addPatient && <Button variant={props.openExample ? 'outline' : 'default'} onPress={search}><Search/>{directory?'Patienten suchen':'Bereich suchen'}</Button>}
        </div>
      </section>
      {!directory ? <Shortcuts links={links}/> : overview.error ?
        <section className="start-panel start-retry">
          <ErrorBox message={overview.error}/>
          <Button variant="outline" onPress={refresh}><RefreshCw/>Erneut versuchen</Button>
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
      {stats.map(({id,icon:Icon,label})=><Toggle variant="plain" key={id} className={'start-stat '+id}
        isSelected={filter===id} onPress={()=>{
          changeFilter(filter===id?'all':id)
          agenda.current?.focus({preventScroll:true})
          agenda.current?.scrollIntoView({block:'nearest'})
        }}>
        <span><Icon/></span>
        <span><b>{id==='all' ? appointments.length : appointments.filter(slot=>slot.status===id).length}</b>
          {own && id==='all'?'Meine Termine':label}</span>
      </Toggle>)}
      <Button variant="plain" className="start-stat outstanding" onPress={tasks}>
        <span><ListChecks/></span><span><b>{data.tasks.length}</b>Offene Aufgaben</span>
      </Button>
    </div>}
    {hideNames && <p className="start-masked" role="status"><EyeOff size={16}/>Namen und Aufgabentexte sind auf der Startseite ausgeblendet.</p>}
    <ErrorBox message={names.error}/>
    <div className="start-columns">
      {calendar && <section className="start-panel start-agenda" aria-label="Tagesplan">
        <div className="start-heading">
          <h2 ref={agenda} tabIndex={-1}>Tagesplan</h2>
          {canTreat(me) && <div role="group" aria-label="Terminansicht" className="start-scope">
            <Toggle variant="plain" isSelected={!own} onPress={()=>{showOwn(false);changeFilter('all')}}>Alle</Toggle>
            <Toggle variant="plain" isSelected={own} onPress={()=>{showOwn(true);changeFilter('all')}}>Meine</Toggle>
          </div>}
          <Button variant="link" onPress={()=>openDay(own?me.id:undefined,data.day)}>Kalender öffnen<ArrowUpRight size={16}/></Button>
        </div>
        {filter!=='all' && <div className="start-filter">{statusLabels[filter]}
          <Button variant="link" onPress={()=>changeFilter('all')}>Alle Termine zeigen</Button></div>}
        {offset>0 && <Button variant="plain" className="start-more" onPress={()=>{extend(limit+offset);showEarlier(true)}}>
          {offset===1?'Einen früheren Termin anzeigen':offset+' frühere Termine anzeigen'}
        </Button>}
        {!rows.length && <div className="start-empty"><CalendarDays/>
          {filter!=='all'?'Keine Termine mit diesem Status.':own?'Heute keine eigenen Termine.':'Für heute sind keine Termine eingetragen.'}
          {own && !!data.appointments.length && <Button variant="link" onPress={()=>{showOwn(false);changeFilter('all')}}>Zum gesamten Team</Button>}
        </div>}
        {shown.map(slot=><Slot key={slot.id} slot={slot} person={patient(slot.patientId)}
          clinician={staff.get(slot.userId)} time={time}
          open={available(slot.patientId)?()=>openPatient(slot.patientId):undefined}/>)}
        {rows.length>offset+limit && <Button variant="plain" className="start-more" onPress={()=>extend(n=>n+batch)}>
          Weitere Termine anzeigen ({rows.length-offset-limit})</Button>}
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
  return <Button variant="plain" className={'start-slot '+tone(slot.type)+(current?' current':'')} isDisabled={!open} onPress={open}
    title={open?'Patient öffnen':undefined}>
    <span className="start-time"><b>{slot.start}</b><small>{slot.end}</small></span>
    <span className="start-person"><b>{person}</b><small>{slot.type}</small></span>
    <span className="start-room">{clinician}<small>{slot.room}</small></span>
    <span className={'start-status '+slot.status}>{statusLabels[slot.status]}</span>
    {open && <ChevronRight className="start-caret" size={16}/>}
  </Button>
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
    <div className="start-heading"><h2>Meine Aufgaben</h2><Button variant="link" onPress={more}>Alle Aufgaben<ArrowRight size={16}/></Button></div>
    <ErrorBox message={error}/>
    {!hidden && undo && <div className="start-undo" role="status">Aufgabe erledigt
      <Button variant="link" isDisabled={busy} onPress={()=>change(undo,false)}><Undo2 size={15}/>Rückgängig</Button>
    </div>}
    {!items.length && <div className="start-empty"><CheckCircle2/>Keine offenen Aufgaben</div>}
    {items.map(item=><div key={item.id} className="start-task">
      {!readOnly && <Button variant="plain" className="start-tick" isDisabled={busy || !available(item.patientId)}
        aria-label={hidden?'Aufgabe verborgen':'Aufgabe erledigen · '+item.title+' · '+name(item.patientId)}
        onPress={()=>change(item,true)}><Check size={14}/></Button>}
      <Button variant="plain" className="start-task-patient" isDisabled={!available(item.patientId)} onPress={()=>openPatient(item.patientId)}>
        <b>{hidden?'Aufgabe verborgen':item.title}</b><small>{name(item.patientId)}</small>
      </Button>
      <time dateTime={item.due} title={padDate(item.due)} className={item.due<day?'late':item.due===day?'due':''}>
        {item.due<day?'Überfällig':item.due===day?'Heute':item.due===plusDays(day,1)?'Morgen':formatDay(item.due,{day:'numeric',month:'short'})}
      </time>
    </div>)}
  </section>
}
