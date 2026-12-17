import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { useEffect, useState } from 'react'
import { ClipboardCheck, ContactRound, LockKeyhole, Plus, RefreshCw, Timer } from 'lucide-react'
import type { PatientSummary, User } from '../../shared/types'
import { Actions, api, Avatar, Empty, formatTimestamp, Loading, Modal, padDate, useAction, useQuery } from './common'
import { ScopePatientPicker } from './SettingsCoverage'
import { ConfirmChange, SettingsTitle, type Saved } from './SettingsParts'

type Access = Omit<PatientSummary,'id'> & {
  id:string, patientId:string, createdAt:string, createdBy:string, revokedAt:string|null, revokedBy:string|null,
  endsAt:string|null, reason:string|null, eventCount:number|null, reviewedAt:string|null, reviewedBy:string|null,
  review:{result:'accepted'|'followup',note:string}|null,
}
type Details = {teamOnly:boolean, serverNow:string, assignments:Access[], exceptions:Access[]}
type Dialog = 'mode'|'assignments'|'exceptions'|{action:'remove'|'review',access:Access}
type Overview = {userId:string,pending:number}
const label = (item:Access)=>item.firstName+' '+item.lastName+' · '+padDate(item.birthDate)
const path = (user:User)=>'/treatment/'+user.id

export function SettingsTreatment({revision,saved}:{revision:number,saved:Saved}) {
  const [picked,select]=useState('')
  const [refresh,update]=useState(0)
  const key=revision+'/'+refresh
  const team=useQuery<User[]>('/users',key)
  const overview=useQuery<Overview[]>('/treatment',key)
  if (!team.data || !overview.data) return <Loading error={team.error || overview.error}/>
  const pending=new Map(overview.data.map(item=>[item.userId,item.pending]))
  const candidates=team.data.filter(u=>pending.has(u.id) || u.teamOnly ||
    (!u.roles?.includes('admin') && !u.coverageOnly && u.permissions?.includes('core.patients.read')))
  const member=candidates.find(u=>u.id===picked) ?? candidates.find(u=>pending.get(u.id)) ??
    candidates.find(u=>u.teamOnly) ?? candidates[0]
  const count=overview.data.reduce((sum,item)=>sum+item.pending,0)
  return <>
    <SettingsTitle title="Behandlungsteam" subtitle="Jede Zuordnung verbindet ein Teammitglied mit einer Patientenakte. Mehrere Personen können dieselbe Akte betreuen.">
      <Button variant="outline" onPress={()=>update(v=>v+1)}><RefreshCw/>Aktualisieren</Button>
    </SettingsTitle>
    {!member ? <Empty icon={ContactRound}>Legen Sie unter „Team“ ein Mitglied mit Leserecht für Stammdaten an.</Empty> : <>
      {count>0 && <div className="settings-note"><ClipboardCheck/>
        <span>{count===1?'Eine Ausnahme wartet auf Prüfung.':count+' Ausnahmen warten auf Prüfung.'} Die offenen Fälle stehen in der Kontenauswahl.</span>
      </div>}
      <Label className="coverage-picker">Teammitglied
        <NativeSelect value={member.id} onChange={event=>select(event.target.value)}>
          {candidates.map(u=><option key={u.id} value={u.id}>{u.name} · {u.email}
            {u.teamOnly?' · Behandlungsteam':''}{pending.get(u.id)?' · Zu prüfen ('+pending.get(u.id)+')':''}</option>)}
        </NativeSelect>
      </Label>
      <Assignments key={member.id} user={member} revision={key} reload={()=>{select(member.id);update(v=>v+1)}}
        saved={text=>{select(member.id);saved(text)}}/>
    </>}
  </>
}

