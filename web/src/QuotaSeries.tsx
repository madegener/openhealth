import { useEffect, useRef, useState } from 'react'
import { QuotaDraftRecovery, useQuotaDraft } from './QuotaDraft'
import {
  AlertCircle, CalendarClock, Check, ChevronDown, ClipboardList, FileCheck2, FilePenLine, FileText,
  LockKeyhole, NotebookPen, Plus, RefreshCw, SlidersHorizontal,
} from 'lucide-react'
import { can } from '../../shared/access'
import { calendarDate } from '../../shared/dates'
import { quotaLowThreshold } from '../../shared/quota-board'
import type { ModuleEntry, ModuleForm, ModuleInfo } from '../../shared/modules'
import { formPermission } from '../../shared/permissions'
import { applicationSummary, quotaAdminForms, quotaClinicalForms, quotaReadRequirements, quotaSummary } from '../../shared/quota'
import type { Patient, User } from '../../shared/types'
import { Actions, api, Empty, formatTimestamp, fullName, Loading, Modal, padDate, useAction, useQuery } from './common'
import { RecordHistory, useAmendments } from './RecordHistory'
import './quota.css'

type Props = {me:User, module:ModuleInfo, patient:Patient, initialCase?:string, initialAction?:'decision'|'session'|'report'}
type Changes = ReturnType<typeof useAmendments>
const actions = {
  applications:['Antrag anlegen','Antrag speichern','Antrag gespeichert'],
  decision:['Antragsstand ändern','Stand speichern','Antragsstand gespeichert'],
  quota:['Serie starten','Kontingent speichern','Serie angelegt'],
  adjustment:['Kontingent ändern','Änderung speichern','Kontingent geändert'],
  session:['Sitzung dokumentieren','Sitzung speichern','Sitzung gespeichert'],
  report:['Bericht erstellen','Bericht speichern','Bericht gespeichert'],
  finish:['Serie abschließen','Abschluss bestätigen','Serie abgeschlossen'],
  stop:['Serie abbrechen','Abbruch bestätigen','Serie abgebrochen'],
}
type Action = keyof typeof actions

// Keep the application and its approved series together. Pre-upgrade quotas
// have no application, so remain individually selectable by their own id.
function currentCase(root:ModuleEntry, entries:ModuleEntry[]) {
  const application=root.formId==='applications' ? applicationSummary(root,entries) : undefined
  const quota=application ? entries.find(e=>e.id===application.quotaId) : root
  const summary=quota && quotaSummary(quota,entries)
  const related=quota ? entries.filter(e=>e.values.quota===quota.id) : []
  const administration=entries.filter(e=>e.id===root.id || e.values.application===root.id ||
    (quota && e.formId==='adjustment' && e.values.quota===quota.id))
  const treatment=related.filter(e=>quotaClinicalForms.includes(e.formId))
  // The entries endpoint orders by insertion, newest first. Adjustments,
  // sessions and later reports invalidate the previous final report.
  const latest=related[0]
  const finalReport=latest?.formId==='report' && latest.values.kind==='Abschlussbericht' ? latest : undefined
  return {root,application,quota,summary,administration,treatment,finalReport}
}
type Case = ReturnType<typeof currentCase>

function description(entry:ModuleEntry) {
  return [entry.values.name,padDate(String(entry.values.date)),entry.id.slice(0,8)].join(' · ')
}

function units(module:ModuleInfo, count:number) {
  const unit=module.quotaSeries!.unit
  return count+' '+(unit==='Einheit' && count!==1 ? 'Einheiten' : unit)
}

