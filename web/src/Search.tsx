import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,FileSearch,LoaderCircle,Search} from 'lucide-react'
import type {SearchArea,SearchHit,SearchResult} from '../../shared/search'
import {api,Empty,ErrorBox,formatTimestamp,fullName,padDate,useAction} from './common'
import './search.css'

function Highlight({text,query}:{text:string,query:string}) {
  const pos=text.toLowerCase().indexOf(query.normalize('NFC').replace(/\s+/gu,' ').toLowerCase())
  if(pos<0) return <>{text}</>
  return <>{text.slice(0,pos)}<mark>{text.slice(pos,pos+query.length)}</mark>{text.slice(pos+query.length)}</>
}

export function RecordSearch({documents,open}:{documents:boolean,open:(hit:SearchHit)=>void}) {
  const [query,type]=useState('')
  const [area,select]=useState<SearchArea>(documents?'all':'chart')
  const [result,show]=useState<SearchResult>()
  const operation=useAction()
  const controller=useRef<AbortController>(undefined)
  const term=query.trim()
  const clear=()=>{show(undefined);operation.clear()}
  useEffect(()=>()=>controller.current?.abort(),[])
  async function search(cursor?:string) {
    const abort=new AbortController()
    controller.current=abort
    const response=await api<SearchResult>('/record-search','POST',{query:term,area,cursor},abort.signal)
    if(!abort.signal.aborted) show(response)
  }
  return <div className="page record-search">
    <div className="section-head"><div><h2>Aktenübergreifend suchen</h2>
      <small>Ihre zugänglichen Akten · Originaleinträge, Nachträge und Berichtigungen{documents?' sowie freigegebene Dokumente':''}</small>
    </div></div>
    <form onSubmit={operation.submit(async()=>{show(undefined);await search()})}>
      <div className="field-search"><Search/><input autoFocus aria-label="Suchbegriff" type="search" autoComplete="off"
        spellCheck={false} minLength={3} maxLength={120} required value={query} disabled={operation.busy}
        placeholder="Text oder Wortgruppe suchen …" onChange={e=>{type(e.target.value);clear()}}/></div>
      {documents && <select aria-label="Quellen" value={area} disabled={operation.busy}
        onChange={e=>{select(e.target.value as SearchArea);clear()}}>
        <option value="all">Alle Quellen</option><option value="chart">Akteneinträge</option>
        <option value="documents">Dokumente</option>
      </select>}
      <button className="btn primary" disabled={term.length<3 || operation.busy}>
        {operation.busy?<LoaderCircle className="spin"/>:<Search/>}Suche starten
      </button>
    </form>
    <small>Mindestens drei Zeichen. Die Wortfolge wird zusammenhängend gesucht.
      {documents && area!=='chart' && ' Bei Dokumenten zählen Dateiname, Quelle und einfache PDF-Textauszüge. Scans lassen sich einzeln mit der optionalen Texterkennung prüfen.'}
    </small>
    <ErrorBox message={operation.error}/>
    {result && <>
      <div className="search-status" role="status">
        <b>{result.items.length} Treffer</b> · {result.scanned} {result.scanned===1?'Quelle':'Quellen'} in diesem Abschnitt geprüft
        {result.next?' · Weitere Quellen vorhanden':' · Ende der Suche'}
      </div>
      {result.items.length>0 ? <div className="list">
        {result.items.map(hit=><button type="button" className="search-result" key={hit.kind+'/'+hit.id}
          onClick={()=>open(hit)} disabled={operation.busy}>
          <span>
            <span className="search-meta">
              <span className="chip blue">{hit.label}{hit.line?' · Auszug '+hit.line:''}</span>
              <small>{formatTimestamp(hit.createdAt)}</small>
            </span>
            <b>{hit.title}</b>
            <span><Highlight text={hit.excerpt} query={term}/></span>
          </span>
          <span><b>{fullName(hit.patient)}</b><small>{padDate(hit.patient.birthDate)}</small></span>
          <ArrowUpRight size={17} aria-label="Quelle öffnen"/>
        </button>)}
      </div> : <Empty icon={FileSearch}>Keine passende Quelle in diesem Abschnitt.</Empty>}
      <div className="search-steps">
        {result.next && <button className="btn" type="button" disabled={operation.busy} onClick={()=>operation.run(()=>search(result.next))}>
          Nächsten Abschnitt durchsuchen
        </button>}
      </div>
    </>}
  </div>
}
