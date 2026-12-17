import {isRemedies} from '../../shared/remedies'
import {invoiceText} from '../../shared/billing.js'
import { lazy, Suspense, useState } from 'react'
import { ClipboardList, Download, Plus } from 'lucide-react'
import type { ArchivedModule, ModuleEntry, ModuleField, ModuleForm, ModuleInfo, NewModuleEntry } from '../../shared/modules'
import { can } from '../../shared/access'
import { formPermission } from '../../shared/permissions'
import { quotaAdminForms, quotaSummary } from '../../shared/quota'
import { goalForms } from '../../shared/goals'
import { GoalHistory, type GoalInput } from './GoalHistory'
import { isSpeech, speechForms } from '../../shared/speech'
import { SpeechPlans } from './SpeechPlans'
import { Reservations } from './Reservations'
import { QuotaSeries } from './QuotaSeries'
import { RecordHistory, useAmendments } from './RecordHistory'
import type { Patient, User } from '../../shared/types'
import { Actions, api, Avatar, Empty, ErrorBox, saveFile, formatTimestamp, fullName, Loading, Modal, padDate, useAction, useQuery } from './common'
import './module.css'
const DmpLab=lazy(()=>import('./DmpLab'))

const Hmv=lazy(()=>import('./hmv/Hmv'))
const Remedies=lazy(()=>import('./Remedies').then(m=>({default:m.Remedies})))

interface Props { me: User, module: ModuleInfo, patient: Patient }

