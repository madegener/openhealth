import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Form, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {useState} from 'react'
import {CalendarOff, ListOrdered, Plus} from 'lucide-react'
import {can} from '../../shared/access'
import type {User} from '../../shared/types'
import type {Absence,WaitingRequest} from '../../shared/calendar'
import {calendarDate,clock,minutes} from '../../shared/dates'
import type {AppointmentDraft} from './Calendar'
import {api,canTreat,Empty,ErrorBox,fullName,Loading,Modal,padDate,useAction,useQuery} from './common'
import {useLookup} from './directory'
import {CalendarOpenings} from './CalendarOpenings'
import './booking.css'

type PlanningProps={
  users:User[],me:User,date:string,staffId?:string,
  edit:(draft:AppointmentDraft)=>void,refresh:()=>void,
}
type DialogProps=PlanningProps & {close:()=>void}
const waiting='/appointments/waitlist'
const absences='/appointments/absences'

export function CalendarPlanning(props:PlanningProps) {
  const [dialog,open]=useState<'wait'|'absences'>()
  const close=()=>open(undefined)
  return <>
    {can(props.me,'core.calendar.manage') && <Button variant="outline" className="planning-btn" aria-label="Warteliste"
      title="Warteliste" onPress={()=>open('wait')}><ListOrdered/><span>Warteliste</span></Button>}
    <Button variant="outline" className="planning-btn" aria-label="Abwesenheiten" title="Abwesenheiten" onPress={()=>open('absences')}>
      <CalendarOff/><span>Abwesenheiten</span>
    </Button>
    {dialog==='wait' && <Waitlist {...props} close={close}/>}
    {dialog==='absences' && <Absences {...props} close={close}/>}
  </>
}

function Waitlist({date,staffId,close,edit,users,refresh}:DialogProps) {
  const [gaps,show]=useState(false)
  const action=useAction()
  const [revision,reload]=useState(0)
  const [removing,remove]=useState('')
  const list=useQuery<WaitingRequest[]>(waiting,revision)
  const names=useLookup(list.data?.map(w=>w.patientId) ?? [],revision)
  function book(w:WaitingRequest) {
    close()
    const proposed=[date,calendarDate(),w.from].find(d=>d>=w.from && d<=w.to)!
    edit({patientId:w.patientId,userId:w.preferredStaff||staffId,room:w.preferredRoom,type:w.type,seriesId:w.seriesId,waiting:w,
      date:proposed,start:w.start,end:clock(Math.min(minutes(w.end),minutes(w.start)+(w.duration??30)))})
  }
  if(gaps) return <CalendarOpenings users={users} date={date} close={close} refresh={refresh}
    back={()=>{show(false);reload(n=>n+1)}}/>
  return <Modal title="Warteliste" onClose={()=>{if(!action.busy)close()}} className="planning-dialog">
    <div className="planning-head">
      <Button variant="outline" isDisabled={action.busy} onPress={()=>show(true)}>Lücken aus Absagen</Button>
      <Button isDisabled={action.busy} onPress={()=>{close();edit({date,addWait:true})}}><Plus/>Wunsch aufnehmen</Button>
    </div>
    <small>Nach Ende des Wunschzeitraums sortiert</small>
    <ErrorBox message={action.error}/>
    {!list.data || !names.data ? <Loading error={list.error || names.error}/> : !list.data.length ?
      <Empty icon={ListOrdered}>Keine offenen Terminwünsche.</Empty> :
      <ul className="planning-list">{list.data.map(w=>{
        const person=names.data?.find(p=>p.id===w.patientId)
        const past=w.to<calendarDate()
        return <li key={w.id}>
          <div className="planning-description">
            <b>{fullName(person)} {person && '· '+padDate(person.birthDate)}</b>
            <span>{w.type}{w.seriesId && ' · Serie '+w.seriesId.slice(0,8)}</span>
            <small>{padDate(w.from)} – {padDate(w.to)} · {w.start} – {w.end} Uhr</small>
            <small>{w.duration?w.duration+' Min.':'Flexible Dauer'} · {w.preferredRoom||'Raum frei wählbar'} · {w.preferredStaff
              ? users.find(u=>u.id===w.preferredStaff)?.name || 'Person inaktiv' : 'Person frei wählbar'}</small>
            {past && <Badge variant="orange">Wunschzeitraum abgelaufen</Badge>}
          </div>
          <div className="planning-options">
            <Button variant="outline" type="button" isDisabled={action.busy || !person || past} onPress={()=>book(w)}>Termin buchen</Button>
            <Remove active={removing===w.id} disabled={action.busy} select={value=>remove(value?w.id:'')}
              confirm={()=>action.run(async()=>{
                await api(waiting+'/'+w.id,'DELETE')
                remove('');reload(n=>n+1)
              })}/>
          </div>
        </li>
      })}</ul>}
  </Modal>
}

