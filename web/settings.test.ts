import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AccessRole, Permission } from '../shared/access'
import type { User } from '../shared/types'
import { canEditRole, setPermission } from './src/SettingsRoles'
import { webAuthnOrigin } from './src/SettingsSecurity'

const catalog = [
  ['patient'], ['record', 'patient'], ['document', 'record'], ['note', 'record'], ['calendar', 'patient'],
].map(([id,...requires]): Permission => ({id, name: id, group: 'Test', requires}))

test('Rollenmatrix ergänzt Voraussetzungen und entfernt davon abhängige Rechte', () => {
  const withDocument = setPermission(['calendar', 'patient'], 'document', true, catalog)
  assert.deepEqual(withDocument, ['calendar', 'document', 'patient', 'record'])
  const withNote = setPermission(withDocument, 'note', true, catalog)
  assert.deepEqual(setPermission(withNote, 'record', false, catalog), ['calendar', 'patient'])
  assert.deepEqual(setPermission(withNote, 'patient', false, catalog), [])
  assert.deepEqual(setPermission(withNote, 'note', false, catalog), withDocument)
})

test('Geschützte Rollen und eigene Rollen bleiben in der Matrix unveränderbar', () => {
  const actor: User = {id: 'actor', name: 'Test', email: 'test@example.org', role: 'technical',
    active: true, roles: ['technical', 'own'], permissions: ['core.roles.manage', 'calendar', 'patient']}
  const role: AccessRole = {id: 'custom', name: 'Planung', builtIn: false, permissions: ['calendar','patient'], userCount: 0}
  assert.equal(canEditRole(actor, role), true)
  assert.equal(canEditRole(actor, {...role, id: 'own'}), false)
  assert.equal(canEditRole(actor, {...role, builtIn: true}), false)
  assert.equal(canEditRole(actor, {...role, permissions: ['record']}), false)
  assert.equal(canEditRole({...actor, active: false}, role), false)
  assert.equal(canEditRole({...actor, permissions: role.permissions}, role), false)
})

test('WebAuthn berücksichtigt den Keycloak-Host und deaktiviert Anmeldeschlüssel auf IP-Adressen', () => {
  assert.equal(webAuthnOrigin('https://id.example.org/realms/openhealth/account/'), true)
  assert.equal(webAuthnOrigin('http://localhost:8182/realms/openhealth/account/'), true)
  assert.equal(webAuthnOrigin('https://127.0.0.1/'), false)
  assert.equal(webAuthnOrigin('http://127.0.0.1:8182/'), false)
  assert.equal(webAuthnOrigin('https://[::1]:8182/'), false)
  assert.equal(webAuthnOrigin('http://id.example.org/'), false)
})
