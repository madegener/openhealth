// SPDX-License-Identifier: AGPL-3.0-only
import {createRoot} from 'react-dom/client'
import {useEffect,useState} from 'react'
import {Bell,Check,Lightbulb,Pause,AlarmClock} from 'lucide-react'
import {advance,attach,feedback,pauseScreen,press,type DisplayState} from '../../shared/household-screen'
import {bridgePlanSchema,type BridgePlan} from '../../shared/household-bridge'
import {parseFile,demand} from '../../shared/portfolio-copy'
import {exampleDay,instant,timeLabel,wall} from '../../shared/household-rules'
import {download,read,task,Check as Confirm} from './parts'

const sample=(time:string)=>Date.parse(instant({day:exampleDay,time}))
type Row=DisplayState|undefined
function Slot({index,rows,now,set}:{index:number,rows:Row[],now:number,set:(value:Row)=>void}){
  const [preview,show]=useState<BridgePlan>()
  const [forget,ask]=useState(false)
  const {run,error,busy}=task()
  const row=rows[index]
  const key=index?'B':'A'
  return <section className="sheet" aria-label={'Kanal '+key}>
    <div className="row"><h2><Lightbulb/>Kanal {key}</h2><span className="pill">{!row?'Nicht zugeordnet':row.started===null?'Aus · Abgleich nötig':'Bereit'}</span></div>
    {row&&<>
      <small>Fassung {row.plan.revision} · {row.plan.signals.length} geplant · {Object.keys(row.seen).length} ausgelöst</small>
      {row.started!==null&&<button onClick={()=>set(pauseScreen(row))}><Pause/>Steuerung ausschalten</button>}
      {row.started===null&&<p>Vor dem Neustart den aktuellsten Plan aus Home einlesen. Frühere Hinweise werden nicht nachgeholt.</p>}
    </>}
    <label>Signalplan {key}<input type="file" accept=".json" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0];e.target.value='';show(undefined)
      if(file)run(async()=>{
        const result=bridgePlanSchema.safeParse(parseFile(await read(file)))
        demand(result.success,'Einen gültigen Signalplan auswählen.')
        show(result.data)
      })
    }}/></label>
    {preview&&<form key={preview.channel+preview.revision} onSubmit={e=>{
      e.preventDefault()
      run(()=>{
        demand(!rows.some((v,i)=>i!==index&&v?.plan.channel===preview.channel),'Dieser Kanal ist bereits zugeordnet.')
        set(advance(attach(row,preview,now),now));show(undefined)
      })
    }}>
      <p>Fassung {preview.revision} · {preview.signals.length} Hinweise</p>
      <code>{preview.channel}</code>
      {preview.signals.map(s=><small key={s.id}>{timeLabel(wall(s.at))} · {[s.light&&'Licht',s.button&&'Taste'].filter(Boolean).join(' + ')}</small>)}
      <Confirm>Aktuelle Fassung mit Home verglichen. Diesen Kanal zuordnen und einschalten.</Confirm>
      <button className="primary">Plan übernehmen</button>
    </form>}{error}
    {row&&<>
      {row.active.map((id,i)=>row.plan.signals.find(s=>s.id===id)?.button&&
        <div className="row" key={id}><b>Taste {key}{row.active.length>1?' · '+(i+1):''}</b>
          <button onClick={()=>run(()=>set(press(row,id,'ack',now)))}><Check/>Quittieren</button>
          <button onClick={()=>run(()=>set(press(row,id,'snooze',now)))}><AlarmClock/>5 Minuten später</button>
        </div>)}
      {!!row.actions.length&&<button onClick={()=>download('Taster.json',JSON.stringify(feedback(row)))}>Rückmeldung speichern</button>}
      <details>
        <summary>Zuordnung lösen</summary>
        <label className="check"><input type="checkbox" checked={forget} onChange={e=>ask(e.target.checked)}/>Aktuellen Stand samt Rückmeldungen verwerfen.</label>
        <button disabled={!forget} onClick={()=>{set(undefined);ask(false);show(undefined)}}>Kanal entfernen</button>
      </details>
    </>}
  </section>
}

function Display(){
  const [exercise,mode]=useState(false)
  const [now,tick]=useState(Date.now)
  const [guest,hide]=useState(false)
  const [rows,replace]=useState<Row[]>([undefined,undefined])
  useEffect(()=>{
    if(exercise)return
    const id=setInterval(()=>tick(Date.now()),1000)
    return ()=>clearInterval(id)
  },[exercise])
  useEffect(()=>replace(old=>{
    const next=old.map(row=>row?advance(row,now):undefined)
    return next.every((row,i)=>row===old[i])?old:next
  }),[now])
  const glow=rows.some(row=>row?.active.some(id=>row.plan.signals.some(s=>s.id===id&&s.light)))
  const lamp=<div role="status" className={'signal-lamp'+(glow?' on':'')}><Bell/>{glow?'Hinweis':'Bereit'}</div>
  if(guest)return <div className="guest screen">{lamp}<p>Gastansicht</p><small>Zum Verlassen Anzeige neu laden und Pläne erneut abgleichen.</small></div>
  return <div className="app screen"><header><b>OpenHealth · Testanzeige</b><span>Nur erfundene Daten</span></header>
    <div className="wrap domestic">
      <section className="sheet">
        <div className="row"><h1>Meine Testgeräte</h1>{lamp}</div>
        <p>Je ein Plan für zwei persönliche Taster und eine gemeinsame Anzeige. Nur die neutralen Signaldateien auswählen. Beim Neuladen gehen die Zuordnungen verloren.</p>
        <div className="row">
          <button disabled={rows.some(Boolean)} aria-pressed={!exercise} onClick={()=>{mode(false);tick(Date.now())}}>Gerätezeit</button>
          <button disabled={rows.some(Boolean)} aria-pressed={exercise} onClick={()=>{mode(true);tick(sample('09:45'))}}>Übungsuhr starten</button>
          <b>{timeLabel(wall(new Date(now).toISOString()))}</b>
        </div>
        {exercise&&<div className="row">{['10:00','10:15','11:00','11:05','11:15'].map(t=>
          <button key={t} disabled={now>sample(t)} onClick={()=>tick(sample(t))}>{t}</button>)}</div>}
        <button className="primary" onClick={()=>hide(true)}>Gastansicht öffnen</button>
        <small>Danach sind Plan und Tasten ausgeblendet. Für die Bedienung neu laden und die aktuellen Pläne erneut einlesen.</small>
      </section>
      <div className="pair">{rows.map((_,i)=><Slot key={i} index={i} rows={rows} now={now}
        set={value=>replace(old=>old.map((v,k)=>i===k?value:v))}/>)}</div>
    </div>
  </div>
}
createRoot(document.getElementById('reader')!).render(<Display/>)
