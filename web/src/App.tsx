import { Badge } from '@/components/ui/badge'
import { SearchInput } from '@/components/ui/search-input'
import { NativeSelect } from '@/components/ui/native-select'
import { Button } from '@/components/ui/button'
import {featureEnabled} from '../../shared/features'
import type {TodayItem} from '../../shared/today'
import type {TodayView} from './Today'
import type {SearchTarget} from '../../shared/search'
import { PilotBanner } from './PilotBanner'
import { calendarDate } from '../../shared/dates'
import { useDirectory } from './directory'
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  House, Wrench, Store, Cable, Mail, CalendarRange, ChartNoAxesCombined, ArrowUpRight, CalendarDays, Sunrise, Inbox, CheckCircle2, ChevronDown, Command, ContactRound, History, LayoutGrid, ReceiptText,
  CalendarCheck, Route, LockKeyhole, ClipboardCheck, ShieldCheck, LogOut, PanelLeft, Plus, Search, UserRoundCog, Settings2, ListChecks, UserRoundCheck, X, ClipboardList, CalendarClock,
} from 'lucide-react'
import type { Appointment, Patient, User } from '../../shared/types'
import { can } from '../../shared/access'
import {quotaAdminForms} from '../../shared/quota'
import {formPermission} from '../../shared/permissions'
import { canBill } from '../../shared/billing'
import type { Practice } from '../../shared/practice'
import { Settings } from './Settings'
import { StartPage, StartTools } from './StartPage'
import { PracticeSettings, Tasks } from './Practice'
import { ImportPatient } from './Exchange'
import type { ModuleInfo } from '../../shared/modules'
import { Calendar, CalendarActions, Categories, MiniCalendar, useSchedule, type AppointmentDraft } from './Calendar'
import { Avatar, Brand, containTab, ErrorBox, fullName, Loading, Modal, padDate, Popover, roles, useQuery } from './common'
import { SessionGate } from './Session'
import type { WorkspaceSession } from './workspaceSession'
import { AppointmentEditor, PatientEditor } from './Editors'
import { Patients, RecordView, type RecordTarget } from './Patients'
import { Audit, Modules } from './Management'
import { SeriesWorklist } from './Series'
import './styles.css'
import './calendar.css'
import './practice.css'

const PracticeOverview=lazy(()=>import('./PracticeOverview').then(m=>({default:m.PracticeOverview})))
const PortalDesk=lazy(()=>import('./Portal').then(m=>({default:m.PortalDesk})))
const Planning=lazy(()=>import('./Planning').then(m=>({default:m.Planning})))
const Marketplace=lazy(()=>import('./Marketplace').then(m=>({default:m.Marketplace})))
const Maintenance=lazy(()=>import('./Maintenance').then(m=>({default:m.Maintenance})))
const Devices=lazy(()=>import('./Devices').then(m=>({default:m.Devices})))
const Kim=lazy(()=>import('./Kim').then(m=>({default:m.Kim})))
const Visits=lazy(()=>import('./Visits').then(m=>({default:m.Visits})))
const Today=lazy(()=>import('./Today').then(m=>({default:m.Today})))
const DocumentInbox=lazy(()=>import('./DocumentInbox').then(m=>({default:m.DocumentInbox})))
const Pilot=lazy(()=>import('./Pilot').then(m=>({default:m.Pilot})))
const Rehearsal=lazy(()=>import('./Rehearsal').then(m=>({default:m.Rehearsal})))
const RecordSearch=lazy(()=>import('./Search').then(m=>({default:m.RecordSearch})))
const QuotaBoard=lazy(()=>import('./QuotaBoard').then(m=>({default:m.QuotaBoard})))
const Ledger=lazy(()=>import('./Ledger').then(m=>({default:m.Ledger})))

