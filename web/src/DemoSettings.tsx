import { Button } from '@/components/ui/button'
import { ItemGroup } from '@/components/ui/item'
import { Navigation } from '@/components/ui/navigation'
import { useState } from 'react'
import { Building2, Clock3, Fingerprint, ListChecks, MonitorSmartphone, ShieldCheck, UsersRound } from 'lucide-react'
import type { Practice } from '../../shared/practice'
import type { User } from '../../shared/types'
import { SettingsTeam } from './SettingsTeam'
import { SettingsRoles } from './SettingsRoles'
import { SettingsTitle } from './SettingsParts'
import { demoAccess } from './demo-admin'
import { practices } from './demo-cases'
import { specialty } from './demo'

const tabs = [
  ['Team', UsersRound], ['Rollen & Rechte', ShieldCheck], ['Praxis', Building2],
  ['Öffnungszeiten', Clock3], ['Workflows', ListChecks], ['Sicherheit', Fingerprint], ['Sitzungen', MonitorSmartphone],
] as const

function Info({title, subtitle, rows}: {title:string, subtitle:string, rows:string[][]}) {
  return <>
    <SettingsTitle title={title} subtitle={subtitle}/>
    <ItemGroup as="dl" className="demo-info">{rows.map(([key,value,note]) => <div key={key}>
      <dt>{key}</dt><dd>{value}{note && <small>{note}</small>}</dd>
    </div>)}</ItemGroup>
  </>
}

export function DemoSettings({practice,users,me}:{practice:Practice,users:User[],me:User}) {
  const [tab,select] = useState<typeof tabs[number][0]>('Team')
  const access = demoAccess(users)
  const location = practice.locations[0]
  const profile = practices[specialty]
  return <div className="settings">
    <Navigation className="settings-nav" aria-label="Einstellungsbereiche">
      {tabs.map(([name,Icon]) => <Button variant="plain" key={name} onPress={()=>select(name)}
        aria-current={tab===name?'page':undefined}><Icon/>{name}</Button>)}
    </Navigation>
    <div className="page settings-page" key={tab}><div className="settings-inner">
      {tab==='Team' && <SettingsTeam actor={me} access={access} revision={0}/>}
      {tab==='Rollen & Rechte' && <SettingsRoles actor={me} access={access} saved={()=>{}}/>}
      {tab==='Praxis' && <Info title={practice.name} subtitle={profile.label} rows={[
        ['Standort',location.name,location.address], ['Empfang',practice.phone,practice.email],
        ['Räume',location.rooms.join(' · ')], ['Vorlagen', practice.templates.map(t=>t.name).join(' · ')],
      ]}/>}
      {tab==='Öffnungszeiten' && <Info title="Öffnungszeiten" subtitle={location.name+' · Europe/Berlin'}
        rows={practice.hours.map((day,i)=>[
          ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'][i],
          day.open ? day.start+' – '+day.end+' Uhr' : 'Geschlossen',
        ])}/>}
      {tab==='Workflows' && <Info title="Automatische Aufgaben" subtitle="Auslöser, Zuständigkeit und Fälligkeit" rows={[
        ['Neue Patientenakte','Aufnahmebogen zuordnen','Empfang · am selben Tag'],
        ['Dokument abgelegt','Unterlagen auf Vollständigkeit prüfen','Behandlung · nach einem Tag'],
        ['Termin angelegt','Terminbestätigung vorbereiten','Empfang · am selben Tag'],
      ]}/>}
      {tab==='Sicherheit' && <Info title="Anmeldung und Sicherheit" subtitle="Beispielkonfiguration der Praxis" rows={[
        ['Anmeldung','Persönliches Konto über Keycloak'], ['Zweiter Faktor','Passkey','Praxisleitung · Praxisnotebook'],
        ['Arbeitsplatzsperre','Nach 5 Minuten Inaktivität'], ['Zugriffsprotokoll','Aktiv','Zugriffe auf Akten und Dokumente'],
      ]}/>}
      {tab==='Sitzungen' && <Info title="Aktive Sitzungen" subtitle="Beispielgeräte des Praxisteams" rows={[
        ['Praxisnotebook',users[0].name,'Chrome · macOS'], [location.rooms[1],users[1].name,'Safari · iPadOS'],
        ['Anmeldung',users.find(u=>u.role==='reception')!.name,'Firefox · Windows'],
      ]}/>}
    </div></div>
  </div>
}
