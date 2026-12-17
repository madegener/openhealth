import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { SearchInput } from '@/components/ui/search-input'
import { useEffect, useState } from 'react'
import { CalendarClock, LockKeyhole, Plus, X } from 'lucide-react'
import type { PatientSummary, User } from '../../shared/types'
import { Actions, api, Avatar, Empty, ErrorBox, formatTimestamp, Loading, Modal, padDate, useAction, useQuery } from './common'
import { useDirectory } from './directory'
import { ConfirmChange, SettingsTitle, type Saved } from './SettingsParts'

type Grant = Omit<PatientSummary,'id'> & {
  id:string, patientId:string, startsAt:string, endsAt:string, revokedAt:string|null,
}
type Coverage = {coverageOnly:boolean, grants:Grant[]}
const label = (p: Omit<PatientSummary,'id'>) => p.firstName + ' ' + p.lastName + ' · ' + padDate(p.birthDate)
const path = (u: User) => '/coverage/' + u.id

export function SettingsCoverage({revision, saved}: {revision:number, saved:Saved}) {
  const {data: team,error} = useQuery<User[]>('/users',revision)
  const [picked,select] = useState('')
  if (!team) return <Loading error={error}/>
  const candidates = team.filter(u=>!u.teamOnly && !u.roles?.includes('admin') && (u.coverageOnly || u.permissions?.includes('core.patients.read')))
  const user = candidates.find(u=>u.id===picked) ?? candidates.find(u=>u.coverageOnly) ?? candidates[0]
  return <>
    <SettingsTitle title="Vertretung" subtitle="Zeitlich begrenzter Zugriff für einzelne Patienten. Nur die Praxisleitung kann Freigaben ändern."/>
    {!user ? <Empty icon={CalendarClock}>Legen Sie unter „Team“ eine Person mit Leserecht für Stammdaten an.</Empty> : <>
      <Label className="coverage-picker">Teammitglied
        <NativeSelect value={user.id} onChange={event=>select(event.target.value)}>
          {candidates.map(u=><option key={u.id} value={u.id}>{u.name} · {u.email}{u.coverageOnly ? ' · Vertretung' : ''}</option>)}
        </NativeSelect>
      </Label>
      <Access key={user.id} user={user} revision={revision} saved={message=>{select(user.id); saved(message)}}/>
    </>}
  </>
}

function Access({user, revision, saved}: {user:User, revision:number, saved:Saved}) {
  const {data,error} = useQuery<Coverage>(path(user),revision)
  const [dialog,open] = useState<'mode'|'grant'|Grant>()
  const [now,tick] = useState(Date.now)
  useEffect(()=>{
    const timer = window.setInterval(()=>tick(Date.now()),10000)
    return ()=>clearInterval(timer)
  },[])
  if (!data) return <Loading error={error}/>
  const close = ()=>open(undefined)
  const active = (g:Grant)=>!g.revokedAt && Date.parse(g.endsAt)>now
  const restricted = data.coverageOnly
  const mode = restricted ? 'Praxisweit freigeben' : 'Auf Vertretung beschränken'
  const ongoing = data.grants.filter(active)
  const grants = (rows:Grant[]) => <ItemGroup>
    {rows.map(g=><div className="settings-method coverage-grant" key={g.id}>
      <div className="grow">
        <b>{label(g)}</b>
        <small>{formatTimestamp(g.startsAt)} bis {formatTimestamp(g.endsAt)} Uhr</small>
      </div>
      <Badge className={active(g) && Date.parse(g.startsAt)<=now ? 'green' : ''}>
        {g.revokedAt ? 'Entzogen' : !active(g) ? 'Abgelaufen' : Date.parse(g.startsAt)>now ? 'Geplant' : 'Aktiv'}
      </Badge>
      {active(g) && <Button variant="outline" className="danger" onPress={()=>open(g)}>Entziehen</Button>}
    </div>)}
  </ItemGroup>
  return <>
    <div className="settings-user">
      <Avatar name={user.name} size={38}/>
      <div className="grow"><b>{user.name}</b>
        <small>{user.roleNames?.join(' · ')} · {restricted ? 'Nur freigegebene Patienten' : 'Praxisweit'}{!user.active ? ' · Deaktiviert' : !user.keycloakId ? ' · Ohne Zugang' : ''}</small>
      </div>
      {!ongoing.length && <Button variant="outline" onPress={()=>open('mode')}>{mode}</Button>}
      {restricted && user.active && <Button onPress={()=>open('grant')}><Plus/>Freigabe erteilen</Button>}
    </div>
    <div className="settings-note"><LockKeyhole size={17}/>{restricted
      ? 'Nach Ablauf oder Entzug bleibt die Beschränkung erhalten. Jede Änderung beendet laufende Sitzungen der Vertretung. Zeiten gelten für Berlin.'
      : 'Das Konto hat derzeit praxisweiten Zugriff im Rahmen seiner Rollen. Beschränken Sie es zuerst auf Vertretung. Danach sind nur explizit freigegebene Patienten sichtbar.'}</div>
    {restricted && (ongoing.length ? grants(ongoing) : <Empty icon={CalendarClock}>Keine aktiven oder geplanten Freigaben.</Empty>)}
    {data.grants.length>ongoing.length && <Disclosure className="coverage-history">
      <DisclosureTrigger>Abgelaufene und entzogene Freigaben ({data.grants.length-ongoing.length})</DisclosureTrigger>
      {grants(data.grants.filter(g=>!active(g)))}
    </Disclosure>}
    {dialog==='mode' && <ConfirmChange title={mode+'?'} label={mode} close={close} confirm={async()=>{
      await api(path(user),'PUT',{coverageOnly: !restricted})
      close()
      saved(restricted ? 'Praxisweiter Zugriff wiederhergestellt' : 'Auf Vertretung beschränkt')
    }}>
      {restricted ? <><b>{user.name}</b> erhält wieder Zugriff auf alle Patienten gemäß den zugewiesenen Rollen. Diese Änderung gilt unbefristet.</>
        : <><b>{user.name}</b> verliert den bisherigen praxisweiten Zugriff. Erteilen Sie anschließend für jeden vertretenen Fall eine befristete Freigabe. Die Stammdatenbearbeitung bleibt gesperrt.</>}
      {' '}Laufende Sitzungen werden beendet.
    </ConfirmChange>}
    {dialog==='grant' && <GrantEditor user={user} close={close} saved={()=>{close();saved('Freigabe erteilt')}}/>}
    {typeof dialog==='object' && <ConfirmChange title="Freigabe entziehen?" label="Jetzt entziehen" close={close} confirm={async()=>{
      await api(path(user)+'/grants/'+dialog.id,'DELETE')
      close()
      saved('Freigabe entzogen')
    }}>
      <b>{user.name}</b> verliert den Zugriff auf {label(dialog)} für diesen Zeitraum. Laufende Sitzungen werden beendet.
    </ConfirmChange>}
  </>
}