function Remove({active,disabled,select,confirm}:{
  active:boolean,disabled:boolean,select:(value:boolean)=>void,confirm:()=>void,
}) {
  return active ? <>
    <Button variant="link" isDisabled={disabled} onPress={()=>select(false)}>Zurück</Button>
    <Button variant="link" className="danger" isDisabled={disabled} onPress={confirm}>Jetzt entfernen</Button>
  </> : <Button variant="link" className="danger" isDisabled={disabled} onPress={()=>select(true)}>Entfernen</Button>
}

function Absences({users,me,date,staffId,close,refresh}:DialogProps) {
  const [revision,reload]=useState(0)
  const [removing,remove]=useState('')
  const [history,show]=useState(false)
  const [from,setFrom]=useState(date)
  const [to,setTo]=useState(date)
  const list=useQuery<Absence[]>(absences,revision)
  const action=useAction()
  const writable=can(me,'core.calendar.manage') && !me.coverageOnly && !me.teamOnly
  const staff=users.filter(canTreat)
  const shown=list.data?.filter(item=>history || item.to>=calendarDate())
  function update() {
    remove('')
    reload(n=>n+1)
    refresh()
  }
  return <Modal title="Abwesenheiten" className="planning-dialog" onClose={()=>{if(!action.busy)close()}}>
    {writable && <Form layout="grid" inert={action.busy} onSubmit={action.submit(async form=>{
      await api(absences,'POST',{userId:form.get('userId'),from,to})
      if(to<calendarDate()) show(true)
      update()
    })}>
      <Label className="wide">Behandlung durch<NativeSelect data-focus name="userId" required defaultValue={staffId || staff[0]?.id}>
        {staff.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
      </NativeSelect></Label>
      <Label>Erster Tag<Input type="date" name="from" min="0001-01-01" max="9999-12-31" required value={from}
        onChange={e=>{setFrom(e.target.value);if(to<e.target.value)setTo(e.target.value)}}/></Label>
      <Label>Letzter Tag<Input type="date" name="to" min={from} max="9999-12-31" required value={to}
        onChange={e=>setTo(e.target.value)}/></Label>
      <div className="planning-head wide">
        <small>Urlaub und andere Abwesenheiten blockieren ganze Tage. Bestehende Termine zuerst verschieben.</small>
        <Button type="submit" isDisabled={!staff.length}>Zeitraum sperren</Button>
      </div>
    </Form>}
    <ErrorBox message={action.error}/>
    <Label className="absence-history"><NativeCheckbox checked={history} onChange={()=>show(!history)}/>Vergangene Abwesenheiten anzeigen</Label>
    {!shown ? <Loading error={list.error}/> : !shown.length ? <Empty icon={CalendarOff}>Keine Abwesenheiten.</Empty> :
      <ul className="planning-list">{shown.map(a=><li key={a.id}>
        <div className="planning-description">
          <b>{users.find(u=>u.id===a.userId)?.name || 'Ehemaliges Teammitglied'}</b>
          <small>{padDate(a.from)} – {padDate(a.to)}</small>
        </div>
        {writable && <Remove active={removing===a.id} disabled={action.busy} select={value=>remove(value?a.id:'')}
          confirm={()=>action.run(async()=>{await api(absences+'/'+a.id,'DELETE');update()})}/>}
      </li>)}</ul>}
  </Modal>
}

export function AbsenceStrip({days,users,staffId,revision}:{
  days:string[],users:User[],staffId:string,revision:number,
}) {
  const {data,error}=useQuery<Absence[]>(absences,revision)
  if(error) return <ErrorBox message={error}/>
  const matches=data?.filter(a=>(!staffId || a.userId===staffId) && a.from<=days.at(-1)! && a.to>=days[0])
  if(!matches?.length) return null
  return <div className="absence-strip">
    <CalendarOff size={16}/> <b>Abwesend</b>
    {matches.map(a=><span key={a.id}>
      {users.find(u=>u.id===a.userId)?.name || 'Ehemaliges Teammitglied'} · {padDate(a.from)}{a.to!==a.from && ' – '+padDate(a.to)}
    </span>)}
  </div>
}