function nextStep({application,quota,summary,finalReport}:Case,clinical:boolean) {
  switch(application?.stage) {
    case 'In Vorbereitung': return 'Einreichung dokumentieren'
    case 'Eingereicht': return 'Entscheidung erfassen'
    case 'Abgelehnt': return 'Antrag abgelehnt'
  }
  if(!quota) return 'Bewilligtes Kontingent anlegen'
  if(!clinical || summary?.status!=='Offen') return
  if(summary.remaining<0) return 'Verbrauch und Bewilligung abgleichen'
  if(finalReport && summary.sessions) return 'Abschluss prüfen'
  if(!summary.remaining) return 'Kontingent prüfen oder Abschlussbericht erstellen'
  return summary.sessions ? 'Sitzung oder Bericht dokumentieren' : 'Erste Sitzung dokumentieren'
}

function CasePlan({record,clinical,module}:{record:Case,clinical:boolean,module:ModuleInfo}) {
  const {application,summary,quota}=record
  const today=calendarDate()
  // The office may not know whether a quota has been closed. Never infer a
  // pending obligation from the initial review date with incomplete access.
  const due=quota ? (clinical ? summary?.reviewOn : undefined) : application?.followUp
  const reminder=due && (due===today?'Heute fällig':due<today?'Überfällig':'Vorgemerkt')
  const remaining=clinical && summary?.status==='Offen' ? summary.remaining : undefined
  const next=nextStep(record,clinical)
  const low=remaining!==undefined && remaining>0 && remaining<=quotaLowThreshold
  if(!next && !due && !low) return null
  return <div className="quota-plan" role="group" aria-label="Fallübersicht">
    {next && <div>
      <small>{application?.stage==='Abgelehnt'?'Ergebnis':'Nächster Schritt'}</small>
      <b>{next}</b>
    </div>}
    {due && <div className={'quota-due'+(due<=today?' urgent':'')}>
      <small><CalendarClock size={15}/>{quota?'Kontingentprüfung':'Wiedervorlage'}</small>
      <b>{padDate(due)} · {reminder}</b>
    </div>}
    {low && <div className="quota-low urgent">
      <small><AlertCircle size={15}/>Geringer Rest</small>
      <b>Nur noch {units(module,remaining)}</b>
    </div>}
  </div>
}

export function QuotaSeries(props:Props) {
  const {me,module,patient,initialCase}=props
  const allowed=quotaClinicalForms.filter(form=>can(me,formPermission(module.id,form,'read')))
  const clinical=allowed.length===quotaClinicalForms.length
  // Drop edit state and confidential responses on record or scope change.
  return <Workspace key={[patient.id,module.id,module.version,me.id,initialCase,...allowed].join('/')} {...props} clinical={clinical}/>
}

function Workspace(props:Props & {clinical:boolean}) {
  const [picked,select]=useState(props.initialCase)
  const [notice,notify]=useState('')
  const [revision,reload]=useState(0)
  function refresh(id?:string,message='') {
    select(id)
    notify(message)
    reload(n=>n+1)
  }
  // A new snapshot clears stale actions until entries and amendments reload.
  return <Snapshot key={revision} {...props} initialAction={revision===0 ? props.initialAction : undefined} picked={picked} notice={notice}
    select={id=>{select(id);notify('')}} refresh={refresh}/>
}