const navigation = [
  {page: 'Startseite', icon: House},
  {page: 'Kalender', icon: CalendarDays},
  {page: 'Patienten', icon: ContactRound},
  {page: 'Aktensuche', icon: Search},
  {page: 'Aufgaben', icon: ListChecks},
  {page: 'Heute in der Praxis', icon: Sunrise},
  {page: 'Serienübersicht', icon: ClipboardList},
  {page: 'Kontingente', icon: CalendarClock},
  {page: 'Rechnungen', icon: ReceiptText},
  {page: 'Dokumenteneingang', icon: Inbox},
  {page: 'KIM-Postfach', icon: Mail},
  {page: 'Praxisübersicht', icon: ChartNoAxesCombined},
  {page: 'Terminportal', icon: CalendarCheck},
  {page: 'Hausbesuche', icon: Route},
  {page: 'Wochenvergleich', icon: CalendarRange},
  {page: 'Geräteeingang', icon: Cable},
  {page: 'Marktplatz', icon: Store},
  {page: 'Module', icon: LayoutGrid},
  {page: 'Wartung', icon: Wrench},
  {page: 'Generalprobe', icon: ClipboardCheck},
  {page: 'Pilotbetrieb', icon: ShieldCheck},
  {page: 'Einstellungen', icon: Settings2},
] as const
type DemoSection = typeof import('./DemoPages').demoPages[number]
type Section = (typeof navigation)[number] | DemoSection
type Page = Section['page'] | 'Protokoll'
const quickLinks:Partial<Record<Page,string>> = {
  Patienten:'Patientenliste', Aktensuche:'Akten durchsuchen', 'Heute in der Praxis':'Offene Vorgänge',
  Dokumenteneingang:'Dokumente zuordnen', Terminportal:'Terminanfragen', Module:'Modulverwaltung',
  Einstellungen:'Kontoeinstellungen',
}
const demoLinks:Partial<Record<Page,string>> = {
  Patienten:'Patientenliste', Praxisübersicht:'Praxisübersicht', Einstellungen:'Einstellungen', Erweiterungen:'Erweiterungen',
}
function navigationGroup(page:Page) {
  if (['Startseite','Kalender','Patienten','Aktensuche','Aufgaben','Heute in der Praxis'].includes(page)) return ''
  if (['Marktplatz','Module','Wartung','Generalprobe','Pilotbetrieb','Einstellungen','Erweiterungen','Änderungsprotokoll'].includes(page)) return 'Verwaltung'
  return 'Praxis'
}
const isTablet = () => window.innerWidth < 1050

export function App() {
  return <SessionGate>{session => <Workspace user={session.user} session={session}/>}</SessionGate>
}

type Editor =
  | { kind: 'appointment', draft: AppointmentDraft }
  | { kind: 'patient', draft?: Patient }
  | { kind: 'import' }
  | { kind: 'search' }

