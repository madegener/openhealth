import { Button } from '@/components/ui/button'
import { SectionHeader } from '@/components/ui/card'
import { FieldSet, Form, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {Printer} from 'lucide-react'
import {calendarDate} from '../../shared/dates'
import type {ModuleEntry} from '../../shared/modules'
import {exercises,selectedExercises,speechBlockReason,speechCase,type SpeechCase} from '../../shared/speech'
import {Actions,api,Modal,padDate,useAction} from './common'
import './speech-plans.css'

interface Props {
  entries:ModuleEntry[]
  labels:Map<string,string>
  writable:(id:string)=>boolean
  full:boolean
  allowExport:boolean
  url:string
  saved:()=>void
  amended:(id:string)=>boolean
}

// Keep the chart out of the print document, including names, history and
// free text. Render only the server's authenticated response as plain text.
function printExercises(lines:string[]) {
  const sheet=document.createElement('section')
  sheet.className='speech-print'
  const heading=document.createElement('h1')
  heading.textContent='Übungen für zu Hause'
  sheet.append(heading)
  const list=document.createElement('ol')
  for (const line of lines) {
    const item=document.createElement('li')
    item.textContent=line
    list.append(item)
  }
  sheet.append(list)
  document.body.append(sheet)
  try {window.print()} finally {sheet.remove()}
}

type Dialog={action:'release'|'withdraw'|'print',item:SpeechCase}
type Editor={action:'plan',plan:ModuleEntry} | Dialog

function EditPlan({plan,url,close,saved}:{plan:ModuleEntry,url:string,close:()=>void,saved:()=>void}) {
  const action=useAction()
  const cancel=()=>{if(!action.busy)close()}
  return <Modal title="Übungsplan ändern" onClose={cancel}>
    <Form layout="grid" onSubmit={action.submit(async data=>{
      await api(url+'/entries','POST',{formId:'plan',previousPlan:plan.id,values:{
        ...Object.fromEntries(data),goal:plan.values.goal,
      }})
      saved()
    })}>
      <Label className="wide">Name des Übungsplans<Input data-focus required name="title" defaultValue={plan.values.title} maxLength={500}/></Label>
      <Label>Datum<Input name="date" type="date" required min={String(plan.values.date)} defaultValue={calendarDate()}/></Label>
      <Label>Vereinbarter Umfang<Input name="frequency" required maxLength={500} defaultValue={plan.values.frequency}/></Label>
      <Label className="wide">Übungen · eine pro Zeile<Textarea required rows={5} name="tasks" defaultValue={plan.values.tasks} maxLength={10000}/></Label>
      <Label className="wide">Hilfsmittel und Unterstützung<Textarea rows={2} name="support" defaultValue={plan.values.support} maxLength={10000}/></Label>
      <small className="wide">Die alte Fassung bleibt erhalten. Für diese neue Fassung ist eine eigene Auskunftsanfrage erforderlich.</small>
      <Actions action={action} onClose={cancel} label="Neue Fassung speichern"/>
    </Form>
  </Modal>
}

function Disclosure({dialog,url,close,saved}:{dialog:Dialog,url:string,close:()=>void,saved:()=>void}) {
  const action=useAction()
  const cancel=()=>{if(!action.busy)close()}
  const {item,action:mode}=dialog
  const {plan,request,review}=item
  const lines=mode==='release'?exercises(plan):selectedExercises(plan,review!)
  const title=mode==='release'?'Übungen freigeben':mode==='withdraw'?'Freigabe zurückziehen':'Übungen drucken'
  return <Modal title={title} onClose={cancel}>
    <Form layout="grid" className="speech-dialog" onSubmit={action.submit(async data=>{
      const base={action:mode,plan:plan.id,request:request.id,confirmed:true}
      const reason=data.get('reason')
      if (mode==='print') {
        const output=await api<{exercises:string[]}>(url+'/exercises','POST',{...base,review:review!.id})
        printExercises(output.exercises)
        close()
      } else {
        const selection=data.getAll('position').map(v=>({position:Number(v),text:lines[Number(v)-1]}))
        if (mode==='release' && !selection.length) throw new Error('Mindestens eine Übung auswählen.')
        await api(url+'/exercises','POST',mode==='release'?{...base,reason,expires:data.get('expires'),selection}
          :{...base,reason,review:review!.id})
        saved()
      }
    })}>
      <div className="wide">
        <strong>{request.values.title} · {request.values.relationship}</strong>
        <p>{request.values.scope}</p><p>{request.values.proof}</p>
        <small>{plan.values.title} · {padDate(String(plan.values.date))}</small>
      </div>
      <FieldSet className="wide"><legend>{mode==='release'?'Nur zulässige Übungen auswählen':'Freigegebene Übungen'}</legend>
        {lines.map((line,i)=>mode==='release' ?
          <Label className="checkbox" key={i}><NativeCheckbox value={i+1} name="position"/>{line}</Label>
          : <p key={i}>{line}</p>)}
      </FieldSet>
      {mode==='release' && <Label>Gültig bis<Input type="date" min={calendarDate()} name="expires" required/></Label>}
      {mode!=='print' && <Label className="wide">Begründung<Textarea required name="reason" maxLength={1000}/></Label>}
      <Label className="wide checkbox"><NativeCheckbox required/>
        {mode==='withdraw'?'Ausgabe für diese Anfrage sperren':'Person, Nachweis, Frist und Umfang jeder Übung geprüft'}</Label>
      {mode==='print' && <small className="wide">Nur die Übungen werden ausgegeben. Im Druckdialog Kopf- und Fußzeilen ausschalten.</small>}
      <Actions action={action} onClose={cancel} label={title}/>
    </Form>
  </Modal>
}

export function SpeechPlans({entries,labels,full,writable,allowExport,url,saved,amended}:Props) {
  const [picked,pick]=useState<string>()
  const [dialog,open]=useState<Editor>()
  const plans=entries.filter(e=>e.formId==='plan')
  const goals=entries.filter(e=>e.formId==='goal' && plans.some(p=>p.values.goal===e.id))
  const goal=goals.find(g=>g.id===picked) ?? goals[0]
  if (!goal) return null
  const versions=plans.filter(e=>e.values.goal===goal.id)
  const latest=versions[0]
  const requests=full?entries.filter(e=>e.formId==='request').flatMap(e=>{
    const item=speechCase(entries,e.id)
    return item?.goal.id===goal.id?[item]:[]
  }):[]
  const close=()=>open(undefined)
  const refresh=()=>{close();saved()}
  return <section className="speech-plans" aria-label="Übungspläne">
    <SectionHeader>
      <Label>Behandlungsziel<NativeSelect value={goal.id} onChange={e=>pick(e.target.value)}>
        {goals.map(e=><option key={e.id} value={e.id}>{labels.get(e.id)}</option>)}
      </NativeSelect></Label>
      {writable('plan') && <Button variant="outline" onPress={()=>open({action:'plan',plan:latest})}>Plan ändern</Button>}
      <Button variant="outline" onPress={refresh}>Neu laden</Button>
    </SectionHeader>
    <h3>Übungen und Rückmeldungen</h3>
    <div className="speech-compare">
      {versions.map((plan,index)=><article key={plan.id}>
        <small>Fassung {versions.length-index} · {padDate(String(plan.values.date))}{index===0 && ' · Aktuell'}</small>
        <strong>{plan.values.title}</strong>
        <p className="pre">{plan.values.tasks}</p>
        <small>{plan.values.frequency}</small>
        {entries.filter(e=>e.formId==='session' && e.values.plan===plan.id).map(e=>
          <div key={e.id}><b>Rückmeldung · {padDate(String(e.values.date))}</b>
            <p className="pre">{e.values.course}</p><p className="pre">{e.values.next}</p>
            {amended(e.id) && <small>Nachtrag im Original beachten</small>}
          </div>)}
        <Button variant="link" onPress={()=>document.getElementById('module-entry-'+plan.id)?.focus()}>
          Original öffnen{amended(plan.id) && ' · Nachtrag beachten'}
        </Button>
      </article>)}
    </div>
    <h3>Übungen für zu Hause</h3>
    {!full && <p>Für die Auskunft fehlen Leserechte.</p>}
    {full && <small>Eine Übung je Zeile. Für jede empfangende Person eine eigene Anfrage über Verlauf und Bericht dieser Fassung anlegen. Ein Freitextvermerk allein erlaubt keine Ausgabe.</small>}
    {requests.map(item=>{
      const {request,review,plan,session,report}=item
      const blocked=speechBlockReason(item,calendarDate()) ||
        ([plan,session,report,request,review].some(e=>e && amended(e.id))?'Nachtrag vorhanden. Neue Quellen prüfen.':undefined)
      const approved=review?.values.decision==='Freigegeben' && selectedExercises(plan,review).length>0
      return <article key={request.id}>
        <strong>{labels.get(request.id)} · {request.values.relationship}</strong>
        <p>{request.values.scope}</p>
        <small>Plan · {labels.get(plan.id)}</small>
        {blocked ? <p>{blocked}</p> : approved && <p>{review.values.scope} · bis {padDate(String(review.values.expires))}</p>}
        <div className="module-buttons">
          {!blocked && !review && writable('review') && <Button variant="outline" onPress={()=>open({action:'release',item})}>Übungen freigeben</Button>}
          {!blocked && approved && allowExport && <Button variant="outline" onPress={()=>open({action:'print',item})}><Printer/>Übungen drucken</Button>}
          {approved && writable('review') && <Button variant="link" onPress={()=>open({action:'withdraw',item})}>Freigabe zurückziehen</Button>}
        </div>
      </article>
    })}
    {dialog && (dialog.action==='plan' ? <EditPlan plan={dialog.plan} url={url} close={close} saved={refresh}/> :
      <Disclosure dialog={dialog} url={url} close={close} saved={refresh}/>)}
  </section>
}