function Snapshot({me,module,patient,initialCase,initialAction,clinical,picked,notice,select,refresh}:Props & {
  clinical:boolean, picked?:string, notice:string, select:(id:string)=>void, refresh:(id?:string,message?:string)=>void
}) {
  const url='/modules/'+module.id+'/patients/'+patient.id+'/entries'
  const {data,error}=useQuery<ModuleEntry[]>(url)
  const changes=useAmendments(patient,0,module.id)
  const [editor,show]=useState<Action>()
  const ready=data && changes.data
  const entries=data?.filter(e=>can(me,formPermission(module.id,e.formId,'read'))) ?? []
  const roots=entries.filter(e=>e.formId==='applications' || (e.formId==='quota' && !e.values.application))
  const selected=picked!==undefined ? roots.find(e=>e.id===picked) : roots[0]
  const record=selected && currentCase(selected,entries)
  const {quota,summary,application}=record ?? {}
  const active=clinical && summary?.status==='Offen'
  const write=(form:string)=>can(me,'core.records.write') && module.permissions.includes('entries:write') &&
    can(me,formPermission(module.id,form,'write')) && quotaReadRequirements(form).every(id=>can(me,formPermission(module.id,id,'read')))
  const pending=useRef(initialAction)
  useEffect(()=>{
    if (!pending.current || !ready) return
    const action=pending.current
    pending.current=undefined
    if (!write(action)) return
    if (action==='decision' ? application?.followUp && application.followUp<=calendarDate() :
      active && (action==='report' || summary.remaining>0)) show(action)
  },[ready,application,active,summary,write])
  const history={module,patient,changes,write,saved:()=>refresh(selected?.id,'Änderung gespeichert')}
  return <section className="quota-workspace">
    <div className="section-head">
      <h2>{module.name}</h2>
      <div className="record-buttons">
        {notice && <small className="quota-success" role="status"><Check size={16}/>{notice}</small>}
        <button className="btn square" title="Aktualisieren" aria-label="Anträge aktualisieren" onClick={()=>refresh(picked)}><RefreshCw/></button>
        {ready && write('applications') && <button className={roots.length?'btn':'btn primary'} onClick={()=>show('applications')}>
          <Plus/>{actions.applications[0]}
        </button>}
      </div>
    </div>
    {ready && picked!==undefined && !selected &&
      <p className="quota-missing" role="alert">Der gewählte Fall ist nicht verfügbar. Bitte die Zuordnung und Zugriffsrechte prüfen.</p>}
    {!ready ? <Loading error={error || changes.error}/> : !roots.length ?
      <Empty icon={ClipboardList}>Noch keine Anträge oder Serien für diese Person.</Empty> : <>
      <div className="quota-panel">
        <label>Antrag oder Serie
          <select aria-label="Antrag oder Serie auswählen" value={selected?.id ?? ''} onChange={e=>select(e.target.value)}>
            {!selected && <option value="" disabled>Bitte auswählen</option>}
            {roots.map(entry=><option key={entry.id} value={entry.id}>
              {description(entry)} · {entry.formId==='quota' ? 'Altbestand' : applicationSummary(entry,entries).stage}
            </option>)}
          </select>
        </label>
        {application && <div>
          <small>Antragsstand vom {padDate(application.date)}</small>
          <span className={'chip '+(application.stage==='Bewilligt'?'green':application.stage==='Abgelehnt'?'orange':'blue')}>{application.stage}</span>
        </div>}
        {summary && (clinical ? <div className="quota-meter">
          <div className="quota-row"><b>{summary.used} von {units(module,summary.approved)} genutzt</b>
            <small>{summary.remaining>=0 ? summary.remaining+' übrig' : -summary.remaining+' über Kontingent'}</small>
          </div>
          <progress aria-label="Genutzte Einheiten" max={summary.approved} value={summary.used}/>
        </div> : <div><small>Bewilligt</small><b>{units(module,summary.approved)}</b>
          {quota?.values.reviewOn && <small>Prüfdatum laut Bewilligung · {padDate(String(quota.values.reviewOn))}</small>}
        </div>)}
      </div>
      {record && <CasePlan record={record} clinical={clinical} module={module}/>}
      {!clinical && <p className="quota-note"><LockKeyhole size={15}/>Verwaltungsansicht. Für Verbrauch, vollständigen Verlauf und Kontingentänderungen sind zusätzliche Leserechte erforderlich.</p>}
      {record && selected ? <div key={selected.id} className={'quota-sections'+(clinical && quota?' split':'')}>
        <section>
          <div className="quota-row"><h3>Antrag und Kontingent</h3>
            {application && ['In Vorbereitung','Eingereicht'].includes(application.stage) && write('decision') &&
              <button className="btn primary" onClick={()=>show('decision')}><FilePenLine/>{actions.decision[0]}</button>}
            {application?.stage==='Bewilligt' && !quota && write('quota') &&
              <button className="btn primary" onClick={()=>show('quota')}><Plus/>{actions.quota[0]}</button>}
            {active && write('adjustment') && <button className="btn" onClick={()=>show('adjustment')}><SlidersHorizontal/>{actions.adjustment[0]}</button>}
          </div>
          {quota && <small>{!application && 'Altbestand ohne Antragsbezug · '}{description(quota)}</small>}
          <History {...history} entries={record.administration}/>
        </section>
        {!clinical && record.treatment.length>0 && <section>
          <h3>Freigegebene Behandlungseinträge · Teilansicht</h3>
          <History {...history} entries={record.treatment}/>
        </section>}
        {clinical && quota && summary && <section>
          <div className="quota-row">
            <h3><LockKeyhole size={16}/>Behandlungsverlauf</h3>
            <span className={'chip '+(active?'blue':summary.status==='Abgeschlossen'?'green':'orange')}>{summary.status}</span>
          </div>
          <small>{summary.sessions===1?'1 Sitzung':summary.sessions+' Sitzungen'} · Vertraulich</small>
          {(!active || summary.remaining<=0) && <QuotaDraftRecovery initialAction={quota.id===initialCase?initialAction:undefined} moduleId={module.id} patientId={patient.id}
            quotaId={quota.id} session={write('session')} report={!active && write('report')}/>}
          {active && <>
            <div className="quota-actions">
              {write('session') && summary.remaining>0 && <button className="btn primary" onClick={()=>show('session')}><NotebookPen/>{actions.session[0]}</button>}
              {write('report') && <button className="btn" onClick={()=>show('report')}><FileText/>{actions.report[0]}</button>}
              {write('close') && record.finalReport && summary.sessions>0 && summary.remaining>=0 && <button className="btn" onClick={()=>show('finish')}><FileCheck2/>{actions.finish[0]}</button>}
            </div>
            {summary.remaining===0 && <p className="quota-note">Das Kontingent ist ausgeschöpft.</p>}
            {summary.remaining<0 && <p className="quota-note">Bitte die dokumentierten Einheiten mit dem Kontingent abgleichen.</p>}
            {write('close') && (!record.finalReport || !summary.sessions) &&
              <p className="quota-note">Für den Abschluss sind eine dokumentierte Sitzung und ein aktueller Abschlussbericht erforderlich.</p>}
          </>}
          {record.treatment.length ? <History {...history} entries={record.treatment}/> : <p className="quota-note">Noch keine Sitzungen oder Berichte.</p>}
          {active && write('close') && <button className="link danger quota-stop" onClick={()=>show('stop')}>{actions.stop[0]}</button>}
        </section>}
      </div> : <p role="status">Bitte einen anderen Antrag oder eine Serie wählen.</p>}
    </>}
    {editor && <Editor action={editor} record={editor==='applications'?undefined:record} patient={patient}
      module={module} changes={changes} close={()=>show(undefined)} save={async(formId,values,draftRevision)=>{
        const saved=await api<ModuleEntry>(url,'POST',{formId,values,draftRevision})
        refresh(formId==='applications'?saved.id:selected?.id,actions[editor][2])
      }}/>}
  </section>
}

