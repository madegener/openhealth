// SPDX-License-Identifier: AGPL-3.0-only
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, Label } from '@/components/ui/field'
import { FileInput, Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useEffect,useRef,useState} from 'react'
import {CalendarDays,Check,Download,FilePenLine,MailPlus,RefreshCw,Reply,Upload} from 'lucide-react'
import type {Patient} from '../../shared/types'
import type {Envelope,Ticket} from '../../shared/home-network'
import type {NetworkThread,NetworkView} from '../../shared/home-network-staff'
import {parseFile} from '../../shared/portfolio-copy'
import {Actions,api,ErrorBox,formatTimestamp,fullName,Loading,Modal,padDate,saveFile,useAction,useQuery} from './common'
import './HomeNetwork.css'

type Dialog={kind:'invite'}|{kind:'issued',ticket:Ticket,code:string}|
  {kind:'withdraw'|'answer'|'note'|'import',thread:NetworkThread}
const titles={invite:'Einladung ausstellen',issued:'Einladung übergeben',import:'Terminfrage aus Datei',
  withdraw:'Einladung widerrufen',answer:'Antwort verfassen',note:'Gespräch dokumentieren'}
const submit={invite:'Einladung erstellen',import:'Frage einlesen',withdraw:'Zugang widerrufen',
  answer:'Antwort freigeben',note:'Notiz in der Akte speichern'}
const states={active:'Gültig',expired:'Abgelaufen',recovered:'Nach Wiederanlauf gesperrt',
  withdrawn:'Widerrufen',changed:'Termin, Zuordnung oder Rechte geändert'}
const stamp=({day,time}:{day:string,time:string})=>padDate(day)+' · '+time+' Uhr'
function download(data:Envelope|Ticket,name:string) {
  saveFile(new Blob([JSON.stringify(data)],{type:'application/json'}),name+'.json')
}

function Correspondence({incoming}:{incoming:NonNullable<NetworkThread['incoming']>}) {
  const {receivedAt,via,question,attachment,answer,recorded}=incoming
  const doc=attachment?.item
  return <div className="network-history">
    <section>
      <small>Eingang · {formatTimestamp(receivedAt)} Uhr · {via==='manual'?'Datei':'Patienten-App'}</small>
      <p>{question}</p>
      {!doc?<small>Ohne Anlage</small>:<Disclosure>
        <DisclosureTrigger>Anlage · {doc.title} · Fassung {doc.version}</DisclosureTrigger>
        <p>{doc.source} · {doc.author} · {formatTimestamp(doc.createdAt)} Uhr</p>
        <p>{doc.subject.name} · {padDate(doc.subject.birthDate)}</p>
        <p>{doc.body}</p>
        {doc.reason && <p>Änderungsgrund · {doc.reason}</p>}
        <small>Signatur mit dem mitgelieferten Schlüssel geprüft. Herkunft und Aktualität separat abgleichen.
          SHA-256 des Schlüssels</small><code>{attachment.fingerprint}</code>
      </Disclosure>}
    </section>
    {answer && <section><small>Antwort der Praxis · {formatTimestamp(answer.at)} Uhr</small>
      <p>{answer.text}</p>
      {answer.nextStep && <><small>Vereinbarter nächster Schritt</small><p>{answer.nextStep}</p></>}
    </section>}
    {recorded && <strong><Check size={16}/>Eigene Gesprächsnotiz in der Akte gespeichert</strong>}
  </div>
}

