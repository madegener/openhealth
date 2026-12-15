import { useEffect, useState } from 'react'
import {
  ArrowUpRight, ChevronRight, Fingerprint, KeyRound, LockKeyhole, Monitor, MonitorSmartphone, RefreshCw, Smartphone, Usb,
} from 'lucide-react'
import { can, type ActiveSession, type Credential } from '../../shared/access'
import type { User } from '../../shared/types'
import { api, Avatar, Empty, ErrorBox, formatTimestamp, Loading, useQuery } from './common'
import { ConfirmChange, SettingsTitle } from './SettingsParts'

const methods = [
  { type: 'password', action: 'password', name: 'Passwort', icon: KeyRound, label: 'Passwort ändern', webAuthn: false },
  { type: 'otp', action: 'totp', name: 'Authenticator-App', icon: Smartphone, label: 'Authenticator einrichten', webAuthn: false },
  { type: 'webauthn-passwordless', action: 'passkey', name: 'Passkey', icon: Fingerprint, label: 'Passkey hinzufügen', webAuthn: true },
  { type: 'webauthn', action: 'security-key', name: 'Sicherheitsschlüssel', icon: Usb, label: 'Schlüssel hinzufügen', webAuthn: true },
] as const

// The registration ceremony runs on the identity provider's origin, not the application host.
export function webAuthnOrigin(accountUrl: string) {
  const { hostname, protocol } = new URL(accountUrl)
  if (hostname === 'localhost') return true
  return protocol === 'https:' && !hostname.startsWith('[') && !/^\d+(?:\.\d+){3}$/.test(hostname)
}

export function SettingsSecurity({user, accountUrl, managementEnabled}: {
  user: User, accountUrl: string, managementEnabled?: boolean,
}) {
  const {data: credentials, error} = useQuery<Credential[]>(managementEnabled === false ? null : '/credentials')
  const webAuthn = webAuthnOrigin(accountUrl)
  return <>
    <SettingsTitle title="Anmeldung & Sicherheit" subtitle="Verwalten Sie die Anmeldemethoden für Ihr persönliches Praxiskonto."/>
    <div className="settings-user">
      <Avatar name={user.name} size={42}/>
      <div className="grow"><b>{user.name}</b><small>{user.email}</small></div>
      <a className="btn" href={accountUrl} target="_blank" rel="noopener noreferrer">Keycloak-Konto<ArrowUpRight/></a>
    </div>
    <div className="list">
      {methods.map(({type, action, name, icon: Icon, label, webAuthn: needsDomain}) => {
        const configured = credentials?.filter(credential => credential.type === type)
        const disabled = needsDomain && !webAuthn
        return <div key={type} className="settings-method">
          <span className="settings-symbol"><Icon size={20}/></span>
          <div className="grow">
            <b>{name}</b>
            {configured?.map(({label: device, createdAt}, index) =>
              <small key={index}>{device || 'Eingerichtet'}{createdAt && ' · ' + formatTimestamp(createdAt)}</small>)}
            {configured?.length === 0 && <small>Noch nicht eingerichtet</small>}
          </div>
          {disabled ? <button className="btn" disabled aria-describedby="webauthn-hint">{label}</button>
            : <a className="btn" href={'/api/v1/auth/login?action=' + action}>{label}<ChevronRight/></a>}
        </div>
      })}
    </div>
    {!webAuthn && <div className="settings-note" id="webauthn-hint"><LockKeyhole size={17}/>
      Passkeys und Sicherheitsschlüssel benötigen eine Keycloak-Adresse mit HTTPS und Domain oder localhost.
    </div>}
    {(error || managementEnabled === false) && <p className="hint">Die Liste der eingerichteten Methoden ist hier nicht verfügbar. Öffnen Sie dafür Ihr Keycloak-Konto.</p>}
    <p className="hint">Zum Ändern einer Anmeldemethode melden Sie sich erneut bei Keycloak an. Speichern Sie vorher offene Eingaben.</p>
  </>
}

export function SettingsSessions({user}: {user: User}) {
  const manage = can(user, 'core.sessions.manage')
  const [revision, update] = useState(0)
  const [confirm, select] = useState<ActiveSession>()
  const [own, filter] = useState(false)
  const [message, show] = useState('')
  const {data, error} = useQuery<ActiveSession[]>('/sessions', revision)
  const refresh = () => update(n => n + 1)
  useEffect(() => {
    const interval = window.setInterval(() => { if (!document.hidden) refresh() }, 30000)
    return () => clearInterval(interval)
  }, [])
  useEffect(() => {
    const timeout = window.setTimeout(() => show(''), 3500)
    return () => clearTimeout(timeout)
  }, [message, revision])
  if (!data) return <Loading error={error}/>
  const sessions = data.filter(session => !own || session.userId === user.id)
  return <>
    <SettingsTitle title="Aktive Sitzungen" subtitle={manage ? 'Offene OpenHealth-Sitzungen in Ihrer Praxis.' : 'Ihre offenen OpenHealth-Sitzungen auf allen Geräten.'}>
      <div className="settings-inline">
        {manage && <select aria-label="Sitzungen anzeigen" value={own ? 'mine' : 'all'} onChange={event => filter(event.target.value === 'mine')}>
          <option value="all">Gesamtes Team</option><option value="mine">Nur meine</option>
        </select>}
        <button className="btn square" title="Aktualisieren" aria-label="Sitzungen aktualisieren" onClick={refresh}><RefreshCw/></button>
      </div>
    </SettingsTitle>
    <ErrorBox message={error}/>
    {!sessions.length ? <Empty icon={MonitorSmartphone}>Keine aktiven Sitzungen gefunden.</Empty> :
      <div className="list">
        <div className="table-row settings-device heading">
          <span>Konto und Gerät</span><span>Angemeldet seit</span><span>Letzte Aktivität</span>
        </div>
        {sessions.map(session => {
          const Icon = /Android|iPhone|iPad|Mobil/i.test(session.device) ? Smartphone : Monitor
          return <div key={session.id} className="table-row settings-device">
            <div className="name">
              <span className="settings-symbol"><Icon size={19}/></span>
              <div>{session.userName}<small>{session.device}</small></div>
            </div>
            <time dateTime={session.createdAt} title={'Spätestes Ende am ' + formatTimestamp(session.expiresAt)}>
              {formatTimestamp(session.createdAt)}
            </time>
            <time dateTime={session.lastActivity} title={'Sperre bei Inaktivität am ' + formatTimestamp(session.idleUntil)}>
              {formatTimestamp(session.lastActivity)}
            </time>
            {session.current ? <span className="chip green">Diese Sitzung</span>
              : <button className="btn" onClick={() => select(session)} aria-label={'Sitzung von ' + session.userName + ' auf ' + session.device + ' beenden'}>Beenden</button>}
          </div>
        })}
      </div>}
    <p className="hint">Die Liste aktualisiert sich alle 30 Sekunden. Die aktuelle Sitzung beenden Sie über das Benutzermenü.</p>
    {message && <div role="status" className="toast">{message}</div>}
    {confirm && <ConfirmChange title="Sitzung beenden?" label="Beenden" close={() => select(undefined)}
      confirm={async () => {
        await api('/sessions/' + confirm.id, 'DELETE')
        select(undefined)
        show('Sitzung beendet')
        refresh()
      }}>
      {confirm.userName} wird auf diesem Gerät abgemeldet ({confirm.device}). Ungespeicherte Eingaben können verloren gehen.
    </ConfirmChange>}
  </>
}