function GrantEditor({user,close,saved}:{user:User,close:()=>void,saved:()=>void}) {
  const action = useAction()
  const [patient,pick] = useState<PatientSummary>()
  const cancel = ()=>{if (!action.busy) close()}
  const now = new Date()
  return <Modal title="Freigabe erteilen" onClose={cancel} className="settings-dialog settings-member">
    <Form layout="grid" onSubmit={action.submit(async form=>{
      if (!patient) throw new Error('Bitte einen Patienten auswählen.')
      await api(path(user)+'/grants','POST',{
        patientId:patient.id, startsAt:instant(String(form.get('starts'))), endsAt:instant(String(form.get('ends'))),
      })
      saved()
    })}>
      <div className="wide name"><Avatar name={user.name}/>{user.name}</div>
      <ScopePatientPicker patient={patient} pick={pick}/>
      <Label>Beginn<Input type="datetime-local" name="starts" defaultValue={berlinTime(now)} required/></Label>
      <Label>Ende<Input type="datetime-local" name="ends" defaultValue={berlinTime(new Date(now.getTime()+8*3600000))} required/></Label>
      <small className="wide">Berliner Zeit. Die Freigabe umfasst diesen Patienten im Rahmen der vorhandenen Rollen und endet automatisch.</small>
      <Actions action={action} onClose={cancel} label="Freigabe erteilen"/>
    </Form>
  </Modal>
}

function berlinTime(date:Date) {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short',hourCycle:'h23'}).format(date).replace(' ','T')
}

// Wall times in the missing/repeated hour at a DST transition need an
// unambiguous alternative. The browser's local zone may differ from Berlin.
function instant(wall:string) {
  const dates = ['+01:00','+02:00'].map(zone=>new Date(wall+zone))
    .filter(date=>Number.isFinite(date.getTime()) && berlinTime(date)===wall)
  if (dates.length!==1) throw new Error('Bitte eine eindeutige Uhrzeit außerhalb der Zeitumstellung wählen.')
  return dates[0].toISOString()
}


export function ScopePatientPicker({patient,pick}:{patient?:PatientSummary,pick:(person?:PatientSummary)=>void}) {
  const [query,search] = useState('')
  const {data,error} = useDirectory(query,0,8,!patient)
  return patient ? <div className="wide settings-inline"><b className="grow">{label(patient)}</b>
        <Button variant="ghost" type="button" aria-label="Patient ändern" onPress={()=>pick(undefined)}><X/></Button>
      </div> : <div className="wide">
        <SearchInput data-focus autoComplete="off" placeholder="Patient suchen" aria-label="Patient suchen"
          value={query} onChange={event=>search(event.target.value)}/>
        <ErrorBox message={error}/>
        <div className="coverage-results">
          {data?.items.map(p=><Button variant="plain" key={p.id} type="button" onPress={()=>pick(p)}>{label(p)}</Button>)}
        </div>
        {data && !data.total && <small>Keine Treffer</small>}
        {data && data.total>data.items.length && <small>Die ersten {data.items.length} von {data.total} Treffern. Suche verfeinern.</small>}
      </div>
}
