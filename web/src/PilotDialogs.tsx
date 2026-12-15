import {useState} from 'react'
import {plusDays} from '../../shared/dates'
import {
  incidentKinds,processes,type PilotChange,type PilotState,type PilotPlan,type Process,type IncidentKind,
} from '../../shared/pilot'
import {Actions,formatTimestamp,Modal,padDate,useAction} from './common'

type Item={process:Process,date:string}
export type Dialog={kind:'new'|'plan'|'start'|'backup'|'stop'|'resume'|'close'}|{kind:'daily',item:Item}
export type PilotSubmission=PilotChange|{kind:'new',value:PilotPlan}
const titles={
  new:'Simulation planen',plan:'Umfang bearbeiten',start:'Simulation starten',backup:'Sicherungsstand melden',
  daily:'Tagesabgleich erfassen',stop:'Simulation anhalten',resume:'Wiederaufnahme prüfen',close:'Simulation beenden',
}
const labels={
  new:'Entwurf anlegen',plan:'Umfang speichern',start:'Simulation starten',backup:'Stand melden',
  daily:'Abgleich speichern',stop:'Jetzt anhalten',resume:'Simulation fortsetzen',close:'Endgültig beenden',
}

function readPlan(f:FormData):PilotPlan {
  const get=(name:string)=>String(f.get(name) ?? '').trim()
  const assignments=f.getAll('process').map(v=>{
    const process=v as Process
    return {process,place:get('place-'+process),owner:get('owner-'+process)}
  })
  if(!assignments.length) throw new Error('Mindestens einen Prozess mit Dokumentationsort und Zuständigkeit auswählen.')
  return {
    site:get('site'),purpose:get('purpose'),allowedData:get('allowedData'),roles:get('roles'),
    team:f.getAll('team').map(String),capacity:Number(get('capacity')),existingSystem:get('existingSystem'),
    assignments,support:get('support'),fallback:get('fallback'),start:get('start'),end:get('end'),
    backupMinutes:Number(get('backupMinutes')),rehearsalId:get('rehearsalId'),
  }
}

