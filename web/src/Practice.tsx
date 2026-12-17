import { Badge } from '@/components/ui/badge'
import { Button, Toggle } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Card, SectionHeader } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { FieldGroup, FieldSet, Form, Label, fieldGrid } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { Blueprint } from './Blueprint'
import { TaskDesk, Handover, type TasksProps } from './Tasks'
import { useState } from 'react'
import { AlertCircle, Bell, History, RefreshCw, ArrowRight, Check, ClipboardCheck, Clock3, FileText, GitBranch, MapPin, Pencil, Plus, Save, Trash2, UserRound } from 'lucide-react'
import { can } from '../../shared/access'
import { taskEvents, triggers, triggerRight, type Practice, type Workflow, type WorkflowIssue, type WorkflowPreview, type WorkflowVersion } from '../../shared/practice'
import type { User } from '../../shared/types'
import type { Desk } from '../../shared/desk'
import { useLookup } from './directory'
import { canTreat, formatTimestamp, fullName, padDate, Actions, api, Empty, ErrorBox, Loading, Modal, useAction, useQuery } from './common'

const weekdays = ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag']
function replace<T>(arr:T[], index:number, item:T) {
  return arr.map((v,i) => i===index ? item : v)
}
export function PracticeSettings({practice,done,users}:{practice:Practice,users?:User[],done:(note:string)=>void}) {
  const [values,set] = useState(practice)
  const [rooms,setRooms] = useState(practice.locations.map(l=>l.rooms.join(', ')))
  const action = useAction()
  const patch = (change:Partial<Practice>) => set(prev=>({...prev,...change}))
  return <Form className="practice-form" onSubmit={action.submit(async () => {
    const locations = values.locations.map((l,i)=>({...l,rooms:rooms[i].split(',').map(r=>r.trim()).filter(Boolean)}))
    await api('/practice','PUT',{...values,locations})
    done('Praxiseinstellungen gespeichert')
  })}>
    <SectionHeader><div><h2>Praxis einrichten</h2><small>Diese Angaben gelten für das gesamte Team.</small></div>
      <Button type="submit" isDisabled={action.busy}><Save/>Speichern</Button></SectionHeader>
    <ErrorBox message={action.error}/>
    <div className="practice-columns">
      <div>
        <Card as="section" className={fieldGrid}>
          <Label className="wide">Praxisname<Input required value={values.name} maxLength={100} onChange={e=>patch({name:e.target.value})}/></Label>
          <Label>Telefon<Input type="tel" value={values.phone} maxLength={80} onChange={e=>patch({phone:e.target.value})}/></Label>
          <Label>E-Mail<Input type="email" value={values.email} maxLength={254} onChange={e=>patch({email:e.target.value})}/></Label>
        </Card>
        <Card as="section">
          <SectionHeader><h3><MapPin/>Standorte und Räume</h3>
            <Button variant="link" type="button" onPress={()=>{patch({locations:[...values.locations,{name:'',address:'',rooms:[]}]});setRooms([...rooms,''])}}><Plus/>Standort</Button>
          </SectionHeader>
          {users && values.locations.length>1 && <>
            <Label className="practice-check"><NativeCheckbox checked={values.travelMinutes!==undefined}
              onChange={e=>patch({travelMinutes:e.target.checked?20:undefined})}/>Standortplanung aktivieren</Label>
            {values.travelMinutes!==undefined && <>
              <Label>Wegezeit zwischen Standorten in Minuten<Input type="number" min={0} max={240} required
                value={values.travelMinutes} onChange={e=>patch({travelMinutes:Number(e.target.value)})}/></Label>
              <p className="hint">Jeder Termin braucht einen eingerichteten Raum. Die Auswahl der Behandlungspersonen ändert keine Aktenrechte.</p>
            </>}
          </>}
          {values.locations.map((location,i)=>{
            const update = (fields:Partial<typeof location>)=>patch({locations:replace(values.locations,i,{...location,...fields})})
            return <FieldGroup key={i} className="practice-item">
              <Label className="wide">Bezeichnung<Input required maxLength={100} value={location.name} onChange={e=>update({name:e.target.value})}/></Label>
              <Label className="wide">Anschrift<Input value={location.address} onChange={e=>update({address:e.target.value})}/></Label>
              <Label className="wide">Räume<Input value={rooms[i]} onChange={e=>setRooms(replace(rooms,i,e.target.value))} placeholder="Raum 1, Raum 2, Labor"/>
                <small>Praxisweit eindeutige Namen durch Komma trennen.</small></Label>
              {users && values.travelMinutes!==undefined && <Disclosure className="wide">
                <DisclosureTrigger>Behandlungsteam · {location.staffIds?.length?location.staffIds.length+' ausgewählt':'Alle aktiven Personen'}</DisclosureTrigger>
                {users.filter(u=>canTreat(u) || location.staffIds?.includes(u.id)).map(u=><Label key={u.id} className="practice-check">
                  <NativeCheckbox checked={location.staffIds?.includes(u.id) ?? false}
                    onChange={e=>update({staffIds:e.target.checked?[...(location.staffIds ?? []),u.id]:location.staffIds?.filter(id=>id!==u.id)})}/>
                  {u.name}{!canTreat(u)&&' · Inaktiv'}
                </Label>)}
                <small>Ohne Auswahl sind alle aktiven Behandlungspersonen zugelassen.</small>
              </Disclosure>}
              {values.locations.length>1 && <Button variant="link" className="danger" type="button" onPress={()=>{
                patch({locations:values.locations.filter((_,k)=>k!==i),travelMinutes:values.locations.length===2?undefined:values.travelMinutes});setRooms(rooms.filter((_,k)=>k!==i))
              }}>Standort entfernen</Button>}
            </FieldGroup>
          })}
        </Card>
      </div>
      <div>
        <Card as="section">
          <SectionHeader><h3><Clock3/>Öffnungszeiten</h3><small>Europe/Berlin</small></SectionHeader>
          {values.hours.map((day,i)=>{
            const change=(fields:Partial<typeof day>)=>patch({hours:replace(values.hours,i,{...day,...fields})})
            return <div key={i} className="hours-row">
              <Label><NativeCheckbox checked={day.open} onChange={e=>change({open:e.target.checked})}/>{weekdays[i]}</Label>
              {day.open ? <><Input type="time" required aria-label={weekdays[i]+' von'} value={day.start} onChange={e=>change({start:e.target.value})}/>
                <span>–</span><Input type="time" required aria-label={weekdays[i]+' bis'} value={day.end} onChange={e=>change({end:e.target.value})}/></> : <small>Geschlossen</small>}
            </div>
          })}
          <Label className="practice-check"><NativeCheckbox checked={values.enforceHours} onChange={e=>patch({enforceHours:e.target.checked})}/>Termine auf Öffnungszeiten beschränken</Label>
        </Card>
        <Card as="section">
          <SectionHeader><h3><FileText/>Aktenvorlagen</h3>
            <Button variant="link" type="button" onPress={()=>patch({templates:[...values.templates,{name:'',text:''}]})}><Plus/>Vorlage</Button></SectionHeader>
          <small>Vorlagen gelten für alle Akten. Keine personenbezogenen Daten eintragen.</small>
          {values.templates.map((t,i)=><FieldGroup key={i} className="practice-item">
            <Label className="wide">Vorlagenname<Input required maxLength={100} value={t.name} onChange={e=>patch({templates:replace(values.templates,i,{...t,name:e.target.value})})}/></Label>
            <Label className="wide">Inhalt<Textarea required rows={4} maxLength={8000} value={t.text} onChange={e=>patch({templates:replace(values.templates,i,{...t,text:e.target.value})})}/></Label>
            <Button variant="link" className="danger" type="button" onPress={()=>patch({templates:values.templates.filter((_,k)=>k!==i)})}>Vorlage entfernen</Button>
          </FieldGroup>)}
        </Card>
      </div>
    </div>
    <ErrorBox message={action.error}/>
    <Button type="submit" isDisabled={action.busy}><Check/>Änderungen speichern</Button>
  </Form>
}

