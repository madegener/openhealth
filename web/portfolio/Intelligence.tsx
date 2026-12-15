// SPDX-License-Identifier: AGPL-3.0-only
import {useState} from 'react'
import {ArrowUpRight,CalendarCheck,Search} from 'lucide-react'
import {diaryWeek,statusGroups} from '../../shared/home-diary'
import {localSearch,topicGroups,type Source,type Hit,type Topic} from '../../shared/home-intelligence'
import {date,type Props} from './parts'

type Week=ReturnType<typeof diaryWeek>
type Navigate={openDay:(day:string)=>void,select:(id:string)=>void}

function Summary({week,openDay}:{week:Week,openDay:Navigate['openDay']}) {
  const groups=statusGroups(week)
  const captions={practised:'geübt',pause:groups.pause.length===1?'Pause':'Pausen',missing:'ohne Eintrag',unknown:'nur mit Notiz'}
  return <div className="personal">
    <h3>Privater Wochenrückblick</h3>
    <p>Nur gespeicherte Tagesangaben. Öffnen Sie ein Datum, um es zu prüfen.</p>
    {(Object.keys(captions) as (keyof typeof captions)[]).map(k=>
      (k!=='unknown'||groups[k].length>0)&&<div key={k} className="diary-summary">
        <b>{groups[k].length} {captions[k]}</b>
        <div className="row">{groups[k].map(day=>
          <button key={day} onClick={()=>openDay(day)}>{date(day)}<ArrowUpRight/></button>)}</div>
      </div>)}
  </div>
}

function LocalQuestions({folder,week,openDay,select}:Pick<Props,'folder'>&Navigate&{week:Week}){
  const [picked,choose]=useState<string[]>([]), [question,ask]=useState('')
  const [hits,show]=useState<Hit[]>()
  const [topics,group]=useState<Topic[]>()
  function pick(ids:string[]){choose(ids);show(undefined);group(undefined)}
  const notes:Source[]=week.flatMap(({day,entry})=>entry?.note.trim()?
    [{id:day,label:'Tagebuch · '+date(day),text:entry.note,target:{day}}]:[])
  const documents:Source[]=folder.copies.map(({item:d})=>({
    id:d.id,label:d.title+' · Fassung '+d.version+' · '+d.source+' · '+date(d.createdAt),
    text:d.body,target:{doc:d.id},
  }))
  const personal:Source[]=folder.notes.map(note=>({
    id:'note-'+note.id,label:note.kind+' · '+documents.find(d=>d.id===note.doc)?.label,
    text:note.text,target:{doc:note.doc},
  }))
  const sources=[...notes,...documents,...personal]
  const selected=sources.filter(s=>picked.includes(s.id))
  function open(source:Source){
    if('day' in source.target)openDay(source.target.day)
    else select(source.target.doc)
  }
  return <div className="personal">
    <h3>Quellen auswählen</h3>
    {!sources.length?<p>Tragen Sie zuerst eine Notiz ein oder fügen Sie eine Unterlage hinzu.</p>:<>
      {notes.length>0&&<button onClick={()=>pick([...new Set([...picked,...notes.map(s=>s.id)])])}>
        Alle Wochennotizen auswählen
      </button>}
      <div className="diary-scroll">
        {sources.map(s=><label key={s.id} className="choice">
          <input type="checkbox" checked={picked.includes(s.id)} onChange={e=>
            pick(e.target.checked?[...picked,s.id]:picked.filter(id=>id!==s.id))}/>
          <span>{s.label}
            {('day' in s.target||s.id.startsWith('note-'))&&<small>{s.text}</small>}
          </span>
        </label>)}
      </div>
      <div className="row">
        <small>{selected.length} ausgewählt · höchstens 25</small>
        <button disabled={!picked.length} onClick={()=>pick([])}>Auswahl leeren</button>
      </div>
      <button disabled={selected.length<2||selected.length>25}
        onClick={()=>group(topics?undefined:topicGroups(selected))}>
        {topics?'Themen schließen':'Nach Themen ordnen'}
      </button>
      {topics&&<div className="diary-column">
        <p>Vorschlag nach ähnlichen Wortmustern. Jedes Stichwort stammt aus dem Text.
          Öffnen Sie die Quelle, um den Zusammenhang zu prüfen.</p>
        {topics.map(({term,sources},i)=><article key={i} className="diary-summary">
          <b>{term?'„'+term+'“':'Ohne Stichwort'}</b>
          <div className="row">{sources.map(s=>
            <button key={s.id} onClick={()=>open(s)}>{s.label}<ArrowUpRight/></button>)}</div>
        </article>)}
      </div>}
      <form onSubmit={e=>{
        e.preventDefault()
        if(selected.length&&selected.length<=25)show(localSearch(selected,question))
      }}>
        <label>Meine Suchfrage<input value={question} maxLength={240} required autoComplete="off" spellCheck={false}
          placeholder="Was stand zur Mittagspause?" onChange={e=>{ask(e.target.value);show(undefined)}}/></label>
        <button className="primary" disabled={!selected.length||selected.length>25||!question.trim()}>Quellen durchsuchen</button>
      </form>
      {hits&&<div className="diary-column">
        <p role="status">{hits.length?'Passende Textstellen aus Ihrer Auswahl':'Keine passende Textstelle in Ihrer Auswahl. Probieren Sie ein Wort aus der Quelle.'}</p>
        {hits.map(({quote,source},i)=><article className="note" key={i}>
          <div className="text">{quote}</div>
          <small>{source.label}</small>
          <button onClick={()=>open(source)}>{'day' in source.target?'Eintrag öffnen':'Unterlage öffnen'}<ArrowUpRight/></button>
        </article>)}
      </div>}
    </>}
  </div>
}

export function Intelligence({folder,update,day,openDay,select}:Props&Navigate&{day:string}){
  const [summary,view]=useState(false)
  const {diary}=folder
  const week=diaryWeek(diary,day)
  const active=diary.intelligenceEnabled
  return <div className="pair">
    <section className="sheet">
      <h2><CalendarCheck/>Meine Woche</h2>
      <p>{date(week[0].day)} – {date(week[6].day)}</p>
      <p>Der Rückblick zählt die Tagesangaben auch bei ausgeschalteter Suche. Messungen und Notiztexte gehen nicht in die Zählung ein.</p>
      <button onClick={()=>view(!summary)}>{summary?'Wochenrückblick schließen':'Wochenrückblick erstellen'}</button>
      {summary&&<Summary {...{week,openDay}}/>}
    </section>
    <section className="sheet">
      <h2><Search/>OpenHealth Intelligence</h2>
      <p>Die lokale Suche ordnet wörtliche Textstellen nach gemeinsamen Begriffen mit Ihrer Frage.
        Sie berücksichtigt nur ausgewählte Quellen und gibt keine medizinische Bewertung ab.</p>
      <button aria-pressed={active} onClick={()=>{
        update({...folder,diary:{...diary,intelligenceEnabled:!active}},active?'Lokale Suche ausgeschaltet.':'Lokale Suche aktiviert.')
      }}>{active?'Lokale Suche deaktivieren':'Lokale Suche aktivieren'}</button>
      {active&&<LocalQuestions {...{folder,week,openDay,select}}/>}
    </section>
  </div>
}
