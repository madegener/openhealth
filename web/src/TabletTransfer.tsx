import { Button } from '@/components/ui/button'
import { Form, FormActions, Label } from '@/components/ui/field'
import { NativeCheckbox } from '@/components/ui/input'
import {useEffect,useRef,useState} from 'react'
import {TabletSmartphone} from 'lucide-react'
import type {Patient} from '../../shared/types'
import {api,ErrorBox,fullName,Modal,padDate,useAction} from './common'

import './tablet.css'

type Ticket={id:string,code:string,remaining:number}
type Contacts=Pick<Patient,'firstName'|'lastName'|'birthDate'|'email'|'phone'|'address'>
const fields={phone:'Telefon',email:'E-Mail-Adresse',address:'Anschrift'}
type Key=keyof typeof fields
type Status={status:'waiting'|'started'}|{status:'submitted',values:Contacts}

export function TabletTransfer({patient,saved}:{patient:Patient,saved:()=>void}) {
  const [show,toggle]=useState(false)
  return <>
    <Button variant="outline" onPress={()=>toggle(true)}><TabletSmartphone/>Tablet-Aufnahme</Button>
    {show && <Transfer key={patient.id} patient={patient} close={()=>toggle(false)} saved={saved}/>}
  </>
}

function Transfer({patient,close,saved}:{patient:Patient,close:()=>void,saved:()=>void}) {
  const [ticket,issue]=useState<Ticket>()
  const [state,check]=useState<Status>()
  const [notice,setNotice]=useState('')
  const active=useRef('')
  const deadline=useRef(0)
  const applying=useRef(false)
  const action=useAction()
  const path='/patients/'+patient.id+'/tablet'
  const url=path+'/'+ticket?.id
  const values=state?.status==='submitted'?state.values:undefined
  const changed=(Object.keys(fields) as Key[]).filter(key=>values?.[key] && values[key]!==patient[key])
  function dismiss() {
    if(action.busy) return
    if(!ticket) return close()
    void action.run(async()=>{
      try { await api(url,'DELETE',undefined,AbortSignal.timeout(3000)) }
      catch { throw new Error('Abbruch nicht bestätigt. Bitte direkt am Tablet abbrechen und erneut versuchen.') }
      active.current=''
      close()
    })
  }
  const match=values && values.firstName===patient.firstName && values.lastName===patient.lastName && values.birthDate===patient.birthDate
  useEffect(()=>{
    if(!ticket) return
    const {id}=ticket
    let poll:number|undefined
    function end(){
      if(active.current!==id) return
      active.current=''
      check(undefined)
      issue(undefined)
      setNotice('Übergabe beendet. Bitte den Stand am Empfang und das Tablet prüfen.')
      remove()
    }
    const remove=()=>{void api(url,'DELETE').catch(()=>{})}
    const timer=window.setTimeout(end,Math.max(0,deadline.current-performance.now()))
    async function ping() {
      if(active.current!==id) return
      try {
        await api(url+'/status','GET',undefined,AbortSignal.timeout(3000))
      } catch {
        if(!applying.current) return end()
      }
      if(active.current===id) poll=window.setTimeout(ping,2000)
    }
    poll=window.setTimeout(ping,2000)
    window.addEventListener('pagehide',remove)
    return ()=>{
      if(active.current===id) remove()
      active.current=''
      clearTimeout(timer)
      clearTimeout(poll)
      window.removeEventListener('pagehide',remove)
    }
  },[ticket,url])
  return <Modal title="Tablet-Aufnahme" onClose={dismiss}>
    <p><b>{fullName(patient)} · {padDate(patient.birthDate)}</b></p>
    <ErrorBox message={action.error || notice}/>
    {!ticket ? <>
      <p className="hint">Auf einem getrennten Tablet ohne Praxisanmeldung die Seite <b>{location.origin}/aufnahme/</b> öffnen. Der leere Kontaktbogen gilt zehn Minuten. Ein neuer Code beendet den bisherigen Bogen dieses Arbeitsplatzes.</p>
      <Button isDisabled={action.busy} onPress={()=>action.run(async()=>{
        setNotice('')
        check(undefined)
        const now=performance.now()
        const next=await api<Ticket>(path,'POST',{})
        deadline.current=now+next.remaining
        active.current=next.id
        issue(next)
      })}>Einmalcode erstellen</Button>
    </> : !values ? <>
      <p className="hint">Code am Tablet einmalig eingeben. Dieses Fenster bis zur Prüfung geöffnet lassen.</p>
      {state?.status==='started' ? <p>Bogen wird ausgefüllt.</p> : <strong className="tablet-code">{ticket.code.match(/.{4}/g)?.join(' ')}</strong>}
      {state?.status==='waiting' && <p>Noch keine Abgabe.</p>}
      <FormActions><Button variant="outline" type="button" isDisabled={action.busy} onPress={dismiss}>Abbrechen</Button>
        <Button isDisabled={action.busy} onPress={()=>action.run(async()=>{
          const next=await api<Status>(url)
          if(active.current===ticket.id && performance.now()<deadline.current) check(next)
        })}>Abgabe prüfen</Button></FormActions>
    </> : !match ? <p role="alert">Name oder Geburtsdatum weichen ab. Keine Übernahme möglich. Bitte die Zuordnung am Empfang klären.</p> :
      <Form onSubmit={action.submit(async data=>{
        const fields=changed.filter(key=>data.has(key))
        if(!fields.length) throw new Error('Bitte eine Änderung auswählen.')
        if(active.current!==ticket.id || performance.now()>=deadline.current) throw new Error('Der Bogen ist abgelaufen.')
        applying.current=true
        try {
          await api(url+'/apply','POST',{revision:patient.revision,fields,confirmed:true})
          active.current=''
          close()
          saved()
        } finally {applying.current=false}
      })}>
        <p className="hint">{changed.length?'Nur geprüfte Angaben auswählen.':'Keine geänderten Kontaktangaben.'}</p>
        {changed.map(key=><Label key={key} className="practice-check"><NativeCheckbox name={key}/>
          {fields[key]} · {patient[key]||'Leer'} → {values[key]}</Label>)}
        {!!changed.length && <Label className="practice-check"><NativeCheckbox required/>Identität und Auswahl geprüft</Label>}
        <FormActions><Button variant="outline" type="button" isDisabled={action.busy} onPress={dismiss}>Verwerfen</Button>
          {!!changed.length && <Button type="submit" isDisabled={action.busy}>Auswahl übernehmen</Button>}</FormActions>
      </Form>}
  </Modal>
}