export function Tasks(props:TasksProps) {
  const {me,users} = props
  const manage = can(me,'core.workflows.manage')
  const directory = can(me,'core.patients.read')
  const [tab,setTab] = useState(directory ? 'open':'rules')
  const [revision,update] = useState(0)
  const [editing,edit] = useState<Partial<Workflow>>()
  const [history,showHistory] = useState<Workflow>()
  const [notice,setNotice] = useState('')
  const rules = useQuery<Workflow[]>(manage && tab==='rules' ? '/workflows':null,revision)
  const reload = (message='') => {setNotice(message);update(n=>n+1)}
  const owner=me.roles?.includes('admin') && !me.teamOnly && !me.coverageOnly
  return <div className="page">
    <SectionHeader>
      <div><h2>{tab==='rules'?'Automatisierungen':'Mein Arbeitsbereich'}</h2><small>{tab==='rules'?'Ereignisse mit Folgeaufgaben verbinden.':'Aufgaben, Übergaben und Termine im Blick.'}</small></div>
      {tab==='rules' && manage && <div className="workflow-tools">
        <Button variant="outline" onPress={()=>reload()}><RefreshCw size={16}/>Aktualisieren</Button>
        {can(me,'core.ai.use') && <Blueprint kind="rule" accept={edit}/>}
        <Button onPress={()=>edit({active:true})}><Plus/>Neue Regel</Button>
      </div>}
    </SectionHeader>
    <ButtonGroup aria-label="Aufgabenbereiche">
      {directory && <><Toggle variant="plain" isSelected={tab==='open'} onPress={()=>setTab('open')}>Offen</Toggle>
        <Toggle variant="plain" isSelected={tab==='done'} onPress={()=>setTab('done')}>Erledigt</Toggle></>}
      {manage && <Toggle variant="plain" isSelected={tab==='rules'} onPress={()=>{setTab('rules');reload()}}>Workflows</Toggle>}
    </ButtonGroup>
    {tab==='rules' && manage ? <>
      {notice && <p role="status" className="workflow-alert"><Check size={16}/>{notice}</p>}
      {owner && <WorkflowIssues users={users} revision={revision} reload={reload}/>}
      {rules.error || !rules.data ? <Loading error={rules.error}/> : !rules.data.length ?
        <Empty icon={GitBranch}>Noch keine Workflows eingerichtet.<Button variant="outline" onPress={()=>edit({active:true})}>Erste Regel erstellen</Button></Empty> :
        rules.data.map(rule=><Card as="article" className="workflow" key={rule.id}>
          <SectionHeader><h3><GitBranch/>{rule.name}</h3>
            <Badge className={rule.active?'green':''}>{rule.active?'Aktiv':'Pausiert'}</Badge><span className="grow"/>
            <Button variant="outline" onPress={()=>showHistory(rule)}><History size={16}/>Version {rule.revision}</Button>
            <Button variant="outline" onPress={()=>edit(rule)}><Pencil/>Bearbeiten</Button></SectionHeader>
          <RulePath rule={rule} users={users}/>
        </Card>)}
      {history && <Versions rule={history} users={users} close={()=>showHistory(undefined)} apply={v=>{
        edit({...history,event:v.event,active:v.active,assignee:v.assignee,delay:v.delay,onlyActor:v.onlyActor,notify:v.notify})
        showHistory(undefined)
      }}/>}
      {editing && <RuleEditor me={me} rule={editing} users={users} close={()=>edit(undefined)} done={message=>{edit(undefined);reload(message)}}/>}
    </> : directory && <TaskDesk {...props} done={tab==='done'}/>}
  </div>
}

