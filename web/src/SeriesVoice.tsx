import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Label } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useEffect,useRef,useState} from 'react'
import {can} from '../../shared/access'
import type {ExerciseSheet,VoicePreview,VoiceTask} from '../../shared/exercises'
import {featureEnabled} from '../../shared/features'
import type {User} from '../../shared/types'
import {api,ErrorBox,padDate,useAction,useQuery} from './common'
import {Dictation} from './Dictation'
import type {Case} from './SeriesEditor'
import './exercises.css'

interface Props {path:string,record:Case,me:User,writable:boolean,revision:number,refresh:()=>void}
const labels={task:'Aufgabe anlegen',plan:'Fassung bestätigen',addendum:'Nachtrag speichern'}

function Commands({path,record,me,writable,revision,refresh}:Props) {
  const {data:ai}=useQuery<{whisper:boolean}>(can(me,'core.ai.use')?'/ai':null)
  const {data,error}=useQuery<{tasks:VoiceTask[]}>(path,revision)
  const [text,change]=useState('')
  const [sessionId,choose]=useState(record.sessions[0]?.id)
  const [review,setReview]=useState<VoicePreview>()
  const [notice,notify]=useState('')
  const [sheet,show]=useState<ExerciseSheet>()
  const [dictating,lock]=useState(false)
  const {run,busy,error:failure,clear}=useAction()
  const pending=useRef<string>(undefined)
  const live=useRef(true)
  function discard(ticket:string) {
    void api(path,'POST',{action:'cancel',ticket}).catch(()=>{})
  }
  useEffect(()=>{
    live.current=true
    const leave=()=>{
      live.current=false
      if (pending.current) discard(pending.current)
      pending.current=undefined
    }
    const hide=()=>{leave();setReview(undefined);change('');show(undefined)}
    const resume=()=>{live.current=true}
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',resume)
    return ()=>{
      leave()
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',resume)
    }
  },[path])
  useEffect(()=>{
    if (!review) return
    const timer=setTimeout(()=>{
      if (pending.current!==review.ticket) return
      pending.current=undefined
      setReview(undefined)
      notify('Vorschau abgelaufen. Bitte erneut prüfen.')
    },Math.max(0,Date.parse(review.expires)-Date.now()))
    return ()=>clearTimeout(timer)
  },[review])
  async function preview() {
    show(undefined)
    notify('')
    const draft=await api<VoicePreview>(path,'POST',{action:'preview',text,sessionId})
    if (!live.current) return discard(draft.ticket)
    pending.current=draft.ticket
    setReview(draft)
  }
  async function confirm(draft:VoicePreview) {
    if (pending.current!==draft.ticket) return
    pending.current=undefined
    try {
      const result=await api<ExerciseSheet|{id:string}>(path,'POST',{action:'confirm',ticket:draft.ticket,confirmed:true})
      if (!live.current) return
      change('')
      if ('exercises' in result) show(result)
      else {
        notify(draft.kind==='task'?'Aufgabe für heute angelegt.':'Nachtrag gespeichert.')
        refresh()
      }
    } finally {setReview(undefined)}
  }
  return <div className="exercise-form">
    <ErrorBox message={failure || error}/>
    {notice && <small role="status">{notice}</small>}
    {review?<div className="exercise-paper">
      <strong>Vorschau · {review.person}</strong>
      <span>{review.target}</span>
      <div className="pre">{review.content}</div>
      <small>Zwei Minuten gültig. Beim Schließen der Akte verfällt die Aktion.</small>
      <div className="series-row-actions">
        <Button isDisabled={busy} onPress={()=>run(()=>confirm(review))}>{labels[review.kind]}</Button>
        <Button variant="outline" isDisabled={busy} onPress={()=>{
          discard(review.ticket)
          pending.current=undefined
          setReview(undefined)
        }}>Verwerfen</Button>
      </div>
    </div>:<>
      <small>Gültige Befehle · {[featureEnabled(me,'exercises') && 'Plan anzeigen',writable && 'Nachtrag …',writable && 'Aufgabe …'].filter(Boolean).join(' · ')}</small>
      {writable && !!record.sessions.length && <Label>Sitzung für Nachtrag oder Aufgabe
        <NativeSelect value={sessionId??''} disabled={busy || dictating} onChange={e=>choose(e.target.value)}>
          {record.sessions.map(s=><option key={s.id} value={s.id}>{padDate(String(s.values.date))} · {s.authorName} · {s.id.slice(0,8)}</option>)}
        </NativeSelect>
      </Label>}
      <Label>Befehl und Inhalt<Textarea rows={2} placeholder="Befehl eintippen oder Diktat prüfen" disabled={busy || dictating}
        value={text} maxLength={2000} onChange={e=>{clear();notify('');show(undefined);change(e.target.value)}}/></Label>
      <div className="series-row-actions">
        {ai?.whisper && <Dictation patient={record.series.patientId} disabled={busy || !!text.trim()} lock={lock}
          reset={()=>{clear();notify('');show(undefined)}} accept={value=>{change(value);notify('Transkript vor der Vorschau prüfen.')}}/>}
        <Button variant="outline" isDisabled={busy || dictating || !text.trim()} onPress={()=>run(preview)}>Befehl prüfen</Button>
      </div>
    </>}
    {sheet && <div className="exercise-paper"><strong>Freigegebene Fassung {sheet.version} · {padDate(sheet.date)}</strong>
      <div className="pre">{sheet.exercises}</div>{sheet.frequency}</div>}
    {data?.tasks.map(task=><article key={task.id} className="exercise-paper">
      <small>Meine Aufgabe · Sitzung vom {padDate(task.date)} · {task.done?'Erledigt':'Offen'}</small>
      <div className="pre">{task.text}</div>
    </article>)}
  </div>
}

export function SeriesVoice(props:Props) {
  const [open,toggle]=useState(false)
  if (!props.writable && !featureEnabled(props.me,'exercises')) return null
  return <Disclosure className="series-extension series-voice" onToggle={e=>toggle(e.currentTarget.open)}>
    <DisclosureTrigger>Sprachsteuerung und persönliche Aufgaben</DisclosureTrigger>
    {open && <Commands {...props}/>}
  </Disclosure>
}
