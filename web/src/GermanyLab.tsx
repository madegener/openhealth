import {useLayoutEffect,useState} from 'react'
import {FormProvider,useForm} from 'react-hook-form'
import {zodResolver} from '@hookform/resolvers/zod'
import {FormField} from './components/form-field'
import {fileDigest,GermanyReview} from './GermanyReview'
import {hasReview,lockedBy,reviewData,reviewExample,reviewPoints} from '../../shared/germany-review'
import {eventLabels,phases} from '../../shared/germany-flow'
import {advance,blankFolder,example,folderSchema,inspect,preflight,isRoute,points,restore,scenario,section,type Entry,type Folder,type Point} from '../../shared/germany-lab'
import {saveFile} from './local-file'

const hasWork=(entry:Entry)=>Object.values(entry.values).some(Boolean)||entry.events.length||entry.hash||
  entry.review&&(Object.values(entry.review.fields).some(Boolean)||entry.review.risks.length||entry.review.proofs.length)

function defaults(id:Point,entry:Entry):Entry{
  const values=Object.fromEntries(Object.keys(section(id).fields).map(k=>[k,entry.values[k]??'']))
  return {...entry,values,...(hasReview(id)?{review:reviewData(id,entry.review)}:{})}
}
function prepare(folder:Folder){
  for(const id of points)folder.entries[id]=defaults(id,folder.entries[id])
  return folder
}
const json=(data:unknown)=>new Blob([JSON.stringify(data,null,2)],{type:'application/json'})

function summary(folder:Folder) {
  return {format:'openhealth-de-report/1',synthetic:true,submitted:false,day:folder.day,build:folder.build,
    results:points.map(id=>{
      const {issues,state,info}=inspect(folder,id)
      const row=folder.entries[id]
      return {id,title:section(id).title,issues,info,phase:state?phases[state.phase]:undefined,
        ...row,preflight:hasReview(id)?preflight(folder,id):undefined,external:section(id).external,decision:'Ausstehend'}
    })}
}

