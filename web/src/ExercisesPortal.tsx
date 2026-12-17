import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Form, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import type {ExerciseView} from '../../shared/exercises'
import {Brand,ErrorBox,formatTimestamp,padDate} from './common'
import './exercises.css'

async function request<T>(body:object):Promise<T> {
  const response=await fetch('/api/v1/exercises/access',{method:'POST',credentials:'omit',
    cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
  if (!response.ok) throw new Error('Zugang nicht verfügbar. Bitte den Code prüfen oder an die Praxis wenden.')
  return response.json()
}

export function ExercisesPortal() {
  return <main className="exercise-portal"><PersonalPlan/></main>
}

export function PersonalPlan({sharing}:{sharing?:(code:string)=>ReactNode}) {
  const [view,setView]=useState<ExerciseView>()
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const [sent,notify]=useState(false)
  const [formKey,bump]=useState(0)
  const token=useRef('')
  const operation=useRef('')
  const generation=useRef(0)
  function close() {
    generation.current++
    token.current=''
    operation.current=''
    setView(undefined)
    wait(false)
    warn('')
    notify(false)
    bump(v=>v+1)
  }
  useEffect(()=>{
    window.addEventListener('pagehide',close)
    return ()=>window.removeEventListener('pagehide',close)
  },[])
  useEffect(()=>{
    if (!view) return
    const timeout=setTimeout(close,5*60*1000)
    return ()=>clearTimeout(timeout)
  },[view])
  async function load(code:string,feedback?:FormData) {
    if (busy) return
    const current=++generation.current
    wait(true)
    warn('')
    notify(false)
    try {
      if (feedback) {
        operation.current ||=crypto.randomUUID()
        await request({code,action:'feedback',kind:feedback.get('kind'),text:feedback.get('text'),
          confirmed:true,operation:operation.current})
        if (generation.current!==current) return
        operation.current=''
        notify(true)
        bump(v=>v+1)
      }
      const result=await request<ExerciseView>({code,action:'read'})
      if (generation.current!==current) return
      token.current=code
      setView(result)
    } catch (e) {
      if (generation.current!==current) return
      if (e instanceof TypeError || (e instanceof DOMException && e.name==='TimeoutError')) {
        warn('Verbindung unterbrochen. Bitte denselben Vorgang erneut versuchen.')
      } else {
        close()
        warn(e instanceof Error?e.message:'Zugang nicht verfügbar.')
      }
    } finally {if (generation.current===current) wait(false)}
  }
  return <Card as="section" className="exercise-form">
      {!sharing && <Brand/>}
      <h1>Mein Übungsplan</h1>
      <ErrorBox message={error}/>
      {!view?<Form key={formKey} className="exercise-form" autoComplete="off" onSubmit={e=>{
        e.preventDefault()
        void load(String(new FormData(e.currentTarget).get('code')).trim())
      }}>
        <Label>Persönlicher Zugangscode<Input required name="code" type="password" autoComplete="off" maxLength={40} disabled={busy}/></Label>
        <Button type="submit" isDisabled={busy}>Plan öffnen</Button>
        <small>Der Code gilt nur für die ausgehändigte Fassung. Bitte vertraulich behandeln.</small>
      </Form>:<>
        <div className="exercise-paper">
          <strong>Fassung {view.version} vom {padDate(view.date)}</strong>
          {view.status==='current'?<>
            <div className="pre">{view.exercises}</div>
            {view.frequency && <span>{view.frequency}</span>}
          </>:<span>Diese Fassung wurde ersetzt. Rückfragen zu dieser Fassung sind noch möglich. Den aktuellen Plan erhalten Sie direkt bei der Praxis.</span>}
          <small>Zugang bis einschließlich {padDate(view.expires)}</small>
        </div>
        {view.status==='current' && sharing && (view.shareable?sharing(token.current):
          <small>Eine Weitergabe erfordert eine neue Freigabe durch die Praxis.</small>)}
        {view.feedback.map(message=><article key={message.id} className="exercise-message">
          <small>{message.kind==='question'?'Frage':'Rückmeldung'} · {formatTimestamp(message.at)}</small>
          <div className="pre">{message.text}</div>
          {message.answer && <div className="pre"><b>Antwort der Praxis</b> · {message.answer}</div>}
        </article>)}
        {sent && <small role="status">Die Mitteilung ist eingegangen.</small>}
        <Form key={formKey} className="exercise-form" autoComplete="off" onSubmit={e=>{
          e.preventDefault()
          void load(token.current,new FormData(e.currentTarget))
        }}>
          <Label>Mitteilung zu Fassung {view.version}<NativeSelect name="kind" disabled={busy}>
            <option value="question">Frage</option><option value="feedback">Rückmeldung</option>
          </NativeSelect></Label>
          <Label>Text an das Team<Textarea required rows={3} name="text" maxLength={2000} disabled={busy}/></Label>
          <Label className="checkbox"><NativeCheckbox required disabled={busy}/>Wer den Code hat, kann meine Mitteilung und die Antwort lesen.</Label>
          <Button type="submit" isDisabled={busy}>Mitteilung senden</Button>
        </Form>
        <Button variant="outline" isDisabled={busy} onPress={()=>load(token.current)}>Antworten aktualisieren</Button>
        <Button variant="outline" onPress={close}>Zugang schließen</Button>
        <small>Die Ansicht schließt fünf Minuten nach dem letzten Abruf.</small>
      </>}
    </Card>
}
