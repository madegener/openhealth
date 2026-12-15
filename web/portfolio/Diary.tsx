// SPDX-License-Identifier: AGPL-3.0-only
import {useEffect,useState} from 'react'
import {ArrowUpRight,Bell,CalendarDays,Check,ChevronLeft,ChevronRight,Footprints,LockKeyhole,
  Minus,NotebookPen,Pause,Search} from 'lucide-react'
import {diaryWeek,dueReminder,localDay,shiftDay,statusGroups,updateEntry,weekOf,
  type DiaryEntry,type DiaryState} from '../../shared/home-diary'
import {date,task,type Props} from './parts'
import {Measurements} from './Measurements'
import {Intelligence} from './Intelligence'

const days=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag']
const states={practised:'Geübt',pause:'Pause',unknown:'Nur Notiz',missing:'Ohne Eintrag'}
const sections={Woche:CalendarDays,Messwerte:Footprints,Intelligence:Search,Erinnerung:Bell}
type DiaryProps=Props&{select:(docId:string)=>void}
type DayProps=DiaryProps&{day:string}

function initialDay(diary:DiaryState) {
  const latest=[...diary.entries.map(e=>e.day),...diary.goals.map(g=>g.week)].sort().at(-1)
    ??diary.measurements.map(m=>m.time.slice(0,10)).sort().at(-1)
  const today=localDay(new Date())
  return latest&&weekOf(latest)!==weekOf(today)?weekOf(latest):today
}

export function Diary({folder,update,select}:DiaryProps) {
  const {diary}=folder
  const [day,setDay]=useState(()=>initialDay(diary))
  const [page,go]=useState<keyof typeof sections>('Woche')
  const week=diaryWeek(diary,day), monday=week[0].day
  const groups=statusGroups(week)
  const props={folder,update,select,day}
  return <section className="diary screen" aria-label="Meine Woche">
    <div className="row">
      <div className="row" role="group" aria-label="Tagebuchbereiche">
        {(Object.keys(sections) as (keyof typeof sections)[]).map(name=>{
          const Icon=sections[name]
          return <button key={name} aria-pressed={page===name} onClick={()=>go(name)}><Icon/>{name}</button>
        })}
      </div>
      <span className="pill"><LockKeyhole/>Privat in dieser Mappe</span>
    </div>
    {page==='Woche'?<>
      <section className="sheet">
        <div className="row">
          <h2>{date(monday)} – {date(week[6].day)}</h2>
          <div className="row">
            <button aria-label="Vorige Woche" disabled={monday<'0001-01-08'} onClick={()=>setDay(shiftDay(monday,-7))}><ChevronLeft/></button>
            <button onClick={()=>setDay(localDay(new Date()))}>Heute</button>
            <button aria-label="Nächste Woche" disabled={monday>='9999-12-20'} onClick={()=>setDay(shiftDay(monday,7))}><ChevronRight/></button>
            <input aria-label="Tag anzeigen" type="date" min="0001-01-01" max="9999-12-26" value={day}
              onChange={e=>{if(e.target.validity.valid&&e.target.value)setDay(e.target.value)}}/>
          </div>
        </div>
        <div className="diary-week">
          {week.map(({day:d,entry},i)=>{
            const state=entry?.status??'missing'
            const Icon={practised:Check,pause:Pause,unknown:NotebookPen,missing:Minus}[state]
            return <button key={d} data-state={state} aria-label={days[i]+', '+date(d)+' · '+states[state]}
              aria-pressed={day===d} onClick={()=>setDay(d)}>
              <span>{days[i].slice(0,2)} {d.slice(-2)}.</span>
              <Icon/><span>{states[state]}</span>
            </button>
          })}
        </div>
        <div className="diary-counts">
          <span><Check/>{groups.practised.length} geübt</span>
          <span><Pause/>{groups.pause.length} {groups.pause.length===1?'Pause':'Pausen'}</span>
          <span><Minus/>{groups.missing.length} ohne Eintrag</span>
          {groups.unknown.length>0&&<span><NotebookPen/>{groups.unknown.length} nur mit Notiz</span>}
        </div>
      </section>
      <div className="diary-body">
        <DayEditor {...props} key={day}/>
        <div className="sheet">
          <Goal folder={folder} update={update} week={monday} key={monday}/>
          <div className="personal">
            <h3><Footprints/>Messwerte am {date(day)}</h3>
            <Measurements day={day} folder={folder} update={update} compact/>
            <button onClick={()=>go('Messwerte')}>Messwerte verwalten</button>
          </div>
        </div>
      </div>
    </>:page==='Messwerte'?<Measurements {...props}/>:page==='Intelligence'?
      <Intelligence {...props} openDay={d=>{setDay(d);go('Woche')}}/>:
      <ReminderSettings folder={folder} update={update}/>}
  </section>
}

function Goal({folder,update,week}:Props&{week:string}) {
  const {diary}=folder
  const [text,change]=useState(diary.goals.find(g=>g.week===week)?.text??'')
  return <form onSubmit={e=>{
    e.preventDefault()
    const goals=diary.goals.filter(g=>g.week!==week)
    if(text.trim())goals.push({week,text:text.trim()})
    if(update({...folder,diary:{...diary,goals}},text.trim()?'Wochenziel gespeichert.':'Wochenziel entfernt.'))change(text.trim())
  }}>
    <label>Mein Alltagsziel für diese Woche
      <textarea rows={3} maxLength={180} autoComplete="off" spellCheck={false} placeholder="Was nehme ich mir vor?"
        value={text} onChange={e=>change(e.target.value.replace(/[\r\n]+/g,' '))}/>
    </label>
    <button disabled={!text.trim()&&!diary.goals.some(g=>g.week===week)}>{text.trim()?'Wochenziel speichern':'Wochenziel entfernen'}</button>
  </form>
}

