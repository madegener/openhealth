import { Button, LinkButton } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useEffect,useRef,useState} from 'react'
import {Printer} from 'lucide-react'
import {calendarDate,plusDays} from '../../shared/dates'
import type {ExerciseRelease,ExerciseSheet} from '../../shared/exercises'
import type {ModuleEntry} from '../../shared/modules'
import type {Patient} from '../../shared/types'
import {Actions,api,ErrorBox,formatTimestamp,fullName,Modal,padDate,useAction,useQuery} from './common'
import type {Case} from './SeriesEditor'
import './exercises.css'

const statuses={current:'Aktuell',replaced:'Ersetzt',expired:'Abgelaufen',withdrawn:'Zurückgezogen',amended:'Nachtrag · gesperrt'}
const labels={release:'Plan freigeben',feedback:'Rückmeldung erfassen',answer:'Antwort speichern',withdraw:'Freigabe zurückziehen',print:'Aktuellen Plan drucken'}
type Message=ExerciseRelease['feedback'][number]
type Dialog={action:'release',plan:ModuleEntry,previous:string|null}
  |{action:'answer',release:ExerciseRelease,message:Message}
  |{action:'print'|'feedback'|'withdraw',release:ExerciseRelease}
interface Props {
  path:string
  patient:Patient
  record:Case
  writable:boolean
  canRelease:boolean
  patientApp:boolean
  revision:number
  refresh:()=>void
}

// Use only the freshly authorized response. No record view, code, question,
// patient name, internal reference or previous version belongs on the sheet.
function printSheet(item:ExerciseSheet) {
  const section=document.createElement('section')
  section.className='exercise-sheet'
  const heading=document.createElement('h1')
  heading.textContent='Übungsplan · Fassung '+item.version
  const body=document.createElement('p')
  body.textContent=[padDate(item.date),item.exercises,item.frequency].filter(Boolean).join('\n\n')
  section.append(heading,body)
  document.body.append(section)
  try {window.print()} finally {section.remove()}
}

function Review({item,props,close,saved}:{item:Dialog,props:Props,close:()=>void,saved:(code?:string)=>void}) {
  const action=useAction()
  const cancel=()=>{if(!action.busy)close()}
  const title=labels[item.action]
  const [operation]=useState(()=>crypto.randomUUID())
  const [portal,setPortal]=useState(false)
  const {path,patient,record}=props
  const live=useRef(true)
  useEffect(()=>()=>{live.current=false},[])
  const fields=item.action==='release'?item.plan.values:item.release
  const today=calendarDate()
  return <Modal title={title} onClose={cancel}>
    <Form className="exercise-form" onSubmit={action.submit(async data=>{
      if (item.action==='release') {
        const {code}=await api<{code?:string}>(path,'POST',{action:item.action,planId:item.plan.id,
          previous:item.previous,expires:data.get('expires'),portal,confirmed:true})
        if (live.current) saved(code)
        return
      }
      const payload={action:item.action,releaseId:item.release.id,confirmed:true}
      if (item.action==='print') {
        const sheet=await api<ExerciseSheet>(path,'POST',payload)
        if (live.current) {printSheet(sheet);close()}
        return
      }
      const extra=item.action==='feedback'?{operation,kind:data.get('kind'),text:data.get('text')}:
        item.action==='answer'?{questionId:item.message.id,text:data.get('text')}:{}
      await api(path,'POST',{...payload,...extra})
      if (live.current) saved()
    })}>
      <strong>{fullName(patient)} · {padDate(patient.birthDate)} · {record.series.values.title} · {record.series.id.slice(0,8)}</strong>
      <div className="exercise-paper">
        <small>{item.action==='release'?'Neue Fassung':'Fassung '+item.release.version} · {padDate(String(fields.date))}</small>
        <div className="pre">{fields.exercises}</div>
        {fields.frequency && <div>{fields.frequency}</div>}
      </div>
      {item.action==='release' && <>
        <Label>Gültig bis einschließlich<Input data-focus required name="expires" type="date" defaultValue={plusDays(today,14)} min={today} max={plusDays(today,90)}/></Label>
        <Label className="checkbox"><NativeCheckbox checked={portal} onChange={e=>setPortal(e.target.checked)}/>Zusätzlich im Übungsportal freigeben</Label>
        <small>{portal?'Jede Person mit dem Code kann diesen Plan und die zugehörigen Portalnachrichten sehen. Code nur persönlich weitergeben.':'Nur der Ausdruck ist vorgesehen.'}
          {portal && props.patientApp && ' Der Code erlaubt auch die befristete Weitergabe des Plans an eine Bezugsperson.'}
          {props.patientApp && ' Für die persönliche Mappe prüft und bestätigt die Praxisleitung die Ausgabe gesondert.'}
          {item.previous && ' Diese Freigabe ersetzt die bisherige Fassung. Der bisherige Code bleibt für Rückfragen gültig.'}</small>
      </>}
      {item.action==='feedback' && <Label>Art der telefonischen Mitteilung<NativeSelect name="kind">
        <option value="feedback">Rückmeldung</option><option value="question">Frage</option></NativeSelect></Label>}
      {item.action==='answer' && <>
        <div className="pre">{item.message.text}</div>
        <strong>{item.message.origin==='portal'?'Die Antwort ist über den zugehörigen Code bei gültigem Zugang sichtbar.':'Telefonische Antwort intern festhalten.'}</strong>
      </>}
      {(item.action==='feedback' || item.action==='answer') && <Label>{item.action==='answer'?'Antwort':'Mitteilung'}
        <Textarea data-focus required rows={3} maxLength={2000} name="text"/></Label>}
      <Label className="checkbox"><NativeCheckbox required/>
        {item.action==='withdraw'?'Ausgabe und Portalzugang für diese Fassung sperren':'Person, Fassung und Inhalt geprüft'}</Label>
      {item.action==='withdraw' && <small>Bereits ausgehändigte Kopien und Ausdrucke verbleiben beim Empfänger.</small>}
      <Actions onClose={cancel} action={action} label={title}/>
    </Form>
  </Modal>
}

