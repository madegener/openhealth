import {useState} from 'react'
import {ClipboardCheck,Download,RefreshCw,Upload} from 'lucide-react'
import {can} from '../../shared/access'
import {euro} from '../../shared/billing'
import {coverageOptions,prescriptionOptions,priceSeries,schedule,type Calculation,type RemedyCase,type ReviewInput} from '../../shared/remedies'
import type {Patient,User} from '../../shared/types'
import {api,Empty,ErrorBox,formatTimestamp,Loading,padDate,saveFile,useAction,useQuery} from './common'
import './remedies.css'

export function Remedies({me,patient}:{me:User,patient:Patient}) {
  const path='/modules/remedies/patients/'+patient.id+'/review'
  const [revision,load]=useState(0)
  const [selected,select]=useState('')
  const result=useQuery<RemedyCase[]>(path,revision)
  const current=result.data?.find(s=>s.id===selected) ?? result.data?.[0]
  return <section className="remedy">
    <div className="section-head">
      <div><h2>Heilmittelprüfung</h2><small>Physiotherapie · Lokaler Prüflauf · Kein Kassenversand</small></div>
      <button className="btn square" title="Prüfliste aktualisieren" aria-label="Prüfliste aktualisieren" onClick={()=>load(n=>n+1)}><RefreshCw/></button>
    </div>
    {!result.data?<Loading error={result.error}/>:!current?<Empty icon={ClipboardCheck}>
      Noch keine Verordnung. Unter „Physiotherapie“ eine Serie mit Terminen und Nachweisen anlegen.
    </Empty>:<>
      <label className="remedy-choice">Verordnung
        <select value={current.id} onChange={e=>select(e.target.value)}>
          {result.data.map((s,i)=><option value={s.id} key={s.id}>{i+1} · {s.title} · {padDate(s.prescribed)} · {s.history[0]?.stage ?? (s.complete?'Prüfbereit':'Unvollständig')}</option>)}
        </select>
      </label>
      <Review key={current.id+'/'+revision} s={current} birthDate={patient.birthDate} writer={can(me,'remedies.review.write')}
        output={can(me,'core.export.run')} path={path} refresh={()=>load(n=>n+1)}/>
    </>}
  </section>
}

function Summary({c}:{c:Calculation}) {
  return <>
    <dl className="remedy-metrics">
      <div><dt>Gesamt</dt><dd>{euro(c.subtotal)}</dd></div>
      <div><dt>Zuzahlung</dt><dd>{euro(c.copay)}</dd></div>
      <div><dt>Kassenanteil</dt><dd>{euro(c.payer)}</dd></div>
    </dl>
    <details className="remedy-lines"><summary>{c.lines.length} Positionen prüfen</summary>
      <table><thead><tr><th>Termin</th><th>Position</th><th>Preis</th><th>Anteil</th></tr></thead>
        <tbody>{c.lines.map((l,i)=><tr key={i}><td>{padDate(l.day)}</td><td>{l.code}</td><td>{euro(l.amount)}</td><td>{euro(l.share)}</td></tr>)}</tbody>
      </table>
      <small>Zuzahlung enthält {euro(c.fixed)} je Verordnung. Beträge gemäß Testkatalog.</small>
    </details>
  </>
}

