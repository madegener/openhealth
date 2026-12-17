// SPDX-License-Identifier: AGPL-3.0-only
import {useState} from 'react'
import {ArrowRight,CheckCircle2,ClipboardList,FileText,FlaskConical,House,MessageCircleQuestion,Users} from 'lucide-react'
import {currentReport,delivered,done,due,openCount,owner,teamName,type Command,type Desk,type Point} from '../../shared/discharge'
import {answers,labels,names,questions,references,reports,returns,shifts,stages,topics,visitTimes,type Topic} from '../../shared/discharge-exchange'
import {postboxes} from '../../shared/discharge-personal'
import {EvidencePanel} from './DischargeEvidence'

type Props={s:Desk,act:(command:Command)=>void}
const date=new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit',year:'numeric',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export const local=(iso:string)=>date.format(new Date(iso))+' Uhr'
const symbols={visit:House,plan:ClipboardList,lab:FlaskConical}

export function Report({version}:{version:1|2}){
  const r=reports[version]
  return <article className="oh-doc">
    <div><b>{r.title}</b><small>KLINIK-H9 / {version} · {r.date} · {r.author}</small></div>
    <dl>{([['Rückkehr','release'],['Kontakt','follow'],['Ausstehend','missing']] as const).map(([label,key])=>
      <div key={key}><dt>{label}</dt><dd>{version===2?<><del>{reports[1][key]}</del> <ins>{r[key]}</ins></>:r[key]}</dd></div>)}</dl>
    <small>Entlassung · Klinik am Park · {postboxes.hospital}</small>
  </article>
}

function Documents({s,act}:Props){
  const version=currentReport(s)
  if(!version)return null
  return <section className="sheet" aria-label="Entlassungsbericht">
    <div className="row"><h2><FileText/> Entlassungsbericht</h2><span className="pill">Aktuell · Fassung {version}</span></div>
    <Report version={version}/>
    {s.reports.length>1&&<details><summary>Vorläufige Fassung ansehen</summary><Report version={1}/></details>}
    {s.role==='hospital'&&<div className="row">
      {version===1?<button onClick={()=>act({type:'report',version:2})}>Endbericht ausgeben</button>:
        <button onClick={()=>act({type:'report',version:1})}>Verspätete Kopie simulieren</button>}
      <small>Nur an die Praxis am Markt</small></div>}
  </section>
}

function Decision({s,act,p}:{p:Point}&Props){
  const {topic}=p
  const visit=topic==='visit'
  const [time,choose]=useState<typeof visitTimes[number]>()
  const [reason,select]=useState<typeof returns[number]>()
  const [source,pick]=useState<1|2>()
  if(p.status!=='pending'||p.question&&!p.question.answered)return null
  return <div className="oh-decide">
    {visit&&<label>Besuchszeit<select defaultValue="" onChange={e=>choose(visitTimes.find(v=>v===e.target.value))}>
      <option value="">Zeit wählen</option>
      {visitTimes.map(v=><option key={v} value={v}>{local(v)}</option>)}
    </select></label>}
    <button className="primary" disabled={visit&&!time} onClick={()=>act({type:'accept',topic,at:time})}>
      {visit?'Besuch zusagen':'Auftrag annehmen'}<ArrowRight/></button>
    <details><summary>Mit Begründung zurückgeben</summary>
      <label>Rückgabegrund<select defaultValue="" onChange={e=>select(returns.find(v=>v===e.target.value))}>
        <option value="">Grund wählen</option>{returns.map(v=><option key={v}>{v}</option>)}
      </select></label>
      <button disabled={!reason} onClick={()=>reason&&act({type:'return',topic,reason})}>Auftrag zurückgeben</button>
    </details>
    {!p.question&&<details><summary>Rückfrage stellen</summary>
      <p>{questions[topic]}</p>
      {!visit&&(s.reports.length?<label>Berichtsquelle<select defaultValue="" onChange={e=>pick(s.reports.find(v=>String(v)===e.target.value))}>
        <option value="">Fassung wählen</option>
        {s.reports.map(v=><option value={v} key={v}>KLINIK-H9 / {v} · {reports[v].title}</option>)}
      </select></label>:<p>Zuerst die Berichtsquelle einlesen.</p>)}
      <button disabled={!visit&&!source} onClick={()=>act({type:'question',topic,version:source})}>Rückfrage an die Klinik</button>
    </details>}
  </div>
}

function pointStatus(s:Desk,p:Point){
  if(p.status==='returned')return 'Zurückgegeben'
  if(p.status==='pending'){
    if(p.question&&!p.question.answered)return 'Rückfrage offen'
    if(s.role!=='hospital')return 'Annahme offen'
    const message=s.outbound.find(m=>m.id===p.request)
    return message&&delivered(s,message)?'Zugestellt · Annahme offen':'Zustellung offen'
  }
  if(p.topic==='visit')return p.visitConfirmed?'Vereinbart':'Zugesagt'
  if(p.topic==='plan')return done(p)?'Klärung dokumentiert':'In Klärung'
  return stages[p.stage]
}