function EntryValues({entry,form}:{entry:ModuleEntry,form:ModuleForm}) {
  return <dl className="quota-values">{form.fields.map(field=>{
    const value=entry.values[field.id]
    if(value===undefined || ['date','application','quota'].includes(field.id)) return null
    const text=field.type==='reference' ? String(value).slice(0,8) : field.type==='date' ? padDate(String(value)) : value
    return <div key={field.id}><dt>{field.label}</dt><dd className="pre">{text}</dd></div>
  })}</dl>
}

function History({entries,module,patient,write,changes,saved}:Pick<Props,'module'|'patient'> & {
  entries:ModuleEntry[], write:(form:string)=>boolean, changes:Changes, saved:()=>void
}) {
  return <div className="list quota-history">{entries.map(entry=>{
    const form=module.forms.find(f=>f.id===entry.formId)!
    const {values}=entry
    const detail=values.stage ?? values.kind ?? (entry.formId==='session' ? units(module,Number(values.units ?? 1)) :
      entry.formId==='quota' ? units(module,Number(values.units)) : entry.formId==='adjustment' ?
        (Number(values.delta)>0?'+':'')+units(module,Number(values.delta)) : undefined)
    const label=[form.name,detail,padDate(String(values.date))].filter(Boolean).join(' · ')
    const extra=entry.formId==='session' && [values.setting,values.duration && values.duration+' Min.'].filter(Boolean).join(' · ')
    const amendments=changes.forEntry(entry.id)
    return <details key={entry.id}>
      <summary>
        <span><b>{label}</b>
          {extra && <small>{extra}</small>}
          <small>{entry.authorName} · {formatTimestamp(entry.createdAt)}</small>
          {!!amendments.length && <span className="chip blue">{amendments.length===1?'1 Änderung':amendments.length+' Änderungen'}</span>}
        </span>
        <ChevronDown size={16}/>
      </summary>
      <div className="quota-detail">
        <EntryValues entry={entry} form={form}/>
        {entry.formId==='report' && <small>Kennung {entry.id.slice(0,8)}</small>}
        <RecordHistory patient={patient} entry={entry} label={label} moduleId={module.id}
          changes={amendments} writable={write(entry.formId)} saved={saved}/>
      </div>
    </details>
  })}</div>
}

