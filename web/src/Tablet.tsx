import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Form, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {useEffect,useRef,useState} from 'react'
import {calendarDate} from '../../shared/dates'
import {Brand,err,ErrorBox} from './common'
import './tablet.css'

async function send(path:string,body:object) {
  const response=await fetch('/api/v1/tablet/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(path==='status'?2500:10000),keepalive:true})
  const data=response.status===204?{}:await response.json()
  if(!response.ok) throw new Error(data.error)
  return data
}

export function Tablet() {
  const [ticket,start]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const [hint,notify]=useState('')
  const form=useRef<HTMLFormElement>(null)
  const deadline=useRef(0)
  const epoch=useRef(0)
  const sending=useRef(false)
  function reset(message:string) {
    epoch.current++
    sending.current=false
    form.current?.reset()
    start('')
    setBusy(false)
    warn('')
    notify(message)
  }
  useEffect(()=>{
    let stopped=false
    let poll:number|undefined
    const generation=epoch.current
    function clear() {
      if(ticket) void send('cancel',{ticket}).catch(()=>{})
      reset('Bogen geschlossen. Bitte am Empfang neu beginnen.')
    }
    const timer=ticket ? window.setTimeout(clear,Math.max(0,deadline.current-Date.now())) : undefined
    const current=()=>!stopped && epoch.current===generation && !sending.current
    async function ping(){
      if(!current()) return
      try {
        const {remaining}=await send('status',{ticket})
        if(!current()) return
        if(remaining<=0 || Date.now()>=deadline.current) return clear()
        poll=window.setTimeout(ping,1500)
      } catch {
        if(current()) clear()
      }
    }
    if(ticket) poll=window.setTimeout(ping,1500)
    const hide=()=>{
      document.documentElement.hidden=true
      clear()
    }
    const visibility=()=>{if(document.hidden) clear()}
    const show=(event:PageTransitionEvent)=>{if(event.persisted) location.reload()}
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',show)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      stopped=true
      clearTimeout(timer)
      clearTimeout(poll)
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',show)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[ticket])
  return <div className="tablet-screen">
    <Card as="section">
      <Brand/>
      <h1>Aufnahme am Praxistablet</h1>
      <p>Nur für die Übung mit erfundenen Daten. Die Aufnahme am Empfang bleibt möglich. Beim Verlassen der Seite wird der Bogen geschlossen.</p>
      <Form ref={form} key={ticket?'contact':'start'} autoComplete="off" onSubmit={async event=>{
        event.preventDefault()
        if(busy || sending.current) return
        const generation=epoch.current
        sending.current=true
        const data=Object.fromEntries(new FormData(event.currentTarget))
        form.current?.reset()
        setBusy(true)
        warn('')
        notify('')
        try {
          if(ticket) {
            await send('submit',{ticket,values:data})
            if(generation===epoch.current) reset('Bogen abgegeben. Bitte das Tablet zurückgeben.')
          } else {
            const began=Date.now()
            const result=await send('start',{code:String(data.code).replaceAll(' ','').toLowerCase()})
            if(generation!==epoch.current || document.hidden || Date.now()>=began+result.remaining) {
              void send('cancel',{ticket:result.ticket}).catch(()=>{})
              return
            }
            deadline.current=began+result.remaining
            start(result.ticket)
          }
        } catch(e) {
          if(generation!==epoch.current) return
          if(ticket) {
            void send('cancel',{ticket}).catch(()=>{})
            reset('Die Abgabe konnte nicht bestätigt werden. Bitte am Empfang nachfragen.')
          }
          else warn(err(e))
        } finally {
          if(generation===epoch.current) {sending.current=false;setBusy(false)}
        }
      }}>
        <ErrorBox message={error}/>
        {hint && <p role="status">{hint}</p>}
        {ticket ? <>
          <Label>Vorname<Input autoComplete="off" name="firstName" required maxLength={100}/></Label>
          <Label>Nachname<Input autoComplete="off" name="lastName" required maxLength={100}/></Label>
          <Label>Geburtsdatum<Input type="date" name="birthDate" max={calendarDate()} required/></Label>
          <Label>Telefon<Input type="tel" name="phone" maxLength={80}/></Label>
          <Label>E-Mail-Adresse<Input type="email" name="email" maxLength={254}/></Label>
          <Label>Anschrift<Input name="address" maxLength={500}/></Label>
          <p>Leere Kontaktfelder bleiben unverändert. Der Empfang prüft die Angaben vor der Übernahme.</p>
          <Button type="submit" isDisabled={busy}>Bogen abgeben</Button>
          <Button variant="outline" type="button" isDisabled={busy} onPress={()=>{
            reset('Bogen abgebrochen.')
            void send('cancel',{ticket}).catch(()=>{})
          }}>Abbrechen</Button>
        </> : <>
          <Label>Einmalcode vom Empfang<Input type="password" autoComplete="off" name="code" required maxLength={24}/></Label>
          <Button type="submit" isDisabled={busy}>Bogen starten</Button>
        </>}
      </Form>
    </Card>
  </div>
}
