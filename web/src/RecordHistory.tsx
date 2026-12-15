import { useEffect, useRef, useState } from 'react'
import { Archive, FilePenLine, FileText } from 'lucide-react'
import {omittedItems,type CopyPreview} from '../../shared/records'
import type { Amendment } from '../../shared/archive'
import type { Patient } from '../../shared/types'
import { Actions, api, downloadFile, Loading, ErrorBox, err, formatTimestamp, fullName, Modal, padDate, saveFile, useAction, useQuery } from './common'
import './history.css'

const kinds = {correction:'Berichtigung',addendum:'Nachtrag'}

export function useAmendments(patient:Patient, revision:number, moduleId?:string, archived?:Amendment[]) {
  const path = '/patients/'+patient.id+'/amendments'
  const result = useQuery<Amendment[]>(archived ? null : path + (moduleId ? '?moduleId='+moduleId : ''),revision)
  const data = archived ?? result.data
  const grouped = new Map<string,Amendment[]>()
  for (const item of data ?? []) {
    const group = grouped.get(item.entryId) ?? []
    group.push(item)
    grouped.set(item.entryId,group)
  }
  return {...result,data,forEntry:(id:string)=>grouped.get(id) ?? []}
}

type Props = {
  patient:Patient
  entry:{id:string,authorName:string,createdAt:string}
  moduleId?:string
  label:string
  changes:Amendment[]
  sourceId?:string
  writable:boolean
  saved:()=>void
}

export function RecordHistory({entry,label,changes,writable,saved,moduleId,patient,sourceId}:Props) {
  const [editing,edit] = useState(false)
  const [dirty,mark] = useState(false)
  const [discard,ask] = useState(false)
  const action = useAction()
  function close() {
    edit(false)
    ask(false)
    mark(false)
  }
  function cancel() {
    if (action.busy) return
    if (dirty && !discard) return ask(true)
    close()
  }
  return <>
    {changes.map(a=><div key={a.id} id={'record-'+a.id} tabIndex={-1}
      className={'record-change'+(sourceId===a.id?' search-source':'')}>
      <small><b>{kinds[a.kind]}</b> · {formatTimestamp(a.createdAt)} · {a.authorName}</small>
      <p className="pre">{a.content}</p>
      <small>Grund · {a.reason}</small>
    </div>)}
    {writable && <button className="link amend-link" type="button" onClick={()=>edit(true)}>
      <FilePenLine size={14}/>Berichtigen oder ergänzen
    </button>}
    {editing && <Modal title="Eintrag berichtigen oder ergänzen" onClose={cancel}>
      <form className="form-grid" onChange={()=>{mark(true);ask(false)}} onSubmit={action.submit(async data=>{
        await api('/patients/'+patient.id+'/amendments','POST',{
          entryId:entry.id,moduleId,kind:data.get('kind'),reason:data.get('reason'),content:data.get('content'),
        })
        close()
        saved()
      })}>
        <div className="wide amendment-source">
          <small>{fullName(patient)} · {padDate(patient.birthDate)}</small>
          <strong>{label}</strong>
          <small>{formatTimestamp(entry.createdAt)} · {entry.authorName}</small>
        </div>
        <label className="wide">Art der Änderung
          <select name="kind" disabled={action.busy}><option value="correction">Berichtigung</option><option value="addendum">Nachtrag</option></select>
        </label>
        <label className="wide">Grund<input name="reason" data-focus required maxLength={500} disabled={action.busy}/></label>
        <label className="wide">Neuer Text<textarea name="content" rows={6} required maxLength={30000} disabled={action.busy}/></label>
        <small className="wide">Das Original und frühere Änderungen bleiben sichtbar. Die Ergänzung wird mit Ihrem Namen und der aktuellen Uhrzeit verknüpft.</small>
        {discard && <div role="alert" className="wide">Eingaben verwerfen? Zum Verwerfen erneut abbrechen.</div>}
        <Actions action={action} onClose={cancel} label="Änderung speichern"/>
      </form>
    </Modal>}
  </>
}

export function ArchiveButton({patient}:{patient:Patient}) {
  const [active,show] = useState(false)
  return <>
    <button className="btn" type="button" onClick={()=>show(true)}><Archive/>Aktenkopie</button>
    {active && <CopyDialog patient={patient} close={()=>show(false)}/>}
  </>
}