function Review({s,birthDate,writer,output,path,refresh}:{
  s:RemedyCase,birthDate:string,writer:boolean,output:boolean,path:string,refresh:()=>void,
}) {
  const action=useAction()
  const last=s.history[0]
  const choices=schedule.items.filter(p=>p.treatment===s.treatment)
  const [form,set]=useState<ReviewInput>(()=>last ? {...last.input,correction:undefined} : {
    type:'Regulär',code:choices.length===1?choices[0].code:'',copay:'Pflichtig',visit:'',visitDays:[],
  })
  const [checked,confirm]=useState(false)
  const [answer,receive]=useState<{message:string,decision:string}|null>(null)
  function change(patch:Partial<ReviewInput>) {set({...form,...patch});confirm(false);action.clear()}
  const editable=!last || ['Abgewiesen','Zurückgezogen'].includes(last.stage)
  const review=priceSeries(s,birthDate,form)
  const downloading=last?.stage==='Ausgegeben' || last?.stage==='Freigegeben'
  const issues=[...review.issues]
  if(editable && last && !form.correction?.trim()) issues.push('Korrektur begründen.')
  async function send(command:object) {
    const {file}=await api<{file?:unknown}>(path,'POST',{seriesId:s.id,previous:last?.id,confirmed:true,...command})
    if(file) saveFile(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}),'Prueflauf-'+last.ticket+'.json')
    refresh()
  }
  async function read(file:File) {
    if(file.size>4096) throw Error('Rückmeldung zu groß.')
    let data
    try {data=JSON.parse(await file.text())} catch {throw Error('Keine gültige JSON-Datei.')}
    if(!data || data.format!=='openhealth-heilmittel-antwort/1' || data.ticket!==last.ticket || data.checksum!==last.checksum ||
      data.synthetic!==true || typeof data.message!=='string' || !data.message.trim() || data.message.length>500 ||
      !['Angenommen','Abgewiesen'].includes(data.decision)) throw Error('Die Rückmeldung passt nicht zu dieser Ausgabe.')
    receive(data)
  }
  return <div className="remedy-grid">
    <section className="card">
      <div className="remedy-head"><h3>{s.treatment}</h3>
        <span className={'chip '+(last?.stage==='Abgewiesen'?'orange':'blue')}>{last?.stage ?? (s.complete?'Prüfbereit':'Unvollständig')}</span>
      </div>
      <p>{s.dates.length} von {s.units} Einheiten dokumentiert · Verordnung vom {padDate(s.prescribed)}</p>
      {!!s.amendments && <p className="hint">{s.amendments} Nachträge oder Berichtigungen vorhanden. Vor der Freigabe mit der Akte abgleichen.</p>}
      {editable?<form className="form-grid" onSubmit={action.submit(async()=>{
        if(!checked || issues.length || !writer) return
        await send({action:'release',revision:s.revision,input:form})
      })}>
        <label>Verordnungsart<select value={form.type} onChange={e=>change({type:e.target.value as ReviewInput['type']})}>
          {prescriptionOptions.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Zuzahlungsstatus<select value={form.copay} onChange={e=>change({copay:e.target.value as ReviewInput['copay'],evidence:undefined})}>
          {coverageOptions.map(x=><option key={x}>{x}</option>)}</select></label>
        {form.copay==='Befreit' && <label className="wide">Befreiung für alle Termine geprüft<input maxLength={500}
          value={form.evidence ?? ''} required onChange={e=>change({evidence:e.target.value || undefined})}/></label>}
        <label className="wide">Leistungsposition<select required value={form.code} onChange={e=>change({code:e.target.value})}>
          <option value="">Position auswählen</option>
          {choices.map(p=><option value={p.code} key={p.code}>{p.code} · {p.label} · {euro(p.price)}</option>)}</select></label>
        <label className="wide">Hausbesuch<select value={form.visit} onChange={e=>change({visit:e.target.value,visitDays:[]})}>
          <option value="">Kein Hausbesuch</option>{schedule.visits.map(p=><option value={p.code} key={p.code}>{p.code} · {p.label} · {euro(p.price)}</option>)}
        </select></label>
        {form.visit && <fieldset className="wide"><legend>Verordnete und bestätigte Hausbesuche</legend>
          {s.dates.map((day,i)=><label className="checkbox" key={i}>
            <input type="checkbox" checked={form.visitDays.includes(day)} onChange={e=>change({visitDays:e.target.checked?
              [...form.visitDays,day]:form.visitDays.filter(d=>d!==day)})}/>{padDate(day)}</label>)}</fieldset>}
        <small className="wide">Behandlungsbeginn bis {padDate(review.deadline)} · Nur reguläre Einzelbehandlungen. Entlassmanagement und Blankoverordnungen sind ausgeschlossen.</small>
        {!!review.breaks.length && <label className="wide">Begründung für Unterbrechung vor {review.breaks.map(padDate).join(', ')}
          <textarea maxLength={500} required value={form.interruption ?? ''} onChange={e=>change({interruption:e.target.value || undefined})}/></label>}
        {last && <label className="wide">Korrekturgrund<textarea maxLength={500} required value={form.correction ?? ''}
          onChange={e=>change({correction:e.target.value || undefined})}/></label>}
        <div className="wide">
          {issues.length?<ul className="remedy-issues">{issues.map(i=><li key={i}>{i}</li>)}</ul>:<Summary c={review.calculation}/>}
        </div>
        {writer && <><label className="checkbox wide"><input type="checkbox" required checked={checked} onChange={e=>confirm(e.target.checked)}/>
          Verordnung, Termine, Hausbesuche und Beträge mit den Testunterlagen abgeglichen</label>
          <button className="btn primary wide" disabled={!checked || !!issues.length || action.busy}><ClipboardCheck/>Prüffassung freigeben</button></>}
      </form>:<>
        <Summary c={last.calculation}/>
        <p>Prüffassung {last.version} · <code>{last.ticket}</code></p>
        {writer && output && downloading && <>
          <button className="btn primary" disabled={action.busy} onClick={()=>action.run(()=>send({action:'download'}))}><Download/>Testdatei herunterladen</button>
          <p className="hint">Unverschlüsselte JSON-Datei mit Behandlungstagen. Nur im lokalen Test verwenden. Kein §-302-Übertragungsformat.</p>
        </>}
        {writer && last.stage==='Ausgegeben' && <form className="remedy-feedback" onSubmit={action.submit(async()=>{
          if(answer) await send({action:'feedback',response:answer})
        })}>
          <label>Lokale Testrückmeldung<input type="file" accept=".json,application/json" disabled={action.busy} onChange={e=>{
            const file=e.target.files?.[0]
            receive(null)
            if(file) void action.run(()=>read(file))
          }}/></label>
          {answer && <><p><strong>{answer.decision}</strong> · {answer.message}</p>
            <button className="btn primary" disabled={action.busy}><Upload/>Rückmeldung übernehmen</button></>}
        </form>}
        {writer && downloading && <details className="remedy-withdraw"><summary>Prüffassung zurückziehen</summary>
          <form onSubmit={action.submit(d=>send({action:'withdraw',reason:d.get('reason')}))}>
            <label>Grund der Rücknahme<textarea name="reason" maxLength={500} required/></label>
            <label className="checkbox"><input type="checkbox" required/>Frühere Testdateien nicht weiter verwenden</label>
            <button className="btn" disabled={action.busy}>Rücknahme bestätigen</button>
          </form>
        </details>}
      </>}
      <ErrorBox message={action.error}/>
    </section>
    <section className="card">
      <h3>Prüfverlauf</h3>
      {!s.history.length && <p>Noch keine Freigabe.</p>}
      {s.history.map(r=><details key={r.id}>
        <summary><b>{r.stage}</b> · Fassung {r.version}<small>{formatTimestamp(r.createdAt)} · {r.authorName}</small></summary>
        {r.reason && <p>{r.reason}</p>}
        <p className="pre">{r.details}</p><small>SHA-256 · {r.checksum}</small>
      </details>)}
      <p className="hint">{schedule.id}<br/>{schedule.rules}<br/>Prüfzeitraum 2026 · Auswahl</p>
    </section>
  </div>
}
