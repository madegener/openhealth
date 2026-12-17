import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, FormActions, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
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
    {writable && <Button variant="link" className="amend-link" type="button" onPress={()=>edit(true)}>
      <FilePenLine size={14}/>Berichtigen oder ergänzen
    </Button>}
    {editing && <Modal title="Eintrag berichtigen oder ergänzen" onClose={cancel}>
      <Form layout="grid" onChange={()=>{mark(true);ask(false)}} onSubmit={action.submit(async data=>{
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
        <Label className="wide">Art der Änderung
          <NativeSelect name="kind" disabled={action.busy}><option value="correction">Berichtigung</option><option value="addendum">Nachtrag</option></NativeSelect>
        </Label>
        <Label className="wide">Grund<Input name="reason" data-focus required maxLength={500} disabled={action.busy}/></Label>
        <Label className="wide">Neuer Text<Textarea name="content" rows={6} required maxLength={30000} disabled={action.busy}/></Label>
        <small className="wide">Das Original und frühere Änderungen bleiben sichtbar. Die Ergänzung wird mit Ihrem Namen und der aktuellen Uhrzeit verknüpft.</small>
        {discard && <div role="alert" className="wide">Eingaben verwerfen? Zum Verwerfen erneut abbrechen.</div>}
        <Actions action={action} onClose={cancel} label="Änderung speichern"/>
      </Form>
    </Modal>}
  </>
}

export function ArchiveButton({patient}:{patient:Patient}) {
  const [active,show] = useState(false)
  return <>
    <Button variant="outline" type="button" onPress={()=>show(true)}><Archive/>Aktenkopie</Button>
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
    {!preview ? <><Loading error={error}/>{error && <Button variant="outline" onPress={reload}>Erneut prüfen</Button>}</> :
      changed ? <ErrorBox message="Die Stammdaten haben sich geändert. Bitte die Akte schließen, erneut öffnen und die Identität prüfen."/> :
      <Form layout="grid" onSubmit={action.submit(async fields=>{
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
            <Button variant="link" type="button" isDisabled={action.busy || !omit.length} onPress={()=>select([])}>Alle auswählen</Button></p>}
        </div>
        {!!preview.items.length && <div className="wide copy-items">
          {preview.items.map(item=><div key={item.key}>
            <NativeCheckbox checked={!omit.includes(item.key)} disabled={action.busy || item.requires?.some(key=>omit.includes(key))} aria-label={item.label+' einschließen'}
              onChange={e=>select(e.target.checked?omit.filter(v=>v!==item.key):omittedItems(preview.items,[...omit,item.key]))}/>
            <Disclosure><DisclosureTrigger>{item.label}</DisclosureTrigger>
              {item.requires?.map(key=><small key={key}>Benötigt · {preview.items.find(i=>i.key===key)?.label}<br/></small>)}
              <p className="pre">{item.detail}</p></Disclosure>
          </div>)}
        </div>}
        <div key={JSON.stringify(omit)} className="wide copy-checks">
          <Label className="practice-check"><NativeCheckbox required name="identity" disabled={action.busy}/>Identität und Berechtigung geprüft</Label>
          <Label className="practice-check"><NativeCheckbox required name="thirdParty" disabled={action.busy}/>Auswahl, Anlagen und Rechte Dritter geprüft</Label>
          <Label className="practice-check"><NativeCheckbox required name="storage" disabled={action.busy}/>Geschützten Speicherort für unverschlüsselte ZIP-Datei gewählt</Label>
        </div>
        <ErrorBox message={action.error}/>
        <FormActions>
          {action.error && <Button variant="link" type="button" onPress={reload}>Erneut prüfen</Button>}
          <span className="grow"/>
          <Button variant="outline" type="button" onPress={cancel}>Abbrechen</Button>
          <Button type="submit" isDisabled={action.busy}>{omit.length?'Teilkopie herunterladen':'ZIP herunterladen'}</Button>
        </FormActions>
      </Form>}
  </Modal>
}
