import {useState} from 'react'
import {eventLabels,phases} from '../../shared/germany-flow'
import {advance,blankFolder,example,inspect,isRoute,points,restore,section,type Entry,type Folder,type Point} from '../../shared/germany-lab'
import {saveFile} from './local-file'

const hasWork=(entry:Entry)=>Object.values(entry.values).some(Boolean)||entry.events.length||entry.hash
const json=(data:unknown)=>new Blob([JSON.stringify(data,null,2)],{type:'application/json'})

function summary(folder:Folder) {
  return {format:'openhealth-de-report/1',synthetic:true,submitted:false,day:folder.day,build:folder.build,
    results:points.map(id=>{
      const {issues,state,info}=inspect(folder,id)
      const row=folder.entries[id]
      return {id,title:section(id).title,issues,info,phase:state?phases[state.phase]:undefined,
        ...row,external:section(id).external,decision:'Ausstehend'}
    })}
}

export default function GermanyLab(){
  const [folder,save]=useState(blankFolder)
  const [id,choose]=useState<Point>('A1')
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const spec=section(id)
  const row=folder.entries[id]
  const {issues,state,info,correcting}=inspect(folder,id)
  const filled=points.filter(p=>!inspect(folder,p).issues.length).length
  const locked=points.some(p=>folder.entries[p].events.length||folder.entries[p].hash)
  const frozen=!!row.events.length&&!correcting||!!row.hash
  const update=(entry:Entry)=>{
    save({...folder,entries:{...folder.entries,[id]:entry}})
    warn('')
  }
  async function load(file:File,mode:'draft'|'proof'){
    wait(true)
    warn('')
    try {
      if(mode==='draft'){
        if(file.size>3000000) throw Error()
        const data=restore(await file.text())
        if(points.some(p=>hasWork(folder.entries[p]))&&!confirm('Aktuelle Mappe vollständig durch die Datei ersetzen?')) return
        save(data)
      } else {
        if(!file.size||file.size>32*1024*1024||!crypto.subtle) throw Error()
        const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
        update({...row,hash:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')})
      }
    } catch {
      warn(mode==='draft'?'Ungültige Prüfmappe oder fehlerhafter Ablauf. Der Entwurf bleibt erhalten.':
        'Leere oder zu große Datei oder SHA-256 nicht verfügbar. Bis 32 MiB lokal, über HTTPS oder localhost prüfen.')
    } finally {wait(false)}
  }
  function fileInput(mode:'draft'|'proof',label:string) {
    return <label className="btn file-button">{label}
      <input type="file" accept={mode==='draft'?'.json':undefined} onChange={event=>{
        const file=event.target.files?.[0]
        event.target.value=''
        if(file) void load(file,mode)
      }}/>
    </label>
  }
  const go=(next:Point)=>{choose(next);warn('')}
  const index=points.indexOf(id)
  return <fieldset className="studio-source de-lab" disabled={busy}>
    <div className="studio-banner">
      <strong>Prüfmappe Deutschland · {filled} von {points.length} Eingaben vollständig</strong>
      <small>Nur erfundene Daten. Keine Übertragung, Signatur oder Freigabe. Vor dem Schließen als Entwurf sichern.</small>
    </div>
    <div className="studio-row">
      {fileInput('draft','Testmappe öffnen')}
      <button type="button" className="btn" onClick={()=>saveFile(json(folder),'DE-Testmappe.json')}>Testmappe sichern</button>
      <button type="button" className="btn" onClick={()=>saveFile(json(summary(folder)),'DE-Pruefbericht.json')}>Prüfbericht laden</button>
    </div>
    {error&&<div role="alert" className="error">{error}</div>}
    <div className="form-grid">
      <label>Prüftag<input type="date" disabled={locked} value={folder.day} min="2000-01-01" max="2099-12-31"
        onChange={e=>save({...folder,day:e.target.value})}/></label>
      <label>Zielbuild<input disabled={locked} value={folder.build} maxLength={240} onChange={e=>save({...folder,build:e.target.value})}/></label>
    </div>
    {locked&&<small>Ein Ablauf oder Beleg bindet Prüftag und Build. Für einen Wechsel den Entwurf sichern und eine neue Mappe beginnen.</small>}
    <label>Prüfpunkt<select value={id} onChange={e=>go(e.target.value as Point)}>
      {points.map(p=><option key={p} value={p}>{p} · {section(p).title} {inspect(folder,p).issues.length?'':' · ausgefüllt'}</option>)}
    </select></label>
    <div className="studio-row">
      <button type="button" className="btn" disabled={index===0} onClick={()=>go(points[index-1])}>Zurück</button>
      <button type="button" className="btn" disabled={index===points.length-1} onClick={()=>go(points[index+1])}>Weiter</button>
      <button type="button" className="btn" disabled={frozen||correcting} onClick={()=>{
        if(!hasWork(row)||confirm('Eingaben für '+id+' durch erfundene Werte ersetzen?')) update(example(id))
      }}>Testwerte einsetzen</button>
      <button type="button" className="btn" disabled={!hasWork(row)} onClick={()=>{
        if(confirm('Eingaben, Ablauf und Beleg für '+id+' entfernen?'))update({values:{},events:[]})
      }}>Punkt leeren</button>
    </div>
    <div className="studio-banner">
      <strong>{id} · {spec.title}</strong><span>Extern offen · {spec.external}</span>
    </div>
    {correcting&&<strong>Korrektur bearbeiten · Die vorherigen Angaben bleiben im Prüfbericht erhalten.</strong>}
    <div className="form-grid" key={id}>
      {Object.entries(spec.fields).map(([key,f])=>{
        const attrs={value:row.values[key]||'',disabled:frozen,onChange:(e:{target:{value:string}})=>
          update({...row,values:{...row.values,[key]:e.target.value}})}
        return <label key={key}>{f.label}{f.options?
          <select {...attrs}><option value="">Bitte auswählen</option>{f.options.map(o=><option key={o}>{o}</option>)}</select>:
          <input {...attrs} type={f.type||'text'} min={f.type==='number'?0:undefined} maxLength={240}/>}</label>
      })}
    </div>
    <div role="status">{issues.length?
      <span>{issues[0]} {issues.length>1?'Weitere Hinweise · '+(issues.length-1):''}</span>:
      <span>Eingaben vollständig. Inhaltliche Prüfung ausstehend. {info}</span>}</div>
    {state&&isRoute(id)&&!issues.length&&<div className="studio-example">
      <strong>Simulation · {phases[state.phase]} · Dokument {state.document}
        {state.reference?' · Bezug '+state.reference:''}</strong>
      <div className="studio-row">{state.choices.map(action=>
        <button type="button" key={action} className="btn" disabled={!!row.hash}
          onClick={()=>update(advance(folder,id,action))}>{eventLabels[action]}</button>)}</div>
      {!!row.events.length&&<details><summary>Testprotokoll · {row.events.length} Schritte</summary>
        <ol>{row.events.map((e,i)=><li key={i}>{eventLabels[e.action]} · Dokument {e.document}
          {e.reference?' zu '+e.reference:''}{e.receipt?' · '+e.receipt:''}</li>)}</ol>
      </details>}
    </div>}
    {!issues.length&&<div className="studio-row">
      {row.hash?<><small>Lokaler Beleg · SHA-256 {row.hash}</small>
        <button type="button" className="btn" onClick={()=>update({...row,hash:undefined})}>Beleg lösen</button></>:
        <>{fileInput('proof','Testbeleg zuordnen')}<small>Nur SHA-256 wird übernommen. Echtheit und Inhalt bleiben ungeprüft.</small></>}
    </div>}
    {frozen&&<small>Die Werte sind an diesen Ablauf oder Beleg gebunden. Zum Ändern den Beleg lösen oder den Punkt leeren.</small>}
    <div className="studio-row"><button type="button" className="btn" onClick={()=>{
      if(confirm('Eine neue Testmappe beginnen? Ungesicherte Angaben gehen verloren.')){save(blankFolder());go('A1')}
    }}>Neue Mappe</button></div>
  </fieldset>
}
