import { Checkbox } from '@/components/ui/checkbox'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { NativeSelect } from '@/components/ui/native-select'
import { Button } from '@/components/ui/button'
import type {Practice} from '../../shared/practice'
import { useLookup } from './directory'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Clock3, MessageSquareText, Plus, SlidersHorizontal, UserRound } from 'lucide-react'
import { calendarDate, clock, localTime, minutes, plusDays, plusMonths, weekNumber } from '../../shared/dates'
import { appointmentTypes, type Appointment, type AppointmentType, type User } from '../../shared/types'
import { Avatar, canTreat, formatDay, fullName, Loading, Popover, statusLabels, useQuery } from './common'
import { displayedDays, layout, monthGrid, tone, type View } from './schedule'
import type { WaitingRequest } from '../../shared/calendar'
import { CalendarPlanning, AbsenceStrip } from './CalendarPlanning'
import { VideoCalendar } from './VideoCalendar'

type Options = ReturnType<typeof useSchedule>
export type AppointmentDraft = Partial<Appointment> & {waiting?:WaitingRequest,addWait?:boolean}

export function useSchedule() {
  const [date, setDate] = useState(calendarDate)
  const [view, setView] = useState<View>(window.innerWidth < 740 ? 'Tag' : 'Woche')
  const [weekends, setWeekends] = useState(false)
  const [staffId, setStaffId] = useState('')
  const [hidden, setHidden] = useState<AppointmentType[]>([])
  const [showDone, setShowDone] = useState(true)
  function jump(direction: number) {
    setDate(view === 'Monat' ? plusMonths(date, direction) : plusDays(date, direction * (view === 'Tag' ? 1 : 7)))
  }
  function showDay(day: string) {
    setDate(day)
    setView('Tag')
  }
  function reveal(apt: Appointment) {
    setDate(apt.date)
    setHidden(hidden.filter(item => item !== apt.type))
    if (apt.userId !== staffId) setStaffId('')
    if (apt.status === 'completed') setShowDone(true)
  }
  function toggle(type: AppointmentType) {
    setHidden(hidden.includes(type) ? hidden.filter(item => item !== type) : [...hidden, type])
  }
  return {date, setDate, view, setView, weekends, setWeekends, staffId, setStaffId, hidden, setHidden, showDone, setShowDone, jump, toggle, showDay, reveal}
}
export function MiniCalendar({schedule: s, pick, popup = false}: {schedule: Options, pick: (day: string) => void, popup?: boolean}) {
  const [month, setMonth] = useState(s.date)
  const today = calendarDate()
  const week = s.view === 'Woche' ? displayedDays(s.date, s.view, s.weekends) : []
  return <section className={'mini-calendar' + (popup ? ' popup' : '')} aria-label="Datum wählen">
    <div className="mini-title">
      <b>{formatDay(month, {month: 'long', year: 'numeric'})}</b>
      <Button variant="ghost" size="icon-xs" aria-label="Einen Monat zurück" onPress={() => setMonth(plusMonths(month, -1))}><ChevronLeft/></Button>
      <Button variant="ghost" size="icon-xs" aria-label="Einen Monat weiter" onPress={() => setMonth(plusMonths(month, 1))}><ChevronRight/></Button>
    </div>
    <div className="mini-grid">
      {['Mo','Di','Mi','Do','Fr','Sa','So'].map(day => <span key={day}>{day}</span>)}
      {monthGrid(month).map(day => <button key={day} aria-label={formatDay(day, {dateStyle:'full'})}
        aria-current={day === today ? 'date' : undefined}
        className={[day.slice(0,7) !== month.slice(0,7) && 'other', week.includes(day) && 'week', week.at(-1) === day && 'last', week[0] === day && 'first', day === s.date && 'selected'].filter(Boolean).join(' ')}
        onClick={() => pick(day)}><span>{Number(day.slice(-2))}</span></button>)}
    </div>
  </section>
}

export function Categories({schedule: s}: {schedule: Options}) {
  return <section className="categories">
    <div className="mini-title"><b>Terminarten</b>
      {s.hidden.length > 0 && <Button variant="link" onPress={() => s.setHidden([])}>Alle zeigen</Button>}
    </div>
    {appointmentTypes.map(type => <Checkbox key={type} className={tone(type)}
      isSelected={!s.hidden.includes(type)} onChange={() => s.toggle(type)}>{type}</Checkbox>)}
  </section>
}

