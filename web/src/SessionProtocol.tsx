import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { FieldSet, Label } from '@/components/ui/field'
import { FileInput, NativeCheckbox } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import {useEffect, useRef, useState} from 'react'
import { FileVolume2, Sparkles } from 'lucide-react'
import type {ChartEntry} from '../../shared/types'
import {
  manualProtocol, protocolFields, protocolKeys,
  type ProtocolAcceptance, type ProtocolPassage, type ProtocolResult, type ProtocolSource,
} from '../../shared/session-protocol'
import {api, ApiError, err, ErrorBox, fileApi, formatTimestamp, useAction, useQuery} from './common'
import './session-protocol.css'

type Props = {
  path:string
  ai?:{model:string|null, whisper:boolean}
  disabled:boolean
  content:string
  append:(text:string)=>void
  accept:(passage:ProtocolAcceptance)=>Promise<void>
}
type Choice = {label:string, source:ProtocolSource}
type Row = {label:string, result:ProtocolResult}

// Measure the whole editing session, including server latency. No text or timing
// is persisted or attached to the record by this optional study aid.
function TrialTimer({pending}:{pending:boolean}) {
  const [start,begin]=useState<number>()
  const [correction,mark]=useState<number>()
  const [sum,setSum]=useState(0)
  const [result,finish]=useState<{total:number,corrected:number}>()
  function stopCorrection(now:number) {
    const elapsed=sum+(correction===undefined?0:now-correction)
    setSum(elapsed)
    mark(undefined)
    return elapsed
  }
  return <Disclosure>
    <DisclosureTrigger>Zeitvergleich für Testfälle{start!==undefined?' · Messung läuft':''}</DisclosureTrigger>
    <small>Vor der Bearbeitung starten, Korrekturzeiten markieren und nach der Endkontrolle stoppen. Werte vor dem Schließen im Prüfblatt notieren.</small>
    <div className="record-buttons">
      {start===undefined?<Button variant="outline" type="button" isDisabled={pending}
        onPress={()=>{setSum(0);finish(undefined);begin(performance.now())}}>Messung starten</Button>:<>
        <Button variant="outline" type="button" onPress={()=>correction===undefined?mark(performance.now()):stopCorrection(performance.now())}>
          {correction===undefined?'Korrektur beginnen':'Korrektur beenden'}
        </Button>
        <Button variant="outline" type="button" isDisabled={pending} onPress={()=>{
          const now=performance.now()
          finish({total:Math.round(now-start),corrected:Math.round(stopCorrection(now))})
          begin(undefined)
        }}>Messung beenden</Button>
      </>}
    </div>
    {result && <output>Gesamt {result.total} ms · davon Korrekturen {result.corrected} ms</output>}
  </Disclosure>
}

function Passage({label, passage, original, accept, disabled}:Pick<Props,'disabled'|'accept'> & {
  label:string, passage:ProtocolPassage, original:string[],
}) {
  const [text,edit]=useState(passage.text)
  const [checked,check]=useState(false)
  const [decision,decide]=useState('')
  const action=useAction()
  const locked=disabled || action.busy
  const corrected=text.trim()!==passage.text
  if (decision) return <p role="status">{label} · {decision}</p>
  return <article>
    <strong>{label}</strong>
    <div className="protocol-original pre" tabIndex={0} aria-label="Original mit markierter Fundstelle">
      {original.map((line,i)=><div key={i}>{passage.lines.includes(i+1)?<mark>{line}</mark>:line}</div>)}
    </div>
    <Label>Passage prüfen und korrigieren
      <Textarea rows={3} value={text} maxLength={2000} disabled={locked} onChange={event=>{
        edit(event.target.value)
        check(false)
      }}/>
    </Label>
    <Label className="protocol-check">
      <NativeCheckbox checked={checked} disabled={locked || !text.trim()} onChange={e=>check(e.target.checked)}/>
      Am Original geprüft{corrected?' und Korrektur bestätigt':''}
    </Label>
    <div className="record-buttons">
      <Button variant="outline" type="button" isDisabled={!checked || !text.trim() || locked} onPress={()=>action.run(async()=>{
        await accept({text:text.trim(),token:passage.token,corrected})
        decide('Im persönlichen Entwurf gesichert')
      })}>In Entwurf übernehmen</Button>
      <Button variant="outline" type="button" isDisabled={locked} onPress={()=>decide('Verworfen')}>Passage verwerfen</Button>
    </div>
    <ErrorBox message={action.error}/>
  </article>
}