function Review({record,changes,module}:Pick<Props,'module'> & {record:Case,changes:Changes}) {
  const {summary,administration,treatment}=record
  const amended=[...administration,...treatment].filter(e=>changes.forEntry(e.id).length)
  return <section className="wide quota-review">
    {summary && <b>{summary.used} von {units(module,summary.approved)} genutzt · {summary.sessions===1?'1 Sitzung':summary.sessions+' Sitzungen'}</b>}
    {treatment.length>0 && <details>
      <summary>Sitzungen und Berichte ansehen</summary>
      {treatment.map(e=><details key={e.id}>
        <summary>{e.values.kind ?? 'Sitzung · '+units(module,Number(e.values.units ?? 1))} · {padDate(String(e.values.date))} · {e.authorName}</summary>
        <EntryValues entry={e} form={module.forms.find(form=>form.id===e.formId)!}/>
      </details>)}
    </details>}
    {amended.length>0 && <details open>
      <summary>Berichtigungen und Nachträge prüfen</summary>
      {amended.map(e=>changes.forEntry(e.id).map(a=><div key={a.id} className="record-change">
        <small>{module.forms.find(f=>f.id===e.formId)?.name} vom {padDate(String(e.values.date))} · {a.authorName} · {formatTimestamp(a.createdAt)}</small>
        <p className="pre">{a.content}</p>
        <small>Grund · {a.reason}</small>
      </div>))}
    </details>}
  </section>
}