export default function GermanyLab({onDirty,onEdit}:{onDirty?:(dirty:boolean)=>void,onEdit?:()=>void}){
  const [initial]=useState(()=>prepare(blankFolder()))
  const form=useForm<Folder>({defaultValues:initial,resolver:zodResolver(folderSchema)})
  const {watch,register,reset,setValue,handleSubmit,formState:{isDirty}}=form
  const folder=watch()
  useLayoutEffect(()=>{
    onDirty?.(isDirty)
    if(!isDirty)return
    function prevent(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',prevent)
    return ()=>window.removeEventListener('beforeunload',prevent)
  },[isDirty,onDirty])
  const [id,choose]=useState<Point>('A1')
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const spec=section(id)
  const row=folder.entries[id]
  const {issues,state,info,correcting}=inspect(folder,id)
  const filled=points.filter(p=>!inspect(folder,p).issues.length).length
  const locked=points.some(p=>folder.entries[p].events.length||folder.entries[p].hash||folder.entries[p].review?.proofs.length)
  const blocker=lockedBy(folder,id)
  const frozen=!!row.events.length&&!correcting||!!row.hash||!!blocker
  const update=(entry:Entry)=>{
    setValue(`entries.${id}`,defaults(id,entry),{shouldDirty:true})
    onEdit?.()
    warn('')
  }
  async function load(file:File,mode:'draft'|'proof'){
    wait(true)
    warn('')
    try {
      if(mode==='draft'){
        if(file.size>3000000) throw Error()
        const data=restore(await file.text())
        if(isDirty&&!confirm('Aktuelle Mappe vollständig durch die Datei ersetzen?')) return
        reset(prepare(data))
      } else {
        update({...row,hash:await fileDigest(file)})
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
  const download=(report:boolean)=>handleSubmit(data=>{
    try{
      const checked=restore(JSON.stringify(data))
      saveFile(json(report?summary(checked):checked),report?'DE-Pruefbericht.json':'DE-Testmappe.json')
      if(!report)reset(checked)
      warn('')
    }catch{warn('Zuordnungen und Belegbezug prüfen. Die Mappe wurde nicht gespeichert.')}
  },()=>warn('Bitte Eingaben und Länge der Felder prüfen.'))
  return <FormProvider {...form}><fieldset className="studio-source de-lab" disabled={busy} onChange={()=>onEdit?.()}>
    <div className="studio-banner">
      <strong>Prüfmappe Deutschland · {filled} von {points.length} Eingaben vollständig</strong>
      <small>{isDirty?'Ungesicherte Änderungen':'Keine ungesicherten Änderungen'} · Die Zählung umfasst die Grunddaten. Vorprüfungen und Belege sind separat.</small>
      <small>Nur erfundene Daten. Keine Übertragung, Signatur oder Freigabe. Vor dem Schließen als Entwurf sichern.</small>
    </div>
    <div className="studio-row">
      {fileInput('draft','Testmappe öffnen')}
      <button type="button" className="btn" onClick={download(false)}>Testmappe sichern</button>
      <button type="button" className="btn" onClick={download(true)}>Prüfbericht laden</button>
    </div>
    {error&&<div role="alert" className="error">{error}</div>}
    <details>
      <summary>Acht offene Entscheidungen · Übersicht und Beispiel</summary>
      <div className="studio-source">
        <small>Jeder Punkt bleibt extern offen. Für die Beispiele sind R1 und die simulierte Annahme bei B2 bereits vorbereitet.</small>
        <button type="button" className="btn" onClick={()=>{
          if((isDirty||points.some(p=>hasWork(folder.entries[p])))&&!confirm('Gesamte Mappe durch eine neue Beispielmappe ersetzen?'))return
          reset(prepare(scenario()),{keepDefaultValues:true})
          go('R2')
        }}>Beispiel für alle acht starten</button>
        {reviewPoints.map(p=>{
          const result=preflight(folder,p)
          return <button type="button" className="btn de-jump" key={p} aria-pressed={p===id}
            onClick={()=>go(p)}>
            <strong>{p} · {section(p).title}</strong>
            <span>{result.issues.length?'Vorprüfung offen':'Intern geprüft'} · {result.missing.length} Belege fehlen</span>
          </button>
        })}
      </div>
    </details>
    <div className="form-grid">
      <FormField label="Prüftag" type="date" disabled={locked} min="2000-01-01" max="2099-12-31" {...register('day')}/>
      <FormField label="Zielbuild" disabled={locked} maxLength={240} {...register('build')}/>
    </div>
    {locked&&<small>Ein Ablauf oder Beleg bindet Prüftag und Build. Für einen Wechsel den Entwurf sichern und eine neue Mappe beginnen.</small>}
    <label>Prüfpunkt<select value={id} onChange={e=>go(e.target.value as Point)}>
      {points.map(p=><option key={p} value={p}>{p} · {section(p).title} {inspect(folder,p).issues.length?'':' · ausgefüllt'}</option>)}
    </select></label>
    <div className="studio-row">
      <button type="button" className="btn" disabled={index===0} onClick={()=>go(points[index-1])}>Zurück</button>
      <button type="button" className="btn" disabled={index===points.length-1} onClick={()=>go(points[index+1])}>Weiter</button>
      <button type="button" className="btn" disabled={frozen||correcting} onClick={()=>{
        if(!hasWork(row)||confirm('Eingaben für '+id+' durch erfundene Werte ersetzen?')) update({...example(id),review:hasReview(id)?reviewExample(id):undefined})
      }}>Testwerte einsetzen</button>
      <button type="button" className="btn" disabled={!hasWork(row)||!!blocker} onClick={()=>{
        if(confirm('Eingaben, Ablauf und Beleg für '+id+' entfernen?'))update({values:{},events:[]})
      }}>Punkt leeren</button>
    </div>
    <div className="studio-banner">
      <strong>{id} · {spec.title}</strong><span>Extern offen · {spec.external}</span>
    </div>
    {correcting&&<strong>Korrektur bearbeiten · Die vorherigen Angaben bleiben im Prüfbericht erhalten.</strong>}
    <div className="form-grid" key={'base-'+id}>
      {Object.entries(spec.fields).map(([key,f])=>{
        const attrs=register(`entries.${id}.values.${key}` as const)
        return f.options?<FormField key={key} label={f.label} as="select" disabled={frozen} {...attrs}>
          <option value="">Bitte auswählen</option>{f.options.map(o=><option key={o}>{o}</option>)}</FormField>:
          <FormField key={key} label={f.label} disabled={frozen} {...attrs} type={f.type||'text'} min={f.type==='number'?0:undefined} maxLength={240}/>
      })}
    </div>
    <div role="status">{issues.length?
      <span>{issues[0]} {issues.length>1?'Weitere Hinweise · '+(issues.length-1):''}</span>:
      <span>Eingaben vollständig. Inhaltliche Prüfung ausstehend. {info}</span>}</div>
    {state&&isRoute(id)&&!issues.length&&<div className="studio-example">
      <strong>Simulation · {phases[state.phase]} · Dokument {state.document}
        {state.reference?' · Bezug '+state.reference:''}</strong>
      <div className="studio-row">{state.choices.map(action=>
        <button type="button" key={action} className="btn" disabled={!!row.hash||!!blocker}
          onClick={()=>update(advance(folder,id,action))}>{eventLabels[action]}</button>)}</div>
      {!!row.events.length&&<details><summary>Testprotokoll · {row.events.length} Schritte</summary>
        <ol>{row.events.map((e,i)=><li key={i}>{eventLabels[e.action]} · Dokument {e.document}
          {e.reference?' zu '+e.reference:''}{e.receipt?' · '+e.receipt:''}</li>)}</ol>
      </details>}
    </div>}
    {!issues.length&&(!hasReview(id)||row.hash)&&<div className="studio-row">
      {row.hash?<><small>Lokaler Beleg · SHA-256 {row.hash}</small>
        <button type="button" className="btn" onClick={()=>update({...row,hash:undefined})}>Beleg lösen</button></>:
        <>{fileInput('proof','Testbeleg zuordnen')}<small>Nur SHA-256 wird übernommen. Echtheit und Inhalt bleiben ungeprüft.</small></>}
    </div>}
    {blocker&&<small>Einzelbelege in {blocker} binden diese Angaben. Zum Bearbeiten dort die Zuordnung lösen.</small>}
    {hasReview(id)&&<GermanyReview key={id} folder={folder} id={id} go={go} update={update} wait={wait}/>}
    {frozen&&!blocker&&<small>Die Werte sind an diesen Ablauf oder Beleg gebunden. Zum Ändern den Beleg lösen oder den Punkt leeren.</small>}
    <div className="studio-row"><button type="button" className="btn" onClick={()=>{
      if(confirm('Eine neue Testmappe beginnen? Ungesicherte Angaben gehen verloren.')){reset(prepare(blankFolder()));go('A1')}
    }}>Neue Mappe</button></div>
  </fieldset></FormProvider>
}