function TaskCard({s,p,act}:Props&{p:Point}){
  const {topic,status,question:q}=p
  const clinic=s.role==='hospital',visit=topic==='visit',Icon=symbols[topic]
  const at=owner(p)
  const next=visit?p.target==='careA'?'careB':'careA':'practice'
  const finished=done(p)
  return <section className={'sheet oh-task'+(finished?' finished':'')} aria-label={labels[topic]}>
    <div className="row">
      <span className="oh-icon"><Icon/></span>
      <span className={'pill'+(!finished?' open':'')}>{finished&&<CheckCircle2/>}{pointStatus(s,p)}</span>
    </div>
    <div><small>{references[topic]}{!visit&&p.version>0?' · Fassung '+p.version:''}</small><h2>{labels[topic]}</h2></div>
    <div><small>Zuständig</small><b>{names[at]}</b> · {shifts[status==='accepted'?p.team:'day']}
      {status==='pending'&&<p>Angefragt bei {names[p.target]}</p>}</div>
    <div><small>{finished?'Vereinbarte Frist':'Antwort bis'}</small><b>{local(due(p))}</b></div>
    <small>Bei Rückgabe fragt die Klinik am Park nach.</small>
    {status==='returned'&&<div className="note">{names[p.target]} · {p.reason}</div>}
    {q&&<div className="note"><b><MessageCircleQuestion/> Rückfrage{q.version?' · KLINIK-H9 / '+q.version:''}</b>
      <p>{questions[topic]}</p>
      {q.answered?<p className="ok">{answers[topic]}</p>:clinic?
        <button onClick={()=>act({type:'answer',topic})}>Rückfrage beantworten</button>:<p>Antwort der Klinik ausstehend</p>}
    </div>}
    {clinic&&status==='returned'&&<button className="primary" onClick={()=>act({type:'request',topic,target:next})}>{names[next]} anfragen</button>}
    {p.at&&<div className="reason"><b>{local(p.at)}</b><p>Durchführung noch offen</p></div>}
    {p.at&&clinic&&!p.visitConfirmed&&<button className="primary" onClick={()=>act({type:'confirmVisit'})}>Besuch bestätigen</button>}
    {p.topic==='lab'&&p.version===2&&!finished&&<p className="pending">Berichtigung · erneute Prüfung und Rückmeldung erforderlich.</p>}
    {!clinic&&<Decision s={s} act={act} p={p}/>}
  </section>
}

function Shift({s,act}:Props){
  if(!Object.keys(s.points).length)return null
  const rows=Object.values(s.points).filter(p=>p.status!=='returned')
  if(!rows.length)return null
  return <section className="sheet oh-shift" aria-label="Schichtübergabe">
    <div className="row">
      <div><h2><Users/> {teamName(s)}</h2>
        <p>{s.team==='late'?'Übergabe angenommen. Auch Nachträge gehen an dieses Team.':
          s.shiftOffered?'Bis zur Übernahme bleibt Team Morgen zuständig.':'Übergabe an Team Abend vorbereiten.'}</p>
      </div>
      {s.team==='day'&&<button onClick={()=>act({type:s.shiftOffered?'takeShift':'offerShift'})}>
        {s.shiftOffered?'Als Team Abend übernehmen':'Schichtwechsel vorbereiten'}</button>}
    </div>
    {s.shiftOffered&&rows.map(p=><div key={p.topic} className="line"><b>{labels[p.topic]}</b>
      <span>{p.at?'Besuch ausstehend · '+local(p.at):pointStatus(s,p)+' · '+local(due(p))}</span></div>)}
  </section>
}

export function Board({s,act}:Props){
  const {role,evidence}=s
  const clinic=role==='hospital',practice=role==='practice'
  const list=topics.filter(t=>s.points[t])
  const panels:Topic[]=practice?['plan','lab']:role==='lab'?['lab']:role==='pharmacy'?['plan']:[]
  const open=openCount(s)
  return <div className="oh-grid">
    {clinic&&<section aria-label="Entlassungskoordination" className="oh-head">
      <div><small>Entlassung am 14. Januar 2027</small>
        <h1>Lea Testfall Hafen</h1><p>18.06.1992 · H9-41 · Klinik am Park</p></div>
      <div className="oh-counter" role="status"><strong>{open}</strong><div><b>von 3 offen</b><small>Koordination</small></div></div>
    </section>}
    {!clinic&&<div className="oh-title"><h1>{names[role]}</h1>
      {list.length>0&&<p>Lea Testfall Hafen · 18.06.1992 · H9-41</p>}</div>}
    {!!list.length&&<div className="oh-cards" data-columns={list.length}>
      {list.map(t=><TaskCard key={s.points[t]!.request+s.team} s={s} p={s.points[t]!} act={act}/>)}
    </div>}
    {!list.length&&role!=='pharmacy'&&role!=='lab'&&
      <section className="sheet"><h2>Keine Anfrage eingegangen</h2><p>Für diese Stelle liegt noch kein Auftrag vor.</p></section>}
    {!clinic&&<Shift s={s} act={act}/>}
    {evidence&&panels.map(t=>t!=='visit'&&(!practice||s.points[t]?.status==='accepted')&&
      <EvidencePanel key={t} topic={t} state={evidence} team={teamName(s)} act={action=>act({type:'evidence',action})}/>)}
    {(clinic||practice)&&<Documents s={s} act={act}/>}
  </div>
}