function Assignments({user,revision,saved,reload}:{user:User,revision:string,saved:Saved,reload:()=>void}) {
  const {data,error}=useQuery<Details>(path(user),revision)
  const [dialog,open]=useState<Dialog>()
  const canEdit=!user.coverageOnly && !user.roles?.includes('admin')
  const now=Date.parse(data?.serverNow ?? '')
  const next=data?.exceptions.filter(e=>!e.revokedAt && Date.parse(e.endsAt!)>now)
    .map(e=>Date.parse(e.endsAt!)-now).sort((a,b)=>a-b)[0]
  // Refresh after the first expiry. Keep an editor with unsaved input open.
  useEffect(()=>{
    if (dialog || !next) return
    const timer=window.setTimeout(reload,next+100)
    return ()=>clearTimeout(timer)
  },[next,dialog,reload])
  if (!data) return <Loading error={error}/>
  const assigned=data.assignments.filter(a=>!a.revokedAt)
  const active=data.exceptions.filter(e=>!e.revokedAt && Date.parse(e.endsAt!)>now)
  const pending=data.exceptions.filter(e=>!e.review && !active.includes(e))
  const history=[...data.exceptions.filter(e=>e.review),...data.assignments.filter(a=>a.revokedAt)]
  const restricted=data.teamOnly
  const mode=restricted?'Praxisweit freigeben':'Auf Behandlungsteam beschränken'
  const close=()=>open(undefined)
  const done=(text:string)=>{close();saved(text)}
  function rows(list:Access[]) {
    return <ItemGroup>{list.map(a=>
      <div key={a.id} className="settings-method coverage-grant">
        <div className="grow">
          <b>{label(a)}</b>
          <small>{a.endsAt?'Ausnahme':'Zuordnung'} · {formatTimestamp(a.createdAt)}{a.endsAt?' bis '+formatTimestamp(a.endsAt):''} · {a.createdBy}</small>
          {a.reason && <small>Grund · {a.reason}</small>}
          {a.revokedAt && <small>Entzogen · {formatTimestamp(a.revokedAt)} · {a.revokedBy}</small>}
          {a.review && <small>{a.review.result==='accepted'?'Geprüft':'Klärung erforderlich'} · {formatTimestamp(a.reviewedAt!)} · {a.reviewedBy} · {a.review.note}</small>}
        </div>
        {pending.includes(a) ? <Button variant="outline" onPress={()=>open({action:'review',access:a})}><ClipboardCheck/>Prüfen</Button> :
          !a.review && !a.revokedAt && <Button variant="outline" className="danger" onPress={()=>open({action:'remove',access:a})}>
            {a.endsAt?'Entziehen':'Entfernen'}
          </Button>}
      </div>)}</ItemGroup>
  }
  return <>
    <div className="settings-user">
      <Avatar name={user.name} size={38}/>
      <div className="grow"><b>{user.name}</b>
        <small>{user.roleNames?.join(' · ')} · {restricted?'Nur zugeordnete Patienten':user.coverageOnly?'Vertretung':'Praxisweit'}
          {!user.active?' · Deaktiviert':!user.keycloakId?' · Ohne Zugang':''}</small>
      </div>
      {canEdit && !assigned.length && !active.length && !pending.length &&
        <Button variant="outline" onPress={()=>open('mode')}>{mode}</Button>}
    </div>
    {restricted && <>
      <div className="settings-note"><LockKeyhole/>Änderungen an Zugriffsrechten beenden laufende Sitzungen. Die Stammdatenbearbeitung bleibt gesperrt. Ausnahmen enden automatisch und müssen anschließend geprüft werden.</div>
      {user.active && user.permissions?.includes('core.patients.read') &&
        <div className="settings-tools">
          <h3>Aktive Zugriffe ({assigned.length+active.length})</h3>
          <div className="settings-inline">
            <Button variant="outline" onPress={()=>open('exceptions')}><Timer/>Ausnahme erlauben</Button>
            <Button onPress={()=>open('assignments')}><Plus/>Patient zuordnen</Button>
          </div>
        </div>}
      {assigned.length+active.length>0 ? rows([...active,...assigned]) : <Empty icon={LockKeyhole}>Keine aktiven Zugriffe</Empty>}
    </>}
    {pending.length>0 && <><div className="settings-user"><h3>Ausnahmen zur Prüfung</h3></div>{rows(pending)}</>}
    {history.length>0 && <Disclosure className="coverage-history"><DisclosureTrigger>Frühere Zugriffe und Prüfungen ({history.length})</DisclosureTrigger>{rows(history)}</Disclosure>}
    {dialog==='mode' && <ConfirmChange title={mode+'?'} label={mode} close={close} confirm={async()=>{
      await api(path(user),'PUT',{teamOnly:!restricted})
      done(restricted?'Praxisweiter Zugriff wiederhergestellt':'Auf Behandlungsteam beschränkt')
    }}>
      <b>{user.name}</b>{restricted?' erhält dauerhaft Zugriff auf alle Patienten gemäß den zugewiesenen Rollen.':
        ' verliert den bisherigen praxisweiten Zugriff. Ordnen Sie die Patienten anschließend einzeln zu.'} Laufende Sitzungen werden beendet.
    </ConfirmChange>}
    {(dialog==='assignments' || dialog==='exceptions') && <Grant user={user} exception={dialog==='exceptions'} close={close} saved={done}/>}
    {typeof dialog==='object' && dialog.action==='remove' && <ConfirmChange title="Zugriff beenden?" label="Zugriff beenden" close={close} confirm={async()=>{
      const item=dialog.access
      await api(path(user)+(item.endsAt?'/exceptions/':'/assignments/')+item.id,'DELETE')
      done('Zugriff beendet')
    }}>
      <b>{user.name}</b> verliert den Zugriff auf {label(dialog.access)}. Laufende Sitzungen werden beendet.
    </ConfirmChange>}
    {typeof dialog==='object' && dialog.action==='review' && <Review user={user} access={dialog.access} close={close} saved={done}/>}
  </>
}