export function CalendarActions({schedule: s, users, edit, writable, me, refresh, lab}: {
  schedule:Options,users:User[],writable:boolean,edit:(apt:AppointmentDraft)=>void,me:User,refresh:()=>void,lab?:boolean,
}) {
  const staff = users.filter(canTreat)
  const selected = staff.find(u => u.id === s.staffId)
  return <div className="toolbar">
    <CalendarPlanning me={me} users={users} staffId={selected?.id} date={s.date} edit={edit} refresh={refresh}/>
    {lab && <VideoCalendar me={me} date={s.date} refresh={refresh} edit={edit}/>}
    <Popover label="Behandlungsteam filtern" className={'staff-filter' + (selected ? ' filtered' : '')}
      button={<>{selected ? <Avatar name={selected.name} size={22}/> : <UserRound/>}<span>{selected?.name || 'Alle Behandelnden'}</span><ChevronDown size={14}/></>}>
      {close => <>
        <button onClick={() => {s.setStaffId(''); close()}}><UserRound/>Alle Behandelnden{!s.staffId && <Check/>}</button>
        {staff.map(user => <button key={user.id} onClick={() => {s.setStaffId(user.id); close()}}>
          <Avatar name={user.name} size={24}/>{user.name}{s.staffId === user.id && <Check/>}
        </button>)}
      </>}
    </Popover>
    {writable && <Button onPress={() => edit({date:s.date, userId:selected?.id})}><Plus/>Neuer Termin</Button>}
  </div>
}

interface Props {
  schedule: Options
  users: User[]
  revision: number
  edit: (apt: AppointmentDraft) => void
  now: Date
  sites?:Practice['locations']
}
export function Calendar({schedule:s, users, revision, edit, now,sites}: Props) {
  const days = displayedDays(s.date, s.view, s.weekends)
  const today = calendarDate(now)
  const query = useQuery<Appointment[]>('/appointments?from=' + days[0] + '&to=' + days.at(-1), revision)
  const [branch,setBranch]=useState('')
  const location=sites?.find(l=>l.name===branch)
  const visible = query.data?.filter(a => (!location || location.rooms.some(room=>room.toLowerCase()===a.room.toLowerCase())) && !s.hidden.includes(a.type) && (!s.staffId || a.userId === s.staffId) && (s.showDone || a.status !== 'completed'))
  const namesQuery = useLookup(visible?.map(a=>a.patientId) ?? [],revision)
  const names = new Map((namesQuery.data ?? []).map(p => [p.id, fullName(p)]))
  const title = formatDay(s.date, s.view === 'Tag' ? {day:'numeric', month:'long', year:'numeric'} : {month:'long', year:'numeric'})
  const filtered = !s.showDone || s.hidden.length > 0
  return <div className="calendar">
    <div className="calendar-toolbar">
      <div className="month-label">
        <Popover variant="unstyled" className="date-jump" align="left" label="Datum auswählen" button={<>{title}<ChevronDown size={17}/></>}>
          {close => <MiniCalendar schedule={s} popup pick={d => {s.setDate(d); close()}}/>}
        </Popover>
        {s.view !== 'Monat' && <span className="cw">KW {weekNumber(s.date)}</span>}
      </div>
      <div className="date-controls">
        <Button variant="ghost" aria-label="Zurück" onPress={() => s.jump(-1)}><ChevronLeft/></Button>
        <Button variant="outline" onPress={() => s.setDate(today)}>Heute</Button>
        <Button variant="ghost" aria-label="Weiter" onPress={() => s.jump(1)}><ChevronRight/></Button>
      </div>
      <span className="grow"/>
      <ToggleGroup label="Kalenderansicht" options={['Tag','Woche','Monat'] as const} value={s.view} onChange={s.setView}/>
      <Popover label="Kalenderoptionen" className={'square' + (filtered ? ' filtered' : '')} button={<SlidersHorizontal/>}>
        {() => <div className="options">
          <label><input type="checkbox" checked={s.weekends} onChange={() => s.setWeekends(!s.weekends)}/>Wochenende in Wochenansicht</label>
          <label><input type="checkbox" checked={s.showDone} onChange={() => s.setShowDone(!s.showDone)}/>Abgeschlossene Termine</label>
          <Categories schedule={s}/>
        </div>}
      </Popover>
    </div>
    {sites && sites.length>1 && <div className="calendar-sites">
      <label>Standort <NativeSelect value={location?.name ?? ''} onChange={e=>setBranch(e.target.value)}>
        <option value="">Alle Standorte</option>
        {sites.map(l=><option key={l.name}>{l.name}</option>)}
      </NativeSelect></label>
      {location && <small>{location.rooms.join(' · ')}</small>}
    </div>}
    <AbsenceStrip users={users} staffId={s.staffId} days={days} revision={revision}/>
    {!visible || !namesQuery.data ? <Loading error={query.error || namesQuery.error}/> : s.view === 'Monat'
      ? <Month days={days} selected={s.date} today={today} names={names} events={visible} edit={edit} showDay={s.showDay}/>
      : <Timeline days={days} events={visible} names={names} today={today} time={localTime(now)} users={users} staff={s.staffId} edit={edit} showDay={s.showDay}/>}
  </div>
}

