import { randomUUID } from 'node:crypto'
import { Router, type Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { can, canAssign, withRequirements, type AccessRole, type Permission } from '../shared/access.js'
import { formPermission } from '../shared/modules.js'
import { quotaReadRequirements } from '../shared/quota.js'
import type { Role, User } from '../shared/types.js'
import { ApiError, audit, identifier, requirePermission, transaction } from './helpers.js'
import { listModules, readCatalog } from './modules/catalog.js'
import { assertCoverageRoles } from './coverage-policy.js'

const permission = (id: string, group: string, name: string, ...requires: string[]): Permission =>
  ({ id, name, group, requires })

const core: Permission[] = [
  permission('core.patients.read', 'Patienten', 'Stammdaten lesen'),
  permission('core.patients.write', 'Patienten', 'Stammdaten anlegen und bearbeiten', 'core.patients.read'),
  permission('core.calendar.read', 'Kalender', 'Termine lesen', 'core.patients.read'),
  permission('core.calendar.manage', 'Kalender', 'Termine verwalten', 'core.calendar.read'),
  permission('core.records.read', 'Patientenakte', 'Akte lesen', 'core.patients.read'),
  permission('core.records.write', 'Patientenakte', 'Einträge verfassen', 'core.records.read'),
  permission('core.documents.read', 'Patientenakte', 'Dokumente lesen', 'core.records.read'),
  permission('core.documents.write', 'Patientenakte', 'Dokumente hinzufügen', 'core.documents.read', 'core.records.write'),
  permission('core.documents.confidential.read','Patientenakte','Vertrauliche Dokumente lesen','core.documents.read'),
  permission('core.documents.confidential.write','Patientenakte','Vertrauliche Dokumente hinzufügen und prüfen',
    'core.documents.confidential.read','core.documents.write'),
  permission('core.ai.use', 'Patientenakte', 'Lokale KI nutzen', 'core.records.write'),
  permission('core.export.run', 'Patientenakte', 'Daten exportieren', 'core.records.read'),
  permission('core.users.manage', 'Zugänge', 'Team und Konten verwalten'),
  permission('core.roles.manage', 'Zugänge', 'Rollen und Rechte verwalten'),
  permission('core.sessions.manage', 'Zugänge', 'Sitzungen des Teams verwalten'),
  permission('core.practice.manage', 'Praxis', 'Praxisdaten verwalten'),
  permission('core.modules.install', 'Praxis', 'Module installieren und aktivieren'),
  permission('core.workflows.manage', 'Praxis', 'Workflows verwalten', 'core.patients.read'),
  permission('core.audit.read', 'Praxis', 'Änderungsprotokoll lesen'),
]

// Use the installed, pinned manifests when present. New module rights are
// explicit catalog entries, never free-form strings or wildcards in a role.
export async function permissionCatalog(db: PoolClient | Pool): Promise<Permission[]> {
  return declaredPermissions(await listModules(db, readCatalog()))
}

export function declaredPermissions(modules:Awaited<ReturnType<typeof listModules>>) {
  const permissions = [...core]
  for (const mod of modules) {
    if (mod.id === 'core' || mod.unsupportedReason) continue
    if (mod.id==='hmv') {
      const read='hmv.prescription.read'
      permissions.push(permission('hmv.prepare.write',mod.name,'Entwürfe vorbereiten',read,'core.records.write'),
        permission('hmv.approval.write',mod.name,'Genehmigungen verwalten',read,'core.records.write'),
        permission('hmv.cancel.write',mod.name,'Testverordnungen stornieren',read,'core.records.write'),
        permission('hmv.statistics.read',mod.name,'Eigene Statistik anzeigen',read),
        permission('hmv.export.read',mod.name,'Statistik exportieren','hmv.statistics.read','core.export.run'))
    }
    if (mod.series && mod.permissions.includes('entries:write') && mod.permissions.includes('entries:read')) {
      permissions.push(permission(mod.id+'.series.schedule', mod.name,
        'Verordnungen aufnehmen und Termine planen', 'core.calendar.manage'))
    }
    for (const form of mod.forms) {
      const read = formPermission(mod.id, form.id, 'read')
      if (!mod.permissions.includes('entries:read')) continue
      // The front desk can manage places without any access to clinical
      // records. The feedback form keeps the ordinary chart prerequisites.
      if (mod.reservations && form.id==='booking') {
        permissions.push(permission(read,mod.name,'Belegung und eigene Anmeldung lesen','core.patients.read'),
          permission(formPermission(mod.id,form.id,'write'),mod.name,'Anmeldung, Absage und Warteliste verwalten',read))
        continue
      }
      // Balances are only meaningful with the complete ledger. Service entry
      // remains independently grantable, as in the pre-invoice module.
      const ledger=mod.invoicing && form.id!=='service'
        ? mod.forms.map(f=>formPermission(mod.id,f.id,'read')) : []
      permissions.push(permission(read, mod.name, form.name + ' lesen', 'core.records.read',
        ...ledger.filter(id=>id!==read)))
      if (mod.permissions.includes('entries:write')) {
        const references = form.fields.flatMap(field => field.type === 'reference' && field.required
          ? [formPermission(mod.id, field.formId, 'read')] : [])
        if(mod.series && form.id!=='series') {
          references.push(...mod.forms.map(f=>formPermission(mod.id,f.id,'read')))
          references.push(['session','proof'].includes(form.id)?'core.calendar.manage':'core.calendar.read')
        }
        if (mod.quotaSeries) {
          references.push(...quotaReadRequirements(form.id).map(id => formPermission(mod.id, id, 'read')))
        }
        const action=ledger.length ? ({
          draft:'Entwürfe erstellen, ändern und verwerfen',
          invoice:'Rechnungen ausstellen',
          cancellation:'Rechnungen stornieren',
          payment:'Zahlungen, Erstattungen und Korrekturen buchen',
        } as Record<string,string>)[form.id] : mod.id==='hmv'?'Testverordnung ausstellen':form.name + ' ergänzen'
        permissions.push(permission(formPermission(mod.id, form.id, 'write'), mod.name,
          action, 'core.records.write', ...new Set([read,...references,...ledger])))
      }
    }
  }
  return permissions
}

const builtIns = ['admin', 'practitioner', 'reception', 'technical'] as const
export const builtInRole = z.enum(builtIns)
export const roleIds = z.array(z.union([builtInRole, identifier])).min(1).max(32)
  .refine(ids => new Set(ids).size === ids.length, 'Eine Rolle kann nur einmal zugeordnet werden.')

export function primaryRole(ids: string[]): Role {
  return builtIns.find(id => ids.includes(id)) ?? 'custom'
}

export async function syncAccess(db: PoolClient, initialize: boolean, actorId?: string) {
  const bundled = readCatalog()
  const modules = await listModules(db, bundled)
  const permissions = declaredPermissions(modules)
  const ids = permissions.map(item => item.id)
  // The predecessor can already contain confidential notes before the owner
  // reviews the update. Never give these to the entire treatment staff.
  const restricted = new Set(modules.filter(m => m.explicitAccess || m.quotaSeries ||
    bundled.get(m.id)?.explicitAccess || bundled.get(m.id)?.quotaSeries).map(m => m.id))
  const billing = new Set(modules.filter(m=>m.invoicing).map(m=>m.id))
  const guarded = permissions.filter(p => {
    const [module,form]=p.id.split('.')
    return restricted.has(module) || (billing.has(module) && form!=='service')
  })
  const explicit = new Set(guarded.map(p => p.id))
  const { rows: previous } = await db.query<AccessRole>(`
    SELECT id, permissions FROM access_roles
    WHERE (id = 'practitioner' OR NOT built_in) AND permissions && $1::text[] FOR UPDATE`, [[...explicit]])
  const basic = ['core.patients.write', 'core.calendar.manage']
  const builtins = [
    { id: 'admin', name: 'Praxisleitung', grants: ids },
    { id: 'technical', name: 'Technische Administration', grants: [
      'core.users.manage', 'core.roles.manage', 'core.sessions.manage', 'core.practice.manage', 'core.modules.install',
    ] },
    { id: 'practitioner', name: 'Behandlung', grants: [
      ...basic, 'core.records.write', 'core.documents.write', 'core.ai.use',
      ...ids.filter(id => !id.startsWith('core.') && !explicit.has(id)),
    ] },
    { id: 'reception', name: 'Empfang', grants: [...basic, ...ids.filter(id=>id.endsWith('.series.schedule'))] },
  ]
  for (const role of builtins) {
    await db.query(`
      INSERT INTO access_roles (id, name, permissions, built_in) VALUES ($1, $2, $3, true)
      ON CONFLICT (id) DO UPDATE SET permissions = excluded.permissions
      WHERE access_roles.permissions IS DISTINCT FROM excluded.permissions`,
    [role.id, role.name, withRequirements(role.grants, permissions)])
  }
  // An old custom writer must not silently acquire the new read dependencies,
  // even when editing only the role name. Keep all explicit reads. Require a
  // fresh assignment for writes missing prerequisites in that role.
  const writes = new Map(guarded.filter(p => p.id.endsWith('.write')).map(p => [p.id, p.requires]))
  for (const role of previous) {
    const removed = role.permissions.filter(id => role.id === 'practitioner' ? explicit.has(id)
      : writes.get(id)?.some(required => !role.permissions.includes(required)))
    if (!removed.length) continue
    if (role.id !== 'practitioner') {
      await db.query('UPDATE access_roles SET permissions = $2 WHERE id = $1',
        [role.id, role.permissions.filter(id => !removed.includes(id))])
      if (actorId) await audit(db, actorId, 'role.updated', role.id)
    }
    // A replay of an old write is bound to the session. End it only if
    // another assigned role does not cover all of the withdrawn rights.
    await db.query(`DELETE FROM sessions WHERE user_id IN (
      SELECT u.id FROM users u JOIN user_roles r ON r.user_id = u.id
      WHERE r.role_id = $1 AND NOT ($2::text[] <@ ${effectivePermissionsSql})
    )`, [role.id, removed])
  }
  // Existing accounts and fresh bootstrap/demo users are migrated once.
  // Never infer privileges from the compatibility label on later starts.
  if (initialize) await db.query('INSERT INTO user_roles (user_id, role_id) SELECT id, role FROM users')
}

export const practitionerSql = `EXISTS (
  SELECT 1 FROM user_roles ur JOIN access_roles ar ON ur.role_id = ar.id
  WHERE ur.user_id = u.id AND 'core.records.write' = ANY(ar.permissions)
)`

// All effective permissions are computed from the current assignments. Do not
// serialize access rights into signed tokens or cache them for the session.
export const accessSql = `
  ARRAY(SELECT ar.id FROM user_roles ur JOIN access_roles ar ON ur.role_id = ar.id
    WHERE ur.user_id = u.id ORDER BY ar.name, ar.id) AS roles,
  ARRAY(SELECT ar.name FROM user_roles ur JOIN access_roles ar ON ur.role_id = ar.id
    WHERE ur.user_id = u.id ORDER BY ar.name, ar.id) AS "roleNames"`

export const effectivePermissionsSql = `ARRAY(
  SELECT DISTINCT unnest(ar.permissions) AS permission
  FROM user_roles ur JOIN access_roles ar ON ur.role_id = ar.id
  WHERE ur.user_id = u.id ORDER BY permission
)`

export const actorSql = `u.id, u.name, u.email, u.role, u.active, u.coverage_only AS "coverageOnly", u.team_only AS "teamOnly", ${accessSql},
  ${effectivePermissionsSql} AS permissions`

export const adminFields = `${actorSql}, u.oidc_sub AS "keycloakId", u.managed,
  u.login_email AS "loginEmail", ${practitionerSql} AS "canTreat"`

const permissionDenied = () => new ApiError(403, 'Sie können nur eigene Berechtigungen weitergeben.')

// Serialize administrative mutations, then re-check the session and grants.
// This prevents concurrent demotion of both owners or stale role assignments.
export async function administrativeActor(db: PoolClient, req: Request, permission: string) {
  await db.query('SELECT pg_advisory_xact_lock(1102, 1)')
  const { rows: [actor] } = await db.query<User>(`
    SELECT ${actorSql} FROM users u JOIN sessions s ON s.user_id = u.id
    WHERE u.id = $1 AND s.session_id = $2 AND u.active AND s.idle_until > now() AND s.expires_at > now()`,
  [req.user.id, req.sessionId])
  if (!actor || actor.coverageOnly || actor.teamOnly || !can(actor, permission)) throw new ApiError(403, 'Keine Berechtigung für diese Aktion.')
  return actor
}

export function assertGrant(actor: User, permissions: string[]) {
  if (!canAssign(actor, permissions)) throw permissionDenied()
}

export function assertManageable(actor: User, target: User) {
  if (target.roles?.includes('admin') && !actor.roles?.includes('admin')) throw permissionDenied()
  assertGrant(actor, target.permissions!)
}

export async function validateAssignment(db: PoolClient, actor: User, ids: string[]) {
  const { rows } = await db.query<AccessRole>('SELECT id, permissions FROM access_roles WHERE id = ANY($1)', [ids])
  if (rows.length !== ids.length) throw new ApiError(400, 'Unbekannte Rolle.')
  if (ids.includes('admin') && !actor.roles?.includes('admin')) throw permissionDenied()
  for (const role of rows) assertGrant(actor, role.permissions)
}

export async function assign(db: PoolClient, userId: string, ids: string[]) {
  const { rows } = await db.query(`SELECT ar.permissions FROM access_roles ar
    WHERE ar.id = ANY($2) AND EXISTS (SELECT 1 FROM users WHERE id=$1 AND (coverage_only OR team_only))`, [userId,ids])
  for (const role of rows) assertCoverageRoles(role.permissions)
  await db.query('DELETE FROM user_roles WHERE user_id = $1', [userId])
  await db.query('INSERT INTO user_roles (user_id, role_id) SELECT $1, unnest($2::text[])', [userId, ids])
}

const details = z.strictObject({
  name: z.string().trim().min(1).max(80),
  permissions: z.array(z.string().min(1).max(180)).min(1),
})
const patch = details.partial().refine(fields => Object.keys(fields).length > 0)

const roleQuery = `SELECT ar.id, ar.name, ar.permissions, ar.built_in AS "builtIn",
  (SELECT count(*)::int FROM user_roles ur WHERE ur.role_id = ar.id) AS "userCount" FROM access_roles ar`

async function checkedPermissions(db: PoolClient, actor: User, values: string[]) {
  const catalog = await permissionCatalog(db)
  const known = new Set(catalog.map(item => item.id))
  const grants = withRequirements(values, catalog)
  if (grants.some(id => !known.has(id))) throw new ApiError(400, 'Die Rolle enthält eine unbekannte Berechtigung.')
  assertGrant(actor, grants)
  return grants
}

async function editableRole(db: PoolClient, actor: User, id: string) {
  const { rows: [role] } = await db.query<AccessRole>(roleQuery + ' WHERE ar.id = $1', [id])
  if (!role) throw new ApiError(404, 'Rolle nicht gefunden.')
  if (role.builtIn) throw new ApiError(409, 'Integrierte Rollen können nicht geändert werden.')
  if (actor.roles?.includes(role.id)) throw new ApiError(409, 'Sie können Ihre eigene Rolle nicht bearbeiten.')
  assertGrant(actor, role.permissions)
  return role
}

export function roleRouter(pool: Pool, managementEnabled: boolean) {
  const router = Router()
  const manage = requirePermission('core.roles.manage')

  router.get('/roles', async (req, res) => {
    if (!can(req.user, 'core.roles.manage') && !can(req.user, 'core.users.manage')) throw permissionDenied()
    const { rows: roles } = await pool.query<AccessRole>(roleQuery + ' ORDER BY ar.built_in DESC, ar.name')
    res.json({ roles, permissions: await permissionCatalog(pool), managementEnabled })
  })

  router.post('/roles', manage, async (req, res) => {
    const input = details.parse(req.body)
    const role = await transaction(pool, async db => {
      const actor = await administrativeActor(db, req, 'core.roles.manage')
      const permissions = await checkedPermissions(db, actor, input.permissions)
      const id = randomUUID()
      await db.query('INSERT INTO access_roles (id, name, permissions) VALUES ($1, $2, $3)', [id, input.name, permissions])
      await audit(db, actor.id, 'role.created', id)
      return { id, name: input.name, permissions, builtIn: false, userCount: 0 }
    })
    res.status(201).json(role)
  })

  router.patch('/roles/:id', manage, async (req, res) => {
    const input = patch.parse(req.body)
    const updated = await transaction(pool, async db => {
      const actor = await administrativeActor(db, req, 'core.roles.manage')
      const role = await editableRole(db, actor, req.params.id)
      const permissions = await checkedPermissions(db, actor, input.permissions ?? role.permissions)
      if ((await db.query(`SELECT 1 FROM user_roles r JOIN users u ON u.id=r.user_id
        WHERE r.role_id = $1 AND (u.coverage_only OR u.team_only) LIMIT 1`, [role.id])).rowCount) assertCoverageRoles(permissions)
      const name = input.name ?? role.name
      await db.query('UPDATE access_roles SET name = $1, permissions = $2 WHERE id = $3', [name, permissions, role.id])
      if (JSON.stringify(permissions) !== JSON.stringify(role.permissions)) {
        await db.query('DELETE FROM sessions WHERE user_id IN (SELECT user_id FROM user_roles WHERE role_id = $1)', [role.id])
      }
      await audit(db, actor.id, 'role.updated', role.id)
      return { ...role, name, permissions }
    })
    res.json(updated)
  })

  router.delete('/roles/:id', manage, async (req, res) => {
    await transaction(pool, async db => {
      const actor = await administrativeActor(db, req, 'core.roles.manage')
      const role = await editableRole(db, actor, req.params.id)
      if (role.userCount) throw new ApiError(409, 'Die Rolle ist noch einem Teammitglied zugeordnet.')
      await db.query('DELETE FROM access_roles WHERE id = $1', [role.id])
      await audit(db, actor.id, 'role.deleted', role.id)
    })
    res.status(204).end()
  })
  return router
}