export function Workspace({user, session, exampleId, previews}: {
  user: User, session?: WorkspaceSession, exampleId?: string, previews?: readonly DemoSection[],
}) {
  const readOnly = !session
  const catalogRevision = session?.catalogRevision
  const calendar = can(user,'core.calendar.read')
  const manage = can(user,'core.calendar.manage')
  const directory = can(user,'core.patients.read')
  const create = can(user,'core.patients.write')
  const [page, setPage] = useState<Page>('Startseite')
  const [hideNames, setHideNames] = useState(false)
  const [pilotRefresh,refreshPilot]=useState(0)
  const [patientId, setPatientId] = useState<string>()
  const [source,setSource]=useState<SearchTarget>()
  const [target,setTarget] = useState<RecordTarget>()
  const [todayView,setTodayView]=useState<TodayView>({filter:'all',order:'oldest'})
  const [listId,setListId]=useState<string>()
  const [editor, setEditor] = useState<Editor>()
  const [sidebar, setSidebar] = useState(!isTablet())
  const [compact,setCompact]=useState(isTablet)
  const overlay=compact && sidebar
  const side=useRef<HTMLElement>(null)
  const toggle=useRef<HTMLButtonElement>(null)
  const content=useRef<HTMLElement>(null)
  const focus=useRef<'content'|'toggle'|'navigation'|null>(null)
  const hideSidebar=()=>{
    focus.current='toggle'
    setSidebar(false)
  }
  useLayoutEffect(()=>{
    // Run after inert has changed and the previous dialog has released focus.
    const request=focus.current
    focus.current=null
    if(request==='toggle') toggle.current?.focus()
    if(request==='content') content.current?.focus()
    if(request==='navigation') {
      const current=side.current?.querySelector<HTMLElement>('nav [aria-current]') ?? side.current?.querySelector('nav button')
      current?.focus()
    }
  })
  const [revision, setRevision] = useState(0)
  const [toast, setToast] = useState('')
  const [now, setNow] = useState(new Date())
  const schedule = useSchedule()
  const patientQuery = useQuery<Patient>(directory && patientId ? '/patients/'+patientId : null, revision)
  const [filter,setFilter] = useState({q:'',offset:0})
  const accessRevision = revision + '/' + catalogRevision
  const usersQuery = useQuery<User[]>('/users', accessRevision)
  const modulesQuery = useQuery<ModuleInfo[]>('/modules', accessRevision)
  const practiceQuery = useQuery<Practice>('/practice', revision)
  const practice = practiceQuery.data
  const users = usersQuery.data
  const modules = modulesQuery.data
  // The staff directory describes roles at the practice, not the demo session.
  const profile = !readOnly && users?.find(u=>u.id===user.id)
  const me = profile ? {...user, ...profile,permissions:user.coverageOnly || user.teamOnly ? user.permissions : profile.permissions ?? user.permissions} : user
  const audit = can(me,'core.audit.read')
  const patient = patientQuery.data
  const owner=!!me.roles?.includes('admin')
  const rehearsal=owner && !me.coverageOnly && !me.teamOnly
  const seriesModules=modules?.filter(m=>m.active && m.series && owner) ?? []
  const currentList=seriesModules.find(m=>m.id===listId) ?? seriesModules[0]
  const boards=modules?.filter(m=>m.active && m.quotaSeries && m.permissions.includes('entries:read') &&
    can(me,'core.patients.read') && can(me,'core.records.read') && quotaAdminForms.every(f=>can(me,formPermission(m.id,f,'read')))) ?? []
  const ledgers=modules?.filter(m=>m.active && m.invoicing && canBill(me,m.id)) ?? []
  const inbox=directory && can(me,'core.documents.read') && can(me,'core.documents.write')
  const portal=featureEnabled(me,'portal') && directory && calendar && manage && !me.coverageOnly && !me.teamOnly
  const visits=featureEnabled(me,'visits') && directory && calendar && manage && can(me,'core.records.read') &&
    can(me,'core.records.write') && !!modules?.some(m=>m.id==='physiotherapy' && m.active && m.series &&
      m.permissions.includes('entries:read') && m.permissions.includes('entries:write') &&
      can(me,formPermission(m.id,'session','write')) && m.forms.every(f=>can(me,formPermission(m.id,f.id,'read'))))
  const planning=rehearsal && directory && calendar && manage && can(me,'core.practice.manage') && featureEnabled(me,'planning')
  const devices=rehearsal && directory && can(me,'core.records.write') && featureEnabled(me,'devices')
  const lab=session?.environment==='test'
  const kim=lab && rehearsal && directory && can(me,'core.records.read') && can(me,'core.records.write')
    && can(me,'core.export.run') && featureEnabled(me,'kim')
  const maintenance=rehearsal && can(me,'core.practice.manage') && featureEnabled(me,'maintenance')
  const marketplace=rehearsal && can(me,'core.modules.install') && featureEnabled(me,'marketplace')
  const sections: Section[] = navigation.filter(({page}) => {
    if (readOnly) return ['Startseite', 'Kalender', 'Patienten', 'Aktensuche', 'Aufgaben'].includes(page)
    if (page === 'Generalprobe' || page === 'Pilotbetrieb') return rehearsal
    if (page === 'Kalender') return calendar
    if (page === 'Aktensuche') return directory && can(me,'core.records.read')
    if (page === 'Patienten') return directory
    if (page === 'Serienübersicht') return !!currentList
    if (page === 'Kontingente') return !!boards.length
    if (page === 'Rechnungen') return !!ledgers.length
    if (page === 'Terminportal') return portal
    if (page === 'Wochenvergleich') return planning
    if (page === 'Geräteeingang') return devices
    if (page === 'KIM-Postfach') return kim
    if (page === 'Wartung') return maintenance
    if (page === 'Marktplatz') return marketplace
    if (page === 'Hausbesuche') return visits
    if (page === 'Praxisübersicht') return rehearsal && calendar
    if (page === 'Heute in der Praxis') return directory
    if (page === 'Dokumenteneingang') return inbox
    if (page === 'Aufgaben') return directory || can(user,'core.workflows.manage')
    if (page === 'Module') return can(user,'core.modules.install') || can(user,'core.records.read')
    return true
  })
  // Public previews have their own views. Never mount an administrative editor for a guest.
  if (readOnly && previews) sections.push(...previews)
  const Preview = readOnly && previews?.find(item => item.page === page)?.view
  const error = usersQuery.error || modulesQuery.error || practiceQuery.error

  function visit(next: Page, id?: string) {
    focus.current='content'
    if (page===next && patientId===id && !overlay && !editor) {
      focus.current=null
      content.current?.focus()
    }
    setPage(next)
    setPatientId(id)
    setTarget(undefined)
    setSource(undefined)
    setEditor(undefined)
    if (isTablet()) setSidebar(false)
  }
  function openToday(item:TodayItem) {
    visit('Patienten',item.patient.id)
    const {moduleId,id,reference}=item
    switch (item.source) {
      case 'replacement': setTarget({moduleId,seriesId:reference,replacementId:id,fromToday:true}); break
      case 'followUp': setTarget({moduleId,caseId:id,initialAction:'decision',fromToday:true}); break
      case 'draft': setTarget({moduleId,caseId:item.caseId,initialAction:item.form,fromToday:true}); break
      case 'evaluation': setTarget({moduleId,goalId:id,fromToday:true}); break
    }
  }
  const edit = (draft: AppointmentDraft) => {
    if (manage) setEditor({kind: 'appointment', draft})
    else if (draft.patientId) visit('Patienten',draft.patientId)
  }
  const add = () => edit(page==='Startseite' ? {date:calendarDate()} :
    {date: schedule.date, userId: schedule.staffId || undefined, patientId})
  const openDay = (id?:string,day=calendarDate()) => {
    schedule.showDay(day)
    schedule.setStaffId(id ?? '')
    schedule.setHidden([])
    schedule.setShowDone(true)
    visit('Kalender')
  }
  const openPatient = (id: string) => visit('Patienten', id)
  const addPatient = () => setEditor({kind:'patient'})
  const done = (message: string) => {
    setEditor(undefined)
    setRevision(r => r + 1)
    setToast(message)
  }
  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 30000)
    const resize = () => {
      if (isTablet() && side.current?.contains(document.activeElement)) focus.current='toggle'
      setCompact(isTablet())
      setSidebar(!isTablet())
    }
    const query = window.matchMedia('(max-width: 1049px)')
    query.addEventListener('change', resize)
    return () => {clearInterval(tick); query.removeEventListener('change', resize)}
  }, [])
  useEffect(() => {
    if (!toast) return
    const hide = window.setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(hide)
  }, [toast, revision])
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!document.querySelector('dialog[open]')) setEditor({kind:'search'})
      }

    }
    document.addEventListener('keydown', shortcuts)
    return () => document.removeEventListener('keydown', shortcuts)
  }, [])
  const close = () => setEditor(undefined)
  if (error) return <div className="center"><ErrorBox message={error}/><Button variant="outline" onPress={() => setRevision(n => n+1)}>Erneut versuchen</Button>{session && <Button variant="link" onPress={session.logout}>Abmelden</Button>}</div>
  if (!users || !modules || !practice) return <div className="center"><Loading/></div>
  return <div className={'shell' + (sidebar ? ' open' : '')}>
    {!overlay && <a className="skip-content" href="#workspace-content" onClick={event=>{
      event.preventDefault()
      content.current?.focus()
    }}>Zum Hauptinhalt</a>}
    {sidebar && <>
      <div className="scrim" aria-hidden="true" onClick={hideSidebar}/>
      <aside id="workspace-sidebar" ref={side} aria-label="Seitenleiste" role={overlay?'dialog':undefined}
        aria-modal={overlay||undefined} onKeyDown={event=>{
          if(!overlay || event.defaultPrevented) return
          if(event.key==='Escape') {
            event.preventDefault()
            hideSidebar()
          } else containTab(event)
        }}>
        <div className="side-logo"><Brand/><Button variant="ghost" className="mobile-close" onPress={hideSidebar} aria-label="Menü schließen"><X/></Button></div>
        <div className="side-content">
          <button className="searchbox" aria-keyshortcuts="Control+k Meta+k" onClick={() => setEditor({kind:'search'})}>
            <Search/>Suchen<kbd>{navigator.platform.includes('Mac') ? <Command size={12}/> : 'Strg'} K</kbd>
          </button>
          <nav aria-label="Hauptnavigation" onKeyDown={event=>{
            if(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
            const buttons=Array.from(event.currentTarget.querySelectorAll('button'))
            const index=buttons.indexOf(event.target as HTMLButtonElement)
            if(index<0) return
            const step=event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0
            const dest=event.key==='Home'?0:event.key==='End'?buttons.length-1:
              step?(index+step+buttons.length)%buttons.length:undefined
            if(dest===undefined)return
            event.preventDefault()
            buttons[dest].focus()
          }}>{sections.map(({page: label,icon:Icon},index) => {
            const group=navigationGroup(label)
            return <Fragment key={label}>
              {group && sections.length>7 && (!index || group!==navigationGroup(sections[index-1].page)) &&
                <span className="nav-section">{group}</span>}
              <button aria-current={page === label ? 'page' : undefined} onClick={() => visit(label)}><Icon/>{label}</button>
            </Fragment>
          })}
          </nav>
          {page === 'Kalender' && <>
            <MiniCalendar key={schedule.date} schedule={schedule} pick={day => {schedule.setDate(day); if (isTablet()) hideSidebar()}}/>
            <Categories schedule={schedule}/>
          </>}
        </div>
        <div className="account">
          {!session ? <a className="profile" href="https://openhealth.whatifthis.works/">
            <ArrowUpRight size={18}/><span><b>Zur Projektwebsite</b><small>OpenHealth</small></span>
          </a> : <Popover variant="unstyled" align="left" label="Benutzermenü" className="profile" button={<>
            <Avatar size={36} name={me.name}/><span><b>{me.name}</b><small>{me.coverageOnly ? 'Vertretung' : me.teamOnly ? 'Behandlungsteam' : me.roleNames?.join(' · ') || roles[me.role]}</small></span><ChevronDown/>
          </>}>
            {dismiss => <>
              <div className="account-email">{me.email}</div>
              <a href={session.accountUrl} target="_blank" rel="noopener noreferrer" onClick={dismiss}><UserRoundCog/>Keycloak-Konto<ArrowUpRight/></a>
              {audit && <button onClick={() => {dismiss(); visit('Protokoll')}}><History/>Änderungsprotokoll</button>}
              <button onClick={session.switchUser}><UserRoundCheck/>Benutzer wechseln</button>
              <button onClick={session.lock}><LockKeyhole/>Arbeitsplatz sperren</button>
              <button onClick={session.logout}><LogOut/>Abmelden</button>
            </>}
          </Popover>}
        </div>
      </aside>
    </>}
    <main ref={content} id="workspace-content" aria-label={patient ? fullName(patient) : page} tabIndex={-1} inert={overlay}>
      <header className="topbar">
        <Button variant="ghost" className="side-toggle" aria-label="Seitenleiste umschalten" ref={toggle}
          aria-expanded={sidebar} aria-controls={sidebar?'workspace-sidebar':undefined} onPress={()=>{
            if(sidebar) hideSidebar()
            else {focus.current='navigation';setSidebar(true)}
          }}><PanelLeft/></Button>
        {target?.fromToday ? <button className="breadcrumb" onClick={()=>visit('Heute in der Praxis')}>Zurück zu Heute</button> : patientId ? <button className="breadcrumb" onClick={() => visit('Patienten')}>Patienten</button> : <h1>{page}</h1>}
        {patient && <><span className="slash">/</span><h1>{fullName(patient)}</h1></>}
        <span className="grow"/>
        {page==='Startseite' && <StartTools practice={practice.name} hideNames={hideNames}
          toggleNames={directory ? ()=>setHideNames(v=>!v) : undefined}
          refresh={()=>{setNow(new Date());setRevision(r=>r+1)}} lock={session?.lock}/>}
        {page === 'Kalender' && <CalendarActions me={me} lab={lab} refresh={()=>setRevision(n=>n+1)} writable={manage} schedule={schedule} users={users} edit={edit}/>}
        {page==='Serienübersicht' && currentList && (seriesModules.length>1
          ? <NativeSelect aria-label="Fachmodul auswählen" value={currentList.id} onChange={e=>setListId(e.target.value)}>
            {seriesModules.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
          </NativeSelect> : <Badge>{currentList.name}</Badge>)}
        {page === 'Patienten' && !patientId && create && <Button variant="outline" onPress={() => setEditor({kind:'import'})}>Importieren</Button>}
        {page === 'Patienten' && (patientId ? patient && manage : create) && <Button onPress={patient ? add : addPatient}><Plus/>{patient ? 'Neuer Termin' : 'Neuer Patient'}</Button>}

      </header>
      {Preview ? <Preview openPatient={openPatient} openDocument={(id,documentId)=>{
        openPatient(id)
        setSource({ kind:'document', id:documentId, revision:1, line:1 })
      }} modules={modules} practice={practice} users={users} me={me}/> : <>
      {!readOnly && <PilotBanner revision={revision} updated={()=>refreshPilot(n=>n+1)}/>}
      {page==='Startseite' && <StartPage me={me} now={now} users={users} revision={accessRevision} readOnly={readOnly}
        hideNames={hideNames} add={manage ? add : undefined} addPatient={create ? addPatient : undefined}
        openExample={readOnly && exampleId ? () => {
          openPatient(exampleId)
          setTarget({ moduleId:'', documents:true })
        } : undefined}
        openPatient={openPatient} openDay={openDay} tasks={()=>visit('Aufgaben')} search={()=>setEditor({kind:'search'})}
        links={sections.flatMap(({page,icon})=>{
          const label=(readOnly ? demoLinks : quickLinks)[page]
          return label ? [{label,icon,open:()=>visit(page)}] : []
        })}/>}
      {page === 'Kalender' && <Calendar sites={featureEnabled(me,'sites')?practice.locations:undefined} schedule={schedule} users={users} revision={revision} edit={edit} now={now}/>}
      {page==='Aktensuche' && directory && can(me,'core.records.read') && <Suspense fallback={<Loading/>}>
        <RecordSearch documents={can(me,'core.documents.read')} open={({patient,kind,id,entryId,line,revision})=>{
          visit('Patienten',patient.id)
          setSource({kind,id,entryId,line,revision})
        }}/>
      </Suspense>}
      {page === 'Terminportal' && portal && <Suspense fallback={<Loading/>}>
        <PortalDesk me={me} refresh={()=>setRevision(n=>n+1)}/>
      </Suspense>}
      {page === 'Wochenvergleich' && planning && <Suspense fallback={<Loading/>}>
        {users?<Planning me={me} users={users} refresh={()=>setRevision(n=>n+1)}/>:<Loading error={usersQuery.error}/>}
      </Suspense>}
      {page === 'Geräteeingang' && devices && <Suspense fallback={<Loading/>}><Devices refresh={()=>setRevision(n=>n+1)}/></Suspense>}
      {page === 'KIM-Postfach' && kim && <Suspense fallback={<Loading/>}>
        <Kim refresh={()=>setRevision(n=>n+1)} openPatient={openPatient}/>
      </Suspense>}
      {page === 'Wartung' && maintenance && <Suspense fallback={<Loading/>}><Maintenance/></Suspense>}
      {page === 'Marktplatz' && marketplace && <Suspense fallback={<Loading/>}><Marketplace me={me} refresh={()=>setRevision(n=>n+1)}/></Suspense>}
      {page === 'Hausbesuche' && session && visits && <Suspense fallback={<Loading/>}>
        <Visits me={me} lock={session.lock} refresh={()=>setRevision(n=>n+1)}/>
      </Suspense>}
      {page === 'Praxisübersicht' && rehearsal && calendar && <Suspense fallback={<Loading/>}>
        <PracticeOverview me={me} modules={modules}/>
      </Suspense>}
      {page === 'Heute in der Praxis' && directory && <Suspense fallback={<Loading/>}>
        <Today key={accessRevision} modules={modules} view={todayView} remember={setTodayView}
          open={openToday} tasks={()=>visit('Aufgaben')}/>
      </Suspense>}
      {page === 'Dokumenteneingang' && inbox && <Suspense fallback={<Loading/>}>
        <DocumentInbox me={me} open={id=>{visit('Patienten',id);setTarget({moduleId:'',documents:true})}}/>
      </Suspense>}
      {page === 'Patienten' && (patient
        ? <RecordView open={(id,moduleId)=>{openPatient(id);if(moduleId)setTarget({moduleId})}} key={patient.id} patient={patient} modules={modules} me={me} practice={practice}
          source={source} target={target} users={users} kim={kim} refresh={()=>setRevision(n=>n+1)}
          edit={edit} revision={revision} editPatient={() => setEditor({kind:'patient',draft:patient})}/>
        : patientId ? <Loading error={patientQuery.error}/> : <Patients filter={filter} setFilter={setFilter} revision={revision} open={openPatient} add={create ? addPatient : undefined}/>)}
      {page === 'Einstellungen' && session && <Settings user={me} accountUrl={session.accountUrl} adminUrl={session.adminUrl} catalogRevision={catalogRevision}
        refresh={() => setRevision(n => n+1)} practice={can(me,'core.practice.manage') ?
          <PracticeSettings users={featureEnabled(me,'sites')?users:undefined} key={practice.revision} practice={practice} done={done}/> : undefined}/>}
      {page === 'Pilotbetrieb' && rehearsal && <Suspense fallback={<Loading/>}><Pilot me={me} refresh={pilotRefresh} changed={()=>setRevision(n=>n+1)}/></Suspense>}
      {page === 'Generalprobe' && rehearsal && <Suspense fallback={<Loading/>}><Rehearsal me={me} changed={()=>setRevision(n=>n+1)} openCase={(id,seriesId)=>{visit('Patienten',id);setTarget({moduleId:'physiotherapy',seriesId})}}/></Suspense>}
      {page === 'Aufgaben' && <Tasks me={me} users={users} readOnly={readOnly} openPatient={openPatient} addPatient={create ? addPatient : undefined}
        openCalendar={openDay}/>}
      {page === 'Protokoll' && audit && <Audit directory={directory}/>}
      {page==='Kontingente' && (boards.length ? <Suspense fallback={<Loading/>}>
        <QuotaBoard modules={boards} open={(moduleId,id,caseId)=>{
          visit('Patienten',id)
          setTarget({moduleId,caseId})
        }}/>
      </Suspense> : <div className="page">Keine Kontingentliste verfügbar.</div>)}
      {page==='Rechnungen' && (ledgers.length ? <Suspense fallback={<Loading/>}>
        <Ledger modules={ledgers} me={me} open={(moduleId,id,billId)=>{
          visit('Patienten',id)
          setTarget({moduleId,billId})
        }}/>
      </Suspense> : <div className="page">Keine Abrechnung verfügbar.</div>)}
      {page==='Serienübersicht' && (currentList
        ? <SeriesWorklist key={currentList.id} module={currentList} open={(id,seriesId)=>{
          visit('Patienten',id)
          setTarget({moduleId:currentList.id,seriesId})
        }}/>
        : <div className="page"><p>Es ist kein Serienmodul aktiv.</p></div>)}
      {page === 'Module' && <Modules modules={modules} owner={owner} isAdmin={can(user,'core.modules.install')} done={done}/>}
      </>}
    </main>
    {editor?.kind === 'appointment' && <AppointmentEditor practice={practice} draft={editor.draft} users={users} me={me}
      close={close} openPatient={openPatient} refresh={() => setRevision(n => n+1)} saved={(apt?: Appointment,message?:string) => {
        if (apt) schedule.reveal(apt)
        done(message ?? (apt ? 'Termin gespeichert' : 'Termin gelöscht'))
      }}/>}
    {editor?.kind === 'patient' && <PatientEditor open={openPatient} patient={editor.draft} close={close} saved={p => {done('Stammdaten gespeichert'); openPatient(p.id)}}/>}
    {editor?.kind === 'import' && create && <ImportPatient open={openPatient} close={close} saved={p => {done('Stammdaten importiert'); openPatient(p.id)}}/>}
    {editor?.kind === 'search' && <Palette directory={directory} sections={sections} create={create} manage={manage} close={close} visit={visit} add={add} addPatient={addPatient}/>}
    {toast && <div role="status" className="toast"><CheckCircle2 size={17}/>{toast}</div>}
  </div>
}

function Palette({directory, visit, close, add, addPatient, sections, create, manage}: {
  sections:Section[], create:boolean, manage:boolean,
  directory:boolean, visit: (page:Page,id?:string) => void, close: () => void, add: () => void, addPatient: () => void,
}) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const {data,error} = useDirectory(query,0,20,directory)
  const commands = [
    ...(manage ? [{label:'Neuer Termin', icon: Plus, run: add, hint: 'Aktion'}] : []),
    ...(create ? [{label:'Neuer Patient', icon: Plus, run: addPatient, hint: 'Aktion'}] : []),
    ...sections.map(({page,icon}) => ({label:page, icon, run: () => visit(page), hint:'Öffnen'})),
  ].filter(a => (a.label + ' ' + a.hint).toLowerCase().includes(query.toLowerCase().trim()))
  const actions = [...commands,...(data?.items ?? []).map(p=>({
    label:fullName(p),icon:ContactRound,hint:padDate(p.birthDate),run:()=>visit('Patienten',p.id),
  }))]
  useEffect(() => {document.querySelector('.palette .chosen')?.scrollIntoView({block:'nearest'})}, [active])
  return <Modal title="Suche und Befehle" onClose={close} className="palette">
    <SearchInput type="text" data-focus maxLength={120}
      aria-label="Patienten, Bereiche oder Aktionen suchen" role="combobox" aria-expanded="true"
      aria-autocomplete="list" aria-controls="command-results" aria-describedby="command-help"
      aria-activedescendant={actions[active]?'command-'+active:undefined} placeholder="Patienten, Bereiche oder Aktionen suchen …" value={query} onChange={e => {setQuery(e.target.value); setActive(0)}}
      onKeyDown={e => {
        if(e.nativeEvent.isComposing)return
        if (e.key === 'Enter') {e.preventDefault(); actions[active]?.run()}
        if (actions.length && ['ArrowDown','ArrowUp'].includes(e.key)) {
          e.preventDefault()
          setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + actions.length) % actions.length)
        }
      }}/>
    <small id="command-help">↑ ↓ auswählen · Eingabe öffnen · Esc schließen</small>
    <div className="commands" role="listbox" aria-label="Suchergebnisse" id="command-results">
      {actions.map(({label,icon:Icon,run,hint},idx) => <button key={idx} role="option" tabIndex={-1}
        id={'command-'+idx} aria-selected={idx===active} className={idx === active ? 'chosen' : ''} onClick={run}>
        <Icon/><span>{label}</span><small>{hint}</small></button>)}
    </div>
    {!actions.length && <p role="status">{error || (directory && !data ? 'Suche läuft …' : 'Keine Ergebnisse')}</p>}
  </Modal>
}

