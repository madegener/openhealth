import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { FieldGroup, Form, FormActions, Label } from '@/components/ui/field'
import { FileInput, Input, NativeCheckbox } from '@/components/ui/input'
import { ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { SearchInput } from '@/components/ui/search-input'
import { Spinner } from '@/components/ui/spinner'
import type { DemoPreview } from './demo-data'
import type {SearchTarget} from '../../shared/search'
import {PageReader} from './SearchReader'
import { useEffect, useRef, useState } from 'react'
import { Download, Eye, FileText, FileUp, X } from 'lucide-react'
import type { Patient, PatientSummary, User } from '../../shared/types'
import {maxDocumentBytes as maxFile,documentExtensions as accept} from '../../shared/documents'
import type { ChartDocument, DocumentEvent, DocumentReview, DocumentTransfer } from '../../shared/documents'
import { can } from '../../shared/access'
import { Actions, api, Empty, err, ErrorBox, downloadFile, fileApi, formatTimestamp, fullName, Loading, Modal, padDate, saveFile, useAction, useQuery } from './common'
import { useDirectory, useLookup } from './directory'
import './documents.css'

const states = {pending:'Quarantäne',blocked:'Gesperrt',released:'Freigegeben',rejected:'Zurückgewiesen'}
const decisions = {release:'Freigabe',reject:'Zurückweisung',reassign:'Neuzuordnung'}
type Dialog =
  | {mode:'upload',file:File,previous?:ChartDocument}
  | {mode:'details'|'preview'|'reassign'|'history'|'ocr',doc:ChartDocument}

function person(p: PatientSummary) { return fullName(p)+' · '+padDate(p.birthDate) }
const openReview=(d:ChartDocument)=>d.state==='pending'||d.state==='blocked'

export function Documents({patient,me,source}:{patient:Patient,me:User,source?:SearchTarget}) {
  const [revision,bump] = useState(0)
  const [dialog,open] = useState<Dialog>()
  const action = useAction()
  const path = '/patients/'+patient.id+'/documents'
  const {data,error} = useQuery<ChartDocument[]>(path,revision)
  const target=source?.kind==='document'?source:undefined
  const displayed=useRef<SearchTarget|undefined>(undefined)
  const match=target && data?.find(d=>d.state==='released' && d.id===target.id && d.revision===target.revision)
  useEffect(()=>{
    if(!match || displayed.current===target) return
    displayed.current=target
    const node=document.getElementById('document-'+match.id)
    node?.focus()
    node?.scrollIntoView({block:'center'})
    if(target?.line) open({mode:'preview',doc:match})
  },[target,match])
  const write=can(me,'core.documents.write')
  const confidential=can(me,'core.documents.confidential.write')
  const owner=!!me.roles?.includes('admin')
  const queue=data?.filter(openReview).length ?? 0
  const doc=dialog && 'doc' in dialog ? dialog.doc : undefined
  const item=path+'/'+doc?.id
  const close=()=>open(undefined)
  function saved(){close();bump(n=>n+1)}
  function upload(previous?:ChartDocument) {
    return <Label button={previous ? 'outline' : 'default'} className="file-button"><FileUp/>{previous?'Neue Version':'Hochladen'}
      <FileInput accept={accept} onChange={event=>{
        const file=event.target.files?.[0]
        if (file) open({mode:'upload',file,previous})
        event.target.value=''
      }}/>
    </Label>
  }
  return <>
    <SectionHeader>
      <div><h2>Dokumente</h2><small>{import.meta.env.MODE === 'public-demo' ? 'Fiktive PDF-Dokumente · Nur lesen' : 'PDF, JPEG oder PNG · bis 10 MiB je Datei'}</small></div>
      {write && upload()}
    </SectionHeader>
    {target && data && !match && <p role="alert">Das gesuchte Dokument ist nicht mehr in dieser Fassung freigegeben.</p>}
    <ErrorBox message={action.error}/>
    {queue>0 && <div role="status" className="doc-notice">{queue===1?'Eine Datei benötigt':queue+' Dateien benötigen'} eine Prüfung. Bis zur Entscheidung bleibt die Aktenkopie gesperrt.</div>}
    {!data ? <Loading error={error}/> : !data.length ? <Empty icon={FileText}>Noch keine Dokumente abgelegt.</Empty> :
      <ItemGroup>{data.map(d=><div key={d.id} id={'document-'+d.id} tabIndex={-1}
        className={'task-row document-row'+(d===match?' search-source':'')}>
        <FileText size={20}/><div className="grow">
          <b>{d.filename}</b> {d.scope && <Badge>Vertraulich</Badge>}
          <small>Version {d.version} · {formatTimestamp(d.createdAt)} · {d.authorName}</small>
          <small>{d.source} · {Math.ceil(d.bytes/1024)} KiB</small>
        </div>
        <Badge className={'doc-'+d.state}>{states[d.state]}</Badge>
        <div className="record-buttons">
          <Button type="button" variant={openReview(d) ? 'default' : 'outline'} onPress={()=>open({mode:'details',doc:d})}>
            {openReview(d)?'Prüfen':'Details'}
          </Button>
          {d.state==='released' && <>
            {can(me,'core.ai.use') && <Button variant="outline" type="button" onPress={()=>open({mode:'ocr',doc:d})}>Texterkennung</Button>}
            <Button variant="outline" type="button" onPress={()=>open({mode:'preview',doc:d})}><Eye/>Vorschau</Button>
            <Button variant="outline" type="button" isDisabled={action.busy} onPress={()=>action.run(async()=>{
              saveFile(await downloadFile(path+'/'+d.id),d.filename)
            })}><Download/>Herunterladen</Button>
          </>}
        </div>
      </div>)}</ItemGroup>}
    {dialog?.mode==='upload' && <Upload confidential={confidential} patient={patient} path={path} file={dialog.file} previous={dialog.previous} close={close} saved={saved}/>}
    {doc && dialog?.mode==='details' && <Details patient={patient} doc={doc} path={item} close={close} saved={saved}>
      {owner && <Button variant="outline" type="button" onPress={()=>open({mode:'history',doc})}>Verlauf</Button>}
      {owner && ['pending','released'].includes(doc.state) &&
        <Button variant="outline" type="button" onPress={()=>open({mode:'reassign',doc})}>Zuordnung ändern</Button>}
      {write && (!doc.scope || confidential) && !openReview(doc) && !data?.some(d=>d.seriesId===doc.seriesId && d.version>doc.version) && upload(doc)}
    </Details>}
    {doc && dialog?.mode==='ocr' && <PageReader patientId={patient.id} doc={doc} close={close}/>}
    {doc && dialog?.mode==='preview' && <Preview path={item} doc={doc} close={close} line={doc===match?target?.line:undefined}/>}
    {doc && dialog?.mode==='reassign' && <Reassign patient={patient} doc={doc} path={item} close={close} saved={saved}/>}
    {doc && dialog?.mode==='history' && <History path={item} close={close}/>}
  </>
}

type Props = {patient:Patient,path:string,close:()=>void,saved:()=>void}

function Upload({patient,path,file,previous,close,saved,confidential}:Props & {file:File,previous?:ChartDocument,confidential:boolean}) {
  const [scope,setScope]=useState<string>(previous?.scope??'general')
  const action=useAction()
  const cancel=()=>{if(!action.busy)close()}
  const problem=!file.size?'Die Datei ist leer.':file.size>maxFile?'Die Datei ist größer als 10 MiB.':''
  return <Modal title={previous?'Neue Version aufnehmen':'Dokument aufnehmen'} onClose={cancel}>
    <FieldGroup className="document-dialog">
      <Card as="section" className="wide"><b>{person(patient)}</b><p>{file.name} · {Math.ceil(file.size/1024)} KiB</p>
        {previous && <small>Neue Version zu {previous.filename} · Version {previous.version}</small>}</Card>
      {confidential && !previous ? <Label className="wide">Dokumentbereich
        <NativeSelect value={scope} onChange={event=>setScope(event.target.value)}>
          <option value="general">Allgemeine Dokumente</option>
          <option value="confidential">Vertraulich</option>
        </NativeSelect>
      </Label> : <strong className="wide">{scope==='confidential'?'Vertraulich':'Allgemeine Dokumente'}</strong>}
      <small className="wide">{scope==='confidential'?'Nur mit gesonderter Berechtigung sichtbar. Allgemeine Dokumentenregeln sind ausgesetzt.':
        'Alle mit Dokumentenleserecht für diese Akte sehen die freigegebene Datei. Keine vertraulichen Unterlagen hier ablegen.'} Der Bereich gilt für alle Versionen.</small>
      <p className="wide">Diese Datei wird lokal geprüft. Vorschau, Download und Ausgabe sind erst nach gesonderter Freigabe möglich.</p>
      <ErrorBox message={problem||action.error}/>
      <FormActions><span className="grow"/><Button variant="outline" isDisabled={action.busy} onPress={cancel}>Abbrechen</Button>
        <Button isDisabled={action.busy || !!problem} onPress={()=>action.run(async()=>{
          await fileApi(path+'?scope='+scope+(previous?'&previousId='+previous.id:''),file)
          saved()
        })}>{action.busy && <Spinner/>}In Quarantäne aufnehmen</Button></FormActions>
    </FieldGroup>
  </Modal>
}

function Details({patient,doc,path,close,saved,children}:Props & {doc:ChartDocument,children:React.ReactNode}) {
  const action=useAction()
  const cancel=()=>{if(!action.busy)close()}
  const [reject,setReject]=useState(doc.state==='blocked')
  return <Modal title={openReview(doc)?'Dokument prüfen':'Dokumentdetails'} onClose={cancel}>
    <Form layout="grid" className="document-dialog" onSubmit={action.submit(async form=>{
      const body:DocumentReview=reject ? {decision:'reject',revision:doc.revision,reason:String(form.get('reason'))} :
        {decision:'release',revision:doc.revision,source:String(form.get('source')),confirmed:true}
      await api(path+'/review','POST',body)
      saved()
    })}>
      <Card as="section" className="wide"><b>{person(patient)}</b>
        <p>{doc.scope && 'Vertraulich · '}{doc.filename} · Version {doc.version} · {states[doc.state]}</p>
        <small>{doc.source} · {doc.mime} · {doc.bytes.toLocaleString('de-DE')} Byte</small>
        {doc.reviewedAt && <small>Geprüft von {doc.reviewer} am {formatTimestamp(doc.reviewedAt)}</small>}
        <small>SHA-256</small><code>{doc.sha256}</code>
      </Card>
      <ErrorBox message={doc.issue||undefined}/>
      <div className="wide record-buttons">{children}</div>
      {openReview(doc) && <>
        {doc.state==='pending' && <p className="wide">Die lokale Formatprüfung war unauffällig. Sie ersetzt keinen Virenscan. Vor der Freigabe Original und Zuordnung am Eingang prüfen.</p>}
        {reject ? <Label className="wide">Grund der Zurückweisung<Input required name="reason" maxLength={500}/></Label> : <>
          <Label className="wide">Quelle<Input data-focus required name="source" placeholder="z. B. Arztbrief per Post" maxLength={200}/></Label>
          <Label className="wide practice-check"><NativeCheckbox required/>Original und Patientenzuordnung geprüft</Label>
        </>}
        <Actions action={action} onClose={cancel} label={reject?'Zurückweisen':'Freigeben'}>
          {doc.state==='pending' && <Button variant="link" type="button" isDisabled={action.busy} onPress={()=>setReject(!reject)}>
            {reject?'Zur Freigabe':'Zurückweisen …'}
          </Button>}
        </Actions>
      </>}
    </Form>
  </Modal>
}

function Reassign({patient,doc,path,close,saved}:Props & {doc:ChartDocument}) {
  const [query,search]=useState('')
  const [target,pick]=useState<PatientSummary>()
  const {data,error}=useDirectory(query,0,10,!target && !!query.trim())
  const action=useAction()
  const cancel=()=>{if(!action.busy)close()}
  return <Modal title="Zuordnung ändern" onClose={cancel}>
    <Form layout="grid" className="document-dialog" onSubmit={action.submit(async form=>{
      if(!target) throw new Error('Bitte die neue Akte auswählen.')
      const body:DocumentTransfer={revision:doc.revision,patientId:target.id,reason:String(form.get('reason')),confirmed:true}
      await api(path+'/reassign','POST',body)
      saved()
    })}>
      <Card className="wide"><b>{person(patient)}</b><p>{doc.scope && 'Vertraulich · '}{doc.filename} · Version {doc.version}</p></Card>
      <p className="wide">Nur diese Version wechselt die Akte. Sie beginnt dort als neue Datei in Quarantäne und muss erneut freigegeben werden.</p>
      {target ? <div className="wide name"><b className="grow">{person(target)}</b>
        <Button variant="ghost" type="button" aria-label="Andere Akte auswählen" onPress={()=>pick(undefined)}><X/></Button>
      </div> : <div className="wide">
        <SearchInput autoComplete="off" aria-label="Neue Akte suchen" data-focus
          placeholder="Neue Akte suchen" value={query} onChange={e=>search(e.target.value)}/>
        <ErrorBox message={error}/>
        <div className="coverage-results">
          {data?.items.filter(p=>p.id!==patient.id).map(p=>
            <Button variant="plain" key={p.id} type="button" onPress={()=>pick(p)}>{person(p)}</Button>)}
        </div>
        {data && !data.items.some(p=>p.id!==patient.id) && <small>Keine andere Akte gefunden.</small>}
      </div>}
      <Label className="wide">Begründung<Input required name="reason" maxLength={500}/></Label>
      {target && <Label key={target.id} className="wide practice-check"><NativeCheckbox required/>Beide Akten und Zuordnung geprüft</Label>}
      <Actions action={action} label="Zuordnung bestätigen" onClose={cancel}/>
    </Form>
  </Modal>
}

function History({path,close}:Pick<Props,'path'|'close'>) {
  const {data,error}=useQuery<DocumentEvent[]>(path+'/history')
  const people=useLookup((data??[]).flatMap(d=>d.nextPatientId?[d.patientId,d.nextPatientId]:[d.patientId]))
  const label=(id:string)=>{const p=people.data?.find(p=>p.id===id);return p?person(p):'…'}
  return <Modal title="Prüfverlauf" onClose={close}>
    {!data ? <Loading error={error}/> : !data.length ? <p>Es liegt noch keine Entscheidung vor.</p> :
      <FieldGroup className="document-dialog"><ErrorBox message={people.error}/>
        {data.map(d=><Card className="wide" key={d.id}>
          <b>{decisions[d.action]} · {d.authorName}</b>
          <small>{formatTimestamp(d.createdAt)} · {d.source}</small>
          <p>{label(d.patientId)}{d.nextPatientId && ' → '+label(d.nextPatientId)}</p>
          {d.reason && <small>Grund · {d.reason}</small>}
        </Card>)}
      </FieldGroup>}
  </Modal>
}

function Preview({doc,path,close,line}:Pick<Props,'path'|'close'> & {doc:ChartDocument,line?:number}) {
  const pdf=doc.mime==='application/pdf'
  const url=path+'/preview'
  const result=useQuery<{text:string,preview?:DemoPreview}>(pdf?url:null)
  const canvas=useRef<HTMLCanvasElement>(null)
  const [error,setError]=useState('')
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    if(pdf)return
    let cancelled=false
    async function draw(){
      const downloaded=await downloadFile(url)
      if(cancelled)return
      const bitmap=await createImageBitmap(new Blob([downloaded],{type:doc.mime}))
      try {
        const node=canvas.current
        if(cancelled||!node)return
        const scale=Math.min(1,1800/bitmap.width,1800/bitmap.height)
        node.width=Math.max(1,Math.round(bitmap.width*scale))
        node.height=Math.max(1,Math.round(bitmap.height*scale))
        const context=node.getContext('2d')
        if(!context) throw new Error('Bildvorschau nicht verfügbar.')
        context.drawImage(bitmap,0,0,node.width,node.height)
        setReady(true)
      } finally { bitmap.close() }
    }
    draw().catch(e=>{if(!cancelled)setError(err(e))})
    return ()=>{cancelled=true}
  },[url,pdf,doc.mime])
  return <Modal title={pdf?'Textvorschau':'Bildvorschau'} className="document-preview" onClose={close}>
    <p>{doc.scope && 'Vertraulich · '}{doc.filename} · Version {doc.version}</p>
    {pdf ? !result.data ? <Loading error={result.error}/> : import.meta.env.MODE === 'public-demo' && result.data.preview ?
      <DemoPaper preview={result.data.preview} line={line}/> : <>
      {line && <p><b>Fundstelle · Auszug {line}</b><br/><mark>{result.data.text.split('\n')[line-1]}</mark></p>}
      <small>Auszug aus einfachen PDF-Textfeldern. Layout und Bilder fehlen.</small>
      <p className="pre">{result.data.text || 'Kein darstellbarer Text. Bitte das freigegebene Original an einem geschützten Arbeitsplatz prüfen.'}</p>
    </> : <>
      {!ready && <Loading error={error}/>}<canvas hidden={!ready} ref={canvas} aria-label="Dokumentvorschau"/>
    </>}
  </Modal>
}

function DemoPaper({preview,line}:{preview:DemoPreview,line?:number}) {
  const {title,source,person,date,fields} = preview
  const highlight = (value:string, index:number) => line === index ? <mark>{value}</mark> : value
  return <article className="demo-paper">
    <b>{highlight(source,2)}</b>
    <h3>{highlight(title,1)}</h3>
    <p>{highlight(person,3)}<span>{highlight(date,4)}</span></p>
    <dl>{fields.map(([label,value],i)=><div key={label}>
      <dt>{highlight(label,i+5)}</dt>
      <dd>{highlight(value,i+5)}</dd>
    </div>)}</dl>
    <small>Fiktives Beispieldokument. Nicht für die Behandlung.</small>
  </article>
}
