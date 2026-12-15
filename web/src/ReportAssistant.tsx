import {useEffect,useRef,useState} from 'react'
import {LoaderCircle} from 'lucide-react'
import type {ReportPassage,ReportResult,ReportSource} from '../../shared/ai-report'
import type {ChartDocument} from '../../shared/documents'
import type {ChartEntry} from '../../shared/types'
import {api,ApiError,err,ErrorBox,formatTimestamp,useAction,useQuery} from './common'
import './report-assistant.css'

type Option={label:string,source:ReportSource}
type Result={label:string,result:ReportResult}
type Props={
  path:string,documents:boolean,disabled:boolean,
  accept:(passage:ReportPassage)=>Promise<void>,
}

function Review({label,result,accept,disabled}:Result & Pick<Props,'accept'|'disabled'>) {
  const [checked,check]=useState(false)
  const [accepted,finish]=useState(false)
  const action=useAction()
  if ('gap' in result) return <article className="report-gap"><strong>{label}</strong><p>Lücke · {result.gap}</p></article>
  const {text,original,quote}=result
  const start=original.indexOf(quote)
  return <article>
    <strong>{label}</strong>
    <p className="pre" tabIndex={0}>{text}</p>
    <details>
      <summary>Fundstelle öffnen</summary>
      <p className="pre" tabIndex={0}>{original.slice(0,start)}<mark>{quote}</mark>{original.slice(start+quote.length)}</p>
      {!accepted && <label className="report-option"><input type="checkbox" checked={checked} disabled={disabled || action.busy}
        onChange={event=>check(event.target.checked)}/>Passage am Original geprüft</label>}
    </details>
    {accepted ? <small role="status">Im persönlichen Entwurf angehängt</small> :
      <button className="btn" type="button" disabled={!checked || disabled || action.busy}
        onClick={()=>action.run(async()=>{await accept(result);finish(true)})}>Passage anhängen</button>}
    <ErrorBox message={action.error}/>
  </article>
}

export function ReportAssistant({path,documents,disabled,accept}:Props) {
  const entries=useQuery<ChartEntry[]>(path+'/entries')
  const docs=useQuery<ChartDocument[]>(documents?path+'/documents':null)
  const [note,setNote]=useState('')
  const [selection,select]=useState<string[]>([])
  const [confirmed,confirm]=useState(false)
  const [results,setResults]=useState<Result[]>([])
  const [working,setWorking]=useState(false)
  const pending=useRef<AbortController>(undefined)
  useEffect(()=>()=>pending.current?.abort(),[])
  const options:Option[]=[
    ...(entries.data??[]).map(e=>({label:e.title+' · '+formatTimestamp(e.createdAt),source:{kind:'entry' as const,id:e.id}})),
    ...(docs.data??[]).filter(d=>d.state==='released' && !d.scope && d.mime==='application/pdf')
      .map(d=>({label:d.filename+' · PDF-Auszug · Version '+d.version,source:{kind:'document' as const,id:d.id,revision:d.revision}})),
  ]
  const sources=options.filter(o=>o.source.kind!=='note' && selection.includes(o.source.id))
  if (note.trim()) sources.push({label:'Eigene Notiz',source:{kind:'note',text:note.trim()}})
  async function generate() {
    const request=new AbortController()
    pending.current=request
    setWorking(true)
    setResults([])
    try {
      for (const {label,source} of sources) {
        if (request.signal.aborted) return
        let result:ReportResult
        try {
          result=await api<ReportResult>(path+'/ai/report','POST',{source,confirmed:true},request.signal)
        } catch (error) {
          if (request.signal.aborted || (error instanceof ApiError && error.status===401)) return
          setResults(rows=>[...rows,{label,result:{gap:err(error)+' Weitere Quellen wurden nicht verarbeitet. Sie können manuell weiterschreiben.'}}])
          return
        }
        if (!request.signal.aborted) setResults(rows=>[...rows,{label,result}])
      }
    } finally {setWorking(false)}
  }
  return <section className="report-assistant" aria-label="Bericht mit Fundstellen">
    <h3>Bericht mit Fundstellen</h3>
    {!results.length && !working ? <>
      <label>Eigene Notiz für den Vorschlag
        <textarea value={note} rows={3} maxLength={6000} disabled={disabled} onChange={e=>{setNote(e.target.value);confirm(false)}}/>
      </label>
      <small>Diese Notiz bleibt nur bis zum Schließen sichtbar. Die Dokumentation oben wird separat gesichert.</small>
      <ErrorBox message={entries.error || docs.error}/>
      <fieldset><legend>Freigegebene Quellen · bis zu drei wählen</legend>
        {!options.length && <small>{!entries.data || (documents && !docs.data)?'Quellen werden geladen …':'Keine passenden Quellen vorhanden.'}</small>}
        {options.map(({label,source})=>{
          if (source.kind==='note') return null
          const checked=selection.includes(source.id)
          return <label className="report-option" key={source.id}>
            <input type="checkbox" checked={checked} disabled={disabled || (!checked && selection.length>=3)}
              onChange={()=>{select(checked?selection.filter(id=>id!==source.id):[...selection,source.id]);confirm(false)}}/>{label}
          </label>
        })}
      </fieldset>
      <label className="report-option"><input type="checkbox" checked={confirmed} disabled={disabled || !sources.length}
        onChange={e=>confirm(e.target.checked)}/>Notiz und ausgewählte Quellen einschließlich Nachträgen einzeln an das lokale Modell senden</label>
      <button type="button" className="btn" disabled={!sources.length || !confirmed || disabled} onClick={()=>void generate()}>Bericht entwerfen</button>
    </> : <>
      <small>Modellvorschläge können falsch sein. Jeden Absatz mit der markierten Stelle, dem gesamten Eintrag und etwaigen Berichtigungen vergleichen. PDF-Auszüge können unvollständig sein.</small>
      {results.map((row,index)=><Review key={index} {...row} accept={accept} disabled={disabled || working}/>)}
      {working ? <div className="record-buttons">
        <span role="status"><LoaderCircle className="spin" size={15}/> Quellen werden verarbeitet …</span>
        <button type="button" className="btn" onClick={()=>pending.current?.abort()}>Anfrage stoppen</button>
      </div> : <button type="button" disabled={disabled} className="btn" onClick={()=>{setResults([]);confirm(false)}}>Quellen neu wählen</button>}
    </>}
  </section>
}