function Grant({user,exception,saved,close}:{user:User,exception:boolean,saved:Saved,close:()=>void}) {
  const [patient,pick]=useState<PatientSummary>()
  const action=useAction()
  const cancel=()=>{if (!action.busy) close()}
  return <Modal title={exception?'Ausnahme erlauben':'Patient zuordnen'} onClose={cancel} className="settings-dialog settings-member">
    <Form layout="grid" onSubmit={action.submit(async form=>{
      if (!patient) throw new Error('Bitte einen Patienten auswählen.')
      await api(path(user)+(exception?'/exceptions':'/assignments'),'POST',{
        patientId:patient.id,...(exception?{minutes:Number(form.get('minutes')),reason:form.get('reason')}:{}),
      })
      saved(exception?'Ausnahme erteilt':'Patient zugeordnet')
    })}>
      <div className="wide name"><Avatar name={user.name}/>{user.name}</div>
      <ScopePatientPicker patient={patient} pick={pick}/>
      {exception && <>
        <Label className="wide">Dauer in Minuten<Input type="number" name="minutes" required min={1} max={120} defaultValue={30}/></Label>
        <Label className="wide">Grund<Textarea name="reason" required minLength={8} maxLength={500} rows={3}
          placeholder="Anlass dokumentieren, keine Befunde eintragen"/></Label>
      </>}
      <small className="wide">{exception?'Die Ausnahme gilt sofort für höchstens 120 Minuten.':'Die Zuordnung gilt bis zum Entzug.'}
        {' '}Die Rollen bestimmen, welche Inhalte der gesamten Akte verfügbar sind. Die Person muss sich neu anmelden.</small>
      <Actions action={action} onClose={cancel} label={exception?'Ausnahme erlauben':'Patient zuordnen'}/>
    </Form>
  </Modal>
}

function Review({user,access,saved,close}:{user:User,access:Access,saved:Saved,close:()=>void}) {
  const action=useAction()
  const cancel=()=>{if (!action.busy) close()}
  return <Modal title="Ausnahme prüfen" onClose={cancel} className="settings-dialog settings-member">
    <Form layout="grid" onSubmit={action.submit(async form=>{
      await api(path(user)+'/exceptions/'+access.id+'/review','PUT',{result:form.get('result'),note:form.get('note')})
      saved('Prüfung dokumentiert')
    })}>
      <div className="wide settings-login">
        <b>{user.name} · {label(access)}</b>
        <small>{formatTimestamp(access.createdAt)} bis {formatTimestamp(access.revokedAt ?? access.endsAt!)} · Genehmigt durch {access.createdBy}</small>
        <small>Grund · {access.reason}</small>
        <small>Protokollierte Vorgänge im Zeitraum für diese Person und Akte · {access.eventCount}. Details im Änderungsprotokoll prüfen.</small>
      </div>
      <Label className="wide">Ergebnis<NativeSelect name="result" required defaultValue="" data-focus>
        <option value="" disabled>Bitte wählen</option><option value="accepted">Nachvollziehbar</option><option value="followup">Klärung erforderlich</option>
      </NativeSelect></Label>
      <Label className="wide">Prüfvermerk<Textarea name="note" required minLength={3} maxLength={500} rows={3}/></Label>
      <small className="wide">Der Vermerk bleibt erhalten. Erforderliche Folgemaßnahmen separat veranlassen.</small>
      <Actions action={action} onClose={cancel} label="Prüfung dokumentieren"/>
    </Form>
  </Modal>
}