function member(users:User[], id:string) {
  const entry=users.find(user=>user.id===id)
  return entry ? entry.name+(entry.active?'':' · Inaktiv') : 'Konto nicht verfügbar'
}
const problems = {inactive:'Konto nicht einsatzbereit',permission:'Berechtigung fehlt',scope:'Aktenzugriff prüfen'}
const versions = {created:'Erstellt',updated:'Geändert',deleted:'Gelöscht',migrated:'Übernommen'}

function RulePath({rule,users}:{rule:WorkflowVersion | Workflow,users:User[]}) {
  return <div className="workflow-path">
    <span>{triggers[rule.event]}{rule.onlyActor && ' · nur durch '+member(users,rule.onlyActor)}</span>
    <ArrowRight/><span><ClipboardCheck/>{'title' in rule?rule.title:'Aufgabe'}{rule.notify && <Bell size={16} aria-label="Lokaler Hinweis"/>}</span>
    <ArrowRight/><span><UserRound/>{rule.assignee ? member(users,rule.assignee):'Auslösende Person'} · {rule.delay ? '+'+rule.delay+(rule.delay===1?' Tag':' Tage'):'sofort'}</span>
  </div>
}

function Versions({rule,users,apply,close}:{rule:Workflow,users:User[],apply:(v:WorkflowVersion)=>void,close:()=>void}) {
  const history=useQuery<WorkflowVersion[]>('/workflows/'+rule.id+'/history')
  return <Modal title="Versionsverlauf" onClose={close} className="workflow-dialog">
    <h3>{rule.name}</h3>
    <p className="hint">Der Verlauf zeigt die Regeleinstellungen. Name und Aufgabentext behalten beim Übernehmen ihre aktuellen Werte. Änderungen erst in der Vorschau prüfen.</p>
    {!history.data?<Loading error={history.error}/>:history.data.map(v=>
      <section key={v.revision} className="workflow-version">
        <b>Version {v.revision} · {versions[v.action]} · {v.active?'Aktiv':'Pausiert'}</b>
        <small>{formatTimestamp(v.createdAt)}{v.actorId && ' · '+member(users,v.actorId)} · {v.notify?'Mit Hinweis':'Ohne Hinweis'}</small>
        <RulePath users={users} rule={v}/>
        {v.revision<rule.revision && <Button variant="link" onPress={()=>apply(v)}>Version {v.revision} als Entwurf übernehmen</Button>}
      </section>)}
  </Modal>
}

