// SPDX-License-Identifier: AGPL-3.0-only
import {useState} from 'react'
import {FileDown,Footprints,Watch} from 'lucide-react'
import {exampleFitbit,exampleMeasurements,fitbitSelection,importReadings,localTime,manualReading,readFitbitSteps,
  readingKey,reviewMeasurements,units,type Measurement,type Review,type StepArchive} from '../../shared/home-diary'
import {parseFile} from '../../shared/portfolio'
import {date,download,read,task,type Props} from './parts'

const origins={all:'Alle Quellen',file:'Aus Datei',manual:'Von Hand'}
const statuses={new:'Neu',duplicate:'Schon vorhanden',conflict:'Abweichender Wert'}
const pad=(n:number)=>String(n).padStart(2,'0')

function utcOffset(day:string,time:string) {
  const local=new Date(day+'T'+time)
  if(!Number.isFinite(local.getTime())||localTime(local)!==time)return ''
  const offset=-local.getTimezoneOffset()
  return (offset<0?'-':'+')+pad(Math.floor(Math.abs(offset)/60))+':'+pad(Math.abs(offset)%60)
}

function Reading({m}:{m:Measurement}) {
  return <span>
    <b>{m.value.toLocaleString('de-DE',{maximumSignificantDigits:17})} {m.unit}</b>
    <small>{m.origin==='file'?origins.file+' · ':''}{m.source}</small>
    <small><time dateTime={m.time}>{date(m.time)} · {m.time.slice(11).replace(/(Z|[+-])/,' $1')}</time></small>
  </span>
}

function Manual({day,folder,update}:Props&{day:string}){
  const [stamp,change]=useState(day+'T'+localTime(new Date()))
  const [zone,setZone]=useState(()=>utcOffset(day,stamp.slice(11)))
  const {run,error,busy}=task()
  return <form className="sheet" onSubmit={e=>{
    e.preventDefault()
    const form=e.currentTarget, values=new FormData(form)
    run(()=>{
      const reading={time:stamp+':00'+zone,unit:String(values.get('unit')),value:Number(values.get('value'))}
      const diary=manualReading(folder.diary,reading)
      if(update({...folder,diary},'Messwert eingetragen.'))form.reset()
    })
  }}>
    <h3>Von Hand eintragen</h3>
    <label>Erfassungszeit<input type="datetime-local" value={stamp} required min="0001-01-01T00:00"
      max="9999-12-26T23:59" onChange={e=>{
        const value=e.target.value
        change(value)
        setZone(utcOffset(value.slice(0,10),value.slice(11)))
      }}/></label>
    <label>Zeitzone (UTC-Abstand)<input required placeholder="+01:00" value={zone}
      onChange={e=>setZone(e.target.value)} maxLength={6}/>
      <small>Vorschlag nach Gerätezeit. Bitte prüfen, besonders bei Zeitumstellung oder auf Reisen.</small>
    </label>
    <div className="diary-values">
      <label>Messwert<input type="number" step="any" min={0} required max={100000000} name="value"/></label>
      <label>Einheit<select name="unit">{units.map(u=><option key={u}>{u}</option>)}</select></label>
    </div>
    <button className="primary" disabled={busy}>Messwert speichern</button>
    {error}
  </form>
}

