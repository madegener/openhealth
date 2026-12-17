// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Form,Label} from '@/components/ui/field'
import {Input,NativeCheckbox} from '@/components/ui/input'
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
          <Button variant="plain" key={day} onPress={()=>openDay(day)}>{date(day)}<ArrowUpRight/></Button>)}</div>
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
      {notes.length>0&&<Button variant="plain" onPress={()=>pick([...new Set([...picked,...notes.map(s=>s.id)])])}>
        Alle Wochennotizen auswählen
      </Button>}
      <div className="diary-scroll">
        {sources.map(s=><Label key={s.id} className="choice">
          <NativeCheckbox checked={picked.includes(s.id)} onChange={e=>
            pick(e.target.checked?[...picked,s.id]:picked.filter(id=>id!==s.id))}/>
          <span>{s.label}
            {('day' in s.target||s.id.startsWith('note-'))&&<small>{s.text}</small>}
          </span>
        </Label>)}
      </div>
      <div className="row">
        <small>{selected.length} ausgewählt · höchstens 25</small>
        <Button variant="plain" isDisabled={!picked.length} onPress={()=>pick([])}>Auswahl leeren</Button>
      </div>
      <Button variant="plain" isDisabled={selected.length<2||selected.length>25}
        onPress={()=>group(topics?undefined:topicGroups(selected))}>
        {topics?'Themen schließen':'Nach Themen ordnen'}
      </Button>
      {topics&&<div className="diary-column">
        <p>Vorschlag nach ähnlichen Wortmustern. Jedes Stichwort stammt aus dem Text.
          Öffnen Sie die Quelle, um den Zusammenhang zu prüfen.</p>
        {topics.map(({term,sources},i)=><article key={i} className="diary-summary">
          <b>{term?'„'+term+'“':'Ohne Stichwort'}</b>
          <div className="row">{sources.map(s=>
            <Button variant="plain" key={s.id} onPress={()=>open(s)}>{s.label}<ArrowUpRight/></Button>)}</div>
        </article>)}
      </div>}
      <Form onSubmit={e=>{
        e.preventDefault()
        if(selected.length&&selected.length<=25)show(localSearch(selected,question))
      }}>
        <Label>Meine Suchfrage<Input value={question} maxLength={240} required autoComplete="off" spellCheck={false}
          placeholder="Was stand zur Mittagspause?" onChange={e=>{ask(e.target.value);show(undefined)}}/></Label>
        <Button variant="plain" type="submit" className="primary" isDisabled={!selected.length||selected.length>25||!question.trim()}>Quellen durchsuchen</Button>
      </Form>
      {hits&&<div className="diary-column">
        <p role="status">{hits.length?'Passende Textstellen aus Ihrer Auswahl':'Keine passende Textstelle in Ihrer Auswahl. Probieren Sie ein Wort aus der Quelle.'}</p>
        {hits.map(({quote,source},i)=><article className="note" key={i}>
          <div className="text">{quote}</div>
          <small>{source.label}</small>
          <Button variant="plain" onPress={()=>open(source)}>{'day' in source.target?'Eintrag öffnen':'Unterlage öffnen'}<ArrowUpRight/></Button>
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
      <Button variant="plain" onPress={()=>view(!summary)}>{summary?'Wochenrückblick schließen':'Wochenrückblick erstellen'}</Button>
      {summary&&<Summary {...{week,openDay}}/>}
    </section>
    <section className="sheet">
      <h2><Search/>OpenHealth Intelligence</h2>
      <p>Die lokale Suche ordnet wörtliche Textstellen nach gemeinsamen Begriffen mit Ihrer Frage.
        Sie berücksichtigt nur ausgewählte Quellen und gibt keine medizinische Bewertung ab.</p>
      <Toggle variant="plain" isSelected={active} onPress={()=>{
        update({...folder,diary:{...diary,intelligenceEnabled:!active}},active?'Lokale Suche ausgeschaltet.':'Lokale Suche aktiviert.')
      }}>{active?'Lokale Suche deaktivieren':'Lokale Suche aktivieren'}</Toggle>
      {active&&<LocalQuestions {...{folder,week,openDay,select}}/>}
    </section>
  </div>
}