function WorkflowIssues({users,revision,reload}:{users:User[],revision:number,reload:(note?:string)=>void}) {
  const query=useQuery<WorkflowIssue[]>('/workflows/issues',revision)
  const [chosen,select]=useState<WorkflowIssue>()
  if(!query.data) return <Loading error={query.error}/>
  if(!query.data.length) return <p className="hint">Keine offenen Klärungsfälle.</p>
  return <Card as="section" className="workflow workflow-issues">
    <h3><AlertCircle/>Offene Klärungsfälle ({query.data.length})</h3>
    <p>Für diese Aufgaben fehlt ein einsatzbereites Konto mit passenden Rechten. Vor der Übergabe die Zuordnung prüfen.</p>
    {query.data.map(t=><div key={t.id} className="workflow-tools">
      <div className="grow"><b>{problems[t.issue]} · {member(users,t.ownerId)}</b>
        <small>{taskEvents[t.event]} · Fällig am {padDate(t.due)}</small></div>
      <Button variant="outline" onPress={()=>select(t)}>Übergabe prüfen</Button>
    </div>)}
    {chosen && <ReviewIssue issue={chosen} users={users} close={()=>select(undefined)}
      completed={message=>{select(undefined);reload(message)}}/>}
  </Card>
}

function ReviewIssue({issue,users,close,completed}:{issue:WorkflowIssue,users:User[],close:()=>void,completed:(note:string)=>void}) {
  const result=useQuery<Desk>('/desk?ownerId='+issue.ownerId)
  const task=result.data?.tasks.find(t=>t.id===issue.id && t.revision===issue.revision && !t.done)
  const found=useLookup(task?[task.patientId]:[])
  const patient=found.data?.find(p=>p.id===task?.patientId)
  if(!task || !patient) return <Modal title="Übergabe prüfen" onClose={close}>
    <Loading error={result.error || found.error || (result.data && (!task || found.data)?'Bitte schließen und Klärungsfälle aktualisieren.':undefined)}/>
  </Modal>
  return <Handover ownerId={issue.ownerId} users={users} selected={[task]} close={close} completed={completed}
    names={new Map([[patient.id,fullName(patient)+' · '+padDate(patient.birthDate)]])}/>
}

