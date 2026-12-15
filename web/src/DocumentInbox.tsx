import {useEffect,useRef,useState} from 'react'
import {FileUp,Files,Search} from 'lucide-react'
import {can} from '../../shared/access'
import {documentExtensions,type DocumentIntake,type IntakeResult} from '../../shared/documents'
import type {PatientSummary,User} from '../../shared/types'
import {api,Empty,err,ErrorBox,fileApi,fullName,Loading,padDate} from './common'
import {useDirectory} from './directory'
import {inspectBatch,maxBatch,type LocalScan} from './document-intake'
import './documents.css'

type Decision={state:'Unklar'|'Unleserlich'} |
  {state:'Quarantäne'|'Gesperrt'|'Doppelt in Akte',person:PatientSummary}
type Item=LocalScan & {decision?:Decision}
type Props={me:User,open:(patientId:string)=>void}
const person=(p:PatientSummary)=>fullName(p)+' · '+padDate(p.birthDate)
const status=(item:Item)=>item.decision?.state ?? (item.duplicateOf!==undefined?'Doppelt im Stapel':item.problem?'Nicht lesbar':'Offen')

export function DocumentInbox({me,open}:Props) {
  const [items,setItems]=useState<Item[]>([])
  const [selected,select]=useState(0)
  const [busy,lock]=useState(false)
  const [error,setError]=useState('')
  const item=items[selected]
  const decision=item?.decision
  const pending=items.filter(i=>status(i)==='Offen').length
  async function load(files:File[]) {
    lock(true)
    setError('')
    try { setItems(await inspectBatch(files));select(0) }
    catch(e){setError(err(e))}
    finally{lock(false)}
  }
  function decide(decision?:Decision) {
    setItems(rows=>rows.map((entry,i)=>i===selected?{...entry,decision}:entry))
  }
  if(!can(me,'core.documents.write')) return <ErrorBox message="Kein Zugriff auf den Dokumenteneingang."/>
  return <section className="page doc-inbox">
    <header className="section-head">
      <div><h2>Dokumenteneingang</h2><small>PDF, JPEG oder PNG · bis {maxBatch} Dateien · je 10 MiB</small></div>
      {items.length ? <button className="btn" disabled={busy} onClick={()=>{setItems([]);select(0)}}>Lokale Liste leeren</button> :
        <label className="btn primary file-button"><FileUp/>Dateien auswählen
          <input type="file" multiple disabled={busy} accept={documentExtensions} onChange={event=>{
            const files=Array.from(event.currentTarget.files??[])
            event.currentTarget.value=''
            if(files.length) void load(files)
          }}/>
        </label>}
    </header>
    <ErrorBox message={error}/>
    {!item ? busy ? <Loading/> : <Empty icon={Files}>Dateien zuerst lokal sichten. Jede Zuordnung einzeln bestätigen.</Empty> :
      <>
        <p className="doc-notice" role="status">{pending} von {items.length} offen. Beim Verlassen entfällt die lokale Liste. Bereits hochgeladene Dokumente bleiben in der Akte.</p>
        <div className="intake-layout">
          <div className="list intake-list" aria-label="Lokaler Stapel">
            {items.map((entry,i)=><button key={i} type="button" aria-pressed={i===selected}
              disabled={busy} onClick={()=>select(i)}>
              <b>{i+1}. {entry.file.name}</b>
              <small>{status(entry)} · {Math.ceil(entry.file.size/1024)} KiB</small>
            </button>)}
          </div>
          <article className="card" key={selected}>
            <h3>{selected+1}. {item.file.name}</h3>
            {item.problem ? <ErrorBox message={item.problem}/> :
              item.duplicateOf!==undefined ? <p>Doppelt im Stapel. Der Inhalt ist identisch mit Datei {item.duplicateOf+1}. Nur die erste Datei kann zugeordnet werden.</p> :
              decision ? <div role="status">
                <p><b>{decision.state}</b>{'person' in decision && ' · '+person(decision.person)}</p>
                {'person' in decision ? <>
                  <p>{decision.state==='Doppelt in Akte'?'Diese Datei ist dort bereits vorhanden. Es wurde nichts hochgeladen.':
                    'Die Datei bleibt bis zur gesonderten Prüfung gesperrt.'}</p>
                  <button className="btn" onClick={()=>open(decision.person.id)}>Zur Prüfung</button>
                </> : <p>Nur lokal zurückgestellt. Es wurde nichts hochgeladen.</p>}
                {(!('person' in decision) || decision.state==='Doppelt in Akte') &&
                  <button className="btn" onClick={()=>decide()}>Erneut prüfen</button>}
              </div> :
              <Assign item={item} me={me} busy={busy} lock={lock} decide={decide}/>}
          </article>
        </div>
      </>}
  </section>
}

