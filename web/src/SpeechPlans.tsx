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
    <form className="form-grid" onSubmit={action.submit(async data=>{
      await api(url+'/entries','POST',{formId:'plan',previousPlan:plan.id,values:{
        ...Object.fromEntries(data),goal:plan.values.goal,
      }})
      saved()
    })}>
      <label className="wide">Name des Übungsplans<input data-focus required name="title" defaultValue={plan.values.title} maxLength={500}/></label>
      <label>Datum<input name="date" type="date" required min={String(plan.values.date)} defaultValue={calendarDate()}/></label>
      <label>Vereinbarter Umfang<input name="frequency" required maxLength={500} defaultValue={plan.values.frequency}/></label>
      <label className="wide">Übungen · eine pro Zeile<textarea required rows={5} name="tasks" defaultValue={plan.values.tasks} maxLength={10000}/></label>
      <label className="wide">Hilfsmittel und Unterstützung<textarea rows={2} name="support" defaultValue={plan.values.support} maxLength={10000}/></label>
      <small className="wide">Die alte Fassung bleibt erhalten. Für diese neue Fassung ist eine eigene Auskunftsanfrage erforderlich.</small>
      <Actions action={action} onClose={cancel} label="Neue Fassung speichern"/>
    </form>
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
    <form className="form-grid speech-dialog" onSubmit={action.submit(async data=>{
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
      <fieldset className="wide"><legend>{mode==='release'?'Nur zulässige Übungen auswählen':'Freigegebene Übungen'}</legend>
        {lines.map((line,i)=>mode==='release' ?
          <label className="checkbox" key={i}><input type="checkbox" value={i+1} name="position"/>{line}</label>
          : <p key={i}>{line}</p>)}
      </fieldset>
      {mode==='release' && <label>Gültig bis<input type="date" min={calendarDate()} name="expires" required/></label>}
      {mode!=='print' && <label className="wide">Begründung<textarea required name="reason" maxLength={1000}/></label>}
      <label className="wide checkbox"><input type="checkbox" required/>
        {mode==='withdraw'?'Ausgabe für diese Anfrage sperren':'Person, Nachweis, Frist und Umfang jeder Übung geprüft'}</label>
      {mode==='print' && <small className="wide">Nur die Übungen werden ausgegeben. Im Druckdialog Kopf- und Fußzeilen ausschalten.</small>}
      <Actions action={action} onClose={cancel} label={title}/>
    </form>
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
    <div className="section-head">
      <label>Behandlungsziel<select value={goal.id} onChange={e=>pick(e.target.value)}>
        {goals.map(e=><option key={e.id} value={e.id}>{labels.get(e.id)}</option>)}
      </select></label>
      {writable('plan') && <button className="btn" onClick={()=>open({action:'plan',plan:latest})}>Plan ändern</button>}
      <button className="btn" onClick={refresh}>Neu laden</button>
    </div>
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
        <button className="link" onClick={()=>document.getElementById('module-entry-'+plan.id)?.focus()}>
          Original öffnen{amended(plan.id) && ' · Nachtrag beachten'}
        </button>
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
          {!blocked && !review && writable('review') && <button className="btn" onClick={()=>open({action:'release',item})}>Übungen freigeben</button>}
          {!blocked && approved && allowExport && <button className="btn" onClick={()=>open({action:'print',item})}><Printer/>Übungen drucken</button>}
          {approved && writable('review') && <button className="link" onClick={()=>open({action:'withdraw',item})}>Freigabe zurückziehen</button>}
        </div>
      </article>
    })}
    {dialog && (dialog.action==='plan' ? <EditPlan plan={dialog.plan} url={url} close={close} saved={refresh}/> :
      <Disclosure dialog={dialog} url={url} close={close} saved={refresh}/>)}
  </section>
}