function RuleEditor({me,rule,users,done,close}:{me:User,rule:Partial<Workflow>,users:User[],done:(message:string)=>void,close:()=>void}) {
  const action = useAction()
  const [remove,setRemove] = useState(false)
  const [preview,review]=useState<{result:WorkflowPreview,body:object}>()
  const path = '/workflows/'+(rule.id || 'new')
  const candidates=users.filter(u=>u.active && u.keycloakId!==null && (!u.permissions || can(u,'core.patients.read')))
  const options=(chosen?:string|null)=><>
    {chosen && !candidates.some(u=>u.id===chosen) && <option value={chosen}>{member(users,chosen)} · Prüfen</option>}
    {candidates.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
  </>
  const dismiss=()=>{if(!action.busy)close()}
  return <Modal title={rule.id?'Regel bearbeiten':'Neue Regel'} onClose={dismiss} className="workflow-dialog">
    <Form onChange={()=>{review(undefined);action.clear()}} onSubmit={action.submit(async fields=>{
      if (remove) {
        await api(path+'?revision='+rule.revision,'DELETE')
        done('Regel gelöscht. Bestehende Aufgaben bleiben erhalten.')
      } else if (preview) {
        await api(path,'PUT',preview.body)
        done('Regel gespeichert.')
      } else {
        const {actorId,...values}=Object.fromEntries(fields)
        const body={...values,assignee:fields.get('assignee')||null,onlyActor:fields.get('onlyActor')||null,
          delay:Number(fields.get('delay')),active:fields.has('active'),notify:fields.has('notify'),revision:rule.revision}
        const result=await api<WorkflowPreview>('/workflows/preview','POST',{rule:body,actorId})
        review({result,body})
      }
    })}>
      {remove ? <p>Regel „{rule.name}“ löschen? Bereits angelegte Aufgaben bleiben bestehen.</p> :
        <FieldSet columns disabled={action.busy}>
          <Label className="wide">Name der Regel<Input data-focus required name="name" defaultValue={rule.name} maxLength={100} placeholder="Aufnahme vorbereiten"/></Label>
          <Label>Auslöser<NativeSelect name="event" defaultValue={rule.event}>{Object.entries(triggers).filter(([v])=>can(me,triggerRight[v as keyof typeof triggers])).map(([v,n])=><option key={v} value={v}>{n}</option>)}</NativeSelect></Label>
          <Label>Auslösen nur durch<NativeSelect name="onlyActor" defaultValue={rule.onlyActor || ''}>
            <option value="">Alle im Team</option>{options(rule.onlyActor)}</NativeSelect></Label>
          <Label className="wide">Aufgabentext<Input name="title" required defaultValue={rule.title} maxLength={100} placeholder="Unterlagen auf Vollständigkeit prüfen"/>
            <small>Regelnamen und Aufgaben ohne personenbezogene Angaben formulieren.</small></Label>
          <Label>Zuständig<NativeSelect name="assignee" defaultValue={rule.assignee || ''}><option value="">Auslösende Person</option>{options(rule.assignee)}</NativeSelect></Label>
          <Label>Fällig nach Tagen<Input name="delay" type="number" min={0} max={365} defaultValue={rule.delay ?? 0} required/></Label>
          <Label className="practice-check"><NativeCheckbox name="active" defaultChecked={rule.active}/>Regel aktiv</Label>
          <Label className="practice-check"><NativeCheckbox name="notify" defaultChecked={rule.notify}/>Lokaler Hinweis</Label>
          <div className="wide workflow-preview">
            <Label>Testauslöser im Team<NativeSelect name="actorId" defaultValue={me.id} required>{options()}</NativeSelect></Label>
            <div role="status">{!preview ? <small>Die Simulation für heute speichert weder Regel noch Aufgabe.</small> :
              !preview.result.matches ? <b>Keine Aufgabe. Die Regel ist pausiert oder die Bedingung trifft nicht zu.</b> :
              <><b>Eine Aufgabe für {member(users,preview.result.ownerId)} · Fällig am {padDate(preview.result.due)}</b>
              <small>{preview.result.notify?'Mit lokalem Hinweis im Arbeitsbereich':'Ohne lokalen Hinweis'} · Kein externer Versand</small>
              {preview.result.issue && <strong>{problems[preview.result.issue]} · Zuständigkeit vor dem Speichern prüfen.</strong>}</>}
            </div>
          </div>
        </FieldSet>}
      <Actions action={action} onClose={dismiss} label={remove?'Löschen':preview?'Speichern':'Vorschau prüfen'}>
        {rule.id && !remove && <Button variant="ghost" type="button" className="danger" isDisabled={action.busy} onPress={()=>{action.clear();setRemove(true)}} aria-label="Regel löschen"><Trash2/></Button>}
      </Actions>
    </Form>
  </Modal>
}