function ImportPreview({folder,update}:Props) {
  const [preview,show]=useState<{input:unknown,review:Review[]}>()
  const [selected,choose]=useState<number[]>([])
  const [fitbit,format]=useState(false),[archive,load]=useState<StepArchive>()
  const {run,error,busy}=task()
  function reset(){show(undefined);choose([])}
  function clear(){reset();load(undefined)}
  function review(input:unknown){show({input,review:reviewMeasurements(folder.diary,input)})}
  return <>
    <p>Nur synthetische JSON-Dateien. Prüfen Sie jede Messung vor der Übernahme.</p>
    <label>Dateiformat<select disabled={busy} onChange={e=>{clear();format(e.target.value==='fitbit')}}>
      <option value="motion">OpenHealth · Bewegung (JSON)</option>
      <option value="fitbit">Fitbit · Schritte (JSON)</option>
    </select></label>
    <button onClick={()=>download(fitbit?'steps-2026-11-26.json':'Beispiel-Messwerte.json',
      JSON.stringify(fitbit?exampleFitbit:exampleMeasurements,null,2))}><FileDown/>Testdatei laden</button>
    <label>Messdatei<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0]
      e.target.value=''
      clear()
      if(file)run(async()=>{
        const input=parseFile(await read(file,fitbit?4*1024*1024:256*1024))
        if(fitbit)load(readFitbitSteps(file.name,input))
        else review(input)
      })
    }}/></label>
    {archive&&<form onChange={reset} onSubmit={e=>{
      e.preventDefault()
      const data=new FormData(e.currentTarget)
      run(()=>review(fitbitSelection(archive,String(data.get('day')),String(data.get('offset')),data.has('confirmed'))))
    }}>
      <label>Messtag<select name="day">
        {[...archive.keys()].sort().map(day=><option key={day} value={day}>{date(day)}</option>)}
      </select></label>
      <label>UTC-Abstand der Datei<input name="offset" maxLength={6} required placeholder="Z oder +01:00"/>
        <small>Der Datei fehlt die Zeitzone. Nur Werte mit demselben, bekannten UTC-Abstand wählen. Bei Unsicherheit abbrechen.</small>
      </label>
      <label className="check"><input type="checkbox" required name="confirmed"/>
        Ich prüfe erfundene Schrittzahlen mit bekanntem UTC-Abstand.</label>
      <button disabled={busy}>Schritte prüfen</button>
    </form>}
    {preview&&<>
      <div className="diary-scroll">
        {preview.review.map(({measurement:m,status},i)=><label className="choice" key={i}>
          <input type="checkbox" checked={selected.includes(i)} disabled={status!=='new'||busy}
            onChange={e=>choose(e.target.checked?[...selected,i]:selected.filter(index=>index!==i))}/>
          <Reading m={m}/><small className={status==='conflict'?'pending':''}>{statuses[status]}</small>
        </label>)}
      </div>
      <small>{selected.length} von {preview.review.length} ausgewählt. Doppelte und widersprüchliche Messungen bleiben gesperrt.</small>
      <div className="row">
        <button className="primary" disabled={!selected.length||busy} onClick={()=>run(()=>{
          const diary=importReadings(folder.diary,preview.input,selected)
          if(update({...folder,diary},'Messwerte übernommen.'))clear()
        })}>Auswahl übernehmen</button>
        <button onClick={clear}>Verwerfen</button>
      </div>
    </>}
    {error}
  </>
}

export function Measurements({folder,update,day,compact}:Props&{day:string,compact?:boolean}) {
  const {diary}=folder
  const [origin,filter]=useState<keyof typeof origins>('all')
  const [limit,more]=useState(15)
  const [pending,remove]=useState('')
  const list=diary.measurements.filter(m=>(!compact||day===m.time.slice(0,10))&&(origin==='all'||origin===m.origin))
    .sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))
  if(compact)return <>
    {!list.length?<p>Keine Messung eingetragen.</p>:
      <div className="diary-scroll">{list.map(m=><div key={readingKey(m)}><Reading m={m}/></div>)}</div>}
    <small>Nur Ihr Tagesstatus bestätigt eine Übung. Ein Messwert lässt den Status offen.</small>
  </>
  return <div className="diary-body">
    <section className="sheet">
      <h2><Footprints/>Meine Messwerte</h2>
      <p>Über alle Tage hinweg. Die Zeit bezieht sich auf den Ort der Messung. Die Werte ändern Ihren Tagesstatus nicht.</p>
      <div className="row" role="group" aria-label="Messwerte nach Quelle">
        {(Object.keys(origins) as (keyof typeof origins)[]).map(o=>
          <button key={o} aria-pressed={o===origin} onClick={()=>{filter(o);more(15);remove('')}}>{origins[o]}</button>)}
      </div>
      {!list.length&&<p>Keine Messung für diese Auswahl.</p>}
      {list.slice(0,limit).map(m=>{
        const key=readingKey(m)
        return <div key={key} className="line"><Reading m={m}/>
          {key===pending?<div className="row">
            <button onClick={()=>{
              const measurements=diary.measurements.filter(item=>item!==m)
              if(update({...folder,diary:{...diary,measurements}},'Messung entfernt.'))remove('')
            }}>Messung wirklich entfernen</button>
            <button onClick={()=>remove('')}>Abbrechen</button>
          </div>:<button onClick={()=>remove(key)}>Entfernen</button>}
        </div>
      })}
      {list.length>limit&&<button onClick={()=>more(limit+15)}>Mehr Messwerte anzeigen</button>}
    </section>
    <div className="diary-column">
      <section className="sheet">
        <h3><Watch/>Dateiimport</h3>
        <p>Sie wählen jede Datei selbst aus. Bereits gespeicherte Messwerte bleiben beim Abschalten erhalten.</p>
        <button aria-pressed={diary.deviceEnabled} onClick={()=>{
          const deviceEnabled=!diary.deviceEnabled
          update({...folder,diary:{...diary,deviceEnabled}},deviceEnabled?'Dateiimport aktiviert.':'Dateiimport deaktiviert.')
        }}>{diary.deviceEnabled?'Dateiimport deaktivieren':'Dateiimport aktivieren'}</button>
        {diary.deviceEnabled&&<ImportPreview key={diary.measurements.length} folder={folder} update={update}/>}
      </section>
      <Manual day={day} folder={folder} update={update}/>
    </div>
  </div>
}