function Raster({item}:{item:Item}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let current=true
    async function draw(){
      if(!item.image) return
      const bitmap=await createImageBitmap(new Blob([item.file],{type:item.image}))
      try {
        const node=canvas.current
        if(!current || !node) return
        const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height))
        node.width=Math.max(1,Math.round(bitmap.width*scale))
        node.height=Math.max(1,Math.round(bitmap.height*scale))
        const context=node.getContext('2d')
        if(!context) throw Error()
        context.drawImage(bitmap,0,0,node.width,node.height)
      } finally {bitmap.close()}
    }
    void draw().catch(()=>{if(current)setFailed(true)})
    return ()=>{current=false}
  },[item])
  return failed ? <p>Kein Vorschaubild verfügbar. Bitte Original prüfen.</p> :
    <canvas ref={canvas} aria-label="Lokale Bildvorschau"/>
}

function Assign({item,me,busy,lock,decide}:{item:Item,me:User,busy:boolean,lock:(value:boolean)=>void,decide:(d:Decision)=>void}) {
  const [q,query]=useState('')
  const [target,choose]=useState<PatientSummary>()
  const [birthday,enter]=useState('')
  const [scope,setScope]=useState('')
  const [confirmed,confirm]=useState(false)
  const [error,setError]=useState('')
  const {data,error:searchError}=useDirectory(q,0,20,!target && q.trim().length>0)
  const privateWrite=can(me,'core.documents.confidential.read') && can(me,'core.documents.confidential.write')
  const mismatch=target && birthday && birthday!==target.birthDate
  const ready=!!target && birthday===target.birthDate && !!scope
  function reset(){
    choose(undefined);enter('');setScope('');confirm(false);setError('')
  }
  async function submit(){
    if(!ready || !confirmed || busy || !item.hash || (scope!=='general' && scope!=='confidential')) return
    const input:DocumentIntake={scope,filename:item.file.name,sha256:item.hash,confirmed,
      birthDate:birthday,firstName:target.firstName,lastName:target.lastName}
    const path='/patients/'+target.id+'/documents'
    lock(true)
    setError('')
    try{
      const check=await api<IntakeResult>(path+'/intake','POST',input)
      if(check.duplicate) return decide({state:'Doppelt in Akte',person:target})
      const response=await fileApi(path+'?scope='+scope+'&intake='+check.token,item.file)
      const result=await response.json()
      decide({state:result.state==='blocked'?'Gesperrt':'Quarantäne',person:target})
    }catch(e){confirm(false);setError(err(e))}
    finally{lock(false)}
  }
  return <>
    <div className="intake-preview">
      {item.image ? <Raster item={item}/> : item.text ? <><small>Lokaler PDF-Textauszug · kann unvollständig sein</small>
        <p>{item.text}</p></> : 'Kein einfacher PDF-Text verfügbar. Bitte das vollständige Original am Eingang prüfen.'}
    </div>
    <div className="intake-hold">
      <b>Lokal zurückstellen</b>
      <button className="btn" disabled={busy} onClick={()=>decide({state:'Unklar'})}>Unklar</button>
      <button className="btn" disabled={busy} onClick={()=>decide({state:'Unleserlich'})}>Unleserlich</button>
    </div>
    {!target ? <>
      <label className="field-search"><Search/><input aria-label="Akte suchen" type="search" autoComplete="off"
        placeholder="Akte suchen" value={q} maxLength={120} onChange={e=>query(e.target.value)}/></label>
      {q.trim() && (!data ? <Loading error={searchError}/> : <>
        <div className="coverage-results">{data.items.map(p=>
          <button type="button" key={p.id} onClick={()=>choose(p)}>{person(p)}</button>)}</div>
        {!data.total && <small>Keine passende Akte gefunden.</small>}
        {data.total>data.items.length && <small>Weitere Treffer vorhanden. Bitte die Suche eingrenzen.</small>}
      </>)}
    </> : <form className="form-grid" autoComplete="off" onSubmit={event=>{event.preventDefault();void submit()}}>
      <div className="wide intake-hold"><b>{person(target)}</b>
        <button type="button" disabled={busy} className="btn" onClick={reset}>Akte ändern</button></div>
      <label>Geburtsdatum laut Original
        <input required disabled={busy} type="date" value={birthday} onChange={e=>{enter(e.target.value);confirm(false)}}/></label>
      <label>Dokumentbereich
        <select required disabled={busy} value={scope} onChange={e=>{setScope(e.target.value);confirm(false)}}>
          <option value="">Bitte auswählen</option><option value="general">Allgemeine Dokumente</option>
          {privateWrite && <option value="confidential">Vertraulich</option>}
        </select></label>
      {!privateWrite && <small className="wide">Vertrauliche Unterlagen zurückstellen. Dafür fehlen die gesonderten Rechte.</small>}
      {mismatch && <div className="wide" role="alert">Das Geburtsdatum passt nicht zur Akte.</div>}
      <label className="wide practice-check"><input type="checkbox" checked={confirmed} disabled={!ready || busy}
        onChange={e=>confirm(e.target.checked)}/>Alle Seiten sind lesbar. Name, Geburtsdatum und Bereich stimmen mit dem Original überein.</label>
      {error && <div className="wide"><ErrorBox message={error}/></div>}
      <button className="wide btn primary" disabled={!ready || !confirmed || busy}>In Quarantäne aufnehmen</button>
    </form>}
  </>
}
