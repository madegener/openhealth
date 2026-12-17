import { Button } from '@/components/ui/button'
import { Toast } from '@/components/ui/feedback'
import { Navigation } from '@/components/ui/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { PackageOpen,ListChecks, Building2, CheckCircle2, Fingerprint, MonitorSmartphone, ShieldCheck, CalendarClock, UsersRound, ContactRound } from 'lucide-react'
import { can, type AccessOverview } from '../../shared/access'
import type { User } from '../../shared/types'
import { Loading, useQuery } from './common'
import { SettingsRoles } from './SettingsRoles'
import { SettingsSecurity, SettingsSessions } from './SettingsSecurity'
import { SettingsTeam } from './SettingsTeam'
import { SettingsCoverage } from './SettingsCoverage'
import { SettingsTreatment } from './SettingsTreatment'
import {setupOwner} from '../../shared/setup'
import {GuidedSetup} from './GuidedSetup'
import {PracticeProfiles} from './PracticeProfiles'
import './settings.css'

type Section = 'setup' | 'team' | 'roles' | 'treatment' | 'coverage' | 'security' | 'sessions' | 'practice' | 'profiles'

export function Settings({user, accountUrl, adminUrl, refresh, practice, catalogRevision}: {
  user: User, accountUrl: string, adminUrl?: string, refresh: () => void, practice?: ReactNode, catalogRevision?: string,
}) {
  const manageUsers = can(user, 'core.users.manage')
  const manageRoles = can(user, 'core.roles.manage')
  const profiles=setupOwner(user) && can(user,'core.workflows.manage')
  const owner = manageUsers && user.roles?.includes('admin')
  const [section, setSection] = useState<Section>(manageUsers ? 'team' : 'security')
  const [revision, setRevision] = useState(0)
  const [message, show] = useState('')
  const overview = useQuery<AccessOverview>(manageUsers || manageRoles ? '/roles' : null, revision + '/' + catalogRevision)
  const sections = [
    {id: 'setup', label: 'Einrichtung', icon: ListChecks, visible: setupOwner(user)},
    {id: 'team', label: 'Team', icon: UsersRound, visible: manageUsers},
    {id: 'roles', label: 'Rollen & Rechte', icon: ShieldCheck, visible: manageRoles || manageUsers},
    {id: 'treatment', label: 'Behandlungsteam', icon: ContactRound, visible: owner},
    {id: 'coverage', label: 'Vertretung', icon: CalendarClock, visible: owner},
    {id: 'security', label: 'Sicherheit', icon: Fingerprint, visible: true},
    {id: 'sessions', label: 'Sitzungen', icon: MonitorSmartphone, visible: true},
    {id: 'practice', label: 'Praxis', icon: Building2, visible: !!practice},
    {id: 'profiles', label: 'Praxisprofile', icon: PackageOpen, visible: profiles},
  ] as const

  function saved(text: string) {
    setRevision(old => old + 1)
    show(text)
    refresh()
  }
  useEffect(() => {
    if (!message) return
    const hide = window.setTimeout(() => show(''), 3500)
    return () => clearTimeout(hide)
  }, [message, revision])

  return <div className="settings">
    <Navigation className="settings-nav" aria-label="Einstellungsbereiche">
      {sections.filter(item => item.visible).map(({id, icon: Icon, label}) =>
        <Button variant="plain" key={id} aria-current={section === id ? 'page' : undefined}
          onPress={() => setSection(id)}><Icon/>{label}</Button>)}
    </Navigation>
    <div className="page settings-page" key={section}>
      <div className="settings-inner">
        {section==='setup' && setupOwner(user) && (overview.data ?
          <GuidedSetup actor={user} access={overview.data} saved={saved} revision={revision}
            adminUrl={adminUrl} catalogRevision={catalogRevision}/> : <Loading error={overview.error}/>)}
        {(section === 'roles' || section === 'team') && (!overview.data
          ? <Loading error={overview.error}/>
          : section === 'team'
            ? <SettingsTeam actor={user} access={overview.data} adminUrl={adminUrl} revision={revision} saved={saved}/>
            : <SettingsRoles actor={user} access={overview.data} saved={saved}/>)}
        {section === 'security' && <SettingsSecurity user={user} accountUrl={accountUrl} managementEnabled={overview.data?.managementEnabled}/>}
        {section === 'treatment' && owner && <SettingsTreatment revision={revision} saved={saved}/>}
        {section === 'coverage' && owner && <SettingsCoverage revision={revision} saved={saved}/>}
        {section === 'sessions' && <SettingsSessions user={user}/>}
        {section === 'practice' && practice}
        {section === 'profiles' && profiles && <PracticeProfiles saved={saved}/>}
      </div>
    </div>
    {message && <Toast><CheckCircle2 size={17}/>{message}</Toast>}
  </div>
}
