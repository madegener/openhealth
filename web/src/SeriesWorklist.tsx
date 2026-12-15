import { useState } from 'react'
import { ChevronRight, ClipboardList, RefreshCw, Search } from 'lucide-react'
import type { ModuleInfo } from '../../shared/modules'
import type { WorkItem } from '../../shared/series'
import { Avatar, Empty, fullName, Loading, padDate, useQuery } from './common'
import './series.css'

type Summary = Omit<WorkItem,'patient'>
const mismatch = (s:Summary) => s.extra>0 || s.confirmed+s.planned+s.missing>s.units ||
  (s.status!=='Offen' && s.confirmed!==s.units)
const filters = [
  {name:'Offen',match:(s:Summary)=>s.status==='Offen'},
  {name:'Nachweis fehlt',match:(s:Summary)=>s.missing>0},
  {name:'Dokumentation fehlt',match:(s:Summary)=>s.undocumented>0},
  {name:'Abweichung',match:mismatch},
  {name:'Alle',match:()=>true},
]

export function Progress({item:s}:{item:Summary}) {
  const part=(n:number)=>Math.min(100,n*100/s.units)+'%'
  return <span className="series-progress">
    <strong>{s.confirmed} von {s.units} bestätigt</strong>
    <span aria-hidden="true">
      <span style={{width:part(s.confirmed)}}/>
      <span style={{width:part(s.missing)}}/>
    </span>
  </span>
}

export function Exceptions({item:s}:{item:Summary}) {
  const over=s.confirmed+s.planned+s.missing-s.units
  return <>
    {s.missing>0 && <span className="chip orange">{s.missing} ohne Nachweis</span>}
    {s.undocumented>0 && <span className="chip orange">{s.undocumented} ohne Dokumentation</span>}
    {s.extra>0 && <span className="chip orange">{s.extra} zusätzlich</span>}
    {over>0 && <span className="chip orange">{over} über Soll</span>}
    {s.status!=='Offen' && s.confirmed<s.units && <span className="chip orange">{s.units-s.confirmed} unter Soll</span>}
  </>
}

export function SeriesWorklist({module,open}:{
  module:ModuleInfo,open:(patientId:string,seriesId:string)=>void,
}) {
  const [revision,refresh]=useState(0)
  const [term,search]=useState('')
  const [filter,choose]=useState(0)
  const {data,error}=useQuery<WorkItem[]>('/modules/'+module.id+'/worklist',revision)
  const query=term.toLocaleLowerCase('de-DE').trim().split(/\s+/)
  const records=data?.filter(s=>{
    const value=[fullName(s.patient),padDate(s.patient.birthDate),padDate(s.prescribed),s.title].join(' ').toLocaleLowerCase('de-DE')
    return query.every(word=>value.includes(word))
  })
  const items=records?.filter(filters[filter].match)
  return <div className="page series-worklist">
    <div className="section-head">
      <div><h2>{module.name}</h2><small>Verordnungen und ausstehende Nachweise</small></div>
      <div className="field-search">
        <Search/><input type="search" autoComplete="off" maxLength={120} value={term} onChange={e=>search(e.target.value)}
          aria-label="Verordnungen durchsuchen" placeholder="Name, Datum oder Bezeichnung …"/>
      </div>
      <button className="btn" onClick={()=>refresh(r=>r+1)}><RefreshCw/>Aktualisieren</button>
    </div>
    <div className="series-filters" role="group" aria-label="Verordnungen filtern">
      {filters.map((f,i)=><button key={f.name} aria-pressed={i===filter} onClick={()=>choose(i)}>
        {f.name} <span>{records?.filter(f.match).length ?? '…'}</span>
      </button>)}
    </div>
    {!items ? <Loading error={error}/> : !items.length ? <Empty icon={ClipboardList}>
      {data?.length?'Keine Verordnung passt zur Auswahl.':'Noch keine Verordnungen vorhanden.'}
    </Empty> : <div className="list">
      <div className="table-row heading series-row" aria-hidden="true"><span>Patient</span><span>Verordnung</span><span>Leistungen</span><span>Status</span></div>
      {items.map(item=><button type="button" className="table-row series-row" key={item.seriesId}
        onClick={()=>open(item.patient.id,item.seriesId)}>
        <span className="name"><Avatar name={fullName(item.patient)}/>
          <span>{fullName(item.patient)}<small>{padDate(item.patient.birthDate)}</small></span>
        </span>
        <span>{item.title}<small>{padDate(item.prescribed)} · {item.seriesId.slice(0,8)}</small></span>
        <Progress item={item}/>
        <span className="series-badges">
          <span className={'chip '+(item.status==='Abgeschlossen'?'green':item.status==='Offen'?'blue':'')}>{item.status}</span>
          <Exceptions item={item}/>
        </span>
        <ChevronRight size={17}/>
      </button>)}
    </div>}
    {filters[filter].match===mismatch && <p className="hint">
      Hier erscheinen zusätzliche Kontakte, mehr geplante oder dokumentierte Einheiten als verordnet und beendete Serien mit abweichender Anzahl.
    </p>}
  </div>
}