function Recording({file}:{file:File}) {
  const audio=useRef<HTMLAudioElement>(null)
  useEffect(()=>{
    const node=audio.current!
    const url=URL.createObjectURL(file)
    node.src=url
    return ()=>{
      node.pause()
      node.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  },[file])
  return <audio controls preload="metadata" ref={audio} aria-label="Testdiktat anhören"/>
}

function ProtocolReview({rows,accept,disabled}:{rows:Row[]} & Pick<Props,'accept'|'disabled'>) {
  return <>
    <p>Wörtliche Auszüge aus den einzelnen Quellen. Bitte Verneinungen, Widersprüche, Nachträge und fehlende Angaben jeweils im Zusammenhang prüfen.</p>
    {rows.map(({label,result},i)=>{
      if ('gap' in result) return <p key={i} className="protocol-gap">{label} · {result.gap}</p>
      const rest=result.original.filter((_,index)=>!result.passages.some(p=>p.lines.includes(index+1)))
      return rest.length>0 && <div key={i} className="protocol-gap">
        <strong>{label} · Ohne Zuordnung</strong><p className="pre">{rest.join('\n')}</p>
      </div>
    })}
    {protocolKeys.map(field=>{
      const matches=rows.flatMap(({label,result})=>{
        if ('gap' in result) return []
        const passage=result.passages.find(p=>p.field===field)
        return passage?[{label,passage,original:result.original}]:[]
      })
      return <section key={field}>
        <h4>{protocolFields[field]}</h4>
        {!matches.length && <small>Offen · Bei Bedarf manuell ergänzen.</small>}
        {matches.map((item,i)=><Passage key={i} {...item} disabled={disabled} accept={accept}/>)}
      </section>
    })}
  </>
}

export function SessionProtocol({path, ai, disabled, content, append, accept}:Props) {
  const entries=useQuery<ChartEntry[]>(ai?.model?path+'/entries':null)
  const [note,setNote]=useState('')
  const [selection,select]=useState<string[]>([])
  const [audio,setAudio]=useState<File>()
  const [dictation,setDictation]=useState('')
  const [reviewed,review]=useState(false)
  const [confirmed,confirm]=useState(false)
  const [rows,show]=useState<Row[]>([])
  const [working,work]=useState('')
  const [problem,warn]=useState('')
  const active=useRef<AbortController>(undefined)
  useEffect(()=>()=>active.current?.abort(),[])
  const locked=disabled || !!working
  const sources:Choice[]=(entries.data??[]).filter(e=>selection.includes(e.id)).map(e=>({
    label:e.title+' · '+formatTimestamp(e.createdAt),source:{kind:'entry',id:e.id},
  }))
  if (note.trim()) sources.push({label:'Eigene Sitzungsnotiz',source:{kind:'note',text:note.trim()}})
  if (reviewed && dictation.trim()) sources.push({label:'Geprüftes Diktat',source:{kind:'note',text:dictation.trim()}})

  function clearAudio() {
    review(false)
    setDictation('')
    setAudio(undefined)
    confirm(false)
  }
  function stop() {
    active.current?.abort()
    active.current=undefined
    work('')
    confirm(false)
  }
  async function run(label:string,execute:(signal:AbortSignal)=>Promise<void>) {
    if (active.current) return
    const request=new AbortController()
    active.current=request
    work(label)
    warn('')
    confirm(false)
    try { await execute(request.signal) }
    catch (e) {
      if (!request.signal.aborted && !(e instanceof ApiError && e.status===401)) {
        warn(err(e)+' Sie können mit der manuellen Vorlage weiterarbeiten.')
      }
    } finally {
      if (active.current===request) stop()
    }
  }
  function transcribe(file:File) {
    clearAudio()
    return run('Diktat wird lokal verarbeitet …',async signal=>{
      if (file.size>10*1024*1024) throw new Error('Das Testdiktat darf höchstens 10 MB umfassen.')
      const {text}=await (await fileApi(path+'/ai/transcribe',file,undefined,signal)).json()
      signal.throwIfAborted()
      if (text.length>6000) throw new Error('Das Diktat ist zu lang. Bitte in kürzere Abschnitte teilen.')
      setAudio(file)
      setDictation(text)
    })
  }
  function generate() {
    return run('Quellen werden einzeln zugeordnet …',async signal=>{
      const results:Row[]=[]
      for (const {source,label} of sources) {
        const result=await api<ProtocolResult>(path+'/ai/session','POST',{source,confirmed:true},signal)
        signal.throwIfAborted()
        results.push({label,result})
      }
      show(results)
    })
  }
  const fits=(text:string)=>text.length+(content?content.length+2:0)<=30000
  return <section className="wide session-protocol" aria-label="Sitzungsprotokoll">
    <h3>Sitzungsprotokoll</h3>
    <small>Nur erfundene Fälle. Nach Freigabe ist der Eintrag in der allgemeinen Akte sichtbar. Keine vertraulichen Modulnotizen verwenden.</small>
    <small>Das Schließen verwirft Notizen, Diktate und Vorschläge. Übernommene Passagen bleiben in der Dokumentation oben.</small>
    <TrialTimer pending={locked}/>
    <div className="record-buttons">
      <Button variant="outline" type="button" isDisabled={locked || !fits(manualProtocol)} onPress={()=>append(manualProtocol)}>
        Manuelle Vorlage einfügen
      </Button>
    </div>
    {!ai?.model && <small>Kein lokales Textmodell aktiv. Die Vorlage lässt sich in der Dokumentation bearbeiten.</small>}
    {rows.length ? <>
      <ProtocolReview rows={rows} accept={accept} disabled={locked}/>
      <Button variant="outline" type="button" isDisabled={locked} onPress={()=>show([])}>Quellen neu wählen</Button>
    </> : <>
      {ai?.whisper && <div>
        {!audio ? <>
          <Label button="outline" className="file-button"><FileVolume2/>Testdiktat laden
            <FileInput accept=".wav" disabled={locked} onChange={e=>{
              const file=e.target.files?.[0]
              e.target.value=''
              if (file) void transcribe(file)
            }}/>
          </Label>
          <small>Eigenes WAV-Diktat bis 10 MB. Nur synthetische Testaufnahmen an den lokalen Whisper-Dienst senden.</small>
        </> : <>
          <Recording file={audio}/>
          <Label>Transkript prüfen und korrigieren
            <Textarea rows={4} maxLength={6000} disabled={locked} value={dictation} onChange={e=>{
              setDictation(e.target.value)
              review(false)
              confirm(false)
            }}/>
          </Label>
          <Label className="protocol-check">
            <NativeCheckbox checked={reviewed} disabled={locked || !dictation.trim()} onChange={e=>{review(e.target.checked);confirm(false)}}/>
            Transkript am Diktat geprüft
          </Label>
          <div className="record-buttons">
            <Button variant="outline" type="button" isDisabled={locked || !reviewed || !fits(dictation)}
              onPress={()=>{append(dictation.trim());clearAudio()}}>Diktat direkt anhängen</Button>
            <Button variant="outline" type="button" isDisabled={locked} onPress={clearAudio}>Diktat verwerfen</Button>
          </div>
        </>}
      </div>}
      {ai?.model && <>
        <Label>Eigene Sitzungsnotiz
          <Textarea rows={4} placeholder="Je Aussage eine Zeile" maxLength={6000} value={note} disabled={locked}
            onChange={e=>{setNote(e.target.value);confirm(false)}}/>
        </Label>
        {!!entries.data?.length && <FieldSet><legend>Freigegebene Akteneinträge · bis zu drei wählen</legend>
          {entries.data.map(e=><Label key={e.id} className="protocol-check">
            <NativeCheckbox checked={selection.includes(e.id)}
              disabled={locked || selection.length>=3 && !selection.includes(e.id)}
              onChange={ev=>{select(ev.target.checked?[...selection,e.id]:selection.filter(id=>id!==e.id));confirm(false)}}/>
            {e.title} · {formatTimestamp(e.createdAt)}
          </Label>)}
        </FieldSet>}
        <ErrorBox message={entries.error}/>
        <Label className="protocol-check">
          <NativeCheckbox disabled={locked || !sources.length || !!audio && !reviewed} checked={confirmed} onChange={e=>confirm(e.target.checked)}/>
          Quellen einzeln lokal verarbeiten · {ai.model}
        </Label>
        <small>{sources.length ? sources.map(s=>s.label).join(' · ') : 'Notiz eingeben oder Quelle wählen.'}</small>
        <Button variant="outline" type="button" isDisabled={locked || !confirmed || !sources.length} onPress={()=>void generate()}>
          <Sparkles/>Protokoll entwerfen
        </Button>
      </>}
    </>}
    {working && <div className="record-buttons">
      <span role="status"><Spinner size={15}/> {working}</span>
      <Button variant="outline" type="button" onPress={stop}>Anfrage stoppen</Button>
    </div>}
    <ErrorBox message={problem}/>
  </section>
}