interface GridProps {
  days: string[]
  names: Map<string, string>
  today: string
  events: Appointment[]
  edit: Props['edit']
  showDay: (day: string) => void
}
function Month({days, names, selected, today, events, edit, showDay}: GridProps & {selected: string}) {
  return <div className="month-grid" style={{gridTemplateRows:'38px repeat(' + days.length / 7 + ', minmax(110px, 1fr))'}}>
    {['Mo','Di','Mi','Do','Fr','Sa','So'].map(d => <b key={d}>{d}</b>)}
    {days.map(day => {
      const items = events.filter(a => a.date === day)
      return <div key={day} className={day.slice(0,7) === selected.slice(0,7) ? '' : 'other'}>
        <button className={'number' + (day === today ? ' current' : '')} onClick={() => showDay(day)}>{Number(day.slice(-2))}</button>
        {items.slice(0,2).map(a => <button key={a.id} onClick={() => edit(a)} className={'month-event ' + tone(a.type)}>{a.start} {names.get(a.patientId)}</button>)}
        {items.length > 2 && <button className="more" onClick={() => showDay(day)}>+ {items.length - 2} weitere</button>}
      </div>
    })}
  </div>
}

const hours = Array.from({length:24}, (_,i) => i)
function Timeline({days, names, users, today, time, events, staff, edit, showDay}: GridProps & {
  time: string, staff: string, users: User[],
}) {
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = scroller.current!
    const scale = box.querySelector('.hour')!.getBoundingClientRect().height
    const first = Math.min(480, ...events.map(e => minutes(e.start)))
    box.scrollTop = Math.max(0, first - 18) * scale / 60
  }, [days[0], days.length])
  const single = days.length === 1
  const grid = { '--days': days.length } as CSSProperties
  return <div className={'timeline' + (single ? ' single' : '')} style={grid} ref={scroller}>
    <div className="day-headings">
      <div className="zone" title="Europe/Berlin"><Clock3 size={15}/></div>
      {days.map(day => <button key={day} className={day === today ? 'active-day' : ''} onClick={() => showDay(day)}>
        <span className={'number' + (day === today ? ' current' : '')}>{+day.slice(-2)}</span>
        <span className="weekday">{formatDay(day, {weekday:'long'})}</span>
        <span className="short-day">{formatDay(day, {weekday:'short'}).slice(0,2)}</span>
      </button>)}
    </div>
    <div className="hours-grid">
      <div className="hours">
        {hours.map(h => <div key={h} className="hour"><span>{clock(h * 60)}</span></div>)}
        {days.includes(today) && <span className="time-now" style={{top:minutes(time) / 14.4 + '%'}}>{time}</span>}
      </div>
      {days.map(day => {
        const slots = layout(events.filter(e => e.date === day))
        return <div key={day} className={'day-track' + (day === today ? ' today' : '')}>
          <div className="slots" onClick={e => {
            const rect = e.currentTarget.getBoundingClientRect()
            const start = Math.min(1425, Math.max(0, Math.floor((e.clientY - rect.top) / rect.height * 96) * 15))
            edit({date:day, start:clock(start), userId:staff || undefined})
          }} />
          {slots.map(({event:a, column, count}) => {
            const duration = minutes(a.end) - minutes(a.start)
            const name = names.get(a.patientId)
            const staffName = users.find(user => user.id === a.userId)?.name
            const label = [name, a.start + ' – ' + a.end, a.type, a.room, staffName, statusLabels[a.status]].filter(Boolean).join(' · ')
            return <button key={a.id} className={['event', tone(a.type), duration < 45 && 'compact', duration < 26 && 'short'].filter(Boolean).join(' ')}
              style={{
                left: 'calc(' + column * 100 / count + '% + 4px)', width: 'calc(' + 100 / count + '% - 8px)',
                top: 'calc(' + minutes(a.start) / 14.4 + '% + 1px)', height: 'calc(' + duration / 14.4 + '% - 3px)',
              }} title={label} aria-label={label} onClick={() => edit(a)}>
              <strong><span>{name}</span>{a.status === 'completed' ? <CircleCheck size={14}/> : a.notes && <MessageSquareText size={13}/>}</strong>
              <span className="event-time">{a.start} – {a.end}</span>
              <span className="event-type">{a.type}{single && ' · ' + [staffName, a.room].filter(Boolean).join(' · ')}</span>
            </button>
          })}
          {day === today && <span className="time-line" style={{top:minutes(time) / 14.4 + '%'}}/>}
        </div>
      })}
    </div>
  </div>
}
