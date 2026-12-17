import { Button, Toggle } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Card, SectionHeader } from '@/components/ui/card'
import { Item, ItemGroup } from '@/components/ui/item'
import { Pagination } from '@/components/ui/navigation'
import { SearchInput } from '@/components/ui/search-input'
import { Badge } from '@/components/ui/badge'
import type {SearchTarget} from '../../shared/search'
import {featureEnabled} from '../../shared/features'
import { TabletTransfer } from './TabletTransfer'
import { LinkedRecords } from './Identity'
import { useDirectory } from './directory'
import { can } from '../../shared/access'
import type { Practice } from '../../shared/practice'
import { formPermission } from '../../shared/permissions'
import { Chart, Documents } from './Clinical'
import { Exchange } from './Exchange'
import { lazy, Suspense, useState } from 'react'
import { canBill } from '../../shared/billing'
import { CalendarDays, ChevronRight, Pencil, Plus, UsersRound } from 'lucide-react'
import type { Appointment, Patient, User } from '../../shared/types'
import type { ModuleInfo } from '../../shared/modules'
import { Avatar, Empty, fullName, Loading, padDate, statusLabels, useQuery } from './common'
import { ModuleArchive, ModuleTab } from './ModuleTab'
import { NextWaiting } from './NextWaiting'
import { SeriesTab } from './Series'
import { tone } from './schedule'

const ReportHandover=lazy(()=>import('./ReportHandover').then(m=>({default:m.ReportHandover})))
const KimFiledLetters=lazy(()=>import('./Kim').then(m=>({default:m.KimFiledLetters})))
const PortfolioIssuer=lazy(()=>import('./PortfolioIssuer').then(m=>({default:m.PortfolioIssuer})))
const HomeNetwork=lazy(()=>import('./HomeNetwork').then(m=>({default:m.HomeNetwork})))
const Billing=lazy(()=>import('./Billing').then(m=>({default:m.Billing})))

type Filter = { q:string, offset:number }
export function Patients({filter,setFilter,revision,open,add}: {
  filter:Filter, setFilter:(value:Filter)=>void, revision:number, open:(id:string)=>void, add?:()=>void,
}) {
  const {q,offset} = filter
  const size=30
  const {data,error}=useDirectory(q,offset,size,true,revision)
  return <div className="page">
    <SectionHeader>
      <SearchInput aria-label="Patienten durchsuchen" maxLength={120} value={q}
        onChange={e=>setFilter({q:e.target.value,offset:0})} placeholder="Name, Geburtsdatum, E-Mail, Telefon …"/>
      {data && <small aria-live="polite">{data.total} {data.total===1 ? 'Patient' : 'Patienten'}</small>}
    </SectionHeader>
    {!data ? <Loading error={error}/> : data.items.length ? <ItemGroup>
      <Item className="directory heading"><span>Name</span><span>Geburtsdatum</span></Item>
      {data.items.map(p=><Item className="directory" key={p.id} onPress={()=>open(p.id)}>
        <span className="name"><Avatar name={fullName(p)}/>{fullName(p)}</span><span>{padDate(p.birthDate)}</span>
        <ChevronRight size={16}/>
      </Item>)}
    </ItemGroup> : <Empty icon={UsersRound}>{q ? 'Keine passenden Patienten gefunden.' : 'Noch keine Patienten angelegt.'}
      {add && <Button variant="outline" onPress={add}><Plus/>Neuer Patient</Button>}</Empty>}
    {data && (offset>0 || data.total>size) && <Pagination aria-label="Patientenliste">
      <Button variant="outline" isDisabled={!offset} onPress={()=>setFilter({q,offset:Math.max(0,offset-size)})}>Zurück</Button>
      <small>{offset+1}–{offset+data.items.length} von {data.total}</small>
      <Button variant="outline" isDisabled={offset+size>=data.total} onPress={()=>setFilter({q,offset:offset+size})}>Weiter</Button>
    </Pagination>}
  </div>
}

