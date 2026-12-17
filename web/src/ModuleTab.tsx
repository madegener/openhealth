import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Progress } from '@/components/ui/feedback'
import { Form, Label } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/native-select'
import {isRemedies} from '../../shared/remedies'
import {invoiceText} from '../../shared/billing.js'
import { lazy, Suspense, useState } from 'react'
import { ClipboardList, Download, Plus } from 'lucide-react'
import type { ArchivedModule, ModuleEntry, ModuleForm, ModuleInfo } from '../../shared/modules'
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
import { api, Empty, ErrorBox, saveFile, formatTimestamp, fullName, Loading, Modal, padDate, useAction, useQuery } from './common'
import './module.css'
const EntryEditor=lazy(()=>import('./ModuleEntryEditor'))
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
    <SectionHeader>
      <small role="status">Archiv · Version {archive.manifest.version} · Nur lesen · {archive.entries.length} Einträge</small>
      <Button variant="outline" onPress={()=>show(undefined)}>Archiv schließen</Button>
    </SectionHeader>
    <ModuleRecord me={me} patient={patient} module={{...archive.manifest,installed:true,active:false}} archive={archive}/>
  </>
  return <Card as="section">
    <h3>Inaktive Module</h3>
    <p>Lesen Sie die Originaleinträge und Nachträge dieser Akte. Modul, Akte, Anlass und Zugriff werden protokolliert.</p>
    <Form layout="grid" className="archive-access" onSubmit={action.submit(async data=>{
      const path='/modules/'+data.get('module')+'/patients/'+patient.id+'/archive?purpose='+data.get('purpose')
      show(await api<ArchivedModule>(path))
    })}>
      <Label>Archiviertes Modul<NativeSelect name="module" disabled={action.busy} required>
        {modules.map(m=><option key={m.id} value={m.id}>{m.name} · {m.id}</option>)}
      </NativeSelect></Label>
      <Label>Anlass<NativeSelect name="purpose" disabled={action.busy} required defaultValue="">
        <option value="" disabled>Bitte wählen</option>
        <option value="review">Aktenabgleich</option>
        <option value="treatment">Weiterbehandlung</option>
        <option value="inquiry">Auskunft</option>
      </NativeSelect></Label>
      <ErrorBox message={action.error}/>
      <footer className="wide"><Button type="submit" isDisabled={action.busy}>Archiv öffnen</Button></footer>
    </Form>
  </Card>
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
    <SectionHeader>
      <h2>{module.name}</h2>
      <div className="module-buttons">
        {!archive && available.some(f=>(module.id==='general-practice' && f.id==='dmp') ||
          (module.id==='family-care' && f.id==='programme')) &&
          <Button variant="outline" type="button" onPress={()=>showLab(true)}>DMP &amp; eHKS · Prüflabor</Button>}
        {allowExport && module.forms.filter(f=>f.output?.kind==='csv' && entries.some(e=>e.formId===f.id)).map(f=>
          <Button variant="outline" type="button" key={f.id} onPress={()=>exportForm(f.id)} isDisabled={output.busy}><Download/>CSV mit Summe</Button>)}
        {available.map((item, index) => <Button key={item.id} variant={index === available.length - 1 ? 'default' : 'outline'}
          onPress={() => setForm(item)}><Plus/>{module.goalSeries && item.id==='goal'?'Erstziel':item.name}</Button>)}
      </div>
    </SectionHeader>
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
      return <Card as="article" className="module-entry" key={entry.id} tabIndex={-1} id={'module-entry-' + entry.id}>
        <header>
          <h3>{source.name}{ordinals.has(entry.id) && ' #' + ordinals.get(entry.id)}</h3>
          {source.output?.kind==='mail' && allowExport && <Button variant="outline" type="button" isDisabled={output.busy}
            onPress={()=>exportForm(entry.formId,entry.id)}><Download/>Entwurf (.eml)</Button>}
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
            <dd>{field.type === 'reference' ? (labels.has(String(value)) ? <Button variant="link" type="button"
              onPress={() => document.getElementById('module-entry-' + value)?.focus()}>{labels.get(String(value))}</Button>
              : 'Verknüpfter Eintrag nicht einsehbar')
              : count !== undefined ? <>{count} von {value} dokumentiert
                <Progress aria-label={field.label} value={count} max={Number(value)}/></>
              : module.invoicing && field.id==='data' ? invoiceText(String(value))
              : field.type === 'date' ? padDate(String(value)) : value}</dd>
          </div>
        })}</dl>
        <RecordHistory patient={patient} entry={entry} moduleId={module.id} label={source.name}
          changes={changes.forEntry(entry.id)} writable={writable(entry.formId)}
          saved={()=>setRevision(n=>n+1)}/>
      </Card>
    })}
    {form && <Suspense fallback={<Loading/>}><EntryEditor key={form.id} form={form} entries={speech && form.id==='plan'?openGoals:entries} labels={labels} patient={patient} goalInput={goalInput}
      firstGoal={!!module.goalSeries && form.id==='goal' && !goalInput}
      close={() => {setForm(undefined);setGoalInput(undefined)}}
      save={async input => {
        const saved=await api<ModuleEntry>(url, 'POST', input)
        if (module.goalSeries && form.id==='goal') selectGoal(saved.id)
        setGoalInput(undefined)
        setForm(undefined)
        setRevision(r => r + 1)
      }}/></Suspense>}
  </section>
}
