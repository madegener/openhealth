import { Button, LinkButton } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { FieldGroup, FieldSet, Form, FormActions, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { Item, ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { Badge } from '@/components/ui/badge'
import { useState } from 'react'
import { AlertTriangle, ArrowUpRight, Eye, EyeOff, KeyRound, LockKeyhole, LogOut, Pencil, Plus, UsersRound } from 'lucide-react'
import { can, canAssign, type AccessOverview, type UserResult } from '../../shared/access'
import type { User } from '../../shared/types'
import { Actions, api, Avatar, Empty, ErrorBox, Loading, Modal, useAction, useQuery } from './common'
import { ConfirmChange, SettingsSearch, SettingsTitle, type Saved } from './SettingsParts'

type TeamProps = { actor: User, access: AccessOverview, saved?: Saved, revision: number, adminUrl?: string }
type Editor = { member?: User }
const roleIds = (user: User) => user.roles ?? [user.role]
const loginStatus = (member: User) => !member.active ? 'disabled' : !member.keycloakId ? 'pending' : 'active'
const statusLabels = {active: 'Aktiv', pending: 'Ohne Zugang', disabled: 'Deaktiviert'}
const statusClasses = {active: 'green', pending: 'settings-pending', disabled: ''}
type AccountAction = 'logout' | 'reset-password'

export function SettingsTeam({actor, access, saved, revision, adminUrl}: TeamProps) {
  const {data: users, error} = useQuery<User[]>('/users', revision)
  const [query, search] = useState('')
  const [status, filter] = useState('')
  const [editor, edit] = useState<Editor>()
  const [secret, reveal] = useState<{name: string, login: string, password: string}>()
  const [warning, warn] = useState<UserResult>()
  const retry = useAction()
  if (!users) return <Loading error={error}/>
  const selected = users.filter(member => {
    const text = [member.name, member.email, member.loginEmail, ...member.roleNames ?? []].join(' ')
    return (!status || loginStatus(member) === status) && text.toLowerCase().includes(query.trim().toLowerCase())
  })
  const connected = users.filter(member => loginStatus(member) === 'active').length

  function complete(member: UserResult, message: string) {
    edit(undefined)
    if (member.warning) warn(member)
    else if (warning?.id === member.id) warn(undefined)
    if (member.temporaryPassword) reveal({
      name: member.name, login: member.loginEmail || member.email, password: member.temporaryPassword,
    })
    saved?.(message)
  }

  return <>
    <SettingsTitle title="Praxisteam" subtitle={users.length + (users.length === 1 ? ' Mitglied' : ' Mitglieder') +
      ' · ' + connected + (connected === 1 ? ' aktiver Zugang' : ' aktive Zugänge')}>
      {saved && <Button onPress={() => edit({})}><Plus/>Neues Mitglied</Button>}
    </SettingsTitle>
    {!access.managementEnabled && <div className="settings-note">
      <LockKeyhole size={17}/>Die automatische Kontoverwaltung ist nicht eingerichtet. Teammitglieder können ohne Zugang eingeplant werden.
    </div>}
    {warning && <>
      <div role="alert" className="settings-note"><AlertTriangle size={17}/>
        <span><b>{warning.name}</b> · {warning.warning}</span>
        <Button variant="link" isDisabled={retry.busy} onPress={() => retry.run(async () => {
          const result = await api<UserResult>('/users/' + warning.id, 'PATCH', {active: false})
          complete(result, result.warning ? 'Lokal deaktiviert' : 'Zugang deaktiviert')
        })}>Erneut versuchen</Button>
      </div>
      <ErrorBox message={retry.error}/>
    </>}
    <div className="settings-tools">
      <SettingsSearch label="Name, E-Mail oder Rolle suchen" value={query} change={search}/>
      <NativeSelect aria-label="Zugangsstatus" value={status} onChange={event => filter(event.target.value)}>
        <option value="">Alle Zugänge</option>
        {Object.entries(statusLabels).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </NativeSelect>
    </div>
    {selected.length ? <ItemGroup>
      <Item className="settings-person heading">
        <span>Teammitglied</span><span>Rollen</span><span>Zugang</span>
      </Item>
      {selected.map(member => {
        const state = loginStatus(member)
        return <Item key={member.id} className="settings-person" onPress={saved ? () => edit({member}) : undefined}
          aria-label={saved ? member.name + ' bearbeiten' : undefined}>
          <span className="name"><Avatar name={member.name} size={36}/>
            <span>{member.name}{member.id === actor.id && <small className="settings-self"> (Sie)</small>}
              <small className="settings-email">{member.email}</small>
            </span>
          </span>
          <span className="settings-tags">{member.teamOnly && <Badge>Behandlungsteam</Badge>}{member.coverageOnly && <Badge>Vertretung</Badge>}{roleIds(member).map(id => <Badge key={id}>
            {access.roles.find(role => role.id === id)?.name ?? id}</Badge>)}</span>
          <span><Badge className={statusClasses[state]}>{statusLabels[state]}</Badge></span>
          {saved && <Pencil size={16}/>}
        </Item>
      })}
    </ItemGroup> : <Empty icon={UsersRound}>Keine passenden Teammitglieder gefunden.</Empty>}
    {saved && editor && <MemberEditor actor={actor} access={access} member={editor.member} adminUrl={adminUrl}
      close={() => edit(undefined)} complete={complete}/>}
    {secret && <InitialPassword {...secret} close={() => reveal(undefined)}/>}
  </>
}

function MemberEditor({actor, access, member, adminUrl, close, complete}: {
  actor: User, access: AccessOverview, member?: User, adminUrl?: string,
  close: () => void, complete: (result: UserResult, message: string) => void,
}) {
  const action = useAction()
  const self = member?.id === actor.id
  const owner = roleIds(actor).includes('admin')
  const [roles, selectRoles] = useState<string[]>(member ? roleIds(member) : [])
  const [login, setLogin] = useState(!member && access.managementEnabled ? 'provision' : 'local')
  const [active, setActive] = useState(member?.active ?? true)
  const [confirm, setConfirm] = useState<AccountAction>()
  const linked = !!member?.keycloakId
  const assignable = access.roles.filter(role => canAssign(actor, role.permissions) && (role.id !== 'admin' || owner))
  const locked = !self && !!member && !roleIds(member).every(id => assignable.some(role => role.id === id))
  function cancel() { if (!action.busy) close() }
  const provision = !linked && active && login === 'provision'
  const manual = !linked && active && login === 'manual'
  const handleSave = action.submit(async fields => {
    if (locked) return
    if (!roles.length) throw new Error('Bitte wählen Sie mindestens eine Rolle aus.')
    const result = await api<UserResult>('/users' + (member ? '/' + member.id : ''), member ? 'PATCH' : 'POST', {
      name: fields.get('name'), email: fields.get('email'),
      ...(!self ? {roles} : {}), ...(member && !self ? {active} : {}),
      ...(provision ? {provision: true} : {}),
      ...(manual ? {keycloakId: fields.get('keycloakId')?.toString().trim()} : {}),
      ...(!member && owner && fields.get('scope')==='coverage' ? {coverageOnly: true} : {}),
      ...(!member && owner && fields.get('scope')==='treatment' ? {teamOnly: true} : {}),
    })
    complete(result, provision ? 'Zugang angelegt' : 'Teammitglied gespeichert')
  })
  return <>
    <Modal title={member ? 'Teammitglied bearbeiten' : 'Neues Teammitglied'} onClose={cancel} className="settings-dialog settings-member">
      <Form layout="grid" onSubmit={handleSave}>
        <Label>Name<Input name="name" data-focus required maxLength={120} readOnly={locked} defaultValue={member?.name}/></Label>
        <Label>E-Mail-Adresse<Input type="email" name="email" required maxLength={254} readOnly={locked} defaultValue={member?.email}/></Label>
        <FieldSet className="wide settings-choice" disabled={self || locked}>
          <legend>Rollen</legend>
          <div className="settings-checks">
            {access.roles.filter(role => roles.includes(role.id) || !self && !locked && assignable.includes(role)).map(role =>
              <Label className="checkbox" key={role.id}>
                <NativeCheckbox checked={roles.includes(role.id)}
                  onChange={event => selectRoles(event.target.checked ? [...roles,role.id] : roles.filter(id => id !== role.id))}/>
                {role.name}
              </Label>)}
          </div>
          <small>{self ? 'Ihre eigenen Rollen können Sie nicht ändern.'
            : locked ? 'Dieses Konto hat weitergehende Berechtigungen. Die Praxisleitung kann es bearbeiten.'
              : 'Alle Rechte der gewählten Rollen gelten gemeinsam.'}</small>
        </FieldSet>
        {!member && owner && <Label className="wide">Patientenzugriff
          <NativeSelect name="scope">
            <option value="all">Praxisweit gemäß den Rollen</option>
            <option value="treatment">Nur zugeordnete Patienten im Behandlungsteam</option>
            <option value="coverage">Als Vertretung anlegen</option>
          </NativeSelect>
          <small>Behandlungsteam und Vertretung beginnen ohne Patientenzugriff. Die Praxisleitung vergibt ihn im jeweiligen Einstellungsbereich.</small>
        </Label>}
        {member?.teamOnly && <small className="wide settings-note">Die Praxisleitung verwaltet die Zuordnungen und Ausnahmezugriffe unter „Behandlungsteam“.</small>}
        {member?.coverageOnly && <small className="wide settings-note">Vertretung mit Zugriff ausschließlich auf befristet freigegebene Akten. Die Praxisleitung verwaltet die Freigaben unter „Vertretung“.</small>}
        {linked ? <div className="wide settings-login">
          <div><KeyRound size={17}/><b>{member?.managed ? 'Keycloak-Zugang' : 'Verknüpftes Keycloak-Konto'}</b></div>
          {member?.loginEmail && <small>Die Anmeldung bleibt bei {member.loginEmail}, auch wenn Sie die Kontaktadresse ändern.</small>}
          {!member?.managed && <small>Das Passwort wird direkt in Keycloak verwaltet.</small>}
          <Disclosure><DisclosureTrigger>Benutzer-ID anzeigen</DisclosureTrigger><code>{member?.keycloakId}</code></Disclosure>
          {!self && <div className="settings-inline">
            {!locked && member?.managed && member.active && access.managementEnabled &&
              <Button variant="outline" type="button" onPress={() => setConfirm('reset-password')}>Passwort zurücksetzen</Button>}
            {can(actor,'core.sessions.manage') && member?.active &&
              <Button variant="outline" type="button" onPress={() => setConfirm('logout')}><LogOut/>Überall abmelden</Button>}
          </div>}
        </div> : !locked && active && <>
          <Label className="wide">Anmeldung
            <NativeSelect value={login} onChange={event => setLogin(event.target.value)}>
              {access.managementEnabled && <option value="provision">Neues Keycloak-Konto anlegen</option>}
              <option value="local">Ohne Zugang einplanen</option>
              {owner && <option value="manual">Bestehendes Keycloak-Konto verknüpfen</option>}
            </NativeSelect>
            <small>{provision ? 'Die E-Mail-Adresse wird zum Anmeldenamen. Das Startpasswort erscheint einmalig nach dem Speichern.'
              : manual ? 'Prüfen Sie die Identität vor dem Speichern. Die Zuordnung ist dauerhaft.'
                : 'Das Teammitglied kann eingeplant werden. Der Zugang lässt sich später einrichten.'}</small>
          </Label>
          {manual && <Label className="wide">Keycloak-Benutzer-ID
            <Input name="keycloakId" required autoComplete="off" spellCheck={false} placeholder="UUID aus Keycloak"/>
            {adminUrl && <LinkButton variant="link" href={adminUrl} target="_blank" rel="noopener noreferrer">Benutzerverwaltung öffnen<ArrowUpRight size={14}/></LinkButton>}
          </Label>}
        </>}
        {member && !self && !locked && <Label className="wide checkbox">
          <NativeCheckbox checked={active} onChange={event => setActive(event.target.checked)}/>Teammitglied aktiv
        </Label>}
        {member?.active && !active && <small className="wide settings-note">Die Deaktivierung beendet den Zugriff auf OpenHealth und alle laufenden Sitzungen.</small>}
        {locked ? <FormActions><span className="grow"/><Button variant="outline" type="button" onPress={cancel}>Schließen</Button></FormActions>
          : <Actions action={action} onClose={cancel} label={provision ? 'Zugang anlegen' : 'Speichern'}/>}
      </Form>
    </Modal>
    {confirm && member && <ConfirmChange
      title={confirm === 'logout' ? 'Überall abmelden?' : 'Passwort zurücksetzen?'}
      label={confirm === 'logout' ? 'Abmelden' : 'Zurücksetzen'} close={() => setConfirm(undefined)}
      confirm={async () => {
        const result = await api<{temporaryPassword: string} | undefined>('/users/' + member.id + '/' + confirm, 'POST')
        complete({...member, ...result}, confirm === 'logout' ? 'Sitzungen beendet' : 'Passwort zurückgesetzt')
      }}>
      {confirm === 'logout'
        ? 'Alle OpenHealth-Sitzungen von ' + member.name + ' werden beendet. Ungespeicherte Eingaben können verloren gehen.'
        : member.name + ' erhält ein neues Startpasswort. Das bisherige Passwort wird sofort ungültig.'}
    </ConfirmChange>}
  </>
}

function InitialPassword({name, login, password, close}: {name: string, login: string, password: string, close: () => void}) {
  const [visible, setVisible] = useState(false)
  return <Modal title="Startpasswort" onClose={close} className="settings-dialog">
    <FieldGroup>
      <p className="wide">Geben Sie das Startpasswort persönlich oder über einen geschützten Kanal an <b>{name}</b> weiter. Es wird nur hier angezeigt.</p>
      <Label className="wide">Anmeldename<Input readOnly value={login}/></Label>
      <div className="wide settings-secret">
        <Input aria-label="Startpasswort" readOnly type={visible ? 'text' : 'password'} value={password}
          spellCheck={false} autoComplete="off" onFocus={event => event.currentTarget.select()}/>
        <Button variant="ghost" data-focus onPress={() => setVisible(!visible)}
          aria-label={visible ? 'Passwort ausblenden' : 'Passwort anzeigen'}>{visible ? <EyeOff/> : <Eye/>}</Button>
      </div>
      <FormActions><span className="grow"/><Button onPress={close}>Fertig</Button></FormActions>
    </FieldGroup>
  </Modal>
}