export type RecordTarget = {
  moduleId:string, seriesId?:string, billId?:string, caseId?:string, goalId?:string,
  replacementId?:string, initialAction?:'decision'|'session'|'report', fromToday?:boolean, documents?:boolean
}
type RecordProps = {
  patient: Patient, modules: ModuleInfo[], me: User, practice:Practice,
  kim?: boolean,
  revision: number,
  source?:SearchTarget
  target?:RecordTarget, users:User[], refresh:()=>void,
  open:(id:string,moduleId?:string)=>void, editPatient: () => void, edit: (apt: Appointment) => void,
}
export function RecordView({patient:p, modules, me, practice, editPatient, edit, revision,open,users,target,source,refresh,kim}: RecordProps) {
  const owner=me.roles?.includes('admin')
  const clinical = can(me,'core.records.read')
  const handover=owner && clinical && !me.coverageOnly && !me.teamOnly && featureEnabled(me,'handover')
    && can(me,'core.records.write') && can(me,'core.export.run')
  const appointments = can(me,'core.calendar.read')
  const network=clinical && appointments && !me.coverageOnly && !me.teamOnly &&
    featureEnabled(me,'patientApp') && can(me,'core.records.write')
  const portfolio=owner && network && can(me,'core.export.run')
  const fallback=clinical ? 'chart' : appointments ? 'appointments' : 'info'
  const [selected, setTab] = useState(target?.documents || source?.kind==='document' ? 'docs' : target ? 'ext-'+target.moduleId : fallback)
  const active = modules.filter(m => m.active && ((clinical && m.forms.some(f=>can(me,formPermission(m.id,f.id,'read'))))
    || (m.reservations && can(me,formPermission(m.id,'booking','read')))
    || (m.series && can(me,m.id+'.series.schedule'))))
  const archived = owner && clinical ? modules.filter(m=>m.installed && !m.active && m.permissions.includes('entries:read')
    && m.forms.every(f=>can(me,formPermission(m.id,f.id,'read')))) : []
  const current = active.find(m => selected === 'ext-' + m.id)
  const tab = ((selected.startsWith('ext-') && !current) || (selected==='archive' && !archived.length)) ? fallback : selected
  const series=current?.series && appointments && (can(me,current.id+'.series.schedule')
    || current.forms.every(f=>can(me,formPermission(current.id,f.id,'read'))))
  return <div className="page record">
    <Card as="section">
      <SectionHeader>
        <div className="name"><Avatar name={fullName(p)} size={50}/><div><h2>{fullName(p)}</h2><small>Geboren am {padDate(p.birthDate)}</small></div></div>
        <div className="record-buttons">
          {kim && <Suspense fallback={null}><KimFiledLetters patientId={p.id}/></Suspense>}
          {can(me,'core.export.run') && <Exchange patient={p}/>}
          {can(me,'core.patients.write') && <TabletTransfer patient={p} saved={refresh}/>}
          {can(me,'core.patients.write') && <Button variant="outline" onPress={editPatient}><Pencil/>Stammdaten</Button>}
        </div>
      </SectionHeader>
      <dl className="patient-details">
        {Object.entries({Telefon:p.phone, 'E-Mail':p.email, Anschrift:p.address, Versicherung:p.insurance}).map(([label, text]) =>
          <div key={label}><dt>{label}</dt><dd>{text || '–'}</dd></div>)}
      </dl>
    </Card>
    <ButtonGroup className="record-tabs" aria-label="Bereiche der Patientenakte">
      {clinical && <Toggle variant="plain" isSelected={tab === 'chart'} onPress={() => setTab('chart')}>Patientenakte</Toggle>}
      {can(me,'core.documents.read') && <Toggle variant="plain" isSelected={tab === 'docs'} onPress={()=>setTab('docs')}>Dokumente</Toggle>}
      {appointments && <Toggle variant="plain" isSelected={tab === 'appointments'} onPress={() => setTab('appointments')}>Termine</Toggle>}
      {network && <Toggle variant="plain" isSelected={tab==='network'} onPress={()=>setTab('network')}>Terminfragen</Toggle>}
      {owner && <Toggle variant="plain" isSelected={tab === 'links'} onPress={()=>setTab('links')}>Aktenzuordnung</Toggle>}
      {handover && <Toggle variant="plain" isSelected={tab === 'handover'} onPress={()=>setTab('handover')}>Berichtsübergabe</Toggle>}
      {portfolio && <Toggle variant="plain" isSelected={tab === 'portfolio'} onPress={()=>setTab('portfolio')}>Unterlagenmappe</Toggle>}
      {archived.length>0 && <Toggle variant="plain" isSelected={tab==='archive'} onPress={()=>setTab('archive')}>Modularchiv</Toggle>}
      {active.length>0 && <div role="group" aria-label="Aktive Module" className={active.length>3?'record-modules':'record-inline'}>
        {active.map(m => <Toggle variant="plain" key={m.id} isSelected={current === m} onPress={() => setTab('ext-' + m.id)}>{m.name}</Toggle>)}
      </div>}
    </ButtonGroup>
    {tab==='handover' && handover && <Suspense fallback={<Loading/>}><ReportHandover key={p.id} patient={p}/></Suspense>}
    {tab==='portfolio' && portfolio && <Suspense fallback={<Loading/>}><PortfolioIssuer key={p.id} patient={p}/></Suspense>}
    {tab==='network' && network && <Suspense fallback={<Loading/>}><HomeNetwork key={p.id+'/'+p.revision} patient={p}/></Suspense>}
    {tab==='archive' && <ModuleArchive key={p.id+'/'+archived.map(m=>m.id+'@'+m.version).join('/')} modules={archived} patient={p} me={me}/>}
    {tab === 'links' && owner && <LinkedRecords patient={p} open={open}/>}
    {tab === 'chart' && clinical && <Chart patient={p} me={me} practice={practice} source={source}/>}
    {tab==='docs' && can(me,'core.documents.read') && <Documents patient={p} me={me} source={source}/>}
    {tab === 'appointments' && appointments && <PatientAppointments patient={p} edit={edit} revision={revision}/>}
    {current && (series ? <SeriesTab key={current.id} me={me} module={current} patient={p} users={users}
      practice={practice} refresh={refresh} revision={revision}
      replacementId={target?.moduleId===current.id ? target.replacementId : undefined}
      initialId={target?.moduleId===current.id ? target.seriesId : undefined}/> :
      current.invoicing && canBill(me,current.id) ? <Suspense fallback={<Loading/>}>
        <Billing key={current.id+'/'+p.id} me={me} module={current} patient={p} practice={practice}
          initialId={target?.moduleId===current.id ? target.billId : undefined}/>
      </Suspense> :
      <ModuleTab me={me} module={current} patient={p} key={current.id}
        goalId={target?.moduleId===current.id ? target.goalId : undefined}
        initialAction={target?.moduleId===current.id ? target.initialAction : undefined}
        initialCase={target?.moduleId===current.id ? target.caseId : undefined}/>)}
    {current?.reservations?.waitlist && !me.teamOnly && !me.coverageOnly && can(me,formPermission(current.id,'booking','write')) &&
      <NextWaiting key={current.id} moduleId={current.id} open={open}/>}
  </div>
}

function PatientAppointments({patient,edit,revision}: Pick<RecordProps,'patient'|'edit'|'revision'>) {
  const {data,error} = useQuery<Appointment[]>('/patients/' + patient.id + '/appointments', revision)
  if (!data) return <Loading error={error}/>
  if (!data.length) return <Empty icon={CalendarDays}>Noch keine Termine vorhanden.</Empty>
  return <ItemGroup>{data.map(apt => <Item className="appts" key={apt.id} onPress={() => edit(apt)}>
    <span className="name">{padDate(apt.date)}</span><span>{apt.start} – {apt.end}</span>
    <span><Badge variant={tone(apt.type)}>{apt.type}</Badge></span><span>{apt.cancelledAt?'Abgesagt':statusLabels[apt.status]}</span><ChevronRight size={16}/>
  </Item>)}</ItemGroup>
}