export function SeriesExercises(props:Props) {
  const {path,record,writable,canRelease,refresh,revision}=props
  const [dialog,open]=useState<Dialog>()
  const [code,setCode]=useState('')
  const [expanded,expand]=useState(false)
  const plan=record.entries.find(e=>e.formId==='plan')
  const {data,error}=useQuery<{releases:ExerciseRelease[]}>(expanded && plan?path:null,revision)
  const current=data?.releases[0]
  function saved(value?:string) {
    open(undefined)
    setCode(value??'')
    refresh()
  }
  useEffect(()=>{
    if (!code) return
    const timeout=setTimeout(()=>setCode(''),120000)
    return ()=>clearTimeout(timeout)
  },[code])
  if (!plan) return null
  return <Disclosure className="series-extension series-exercises" onToggle={e=>expand(e.currentTarget.open)}>
    <DisclosureTrigger>Planfreigabe und Rückfragen</DisclosureTrigger>
    {expanded && <div className="exercise-form">
      <ErrorBox message={error}/>
      <div className="series-row-actions">
        {data && canRelease && record.summary.status==='Offen' && !(current?.planId===plan.id && ['current','amended'].includes(current.status)) &&
          <Button onPress={()=>open({action:'release',plan,previous:current?.id??null})}>Neue Fassung prüfen</Button>}
        <Button variant="outline" onPress={refresh}>Freigaben aktualisieren</Button>
      </div>
      {data && !current && <small>Der Plan ist bisher nur in der Akte sichtbar.</small>}
      {data?.releases.map(r=><article className="exercise-paper" key={r.id}>
        <strong>Fassung {r.version} · {statuses[r.status]}</strong>
        <small>{padDate(r.date)} · {r.portal?'Ausdruck und Portal':'Nur Ausdruck'} · bis {padDate(r.expires)}</small>
        <div className="pre">{r.exercises}</div>
        {r.frequency && <div>{r.frequency}</div>}
        {writable && <div className="series-row-actions">
          {r.status==='current' && <Button variant="outline" onPress={()=>open({action:'print',release:r})}><Printer/>{labels.print}</Button>}
          <Button variant="outline" onPress={()=>open({action:'feedback',release:r})}>Telefonische Rückmeldung</Button>
          {(r.status==='current' || r.status==='replaced') && <Button variant="outline" onPress={()=>open({action:'withdraw',release:r})}>{labels.withdraw}</Button>}
        </div>}
        {r.feedback.map(f=><div className="exercise-message" key={f.id}>
          <small>{f.kind==='question'?'Frage':'Rückmeldung'} · {f.origin==='portal'?'Portal':'Telefon'} · {formatTimestamp(f.at)}</small>
          <div className="pre">{f.text}</div>
          {f.answer?<div className="pre"><b>Antwort</b> · {f.answer}</div>:
            writable && <Button variant="outline" onPress={()=>open({action:'answer',release:r,message:f})}>Antworten</Button>}
        </div>)}
      </article>)}
    </div>}
    {dialog && <Review props={props} item={dialog} close={()=>open(undefined)} saved={saved}/>}
    {code && <Modal title="Persönlicher Zugang" onClose={()=>setCode('')}>
      <div className="exercise-form">
        <strong>{fullName(props.patient)} · {padDate(props.patient.birthDate)}</strong>
        <p>Den Code persönlich aushändigen. Er ist nur in diesem Fenster für zwei Minuten sichtbar.</p>
        <LinkButton variant="plain" href="/uebungen/" target="_blank" rel="noreferrer">Übungsportal öffnen</LinkButton>
        {props.patientApp && <small>Alternativ im getrennten Browser die Patienten-App unter {location.origin}/patienten-app/ öffnen.</small>}
        <Label>Zugangscode<Input data-focus readOnly value={code} onFocus={e=>e.target.select()}/></Label>
        <Button onPress={()=>setCode('')}>Code schließen</Button>
      </div>
    </Modal>}
  </Disclosure>
}