function PlanFields({state,plan,me}:{state:PilotState,plan?:PilotPlan,me:string}) {
  const [chosen,setChosen]=useState<Process[]>(plan?.assignments.map(a=>a.process) ?? [])
  const [start,setStart]=useState(plan?.start ?? state.today)
  const missing=plan?.team.filter(id=>!state.accounts.some(a=>a.id===id))
  return <>
    <p>Nur für die Übung mit erfundenen Daten. Keine Patientennamen, Zugangsdaten oder Schlüssel eintragen.</p>
    {plan && !!state.run?.register.length && <div className="pilot-alert">
      Beim Speichern des Umfangs müssen Sie alle Nachweise neu prüfen. Die bisherigen Einträge bleiben im Verlauf erhalten.
    </div>}
    <section className="pilot-form-section">
      <h3 className="wide">Ort und Zeitraum</h3>
      <label className="wide">Standort oder Testumgebung<input data-focus required name="site" maxLength={120} defaultValue={plan?.site}/></label>
      <label>Beginn<input required type="date" name="start" min="2000-01-01" max="9998-12-31" value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label>Ende einschließlich<input required type="date" name="end" min={start} max={start && start<'9998-10-01'?plusDays(start,92):'9998-12-31'}
        defaultValue={plan?.end ?? plusDays(state.today,27)}/><small>Maximal 93 Kalendertage</small></label>
      <label className="wide">Generalprobe<select name="rehearsalId" defaultValue={plan?.rehearsalId ?? ''}>
        <option value="">Später verknüpfen</option>
        {plan?.rehearsalId && !state.rehearsals.some(r=>r.id===plan.rehearsalId) && <option value={plan.rehearsalId}>{plan.rehearsalId}</option>}
        {state.rehearsals.map(r=><option key={r.id} value={r.id}>{r.site} · {formatTimestamp(r.createdAt)} · Stand {r.revision}</option>)}
      </select><small>Standort und geprüfte Umgebung müssen zur abgeschlossenen Generalprobe passen.</small></label>
    </section>
    <section className="pilot-form-section">
      <h3 className="wide">Umfang und Team</h3>
      <label className="wide">Zweck der Simulation<input name="purpose" required maxLength={1000} defaultValue={plan?.purpose}/></label>
      <label>Erlaubte Testdaten<textarea required name="allowedData" maxLength={1000} defaultValue={plan?.allowedData}/></label>
      <label>Rollen und Zugriffsgrenzen<textarea required name="roles" maxLength={1000} defaultValue={plan?.roles}/></label>
      <label className="wide">Höchstzahl der Personen im gesamten Testbestand
        <input required name="capacity" type="number" min={1} max={10000} defaultValue={plan?.capacity}/>
        <small>Aktuell {state.patients} Personen</small>
      </label>
      <fieldset className="wide pilot-options">
        <legend>Beteiligte Konten</legend>
        {missing && missing.length>0 && <p className="pilot-alert">{missing.length} bisherige Konten sind nicht mehr verfügbar. Vor dem Speichern die Zuordnung prüfen.</p>}
        {state.accounts.map(a=><label key={a.id} className="checkbox">
          <input type="checkbox" name="team" value={a.id} required={a.id===me} defaultChecked={a.id===me || plan?.team.includes(a.id)}/>
          <span>{a.name}{a.id===me?' · Verantwortliche Leitung (erforderlich)':''}<small>{a.roles.join(', ')}</small></span>
        </label>)}
      </fieldset>
    </section>
    <section className="pilot-form-section">
      <h3 className="wide">Verbindliche Dokumentation</h3>
      <label className="wide">Bisheriges führendes System<input required name="existingSystem" maxLength={1000} defaultValue={plan?.existingSystem}/>
        <small>Bleibt für alle hier nicht ausgewählten Prozesse führend.</small></label>
      <fieldset className="wide pilot-options">
        <legend>Mindestens einen Prozess übernehmen</legend>
        {(Object.keys(processes) as Process[]).map(key=>{
          const row=plan?.assignments.find(a=>a.process===key)
          const selected=chosen.includes(key)
          return <div key={key}>
            <label className="checkbox"><input type="checkbox" name="process" value={key} checked={selected}
              onChange={e=>setChosen(e.target.checked?[...chosen,key]:chosen.filter(k=>k!==key))}/>{processes[key]}</label>
            <div className="pilot-assign" hidden={!selected}>
              <label>Dokumentationsort<input name={'place-'+key} required={selected} maxLength={200} defaultValue={row?.place}/></label>
              <label>Zuständig für den Abgleich<input name={'owner-'+key} required={selected} maxLength={120} defaultValue={row?.owner}/></label>
            </div>
          </div>
        })}
      </fieldset>
    </section>
    <section className="pilot-form-section">
      <h3 className="wide">Support und Ausfall</h3>
      <label>Supportzeiten und Kontaktweg<textarea name="support" required maxLength={1000} defaultValue={plan?.support}/></label>
      <label>Ersatzverfahren<textarea name="fallback" required maxLength={1000} defaultValue={plan?.fallback}/></label>
      <label className="wide">Maximales Sicherungsalter in Minuten<input type="number" min={1} max={1440} required name="backupMinutes"
        defaultValue={plan?.backupMinutes ?? 60}/><small>Die Simulation hält bei Überschreitung der vereinbarten Grenze an.</small></label>
      <label className="checkbox wide"><input required type="checkbox"/>Wir verwenden ausschließlich synthetische Daten.</label>
    </section>
  </>
}

function BackupField({plan}:{plan:PilotPlan}){
  return <label>Geprüfter Sicherungsstand
    <input required type="datetime-local" step={1} name="backupAt"/>
    <small>Zeitstempel der Sicherung in der Ortszeit dieses Geräts ({Intl.DateTimeFormat().resolvedOptions().timeZone}). Höchstens {plan.backupMinutes} Minuten alt. Hier wird keine Sicherung erstellt.</small>
  </label>
}