function DayEditor({day,folder,update,select}:DayProps) {
  const {diary}=folder
  const entry=diary.entries.find(e=>e.day===day)
  const [status,choose]=useState<DiaryEntry['status']>(entry?.status??'unknown')
  const [plan,link]=useState(entry?.plan??'')
  const linked=folder.copies.find(c=>c.item.id===plan)?.item
  const [note,write]=useState(entry?.note??'')
  const [removing,confirm]=useState(false)
  const {run,busy,error}=task()
  return <form className="sheet" onSubmit={e=>{
    e.preventDefault()
    run(()=>{
      const next=updateEntry(diary,{day,status,note:note.trim(),...(plan?{plan}:{})})
      if(update({...folder,diary:next},'Eintrag gespeichert.')){write(note.trim());confirm(false)}
    })
  }}>
    <h2><NotebookPen/>{days[(new Date(day).getUTCDay()+6)%7]}, {date(day)}</h2>
    <div role="group" aria-label="Tagesstatus" className="row">
      {(['practised','pause','unknown'] as const).map(s=>
        <button type="button" key={s} onClick={()=>choose(s)} aria-pressed={s===status}>{s==='unknown'?'Offen':states[s]}</button>)}
    </div>
    <label>Persönliche Notiz
      <textarea maxLength={800} rows={3} autoComplete="off" spellCheck={false} value={note} onChange={e=>write(e.target.value)}/>
      <small>Mit „Offen“ speichern Sie eine Notiz ohne Angabe zur Übung.</small>
    </label>
    <label>Planfassung
      <select value={plan} onChange={e=>link(e.target.value)}>
        <option value="">Ohne Verknüpfung</option>
        {folder.copies.filter(c=>c.item.kind==='plan').map(({item:d})=>
          <option key={d.id} value={d.id}>Fassung {d.version} · {d.title} · {d.source} · {date(d.createdAt)}</option>)}
      </select>
    </label>
    {linked&&<>
      <small>{linked.title} · {linked.source} · {date(linked.createdAt)}</small>
      <button type="button" onClick={()=>select(plan)}>Planfassung öffnen <ArrowUpRight/></button>
    </>}
    {error}
    <div className="row">
      <button className="primary" disabled={busy||status==='unknown'&&!note.trim()}>Eintrag speichern</button>
      {entry&&(removing?<>
        <button type="button" onClick={()=>{
          const entries=diary.entries.filter(e=>e.day!==day)
          if(update({...folder,diary:{...diary,entries}},'Tagebucheintrag entfernt.')){
            choose('unknown');link('');write('');confirm(false)
          }
        }}>Eintrag wirklich entfernen</button>
        <button type="button" onClick={()=>confirm(false)}>Abbrechen</button>
      </>:<button type="button" onClick={()=>confirm(true)}>Eintrag entfernen</button>)}
    </div>
  </form>
}

function ReminderSettings({folder,update}:Props) {
  const {diary}=folder
  const r=diary.reminder, active=r&&!r.paused
  const [time,change]=useState(r?.time??'18:00')
  function set(paused:boolean){
    update({...folder,diary:{...diary,reminder:{time:paused&&r?r.time:time,paused}}},
      paused?'Erinnerung pausiert.':'Erinnerung für '+time+' Uhr aktiviert.')
  }
  return <form className="sheet" onSubmit={e=>{e.preventDefault();set(false)}}>
    <h2><Bell/>Tägliche Erinnerung</h2>
    <p>{!r?'Aus':(r.paused?'Pausiert':'Aktiv')+' · '+r.time+' Uhr'} · Ortszeit dieses Geräts</p>
    <p>Der Hinweis erscheint erst ab der gewählten Uhrzeit, wenn für heute noch kein Eintrag vorliegt.
      Die Mappe muss geöffnet und entsperrt sein. Außerhalb des Lesers gibt es keine Benachrichtigung.</p>
    <label>Uhrzeit<input type="time" required value={time} onChange={e=>change(e.target.value)}/></label>
    <div className="row">
      <button className="primary" disabled={active&&time===r.time}>{active?'Uhrzeit speichern':'Erinnerung aktivieren'}</button>
      {active&&<button type="button" onClick={()=>{set(true);change(r.time)}}>Erinnerung pausieren</button>}
    </div>
  </form>
}

export function DiaryReminder({diary}:{diary:DiaryState}) {
  const [now,tick]=useState(()=>new Date()),[hidden,dismiss]=useState('')
  const r=diary.reminder
  useEffect(()=>{
    if(!r||r.paused)return
    tick(new Date())
    const handle=window.setInterval(()=>tick(new Date()),30_000)
    return ()=>window.clearInterval(handle)
  },[r?.time,r?.paused])
  if(!r||hidden===localDay(now)+r.time||!dueReminder(diary,now))return null
  return <aside className="screen row reason" role="status">
    <Bell/>Tagebuch · Erinnerung um {r.time} Uhr
    <button onClick={()=>dismiss(localDay(now)+r.time)}>Ausblenden</button>
  </aside>
}
