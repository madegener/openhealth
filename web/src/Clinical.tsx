import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Form, FormActions, Label } from '@/components/ui/field'
import { FileInput, Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { SearchInput } from '@/components/ui/search-input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import type {SearchTarget} from '../../shared/search'
import { ReportAssistant } from './ReportAssistant'
import type { ProtocolAcceptance } from '../../shared/session-protocol'
import type { ReportPassage } from '../../shared/ai-report'
import { berlinTime, fromBerlin } from '../../shared/records'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CircleCheck, ClipboardList, FileVolume2, LockKeyhole, Plus, Sparkles } from 'lucide-react'
import type { ChartEntry, Patient, User } from '../../shared/types'
import type { Draft, Practice } from '../../shared/practice'
import { can } from '../../shared/access'
import { ArchiveButton, RecordHistory, useAmendments } from './RecordHistory'
import { api, ApiError, Avatar, Empty, err, ErrorBox, fileApi, formatTimestamp, fullName, Loading, Modal, padDate, useAction, useQuery } from './common'

type RecordProps = {patient:Patient,me:User}
const SessionProtocol=lazy(()=>import('./SessionProtocol').then(m=>({default:m.SessionProtocol})))
const maxFile = 10*1024*1024
export { Documents } from './Documents'

export function Chart({patient,me,practice,source}: RecordProps & {practice:Practice,source?:SearchTarget}) {
  const [revision,bump] = useState(0)
  const [editor,setEditor] = useState(false)
  const [query,search] = useState('')
  const path = '/patients/'+patient.id
  const writable = can(me,'core.records.write')
  const {data,error} = useQuery<ChartEntry[]>(path+'/entries',revision)
  const draft = useQuery<Draft>(writable && !editor ? path+'/draft' : null,revision)
  const changes = useAmendments(patient,revision)
  useEffect(()=>{
    if(!data || !changes.data || !source || source.kind==='document') return
    const node=document.getElementById('record-'+source.id)
    node?.focus()
    node?.scrollIntoView({block:'center'})
  },[source,data,changes.data])
  const matches = data?.filter(e=>[e.title,e.content,e.authorName,
    ...changes.forEntry(e.id).flatMap(a=>[a.reason,a.content,a.authorName])]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <SectionHeader>
      <h2>Verlauf</h2>
      <SearchInput aria-label="Akte durchsuchen" value={query} onChange={e=>search(e.target.value)} placeholder="Verlauf durchsuchen …"/>
      {can(me,'core.export.run') && can(me,'core.documents.read') && can(me,'core.calendar.read') && <ArchiveButton patient={patient}/>}
      {writable && <Button onPress={()=>setEditor(true)}><Plus/>{draft.data?.title || draft.data?.content || draft.data?.treatedAt?'Entwurf öffnen':'Neuer Eintrag'}</Button>}
    </SectionHeader>
    <ErrorBox message={draft.error}/>
    {!matches || !changes.data ? <Loading error={error || changes.error}/> : !matches.length ? <Empty icon={ClipboardList}>{query?'Keine passenden Einträge.':'Noch keine Akteneinträge.'}</Empty> :
      <div className="record-timeline">{matches.map(e=><Card as="article" key={e.id} id={'record-'+e.id} tabIndex={-1}
        className={source?.id===e.id?'search-source':''}>
        <div className="entry-meta"><Badge variant="green">Freigegeben</Badge>
          <small>{e.treatedAt ? 'Behandlung am '+formatTimestamp(e.treatedAt) : 'Ohne Behandlungszeit'}</small></div>
        <h3>{e.title}</h3>
        <small>Erfasst am {formatTimestamp(e.createdAt)} · {e.authorName}</small>
        <p className="pre">{e.content}</p>
        <RecordHistory patient={patient} entry={e} label={e.title} changes={changes.forEntry(e.id)} sourceId={source?.id}
          writable={writable} saved={()=>bump(n=>n+1)}/>
      </Card>)}</div>}
    {editor && <DraftLoader patient={patient} me={me} path={path} practice={practice} close={()=>{setEditor(false);bump(n=>n+1)}}/>}
  </>
}

type EditorProps = RecordProps & {path:string,practice:Practice,close:()=>void}
function DraftLoader(props:EditorProps) {
  const {data,error} = useQuery<Draft>(props.path+'/draft')
  if (!data) return <Modal title="Akteneintrag" onClose={props.close}><Loading error={error}/></Modal>
  return <NoteEditor key={props.path} {...props} initial={data}/>
}

function NoteEditor({patient,me,path,practice,initial,close}: EditorProps & {initial:Draft}) {
  const [title,setTitle] = useState(initial.title)
  const [content,setContent] = useState(initial.content)
  const [treated,setTreated] = useState(initial.treatedAt ? berlinTime(initial.treatedAt) : '')
  const [saving,setSaving] = useState('')
  const [problem,setProblem] = useState('')
  const [discard,confirm] = useState(false)
  const [leave,askLeave] = useState(false)
  const [stale,conflict] = useState(false)
  const rejection = useRef<ApiError>(undefined)
  const rev = useRef(initial.revision)
  const last = useRef({title:initial.title,content:initial.content,treated})
  const pending = useRef(Promise.resolve())
  const timer = useRef<number>(undefined)
  const action = useAction()
  const [proposal,suggest] = useState<{source:string,text:string,audio?:File}>()
  const playback=useRef<HTMLAudioElement>(null)
  useEffect(()=>{
    const audio=playback.current
    if(stale || !audio || !proposal?.audio) return
    const url=URL.createObjectURL(proposal.audio)
    audio.src=url
    return ()=>{
      audio.pause()
      audio.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  },[proposal,stale])
  const assistant = useAction()
  const [report,setReport]=useState(false)
  const [protocol,setProtocol]=useState(false)
  const [adopting,setAdopting]=useState(false)
  const ai = useQuery<{model:string|null,whisper:boolean}>(can(me,'core.ai.use')?'/ai':null)

  // Serialize writes from this editor. An old tab cannot overwrite a draft
  // or recreate one that a colleague has just finalized in another tab.
  async function save<T>(url:string,method:string,body:object) {
    if (rejection.current) throw rejection.current
    try { return await api<T>(url,method,body) }
    catch(e) {
      if (e instanceof ApiError && e.status===409) {
        rejection.current=e
        conflict(true)
      }
      throw e
    }
  }
  function flush() {
    clearTimeout(timer.current)
    const update = pending.current.then(async()=>{
      if (last.current.title===title && last.current.content===content && last.current.treated===treated) return
      setSaving('Wird gesichert …')
      const result = await save<{revision:number}>(path+'/draft','PUT',{title,content,treatedAt:treated?fromBerlin(treated):undefined,revision:rev.current})
      rev.current = result.revision
      last.current = {title,content,treated}
      setProblem('');setSaving('Entwurf gesichert')
    })
    pending.current = update.catch(e=>{setSaving('');setProblem(err(e))})
    return update
  }
  useEffect(()=>{
    if (stale) return
    timer.current=window.setTimeout(()=>{void flush()},650)
    return ()=>clearTimeout(timer.current)
  },[title,content,treated,stale])
  const keep=()=>stale ? askLeave(true) : action.run(async()=>{ await flush();close() })
  const busy = action.busy || assistant.busy || adopting
  async function acceptPassage(passage:ReportPassage|ProtocolAcceptance) {
    setAdopting(true)
    try {
      await flush()
      const session='corrected' in passage
      const saved=await api<{revision:number,content:string}>(path+(session?'/ai/session/accept':'/ai/report/accept'),'POST',
        {text:passage.text,token:passage.token,revision:rev.current,confirmed:true,...(session && {corrected:passage.corrected})})
      rev.current=saved.revision
      last.current={...last.current,content:saved.content}
      setContent(saved.content)
      setSaving('Entwurf gesichert')
    } finally {setAdopting(false)}
  }
  const hasText = !!(title||content||treated)
  return <Modal title="Akteneintrag" className="note-editor" onClose={()=>!busy && keep()}>
    <Form layout="grid" onSubmit={action.submit(async()=>{
      if (stale || busy || proposal || report || protocol) return
      await flush()
      await save(path+'/entries','POST',{title,content,treatedAt:treated?fromBerlin(treated):undefined,draftRevision:rev.current})
      close()
    })}>
      <div className="wide name"><Avatar name={fullName(patient)}/>{fullName(patient)} · {padDate(patient.birthDate)}</div>
      <Label>Titel<Input data-focus required readOnly={stale} disabled={busy} value={title} onChange={e=>setTitle(e.target.value)} maxLength={200}/></Label>
      <Label>Vorlage<NativeSelect value="" disabled={busy || stale} onChange={e=>{
        if (!e.target.value) return
        const template=practice.templates[Number(e.target.value)]
        if (!title) setTitle(template.name)
        setContent(v=>[v,template.text].filter(Boolean).join('\n\n').slice(0,30000))
      }}><option value="">Textbaustein einfügen …</option>
        {practice.templates.map((t,i)=><option key={i} value={i}>{t.name}</option>)}</NativeSelect></Label>
      <Label className="wide">Behandlungszeit · Berlin (optional)
        <Input type="datetime-local" value={treated} disabled={busy || stale}
          onChange={e=>setTreated(e.target.value)}/>
      </Label>
      <Label className="wide">Dokumentation<Textarea required readOnly={stale} disabled={busy} rows={8} maxLength={30000} value={content} onChange={e=>setContent(e.target.value)}/></Label>
      <small className="wide note-status"><LockKeyhole size={14}/>{stale ? 'Lokale Fassung' : saving || 'Persönlicher Entwurf'} · Nur für Sie sichtbar</small>
      {!stale && !proposal && !report && <div className="wide record-buttons">
        <Button variant="outline" type="button" isDisabled={busy} aria-expanded={protocol} onPress={()=>setProtocol(!protocol)}>
          <ClipboardList/>{protocol?'Protokoll schließen':'Sitzungsprotokoll'}
        </Button>
      </div>}
      {!stale && protocol && <Suspense fallback={<Loading/>}><SessionProtocol path={path} ai={ai.data} disabled={busy} content={content}
        accept={acceptPassage} append={text=>{
          if (!title) setTitle('Sitzungsprotokoll')
          setContent([content,text].filter(Boolean).join('\n\n'))
        }}/></Suspense>}
      {!stale && !protocol && (ai.data?.model || ai.data?.whisper) && <section className="wide suggestion">
        <div className="record-buttons">
          {ai.data?.model && !proposal && <Button variant="outline" type="button" isDisabled={busy} aria-expanded={report}
            onPress={()=>setReport(!report)}><Sparkles/>{report?'Berichtshilfe schließen':'Bericht mit Fundstellen'}</Button>}
          {ai.data?.model && !report && <Button variant="outline" type="button" isDisabled={!content.trim() || busy} onPress={()=>assistant.run(async()=>{
            suggest({source:content,text:(await api<{text:string}>(path+'/ai/draft','POST',{text:content})).text})
          })}><Sparkles/>Text strukturieren</Button>}
          {ai.data?.whisper && !report && <Label button="outline" className="file-button"><FileVolume2/>Diktat importieren<FileInput disabled={busy} accept=".wav" onChange={e=>{
            const file=e.target.files?.[0];e.target.value=''
            if (file) void assistant.run(async()=>{
              if (file.size>maxFile) throw new Error('Das Diktat darf höchstens 10 MB umfassen.')
              const transcript = await (await fileApi(path+'/ai/transcribe',file)).json()
              suggest({source:content,text:transcript.text,audio:file})
            })
          }}/></Label>}
          {assistant.busy && <Spinner/>}
        </div>
        <small>Lokale Verarbeitung · {ai.data.model || 'Whisper'} · {report?'Nur geprüfte Passagen übernehmen. Zum Freigeben die Berichtshilfe schließen.':'Nur den aktuellen Text, ausgewählte Quellen oder eine WAV-Datei übermitteln.'}</small>
        {report && <ReportAssistant path={path} documents={can(me,'core.documents.read')} disabled={busy} accept={acceptPassage}/>}
        <ErrorBox message={assistant.error || ai.error}/>
        {proposal && <>
          <div className="proposal-review">
            <section><h3>{proposal.audio?'Diktat anhören':'Original'}</h3>
              {proposal.audio?<audio controls preload="metadata" ref={playback} aria-label="Originaldiktat"/>:
                <p className="pre" tabIndex={0}>{proposal.source}</p>}
            </section>
            <section><h3>Vorschlag prüfen</h3><p className="pre" tabIndex={0}>{proposal.text}</p></section>
          </div>
          {content!==proposal.source && <p role="status">Der Entwurf wurde inzwischen geändert. Vor dem Ersetzen einen neuen Vorschlag anfordern.</p>}
          <div className="record-buttons">
            <Button variant="outline" type="button" isDisabled={busy} onPress={()=>suggest(undefined)}>Verwerfen</Button>
            <Button variant="outline" type="button" isDisabled={busy || content.length+proposal.text.length+2>30000}
              onPress={()=>{setContent([content,proposal.text].filter(Boolean).join('\n\n'));suggest(undefined)}}>Anhängen</Button>
            <Button variant="outline" type="button" isDisabled={busy || content!==proposal.source || proposal.text.length>30000}
              onPress={()=>{setContent(proposal.text);suggest(undefined)}}>Text ersetzen</Button>
          </div>
        </>}
      </section>}
      {!stale && <small className="wide">Mit der Freigabe werden Verfasser und Erfassungszeit gespeichert. Änderungen sind danach als Berichtigung oder Nachtrag möglich.</small>}
      <ErrorBox message={problem || action.error}/>
      {stale ? <FormActions>
        {leave && <Button variant="outline" type="button" onPress={()=>askLeave(false)}>Zurück</Button>}
        <Button variant="outline" type="button" className="danger" isDisabled={busy} onPress={()=>leave ? close() : askLeave(true)}>
          {leave?'Lokale Eingabe verwerfen':'Ohne Speichern schließen'}
        </Button>
      </FormActions> : <FormActions>
        {hasText && <Button variant="link" className="danger" type="button" isDisabled={busy} onPress={()=> {
          if (!discard) return confirm(true)
          void action.run(async()=>{
            clearTimeout(timer.current); await pending.current
            await save(path+'/draft','PUT',{title:'',content:'',revision:rev.current});close()
          })
        }}>{discard?'Wirklich verwerfen?':'Entwurf verwerfen'}</Button>}
        <span className="grow"/>
        <Button variant="outline" type="button" onPress={keep} isDisabled={busy}>Schließen</Button>
        <Button type="submit" isDisabled={busy || !!proposal || report || protocol}><CircleCheck/>Eintrag freigeben</Button>
      </FormActions>}
    </Form>
  </Modal>
}