export function HomeNetwork({patient}:{patient:Patient}) {
  const endpoint='/patients/'+patient.id+'/network'
  const [revision,reload]=useState(0)
  const {data,error}=useQuery<NetworkView>(endpoint,revision)
  const [dialog,setDialog]=useState<Dialog>()
  const [message,setMessage]=useState('')
  const action=useAction()
  const live=useRef(true)
  useEffect(()=>{
    live.current=true
    const hide=()=>setDialog(undefined)
    window.addEventListener('pagehide',hide)
    return ()=>{live.current=false;window.removeEventListener('pagehide',hide)}
  },[])
  const refresh=()=>reload(r=>r+1)
  const open=(d:Dialog)=>{setMessage('');action.clear();setDialog(d)}
  const close=()=>{if(!action.busy){action.clear();setDialog(undefined)}}
  const choice=dialog && 'thread' in dialog?dialog.thread:undefined
  async function receipt({id,revision}:NetworkThread) {
    const {file}=await api<{file:Envelope}>(endpoint,'POST',{action:'download',id,revision})
    if(live.current) download(file,'Beleg')
  }
  async function save(form:FormData) {
    if(!data || !dialog || dialog.kind==='issued') return
    const confirmed=form.has('confirmed')
    const action=dialog.kind
    if(dialog.kind==='invite') {
      const slot=data.slots.find(s=>s.id===form.get('appointment'))
      if(!slot) throw Error('Bitte einen Termin auswählen.')
      const result=await api<{ticket:Ticket,code:string}>(endpoint,'POST',{action,id:slot.id,revision:slot.revision,
        confirmed,patientRevision:patient.revision,practice:data.practice})
      if(!live.current) return
      setDialog({kind:'issued',...result})
      refresh()
      return
    }
    const {id,revision}=dialog.thread
    let command:object
    if(action==='import') {
      const input=form.get('file')
      if(!(input instanceof File) || !input.size || input.size>256*1024) throw Error('Bitte eine JSON-Datei bis 256 KiB auswählen.')
      command={action,id,confirmed,file:parseFile(new TextDecoder('utf-8',{fatal:true}).decode(await input.arrayBuffer()))}
    } else if(action==='answer') {
      const nextStep=String(form.get('nextStep')).trim()
      command={action,id,revision,confirmed,answer:{text:String(form.get('text')).trim(),...(nextStep?{nextStep}:{})}}
    } else if(action==='note') {
      command={action,id,revision,reviewed:confirmed,content:form.get('content')}
    } else command={action,id,revision,confirmed}
    if(!live.current) return
    await api(endpoint,'POST',command)
    setMessage({import:'Frage empfangen. Den verschlüsselten Beleg können Sie jetzt laden.',
      answer:'Antwort freigegeben. Die Person kann den Beleg erneut abrufen.',
      withdraw:'Zugang widerrufen.',note:'Gesprächsnotiz in der Akte gespeichert.'}[dialog.kind])
    setDialog(undefined)
    refresh()
  }
  if(error) return <ErrorBox message={error}/>
  if(!data) return <Loading/>
  if(data.patientRevision!==patient.revision) return <ErrorBox message="Stammdaten geändert. Bitte die Akte neu öffnen."/>
  const waiting=data.threads.filter(t=>t.status==='active' && t.incoming && !t.incoming.answer).length
  return <section className="network">
    <div className="network-head">
      <div><h2>Terminfragen</h2><p>{data.practice} · Nur für erfundene Daten</p></div>
      <div className="network-actions">
        <Button variant="outline" isDisabled={action.busy} onPress={()=>{action.clear();setMessage('');refresh()}}><RefreshCw/>Aktualisieren</Button>
        <Button isDisabled={!data.slots.length || action.busy}
          onPress={()=>open({kind:'invite'})}><MailPlus/>Einladung ausstellen</Button>
      </div>
    </div>
    <div className="network-hint">
      <CalendarDays size={20} aria-hidden="true"/><div>
        <strong>{waiting?waiting===1?'Eine Frage wartet auf Antwort':waiting+' Fragen warten auf Antwort':'Eine Einladung gilt für eine Frage'}</strong>
        <p>Frage, Anlage und Antwort bleiben im Schriftwechsel. Für die Akte verfassen Sie nach dem Gespräch eine eigene Notiz.</p>
        {!data.slots.length && <p>Für eine neue Einladung wird ein offener Termin ab heute bis in 21 Tagen ohne ausstehende Einladung benötigt.</p>}
      </div>
    </div>
    <p role="status">{message}</p>
    {!dialog && <ErrorBox message={action.error}/>}
    {data.threads.map(thread=>{
      const {id,incoming,status,expires}=thread
      const active=status==='active'
      return <Card as="article" key={id} className="network-thread">
        <header className="network-head">
          <div><h3>{stamp(thread)}</h3>
            <small>{active?'Zugang bis '+formatTimestamp(expires)+' Uhr':states[status]} · {id.slice(0,8)}</small></div>
          <strong>{incoming?.answer?'Beantwortet':incoming?'Eingegangen':'Kein Eingang'}</strong>
        </header>
        {incoming && <Correspondence incoming={incoming}/>}
        {active && <div className="network-actions">
          {!incoming?<Button variant="outline" isDisabled={action.busy} onPress={()=>open({kind:'import',thread})}><Upload/>Frage aus Datei</Button>:
            <>
              {!incoming.answer?<Button isDisabled={action.busy} onPress={()=>open({kind:'answer',thread})}><Reply/>Antwort verfassen</Button>:
                !incoming.recorded && <Button isDisabled={action.busy} onPress={()=>open({kind:'note',thread})}><FilePenLine/>Gespräch dokumentieren</Button>}
              <Button variant="outline" isDisabled={action.busy} onPress={()=>action.run(()=>receipt(thread))}>
                <Download/>{incoming.answer?'Antwort laden':'Eingangsbeleg laden'}</Button>
            </>}
          <Button variant="outline" isDisabled={action.busy} onPress={()=>open({kind:'withdraw',thread})}>Einladung widerrufen</Button>
        </div>}
      </Card>
    })}
    {dialog && <Modal title={titles[dialog.kind]} onClose={close} className="network-dialog">
      <p><strong>{fullName(patient)} · {padDate(patient.birthDate)}</strong><br/>
        {data.practice}{choice && ' · '+stamp(choice)}</p>
      {dialog.kind==='issued'?<div className="network-form">
        <h3>{stamp(dialog.ticket)}</h3>
        <Button variant="outline" onPress={()=>download(dialog.ticket,'Einladung')}><Download/>Einladung laden</Button>
        <Label>Einmal angezeigter Termincode<Input readOnly spellCheck={false} autoComplete="off"
          value={dialog.code} onFocus={e=>e.target.select()}/></Label>
        <p>Den Code getrennt von der Einladungsdatei persönlich übergeben. Er gehört nur in OpenHealth Home.
          Bei Verlust die Einladung widerrufen und neu ausstellen.</p>
        <small>Portal für die verschlüsselte Frage · {location.origin}/patienten-app/</small>
        <Button onPress={close}>Code ausblenden</Button>
      </div>:<Form className="network-form" autoComplete="off" onSubmit={action.submit(save)}
        onChange={event=>{
          const approval=event.currentTarget.querySelector<HTMLInputElement>('[name=confirmed]')
          if(approval && !approval.isSameNode(event.target)) approval.checked=false
        }}>
        {dialog.kind==='invite' && <>
          <Label>Offener Termin<NativeSelect required name="appointment" defaultValue="" data-focus>
            <option value="" disabled>Termin auswählen</option>
            {data.slots.map(slot=><option key={slot.id} value={slot.id}>{stamp(slot)} · Zugang bis {formatTimestamp(slot.expires)} Uhr</option>)}
          </NativeSelect></Label>
          <p>Die Einladungsdatei enthält Praxis, Datum, Uhrzeit und Ablauf. Der getrennte Termincode wird einmal angezeigt.</p>
        </>}
        {dialog.kind==='import' && <Label>Verschlüsselte Terminfrage
          <FileInput required accept=".json,application/json" name="file"/></Label>}
        {dialog.kind==='withdraw' && <p>Die Person kann weder eine Frage einreichen noch eine Antwort erneut abrufen.
          Bereits empfangene Inhalte und ausgehändigte Dateien bleiben erhalten.</p>}
        {choice?.incoming && <Correspondence incoming={choice.incoming}/>}
        {dialog.kind==='answer' && <>
          <Label>Antwort der Praxis<Textarea required rows={4} maxLength={2000} name="text" data-focus/></Label>
          <Label>Vereinbarter nächster Schritt (optional)<Textarea rows={2} maxLength={500} name="nextStep"/></Label>
          <p>Beide Angaben sind nach der Freigabe über den verschlüsselten Beleg abrufbar. Der Übungsplan bleibt unverändert.</p>
        </>}
        {dialog.kind==='note' && <Label>Eigene Gesprächsnotiz für die Akte<Textarea required rows={6} maxLength={30000} name="content" data-focus/></Label>}
        <Label className="checkbox"><NativeCheckbox required name="confirmed"/>
          {{invite:'Person, Termin und getrennten Übergabeweg geprüft',withdraw:'Zugang jetzt beenden',
            import:'Person und ausgewählte Einladung abgeglichen',answer:'Antwort und Empfänger geprüft, Angaben zur Weitergabe freigegeben',
            note:'Gespräch und Zuordnung fachlich geprüft. Nur die eigene Notiz in die Akte übernehmen.'}[dialog.kind]}</Label>
        <Actions action={action} onClose={close} label={submit[dialog.kind]}/>
      </Form>}
    </Modal>}
  </section>
}
