import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {LockKeyhole} from 'lucide-react'
import {api,err,ErrorBox,formatTimestamp,useAction,useQuery} from './common'
import './quota-draft.css'

type Values=Record<string,string>
type Draft={revision:number,values:Values|null,updatedAt?:string}
const path=(module:string,patient:string,parent:string,form:string)=>
  '/modules/'+module+'/patients/'+patient+'/quota-drafts/'+parent+'/'+form

// A single editor owns this queue. Never carry input across unmount, login, patient or case changes.
export function useQuotaDraft(module:string,patient:string,parent:string|undefined,form:string) {
  const url=parent && (form==='session'||form==='report') ? path(module,patient,parent,form):undefined
  const ref=useRef<HTMLFormElement>(null)
  const [state,set]=useState<'loading'|'ready'|'error'>(url?'loading':'ready')
  const [message,tell]=useState('')
  const [problem,warn]=useState('')
  const [saving,freeze]=useState(false)
  const [confirm,ask]=useState<(()=>void)>()
  useEffect(()=>{
    if(confirm) ref.current?.querySelector<HTMLButtonElement>('.qd-choices button')?.focus()
  },[confirm])
  // Focus before the editor accepts input. A later animation frame could steal
  // the first keystroke from a field the user already selected.
  useLayoutEffect(()=>{
    if(url && state==='ready') ref.current?.querySelector<HTMLElement>('[data-focus]')?.focus()
  },[url,state])
  const revision=useRef(0),dirty=useRef(false),present=useRef(false)
  const timer=useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending=useRef(0)
  const writes=useRef<Promise<void>>(Promise.resolve())
  const live=useRef(true)
  useEffect(()=>{
    if(!url) return
    const request=new AbortController()
    live.current=true
    api<Draft>(url,'GET',undefined,request.signal).then(result=>{
      if(request.signal.aborted || !ref.current) return
      revision.current=result.revision
      present.current=!!result.values
      for(const [key,value] of Object.entries(result.values ?? {})) {
        const node=ref.current.elements.namedItem(key)
        if(node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement)
          node.value=value
      }
      tell(result.values?'Eigener Entwurf geladen · '+formatTimestamp(result.updatedAt!):'Privater Entwurf · automatische Speicherung')
      set('ready')
    }).catch(e=>{if(!request.signal.aborted){warn(err(e));set('error')}})
    return ()=>{live.current=false;request.abort();clearTimeout(timer.current)}
  },[url])

  function queue(values:Values|null) {
    // An earlier in-flight request may still be updating the revision.
    pending.current++
    writes.current=writes.current.catch(()=>{}).then(async()=>{
      if(!url || !live.current) return
      const result=await api<{revision:number}>(url,'PUT',{revision:revision.current,values})
      revision.current=result.revision
      present.current=!!values
    }).finally(()=>{pending.current--})
    return writes.current
  }
  async function flush() {
    if(!url) return undefined
    if(state!=='ready' || !ref.current) throw new Error('Der Entwurf ist nicht verfügbar. Bitte neu öffnen.')
    clearTimeout(timer.current)
    if(dirty.current){
      dirty.current=false
      const values:Values={}
      for(const [key,value] of new FormData(ref.current)) values[key]=String(value)
      tell('Entwurf wird gespeichert …')
      queue(values)
    }
    const last=writes.current
    try {
      await last
      if(last===writes.current && !dirty.current && present.current){
        warn('')
        tell('Privater Entwurf gespeichert')
      }
      return revision.current
    } catch(e) {
      if(last===writes.current){dirty.current=true;warn(err(e));tell('Entwurf nicht gespeichert')}
      throw e
    }
  }
  function changed(){
    if(!url || state!=='ready') return
    dirty.current=true
    ask(undefined)
    tell('Ungespeicherte Änderung')
    clearTimeout(timer.current)
    timer.current=setTimeout(()=>{void flush().catch(()=>{})},550)
  }
  function cancel(close:()=>void) {
    if(!url) return false
    if(saving) return true
    if(!dirty.current && !present.current && !pending.current) close()
    else ask(()=>close)
    return true
  }
  async function finish(keep:boolean) {
    if(saving || !confirm) return
    freeze(true)
    clearTimeout(timer.current)
    try{
      if(keep) await flush()
      else await queue(null)
      confirm()
    } catch(e){warn(err(e));freeze(false)}
  }
  return {ref,changed,flush,cancel,loading:state!=='ready'||saving,
    panel:url && <div className="wide qd-status">
      <small role="status"><LockKeyhole size={14}/>{message || (state==='error'?'Entwurf nicht verfügbar':'Entwurf wird geprüft …')}</small>
      <ErrorBox message={problem}/>
      {confirm && <div className="qd-choices">
        <b>Entwurf beim Schließen behalten?</b>
        <Button variant="outline" type="button" onPress={()=>void finish(true)}>Behalten und schließen</Button>
        <Button variant="link" type="button" className="danger" onPress={()=>void finish(false)}>Entwurf verwerfen</Button>
        <Button variant="link" type="button" onPress={()=>ask(undefined)}>Weiterbearbeiten</Button>
        {problem && <Button variant="link" className="danger" type="button" onPress={confirm}>Ohne Speichern schließen</Button>}
      </div>}
    </div>}
}

function Recovery({url,title,expanded}:{url:string,title:string,expanded:boolean}){
  const {data,error}=useQuery<Draft>(url)
  const [ask,confirm]=useState(false)
  const [deleted,hide]=useState(false)
  const action=useAction()
  if(error) return <ErrorBox message={error}/>
  if(!data?.values || deleted) return null
  const labels:Values={date:'Datum',units:'Einheiten',report:'Dokumentation',next:'Vereinbarungen',goal:'Ziel',
    methods:'Interventionen',duration:'Minuten',setting:'Gesprächsform',kind:'Berichtsart',notes:'Bericht'}
  return <Disclosure className="qd-status" open={expanded}>
    <DisclosureTrigger>Privater Entwurf · {title} · {formatTimestamp(data.updatedAt!)}</DisclosureTrigger>
    <p>Dieser Entwurf wurde nicht übernommen. Bitte vor dem Verwerfen den Verlauf prüfen.</p>
    {Object.entries(data.values).map(([field,text])=>text && <p key={field} className="pre"><b>{labels[field] ?? field}</b> · {text}</p>)}
    <ErrorBox message={action.error}/>
    <Button variant="link" className="danger" isDisabled={action.busy} onPress={()=>{
      if(!ask) return confirm(true)
      void action.run(async()=>{await api(url,'PUT',{revision:data.revision,values:null});hide(true)})
    }}>{ask?'Verwerfen bestätigen':'Entwurf verwerfen'}</Button>
  </Disclosure>
}
type RecoveryProps={moduleId:string,patientId:string,quotaId:string,session:boolean,report:boolean,initialAction?:'session'|'report'|'decision'}
export function QuotaDraftRecovery({moduleId,patientId,quotaId,session,report,initialAction}:RecoveryProps) {
  return <>{session && <Recovery expanded={initialAction==='session'} key={quotaId+'session'} url={path(moduleId,patientId,quotaId,'session')} title="Sitzung"/>}
    {report && <Recovery expanded={initialAction==='report'} key={quotaId+'report'} url={path(moduleId,patientId,quotaId,'report')} title="Bericht"/>}</>
}