function CopyDialog({patient,close}:{patient:Patient,close:()=>void}) {
  const path='/patients/'+patient.id+'/archive'
  const [preview,set]=useState<CopyPreview>()
  const [error,warn]=useState('')
  const [revision,bump]=useState(0)
  const [omit,select]=useState<string[]>([])
  const action=useAction()
  const cancel=()=>{ if (!action.busy) close() }
  const live=useRef(false)
  useEffect(()=>{
    const controller=new AbortController()
    live.current=true
    api<CopyPreview>(path+'/review','POST',{},controller.signal)
      .then(reply=>{
        if(controller.signal.aborted) return
        select(revision ? reply.items.map(item=>item.key) : [])
        set(reply)
      })
      .catch(e=>{if(!controller.signal.aborted) warn(err(e))})
    return ()=>{live.current=false;controller.abort()}
  },[path,revision])
  function reload(){
    set(undefined)
    action.clear()
    warn('')
    bump(n=>n+1)
  }
  const reviewed=preview?.patient
  const changed=reviewed && (['id','firstName','lastName','birthDate'] as const).some(k=>reviewed[k]!==patient[k])
  return <Modal title="Aktenkopie prüfen" className="copy-dialog" onClose={cancel}>
    {reviewed && <div className="name"><FileText size={18}/>{fullName(reviewed)} · {padDate(reviewed.birthDate)}</div>}
    {!preview ? <><Loading error={error}/>{error && <button className="btn" onClick={reload}>Erneut prüfen</button>}</> :
      changed ? <ErrorBox message="Die Stammdaten haben sich geändert. Bitte die Akte schließen, erneut öffnen und die Identität prüfen."/> :
      <form className="form-grid" onSubmit={action.submit(async fields=>{
        const file=await downloadFile(path,{token:preview.token,omit,identityChecked:fields.has('identity'),
          thirdPartyChecked:fields.has('thirdParty'),storageChecked:fields.has('storage')})
        if(!live.current) return
        saveFile(file,omit.length?'OpenHealth-Teilkopie.zip':'OpenHealth-Aktenkopie.zip')
        close()
      })}>
        <div className="wide">
          <div className="identity-row"><b>{omit.length?'Gekürzte Kopie':'Vollständige Kopie'}</b>
            <small>{preview.items.length-omit.length} von {preview.items.length} Positionen</small></div>
          <small>Name und Geburtsdatum bleiben enthalten. Abgewählte Einträge entfallen mit allen Nachträgen. Module werden zusammen ausgegeben.</small>
          {preview.items.some(i=>i.key.startsWith('extension/')) && <p>Freigaben und Schriftwechsel einzeln prüfen. Das Abwählen einer Quelle entfernt auch abhängige Positionen. Nach dem erneuten Einschließen der Quelle diese Positionen einzeln auswählen.</p>}
          {revision>0 && preview.items.length>0 && <p>Beim erneuten Laden wurden alle Positionen abgewählt. Bitte den Umfang neu festlegen.{' '}
            <button type="button" className="link" disabled={action.busy || !omit.length} onClick={()=>select([])}>Alle auswählen</button></p>}
        </div>
        {!!preview.items.length && <div className="wide copy-items">
          {preview.items.map(item=><div key={item.key}>
            <input type="checkbox" checked={!omit.includes(item.key)} disabled={action.busy || item.requires?.some(key=>omit.includes(key))} aria-label={item.label+' einschließen'}
              onChange={e=>select(e.target.checked?omit.filter(v=>v!==item.key):omittedItems(preview.items,[...omit,item.key]))}/>
            <details><summary>{item.label}</summary>
              {item.requires?.map(key=><small key={key}>Benötigt · {preview.items.find(i=>i.key===key)?.label}<br/></small>)}
              <p className="pre">{item.detail}</p></details>
          </div>)}
        </div>}
        <div key={JSON.stringify(omit)} className="wide copy-checks">
          <label className="practice-check"><input type="checkbox" required name="identity" disabled={action.busy}/>Identität und Berechtigung geprüft</label>
          <label className="practice-check"><input type="checkbox" required name="thirdParty" disabled={action.busy}/>Auswahl, Anlagen und Rechte Dritter geprüft</label>
          <label className="practice-check"><input type="checkbox" required name="storage" disabled={action.busy}/>Geschützten Speicherort für unverschlüsselte ZIP-Datei gewählt</label>
        </div>
        <ErrorBox message={action.error}/>
        <footer className="actions">
          {action.error && <button type="button" className="link" onClick={reload}>Erneut prüfen</button>}
          <span className="grow"/>
          <button type="button" className="btn" onClick={cancel}>Abbrechen</button>
          <button className="btn primary" disabled={action.busy}>{omit.length?'Teilkopie herunterladen':'ZIP herunterladen'}</button>
        </footer>
      </form>}
  </Modal>
}