function DecisionFields({dialog,state}:{dialog:Dialog,state:PilotState}){
  const run=state.run!
  const {kind}=dialog
  const responsible=dialog.kind==='daily' && run.plan.assignments.find(a=>a.process===dialog.item.process)
  const [mismatch,setMismatch]=useState(false)
  if(dialog.kind==='daily') return <>
    <h3>{processes[dialog.item.process]} · {padDate(dialog.item.date)}</h3>
    {responsible && <p>{responsible.place} · Zuständig für den Abgleich ist {responsible.owner}.</p>}
    <label>Ergebnis<select data-focus required name="ok" defaultValue="" onChange={e=>setMismatch(e.target.value==='no')}>
      <option value="" disabled>Bitte wählen</option><option value="yes">Abgeglichen</option><option value="no">Abweichung festgestellt</option>
    </select></label>
    {mismatch ? <div className="pilot-halt" role="alert">Bei einer Abweichung wird die Simulation angehalten. Das Ersatzverfahren nutzen.</div> :
      dialog.item.date===state.today && <div className="pilot-alert">Nach Bestätigung sind weitere Eingaben für diesen Prozess heute gesperrt. Erst nach der letzten Eingabe abgleichen.</div>}
    <label>Prüfvermerk oder offene Abweichung<textarea name="note" required maxLength={1000}/></label>
  </>
  if(kind==='stop') return <>
    <div className="pilot-halt">Jetzt das Ersatzverfahren verwenden und Nachweise sichern. {run.plan.fallback}</div>
    <label>Grund<select data-focus required name="reason" defaultValue="">
      <option value="" disabled>Bitte wählen</option>
      {Object.entries(incidentKinds).filter(([id])=>id!=='recovery').map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select></label>
    <label>Vorfall oder Nachweiskennung<textarea required name="note" maxLength={1000}/></label>
  </>
  if(kind==='backup') return <>
    {run.backupAt && <p>Aktueller Stand · {formatTimestamp(run.backupAt)} Uhr (Berlin)</p>}
    <BackupField plan={run.plan}/>
    <label>Nachweis der Prüfung<textarea required name="evidence" maxLength={1000}/></label>
  </>
  if(kind==='close') return <>
    <div className="pilot-alert">Die Simulation „{run.plan.site}“ wird endgültig beendet. Protokoll und offene Punkte bleiben einsehbar.</div>
    <label>Entscheidung und Begründung<textarea required data-focus name="decision" maxLength={1000}/></label>
    <label>Übergabe, Rückweg und offene Aufgaben<textarea required name="handover" maxLength={1000}/></label>
  </>
  return <>
    <p>Bestätigen Sie den Umfang für „{run.plan.site}“ bis {padDate(run.plan.end)}. Das bisherige Verfahren bleibt für alle übrigen Prozesse führend.</p>
    {kind==='resume' && <>
      <label>Ursache und Abhilfe<textarea data-focus required name="cause" maxLength={1000}/></label>
      <label>Abgleich aller Lücken<textarea required name="reconciliation" maxLength={1000}/></label>
      <label>Erfolgreicher Nachtest und Nachweis<textarea required name="retest" maxLength={1000}/></label>
    </>}
    <BackupField plan={run.plan}/>
    <label>Entscheidung der Leitung und Begründung<textarea name="decision" required maxLength={1000}/></label>
    <label className="checkbox"><input required type="checkbox"/>Die Übung ist auf erfundene Daten beschränkt.</label>
  </>
}

export function PilotDialog({dialog,state,me,close,submit}:{
  dialog:Dialog,state:PilotState,me:string,close:()=>void,submit:(v:PilotSubmission)=>Promise<void>,
}){
  const action=useAction()
  const {kind}=dialog
  const cancel=()=>{if(!action.busy)close()}
  const additional=kind==='stop' && state.run?.phase==='paused'
  return <Modal title={additional?'Weiterer Vorfall':titles[kind]} onClose={cancel} className="pilot-modal">
    <form autoComplete="off" onSubmit={action.submit(async f=>{
      const get=(name:string)=>String(f.get(name) ?? '').trim()
      const decision=get('decision')
      const backup=()=>new Date(get('backupAt')).toISOString()
      switch(dialog.kind){
        case 'new':case 'plan': return submit({kind:dialog.kind,value:readPlan(f)})
        case 'backup': return submit({kind:dialog.kind,backupAt:backup(),evidence:get('evidence')})
        case 'start': return submit({kind:dialog.kind,decision,backupAt:backup()})
        case 'daily': return submit({kind:'daily',value:{...dialog.item,note:get('note'),ok:get('ok')==='yes'}})
        case 'stop': return submit({kind:dialog.kind,reason:get('reason') as IncidentKind,note:get('note')})
        case 'resume': return submit({kind:dialog.kind,decision,backupAt:backup(),cause:get('cause'),reconciliation:get('reconciliation'),retest:get('retest')})
        case 'close': return submit({kind:dialog.kind,decision,handover:get('handover')})
      }
    })}>
      {kind==='new'||kind==='plan'
        ? <PlanFields state={state} me={kind==='plan'?state.run!.ownerId:me} plan={kind==='plan'?state.run?.plan:undefined}/>
        : <><DecisionFields dialog={dialog} state={state}/><small>Keine Patientenangaben oder Zugangsdaten eintragen.</small></>}
      <Actions action={action} onClose={cancel} label={additional?'Vorfall speichern':labels[kind]}/>
    </form>
  </Modal>
}