function referenceCounts(entries: ModuleEntry[], forms: Map<string, ModuleForm>) {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    for (const field of forms.get(entry.formId)!.fields) {
      if (field.type !== 'reference' || !entry.values[field.id]) continue
      const key = [entry.values[field.id], entry.formId, field.id].join('/')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return counts
}

export function ModuleTab({module, patient, me, initialCase, initialAction, goalId}: Props & {
  initialCase?:string,initialAction?:'decision'|'session'|'report',goalId?:string
}) {
  // Drafts, reference choices and query results belong to a single record.
  const key=module.id+'/'+module.version+'/'+patient.id
  const read=(form:string)=>can(me,formPermission(module.id,form,'read'))
  if(module.reservations && read('booking') && !can(me,'core.records.read')) {
    return <Reservations key={key} me={me} module={module} patient={patient} entries={[]} saved={()=>{}}/>
  }
  if (module.id==='hmv'&&read('prescription')) return <Suspense fallback={<Loading/>}><Hmv key={key} me={me} patient={patient}/></Suspense>
  if (isRemedies(module)) return <Suspense fallback={<Loading/>}><Remedies key={key} me={me} patient={patient}/></Suspense>
  if (module.quotaSeries && quotaAdminForms.every(read)) {
    return <QuotaSeries initialCase={initialCase} initialAction={initialAction} key={key} me={me} module={module} patient={patient}/>
  }
  return <ModuleRecord me={me} key={key+'/'+(goalId??'')} goalId={goalId} module={module} patient={patient}/>
}

export function ModuleArchive({patient,me,modules}:{patient:Patient,me:User,modules:ModuleInfo[]}) {
  const action=useAction()
  const [archive,show]=useState<ArchivedModule>()
  if(archive) return <>
    <div className="section-head">
      <small role="status">Archiv · Version {archive.manifest.version} · Nur lesen · {archive.entries.length} Einträge</small>
      <button className="btn" onClick={()=>show(undefined)}>Archiv schließen</button>
    </div>
    <ModuleRecord me={me} patient={patient} module={{...archive.manifest,installed:true,active:false}} archive={archive}/>
  </>
  return <section className="card">
    <h3>Inaktive Module</h3>
    <p>Lesen Sie die Originaleinträge und Nachträge dieser Akte. Modul, Akte, Anlass und Zugriff werden protokolliert.</p>
    <form className="form-grid archive-access" onSubmit={action.submit(async data=>{
      const path='/modules/'+data.get('module')+'/patients/'+patient.id+'/archive?purpose='+data.get('purpose')
      show(await api<ArchivedModule>(path))
    })}>
      <label>Archiviertes Modul<select name="module" disabled={action.busy} required>
        {modules.map(m=><option key={m.id} value={m.id}>{m.name} · {m.id}</option>)}
      </select></label>
      <label>Anlass<select name="purpose" disabled={action.busy} required defaultValue="">
        <option value="" disabled>Bitte wählen</option>
        <option value="review">Aktenabgleich</option>
        <option value="treatment">Weiterbehandlung</option>
        <option value="inquiry">Auskunft</option>
      </select></label>
      <ErrorBox message={action.error}/>
      <footer className="wide"><button className="btn primary" disabled={action.busy}>Archiv öffnen</button></footer>
    </form>
  </section>
}

function ModuleRecord({module, patient, me, archive, goalId}: Props & {archive?:ArchivedModule,goalId?:string}) {
  const output = useAction()
  const exportForm = (formId:string, entry?:string)=>output.run(async()=>{
    const path='/modules/'+module.id+'/patients/'+patient.id+'/forms/'+formId+'/export'
    const {text}=await api<{text:string}>(path+(entry?'?entry='+entry:''))
    saveFile(new Blob([text],{type:entry?'message/rfc822':'text/csv;charset=utf-8'}),formId+(entry?'.eml':'.csv'))
  })
  const [form, setForm] = useState<ModuleForm>()
  const [lab,showLab] = useState(false)
  const [selectedGoal,selectGoal]=useState(goalId)
  const [goalInput,setGoalInput]=useState<GoalInput>()
  const [revision, setRevision] = useState(0)
  const read = module.permissions.includes('entries:read')
  const write = !archive && !module.series && !module.quotaSeries && can(me,'core.records.write') && module.permissions.includes('entries:write')
  const fullGoals=(module.goalSeries || module.upgrade?.goalSeries) && goalForms.every(id=>can(me,formPermission(module.id,id,'read')))
  const writable=(id:string)=>write && !(module.reservations && id==='booking') && (!module.goalSeries || fullGoals===true || id==='assessment') &&
    (!module.invoicing || id==='service') && can(me,formPermission(module.id,id,'write'))
  const allowExport = !archive && can(me,'core.export.run')
  const url = '/modules/' + module.id + '/patients/' + patient.id + '/entries'
  const query = useQuery<ModuleEntry[]>(read && !archive ? url : null, revision)
  const data = archive?.entries ?? query.data
  const error = query.error
  const changes = useAmendments(patient,revision,module.id,archive?.amendments)
  if (read && (!data || !changes.data)) return <Loading error={error || changes.error}/>

  const entries = data ?? []
  const forms = new Map(module.forms.map(item => [item.id, item]))
  const counts = referenceCounts(entries, forms)
  // Distinguish series even when users give them identical titles and dates.
  const ordinals = new Map<string, number>()
  const targets = new Set(module.forms.flatMap(item => item.fields.flatMap(f => f.type === 'reference' ? [f.formId] : [])))
  for (const id of targets) {
    const records = entries.filter(e => e.formId === id)
    if (records.length > 1) records.forEach((e, i) => ordinals.set(e.id, records.length - i))
  }
  const labels = new Map(entries.map(entry => {
    const source = forms.get(entry.formId)!
    const first = source.fields[0]
    const value = entry.values[first.id]
    const name = value === undefined || first.type === 'reference' ? source.name
      : first.type === 'date' ? padDate(String(value)) : String(value).slice(0, 100)
    const date = source.fields.find(field => field.type === 'date' && entry.values[field.id])
    const detail = date && date !== first ? padDate(String(entry.values[date.id])) : formatTimestamp(entry.createdAt)
    const prefix = ordinals.has(entry.id) ? '#' + ordinals.get(entry.id) + ' · ' : ''
    return [entry.id, prefix + name + ' · ' + detail]
  }))
  const speech=isSpeech(module)
  const speechRead=(id:string)=>can(me,formPermission(module.id,id,'read'))
  const openGoals=speech ? entries.filter(e=>e.formId==='goal' && !entries.some(p=>p.formId==='plan' && p.values.goal===e.id)) : []
  const available = module.reservations ? [] : module.forms.filter(item => writable(item.id) && (!speech || item.id!=='plan' || openGoals.length) &&
    (!module.goalSeries || ['assessment','goal'].includes(item.id)) && item.fields.every(field =>
    field.type !== 'reference' || !field.required || entries.some(entry => entry.formId === field.formId)
  ))

  return <section className={'module-record'+(speech?' speech-mode':'')}>
    <div className="section-head">
      <h2>{module.name}</h2>
      <div className="module-buttons">
        {!archive && available.some(f=>(module.id==='general-practice' && f.id==='dmp') ||
          (module.id==='family-care' && f.id==='programme')) &&
          <button type="button" className="btn" onClick={()=>showLab(true)}>DMP &amp; eHKS · Prüflabor</button>}
        {allowExport && module.forms.filter(f=>f.output?.kind==='csv' && entries.some(e=>e.formId===f.id)).map(f=>
          <button type="button" className="btn" key={f.id} onClick={()=>exportForm(f.id)} disabled={output.busy}><Download/>CSV mit Summe</button>)}
        {available.map((item, index) => <button key={item.id} className={index === available.length - 1 ? 'btn primary' : 'btn'}
          onClick={() => setForm(item)}><Plus/>{module.goalSeries && item.id==='goal'?'Erstziel':item.name}</button>)}
      </div>
    </div>
    <ErrorBox message={output.error}/>
    {lab && <Modal title="Übungsbereich" className="dmp-dialog" onClose={()=>showLab(false)}>
      <Suspense fallback={<Loading/>}><DmpLab/></Suspense>
    </Modal>}
    {module.reservations && !archive && can(me,formPermission(module.id,'booking','read')) &&
      <Reservations me={me} module={module} patient={patient} entries={entries} saved={()=>setRevision(n=>n+1)}/>}
    {speech && !archive && speechRead('goal') && speechRead('plan') &&
      <SpeechPlans entries={entries} labels={labels} full={speechForms.every(speechRead)}
        writable={writable} allowExport={allowExport} url={'/modules/'+module.id+'/patients/'+patient.id}
        saved={()=>setRevision(n=>n+1)} amended={id=>changes.forEntry(id).length>0}/>}
    {module.goalSeries && !fullGoals && <p className="hint">Teilansicht der freigegebenen Einträge. Für den Zielverlauf fehlen Leserechte.</p>}
    {module.upgrade?.goalSeries && <p className="hint">Für verbindliche Zielverknüpfungen und fällige Auswertungen bitte das Modul aktualisieren.</p>}
    {fullGoals && <GoalHistory entries={entries} labels={labels} selected={selectedGoal} select={selectGoal}
      refresh={archive?undefined:()=>setRevision(r=>r+1)} amended={id=>changes.forEntry(id).length>0}
      writable={id=>!!module.goalSeries && writable(id)}
      edit={input=>{setGoalInput(input);setForm(forms.get(input.form))}}/>}
    {!archive && module.quotaSeries && <p className="hint">Teilansicht der freigegebenen Formulare. Für die Bearbeitung und den Kontingentabgleich fehlen Leserechte.</p>}
    {!archive && module.series && <p className="hint">Teilansicht der freigegebenen Einträge. Für die Serienübersicht und den Abgleich werden weitere Rechte benötigt.</p>}
    {!archive && module.forms.some(f=>f.output) && <p className="hint">{module.description} Heruntergeladene Dateien sind unverschlüsselt.</p>}
    {!read && <p role="status">{revision ? 'Eintrag gespeichert. ' : ''}Dieses Modul hat keinen Lesezugriff.</p>}
    {read && !entries.length && <Empty icon={ClipboardList}>
      Noch keine Einträge für {fullName(patient)}.
      {available.length === 1 && module.forms.length > 1 && <small>Beginnen Sie mit „{available[0].name}“.</small>}
    </Empty>}
    {entries.map(entry => {
      const source = forms.get(entry.formId)!
      const summary=archive && module.quotaSeries && entry.formId==='quota' ? quotaSummary(entry,entries) : undefined
      return <article className="card module-entry" key={entry.id} tabIndex={-1} id={'module-entry-' + entry.id}>
        <header>
          <h3>{source.name}{ordinals.has(entry.id) && ' #' + ordinals.get(entry.id)}</h3>
          {source.output?.kind==='mail' && allowExport && <button className="btn" type="button" disabled={output.busy}
            onClick={()=>exportForm(entry.formId,entry.id)}><Download/>Entwurf (.eml)</button>}
          <small>{entry.authorName} · {formatTimestamp(entry.createdAt)}</small>
        </header>
        {summary && <p>{summary.status} · {summary.used} von {summary.approved} Einheiten genutzt · {summary.sessions} Sitzungen</p>}
        <dl>{source.fields.map(field => {
          const value = entry.values[field.id]
          if (value === undefined) return null
          const count = !module.series && !module.quotaSeries && field.type === 'number' && field.count && can(me,formPermission(module.id,field.count.formId,'read'))
            ? counts.get([entry.id, field.count.formId, field.count.fieldId].join('/')) ?? 0 : undefined
          return <div key={field.id} className={field.type === 'textarea' ? 'wide' : ''}>
            <dt>{field.label}</dt>
            <dd>{field.type === 'reference' ? (labels.has(String(value)) ? <button className="link" type="button"
              onClick={() => document.getElementById('module-entry-' + value)?.focus()}>{labels.get(String(value))}</button>
              : 'Verknüpfter Eintrag nicht einsehbar')
              : count !== undefined ? <>{count} von {value} dokumentiert
                <progress aria-label={field.label} value={count} max={Number(value)}/></>
              : module.invoicing && field.id==='data' ? invoiceText(String(value))
              : field.type === 'date' ? padDate(String(value)) : value}</dd>
          </div>
        })}</dl>
        <RecordHistory patient={patient} entry={entry} moduleId={module.id} label={source.name}
          changes={changes.forEntry(entry.id)} writable={writable(entry.formId)}
          saved={()=>setRevision(n=>n+1)}/>
      </article>
    })}
    {form && <EntryEditor form={form} entries={speech && form.id==='plan'?openGoals:entries} labels={labels} patient={patient} goalInput={goalInput}
      firstGoal={!!module.goalSeries && form.id==='goal' && !goalInput}
      close={() => {setForm(undefined);setGoalInput(undefined)}}
      save={async input => {
        const saved=await api<ModuleEntry>(url, 'POST', input)
        if (module.goalSeries && form.id==='goal') selectGoal(saved.id)
        setGoalInput(undefined)
        setForm(undefined)
        setRevision(r => r + 1)
      }}/>}
  </section>
}

interface Options { entries: ModuleEntry[], labels: Map<string, string> }

function EntryEditor({form, entries, labels, patient, close, save, firstGoal, goalInput}: Options & {
  form: ModuleForm, patient: Patient, close: () => void, save: (input: NewModuleEntry) => Promise<void>,
  firstGoal:boolean, goalInput?:GoalInput,
}) {
  const action = useAction()
  const cancel = () => { if (!action.busy) close() }
  function submit(data: FormData) {
    const values: NewModuleEntry['values'] = firstGoal ? {kind:'Erstziel'} : {...goalInput?.values}
    for (const field of fields) {
      const value = String(data.get('field-' + field.id) ?? '').trim()
      if (value) values[field.id] = field.type === 'number' ? Number(value) : value
    }
    return save({formId: form.id, values})
  }
  const fields=form.fields.filter(field=>!(firstGoal && (field.id==='previous' || field.id==='kind')) &&
    !Object.hasOwn(goalInput?.values??{},field.id))
  const current=goalInput?.context
  return <Modal title={firstGoal?'Erstziel':form.name} onClose={cancel}>
    <form className="form-grid" autoComplete="off" onSubmit={action.submit(submit)}>
      <div className="wide name"><Avatar name={fullName(patient)}/>{fullName(patient)} · {padDate(patient.birthDate)}</div>
      {current && <div className="wide goal-context">
        <strong>{form.id==='goal'?'Bisheriges Ziel':'Ziel'} · {labels.get(current.goal.id)}</strong>
        <span>Kriterium · {current.goal.values.criterion}</span>
        {current.latestSession && <span>Maßnahme · {labels.get(current.latestSession.id)}</span>}
        {current.latestEvaluation && <span>Zielabgleich · {labels.get(current.latestEvaluation.id)}</span>}
      </div>}
      {fields.map((field, index) => <label key={field.id}
        className={field.type === 'date' || field.type === 'number' ? '' : 'wide'}>
        {field.label}{!field.required && ' (optional)'}
        <Field field={current && form.id==='goal' && field.id==='kind' && field.type==='select'
          ? {...field,options:field.options.filter(kind=>kind!=='Erstziel')} : field} focus={index === 0} entries={entries} labels={labels}/>
      </label>)}
      <small className="wide">Gespeicherte Einträge bleiben unverändert. Ergänzungen können als neuer Eintrag erfasst werden.</small>
      <Actions action={action} onClose={cancel} label="Eintrag speichern"/>
    </form>
  </Modal>
}

function Field({field, focus, entries, labels}: Options & {field: ModuleField, focus: boolean}) {
  const props = { name: 'field-' + field.id, required: field.required, 'data-focus': focus || undefined }
  switch (field.type) {
    case 'text': return <input {...props} maxLength={500}/>
    case 'textarea': return <textarea {...props} rows={3} maxLength={10000}/>
    case 'date': return <input {...props} type="date" min="0001-01-01" max="9999-12-31"/>
    case 'number': return <input {...props} type="number" step={1} min={field.min} max={field.max}/>
    case 'select':
    case 'reference':
      return <select {...props} defaultValue="">
        <option value="">{field.required ? 'Bitte auswählen' : 'Keine Angabe'}</option>
        {field.type === 'select'
          ? field.options.map(option => <option key={option}>{option}</option>)
          : entries.filter(e => e.formId === field.formId).map(e => <option key={e.id} value={e.id}>{labels.get(e.id)}</option>)}
      </select>
  }
}
