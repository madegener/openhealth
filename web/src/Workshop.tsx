import {useState} from 'react'
import {ArrowUpRight,Check,ChevronRight,Circle,Monitor,Plus,RotateCw,Tablet} from 'lucide-react'
import {sameBuild,type Build,type Finding,type RehearsalRun,type RunState} from '../../shared/rehearsal'
import {caseName,devices,priorities,ready,reviewed,stepIds,steps,type Device} from '../../shared/workshop'
import {Actions,api,ErrorBox,formatTimestamp,Modal,useAction} from './common'

type Props={
  run:RehearsalRun|null,current:Build,create:()=>void,update:(value:RehearsalRun)=>void,
  openCase:(id:string,seriesId?:string)=>void,record:(device:Device)=>void,follow:(finding:Finding)=>void,
}
export function Workshop({run,current,create,update,openCase,record,follow}:Props) {
  const [device,select]=useState<Device>(run?.cases?.[0]?.device ?? 'desktop')
  const [dialog,show]=useState<'prepare'|'review'>()
  const action=useAction()
  const item=run?.cases?.find(c=>c.device===device)
  const top=priorities(run?.findings ?? [])
  const valid=run && sameBuild(run.build,current)
  const active=current.modules.includes('physiotherapy@1.1.0')
  const complete=item && reviewed(item)
  const close=()=>{if(!action.busy)show(undefined)}
  const reload=()=>action.run(async()=>{
    const result=await api<RunState>('/rehearsals?id='+run!.id)
    if(result.run) update(result.run)
  })
  const save=action.submit(async f=>{
    const value=dialog==='prepare' ? {device,observer:f.get('observer'),synthetic:f.has('synthetic')} :
      {device,minutes:Number(f.get('minutes')),actions:Number(f.get('actions')),hash:item?.live?.hash,
        independent:f.has('independent'),confirmed:f.has('confirmed')}
    const updated=await api<RehearsalRun>('/rehearsals/'+run!.id,'PATCH',{revision:run!.revision,kind:dialog,value})
    update(updated)
    show(undefined)
  })
  return <div className="workshop">
    <section className="rh-detail">
      <div className="rh-kicker">Physiotherapie · Sechs Einheiten</div>
      <h2>Praxisablauf erproben</h2>
      <p>Zwei Personen durchlaufen den Fall unabhängig. Je Gerät gibt es eine eigene Übungsakte. Dauer und Bedienaktionen selbst zählen. Keine echten Daten eintragen.</p>
      {!active ? <div className="rh-blockers">Zuerst Physiotherapie 1.1.0 unter Module aktivieren.</div> :
        !run ? <button className="btn primary" onClick={create}><Plus/>Durchlauf anlegen</button> :
        !valid ? <div className="rh-blockers">Software oder Module wurden geändert. Bitte einen neuen Durchlauf anlegen.</div> : null}
      <div role="group" aria-label="Gerät der Übung" className="ws-devices">
        {(['desktop','tablet'] as const).map(d=>{
          const c=run?.cases?.find(x=>x.device===d)
          return <button key={d} disabled={action.busy} aria-pressed={device===d} onClick={()=>{action.clear();select(d)}}>
            {d==='desktop'?<Monitor/>:<Tablet/>}<span>{devices[d]}<small>{c ? reviewed(c)?'Bestätigt':c.observer+' · in Arbeit':'Noch offen'}</small></span></button>
        })}
      </div>
      {item ? <>
        <div className="rh-bar">
          <div><h3>Maja {caseName(item.patientId)}</h3><p>{item.observer} · Beginn {formatTimestamp(item.startedAt)}</p></div>
          <div className="rh-tools">
            <button className="btn" onClick={reload} disabled={action.busy}><RotateCw/>Stand prüfen</button>
            {valid && item.live && <button className="btn primary" onClick={()=>openCase(item.patientId,item.live?.seriesId)}>Übungsakte öffnen<ArrowUpRight/></button>}
          </div>
        </div>
        {item.live ? <div className="ws-progress" role="status"><b>{item.live.confirmed} von 6 bestätigt</b>
          <span>{stepIds.filter(s=>item.live?.checks[s]).length} von {stepIds.length} Kriterien erfüllt</span></div> :
          <p>Aktueller Abgleich nicht verfügbar. Modul und Rechte prüfen.</p>}
        {item.review && <p className={complete?'rh-note':'rh-blockers'}>{complete?'Bestätigt':'Seit Bestätigung verändert oder nicht prüfbar'} · {formatTimestamp(item.review.at)} · {item.review.minutes} Minuten · {item.review.actions} Aktionen</p>}
        {valid && <div className="rh-tools">
          {!complete && <button className="btn" disabled={!ready(item)||action.busy} onClick={()=>{action.clear();show('review')}}>Ergebnis bestätigen</button>}
          <button className="btn" onClick={()=>record(device)}><Plus/>Abweichung erfassen</button>
        </div>}
      </> : valid && active && <button className="btn primary" onClick={()=>{action.clear();show('prepare')}}><Plus/>Übungsakte anlegen</button>}
      {!dialog && <ErrorBox message={action.error}/>}
    </section>
    <div className="ws-columns">
      <section className="rh-detail">
        <h2>Schritte und Prüfkriterien</h2>
        <p>Nach der Arbeit in der Akte mit „Stand prüfen“ erneut abgleichen. Inhalt, Bedienung und unabhängige Durchführung prüft das Team.</p>
        {stepIds.map((id,i)=>{
          const ok=item?.live?.checks[id]
          return <article key={id} className="rh-point">
            <span className={'rh-symbol'+(ok?' passed':'')} aria-hidden="true">{ok?<Check/>:<Circle/>}</span>
            <div><small>{i+1} · {ok?'Erfüllt':item?.live?'Offen':'Ungeprüft'}</small>
              <h3>{steps[id][0]}</h3><p>{steps[id][1]}</p></div>
          </article>
        })}
      </section>
      <section className="rh-detail"><h2>Häufigste Abweichungen</h2>
        <p>Die drei häufigsten Beobachtungen werden als Nachtests übernommen. Alle Befunde bleiben unter „Befunde“ erhalten.</p>
        {top.map(f=><button className="rh-row" key={f.id} onClick={()=>follow(f)}>
          <span>{f.observed.occurrences} × {f.title}<small>{devices[f.observed.device]} · {steps[f.observed.step][0]}</small>
            <small>{f.observed.expected}</small><small>{f.date?'Erfolgreich geprüft':'Nachtest offen'}</small></span><ChevronRight/></button>)}
        {!top.length && <p className="rh-note">Keine Beobachtungen erfasst.</p>}
      </section>
    </div>
    {dialog && <Modal title={dialog==='prepare'?'Übungsakte · '+devices[device]:'Ergebnis · '+devices[device]} onClose={close} className="rh-modal">
      <form autoComplete="off" onSubmit={save}>
        {dialog==='prepare'?<>
          <p>Eine neue Akte mit der Kontrollserie B wird dauerhaft in diesem Testbestand gespeichert. Die Verordnung A legt der Empfang selbst an.</p>
          <label>Prüfkürzel<input name="observer" data-focus required pattern="[A-Za-z0-9\-]{2,16}" maxLength={16} placeholder="z. B. P01"/></label>
          <label className="checkbox"><input type="checkbox" name="synthetic" required/>Ich arbeite ausschließlich im synthetischen Testbestand.</label>
        </>:<>
          <p>{item?.observer} · Die Werte stammen aus der Beobachtung des Teams. Die Bestätigung gilt für den aktuell geprüften Stand.</p>
          <label>Dauer in Minuten<input data-focus required type="number" min={1} max={1440} name="minutes"/></label>
          <label>Anzahl der Bedienaktionen<input required type="number" min={1} max={9999} name="actions"/></label>
          <label className="checkbox"><input name="independent" type="checkbox" required/>Die Prüfung wurde unabhängig durchgeführt.</label>
          <label className="checkbox"><input name="confirmed" type="checkbox" required/>Original, Nachtrag, Zählung, Zugriffsentzug und lokale Verarbeitung wurden geprüft.</label>
        </>}
        <Actions action={action} onClose={close} label={dialog==='prepare'?'Testakte erstellen':'Bestätigung speichern'}/>
      </form>
    </Modal>}
  </div>
}
