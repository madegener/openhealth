import { useState } from 'react'
import { Check, Copy, LockKeyhole, Minus, Pencil, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { can, canAssign, withRequirements, type AccessOverview, type AccessRole, type Permission } from '../../shared/access'
import type { User } from '../../shared/types'
import { Actions, api, Empty, Modal, useAction } from './common'
import { ConfirmChange, SettingsSearch, SettingsTitle, type Saved } from './SettingsParts'

type Props = {actor: User, access: AccessOverview, saved: Saved}
type RoleDraft = {role?: AccessRole, copy?: AccessRole}

function groups(permissions: Permission[], filter: string) {
  const result = new Map<string, Permission[]>()
  const query = filter.toLowerCase().trim()
  for (const p of permissions) {
    if (query && ![p.id, p.name, p.group].some(value => value.toLowerCase().includes(query))) continue
    const list = result.get(p.group) ?? []
    list.push(p)
    result.set(p.group, list)
  }
  return [...result.entries()]
}

// Removing a prerequisite removes only the permissions that depend on it.
// The same relationship is shown beside each checkbox before saving.
export function setPermission(current: string[], id: string, checked: boolean, catalog: Permission[]) {
  if (checked) return withRequirements([...current, id], catalog)
  return current.filter(other => !withRequirements([other], catalog).includes(id))
}

export function canEditRole(actor: User, role: AccessRole) {
  return can(actor, 'core.roles.manage') && !role.builtIn && !actor.roles?.includes(role.id)
    && canAssign(actor, role.permissions)
}

export function SettingsRoles({actor, access, saved}: Props) {
  const [query, search] = useState('')
  const [draft, edit] = useState<RoleDraft>()
  const manage = can(actor, 'core.roles.manage')
  const rows = groups(access.permissions, query)
  return <>
    <SettingsTitle title="Rollen & Rechte" subtitle={manage
      ? 'Kopieren Sie eine Standardrolle oder stellen Sie eine eigene Rolle zusammen.'
      : 'Alle Rechte der zugewiesenen Rollen gelten gemeinsam.'}>
      {manage && <button className="btn primary" onClick={() => edit({})}><Plus/>Neue Rolle</button>}
    </SettingsTitle>
    <div className="settings-tools">
      <div className="field-search"><Search/><SettingsSearch label="Berechtigungen suchen" value={query} change={search}/></div>
      <small>{access.roles.length} Rollen · {access.permissions.length} Rechte</small>
    </div>
    {rows.length ? <div className="settings-matrix list" role="region" aria-label="Berechtigungsmatrix" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">Berechtigung</th>
            {access.roles.map(role => {
              const editable = canEditRole(actor, role)
              return <th scope="col" key={role.id}>
                {role.name}
                <small>{role.userCount} {role.userCount === 1 ? 'Mitglied' : 'Mitglieder'}</small>
                {manage && <div>
                  {editable ? <button className="icon tiny" aria-label={role.name + ' bearbeiten'} title="Rolle bearbeiten"
                    onClick={() => edit({role})}><Pencil/></button>
                    : <span className="settings-lock" title={role.builtIn ? 'Standardrolle' : 'Geschützte Rolle'}><LockKeyhole size={13}/></span>}
                  {canAssign(actor, role.permissions) && <button className="icon tiny" aria-label={role.name + ' kopieren'} title="Als neue Rolle kopieren"
                    onClick={() => edit({copy: role})}><Copy/></button>}
                </div>}
              </th>
            })}
          </tr>
        </thead>
        {rows.map(([group, list]) => <tbody key={group}>
          <tr className="settings-group"><th scope="rowgroup">{group}</th><td colSpan={access.roles.length}/></tr>
          {list.map(permission => <tr key={permission.id}>
            <th scope="row" title={permission.id}>{permission.name}</th>
            {access.roles.map(role => <td key={role.id}>
              {role.permissions.includes(permission.id)
                ? <Check className="settings-yes" size={17} aria-label="Erlaubt" role="img"/>
                : <Minus size={14} aria-label="Kein Zugriff" role="img"/>}
            </td>)}
          </tr>)}
        </tbody>)}
      </table>
    </div> : <Empty icon={ShieldCheck}>Keine passende Berechtigung gefunden.</Empty>}
    {draft && <RoleEditor actor={actor} access={access} {...draft} close={() => edit(undefined)}
      saved={message => { edit(undefined); saved(message) }}/>}
  </>
}

function RoleEditor({actor, access, saved, role, copy, close}: Props & RoleDraft & {close: () => void}) {
  const action = useAction()
  const [name, rename] = useState(role?.name ?? (copy ? ('Kopie von ' + copy.name).slice(0, 80) : ''))
  const [checked, select] = useState(role?.permissions ?? copy?.permissions ?? [])
  const [filter, search] = useState('')
  const [deleting, remove] = useState(false)
  const {permissions} = access
  const allowed = permissions.filter(permission => canAssign(actor, withRequirements([permission.id], permissions)))
  const byGroup = groups(allowed, filter)
  const path = '/roles' + (role ? '/' + role.id : '')
  const cancel = () => { if (!action.busy) close() }
  const dirty = role && [...checked].sort().join() !== [...role.permissions].sort().join()
  return <>
    <Modal title={role ? 'Rolle bearbeiten' : 'Neue Rolle'} className="settings-dialog settings-role" onClose={cancel}>
      <form className="form-grid" onSubmit={action.submit(async () => {
        if (!checked.length) throw new Error('Bitte wählen Sie mindestens ein Recht aus.')
        await api(path, role ? 'PATCH' : 'POST', {name: name.trim(), permissions: checked})
        saved(role ? 'Rolle gespeichert' : 'Rolle angelegt')
      })}>
        <label className="wide">Name der Rolle
          <input required data-focus maxLength={80} value={name} onChange={event => rename(event.target.value)} placeholder="z. B. Praxisorganisation"/>
        </label>
        <div className="wide settings-tools">
          <div className="field-search"><Search/><SettingsSearch label="Berechtigungen suchen" value={filter} change={search}/></div>
          <small aria-live="polite">{checked.length} ausgewählt</small>
        </div>
        <div className="wide settings-choices">
          {byGroup.map(([group, list]) => <fieldset className="settings-choice" key={group}>
            <legend>{group}</legend>
            {list.map(permission => <label key={permission.id} className="checkbox" title={permission.id}>
              <input type="checkbox" checked={checked.includes(permission.id)}
                onChange={event => select(setPermission(checked, permission.id, event.target.checked, permissions))}/>
              <span>{permission.name}
                {permission.requires.length > 0 && <small>Benötigt {permission.requires.map(id => permissions.find(p => p.id === id)?.name ?? id).join(', ')}</small>}
              </span>
            </label>)}
          </fieldset>)}
          {!byGroup.length && <Empty icon={ShieldCheck}>Keine passende Berechtigung gefunden.</Empty>}
        </div>
        <small className="wide">Benötigte Rechte werden mit ausgewählt. Wenn Sie ein benötigtes Recht abwählen, entfallen auch die davon abhängigen Rechte.</small>
        {role && role.userCount > 0 && dirty && <small className="wide settings-note">Die Änderung beendet die Sitzungen der betroffenen Teammitglieder.</small>}
        <Actions action={action} onClose={cancel} label={role ? 'Speichern' : 'Rolle anlegen'}>
          {role && <button className="icon danger" type="button" aria-label="Rolle löschen" disabled={role.userCount > 0 || action.busy}
            title={role.userCount > 0 ? 'Zuerst alle Zuweisungen entfernen' : 'Rolle löschen'} onClick={() => remove(true)}><Trash2/></button>}
        </Actions>
      </form>
    </Modal>
    {deleting && role && <ConfirmChange title="Rolle löschen?" label="Löschen" close={() => remove(false)} confirm={async () => {
      await api(path, 'DELETE')
      saved('Rolle gelöscht')
    }}>Die Rolle „{role.name}“ wird dauerhaft gelöscht.</ConfirmChange>}
  </>
}