function Editor({action,record,patient,module,changes,save,close}:Pick<Props,'module'|'patient'> & {
  action:Action, record?:Case, changes:Changes, save:(formId:string,values:ModuleEntry['values'],draftRevision?:number)=>Promise<void>, close:()=>void
}) {
  const request=useAction()
  const [dirty,mark]=useState(false)
  const [discard,ask]=useState(false)
  const [delta,change]=useState('')
  const {root,application,quota,summary,finalReport}=record ?? {}
  const target=quota ?? root
  const end=action==='stop' || action==='finish'
  const formId=end?'close':action
  const stages=application?.stage==='In Vorbereitung'?['Eingereicht']:['Bewilligt','Abgelehnt']
  const administrative=quotaAdminForms.includes(formId)
  const draft=useQuotaDraft(module.id,patient.id,quota?.id,formId)
  const fields=module.forms.find(form=>form.id===formId)?.fields ?? []
  const has=(id:string)=>fields.some(field=>field.id===id)
  const duration=fields.find(field=>field.id==='duration')
  const setting=fields.find(field=>field.id==='setting')
  const [stage,setStage]=useState(action==='applications'?'In Vorbereitung':stages.length===1 ? stages[0] : '')
  const [day,setDay]=useState(()=>calendarDate())
  const followUp=has('followUp') && ['In Vorbereitung','Eingereicht'].includes(stage)
  function cancel() {
    if (request.busy) return
    if (draft.cancel(close)) return
    if (dirty && !discard) return ask(true)
    close()
  }
  return <Modal title={actions[action][0]} onClose={cancel} className="quota-editor">
    <form ref={draft.ref} className="form-grid" autoComplete="off" inert={request.busy || draft.loading}
      onChange={()=>{draft.changed();mark(true);ask(false)}}
      onSubmit={request.submit(async data=>{
        const values:ModuleEntry['values']={}
        for (const [field,raw] of data) {
          const value=String(raw).trim()
          if (value) values[field]=fields.some(f=>f.type==='number' && f.id===field) ? Number(value) : value
        }
        if (action==='adjustment' && !values.delta) throw new Error('Bitte eine Erhöhung oder Kürzung eingeben.')
        if (root && (action==='decision' || action==='quota')) values.application=root.id
        if (quota) values.quota=quota.id
        if (end) values.kind=action==='finish'?'Abgeschlossen':'Abgebrochen'
        if (action==='finish' && finalReport) values.report=finalReport.id
        await save(formId,values,await draft.flush())
      })}>
      <div className="wide quota-identity">
        <b>{fullName(patient)} · {padDate(patient.birthDate)}</b>
        {target && <small>{description(target)}</small>}
        {summary && <small>{units(module,summary.approved)} bewilligt · {summary.remaining} übrig</small>}
        {application && !quota && <small>{application.stage} · {padDate(application.date)}</small>}
      </div>
      {draft.panel}
      {administrative && <small className="wide">Diese Angaben sind in der Verwaltung sichtbar. Bitte keine Behandlungsinhalte eintragen.</small>}
      {action==='applications' && <label className="wide">Verfahren<input name="name" required data-focus maxLength={500}/></label>}
      {action==='quota' && <label className="wide">Art der Therapie<input name="name" required maxLength={500} defaultValue={root?.values.name}/></label>}
      {record && (action==='report' || end) && <Review record={record} module={module} changes={changes}/>}
      <label className={end?'wide':''}>Datum<input type="date" name="date" required min={summary?.lastDate ?? application?.date ?? '0001-01-01'}
        max={calendarDate()} defaultValue={calendarDate()} onChange={event=>setDay(event.target.value)}/></label>
      {action==='applications' && <label>Bearbeitungsstand
        <select name="stage" required onChange={event=>setStage(event.target.value)}>
          <option>In Vorbereitung</option><option>Eingereicht</option><option>Bewilligt</option><option>Abgelehnt</option>
        </select>
      </label>}
      {action==='decision' && <label>Neuer Stand
        <select name="stage" required data-focus defaultValue={stages.length===1?stages[0]:''} onChange={event=>setStage(event.target.value)}>
          {stages.length>1 && <option value="" disabled>Bitte wählen</option>}
          {stages.map(stage=><option key={stage}>{stage}</option>)}
        </select>
      </label>}
      {action==='quota' && <label>Bewilligte Einheiten<input type="number" step={1} min={1} max={999} name="units" required data-focus/></label>}
      {followUp && <label className="wide">Wiedervorlage (optional)
        <input name="followUp" type="date" min={day} max="9999-12-31"/>
        {action==='decision' && application?.followUp && <small>Bisher {padDate(application.followUp)}. Leer lassen, um die bisherige Wiedervorlage zu beenden.</small>}
      </label>}
      {action==='quota' && has('reviewOn') && <label className="wide">Kontingentprüfung (optional)
        <input name="reviewOn" type="date" min={day} max="9999-12-31"/>
      </label>}
      {administrative && action!=='adjustment' &&
        <label className="wide">Notizen (optional)<textarea name="notes" rows={3} maxLength={10000}/></label>}
      {action==='adjustment' && summary && <>
        <label>Änderung in Einheiten<input type="number" name="delta" required data-focus value={delta}
          min={Math.max(1,summary.used)-summary.approved} max={999-summary.approved} step={1} onChange={e=>change(e.target.value)}/></label>
        <small className="wide" role="status">Für Kürzungen ein Minus voranstellen. {delta && Number.isInteger(Number(delta)) &&
          'Neues Kontingent · '+units(module,summary.approved+Number(delta))}</small>
        <label className="wide">Begründung<textarea name="reason" rows={3} maxLength={10000} required/></label>
      </>}
      {action==='session' && summary && <>
        <label>Einheiten<input name="units" type="number" required min={1} max={summary.remaining} step={1} defaultValue={1}/></label>
        {duration?.type==='number' && <label>Dauer in Minuten (optional)
          <input name="duration" type="number" step={1} min={duration.min ?? 1} max={duration.max ?? 480} placeholder="1 bis 480"/>
        </label>}
        {setting?.type==='select' && <label>Gesprächsform (optional)
          <select name="setting"><option value="">Keine Angabe</option>
            {setting.options.map(option=><option key={option}>{option}</option>)}
          </select>
        </label>}
        {has('goal') && <label className="wide">Sitzungsziel (optional)
          <textarea name="goal" maxLength={10000} rows={2}/>
        </label>}
        {has('methods') && <label className="wide">Interventionen (optional)
          <textarea name="methods" maxLength={10000} rows={2}/>
        </label>}
        <label className="wide">Sitzungsdokumentation<textarea name="report" maxLength={10000} required rows={5} data-focus/></label>
        <label className="wide">Vereinbarungen (optional)<textarea name="next" maxLength={10000} rows={2}/></label>
      </>}
      {action==='report' && <>
        <label>Berichtsart<select name="kind" required data-focus>
          <option>Zwischenbericht</option><option>Abschlussbericht</option>
        </select></label>
        <label className="wide">Berichtstext<textarea name="notes" maxLength={10000} required rows={6}/></label>
      </>}
      {action==='finish' && finalReport && <div className="wide quota-review">
        <b>Abschlussbericht vom {padDate(String(finalReport.values.date))} · {finalReport.id.slice(0,8)}</b>
        <p className="pre">{finalReport.values.notes}</p>
        <small>{finalReport.authorName} · {formatTimestamp(finalReport.createdAt)}</small>
      </div>}
      {end && <>
        {action==='stop' ? <label className="wide">Abbruchgrund<textarea name="reason" rows={3} required maxLength={10000}/></label> :
          summary && summary.remaining>0 && <label className="wide">Begründung<textarea name="reason" required rows={3} maxLength={10000}
            placeholder="Warum bleiben bewilligte Einheiten ungenutzt?"/></label>}
        <small className="wide">Nach dem Beenden bleiben Berichtigungen und Nachträge möglich. Es wird nichts versendet.</small>
        <label className="wide checkbox"><input type="checkbox" required/>{action==='finish'?'Bericht und Einheiten geprüft':'Abbruch geprüft'}</label>
      </>}
      {discard && <div role="alert" className="wide error">Eingaben verwerfen? Zum Verwerfen erneut abbrechen.</div>}
      <Actions action={request} label={actions[action][1]} onClose={cancel}/>
    </form>
  </Modal>
}
