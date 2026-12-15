import { Router, type Request } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { can, type ActiveSession, type UserResult } from '../shared/access.js'
import type { User } from '../shared/types.js'
import {
  accessSql, adminFields, administrativeActor, assertManageable, assign, builtInRole,
  practitionerSql, primaryRole, roleIds, roleRouter, validateAssignment,
} from './access.js'
import { ApiError, audit, identifier, requirePermission, transaction } from './helpers.js'
import type { IdentityProvider } from './keycloak.js'
import { requireOwner } from './coverage-admin.js'
import { auditRouter } from './audit.js'

const profile = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().max(254).email().toLowerCase(),
  keycloakId: identifier.nullish(),
})
const bootstrapInput = profile.extend({ role: builtInRole })
const userInput = profile.extend({
  role: builtInRole.optional(), // Legacy single-role calls remain valid.
  roles: roleIds.optional(),
  provision: z.boolean().optional(),
  coverageOnly: z.boolean().optional(),
  teamOnly: z.boolean().optional(),
})
const userPatch = userInput.omit({ coverageOnly: true, teamOnly: true }).extend({ active: z.boolean() }).partial().refine(fields => Object.keys(fields).length > 0)

// Only for first installation. syncAccess assigns initial roles after seeding.
export async function insertUser(db: PoolClient, issuer: string, user: z.input<typeof bootstrapInput>) {
  const { name, email, role, keycloakId } = bootstrapInput.parse(user)
  const { rows } = await db.query<User>(`
    INSERT INTO users (name, email, role, oidc_issuer, oidc_sub) VALUES ($1, $2, $3, $4, $5)
    RETURNING id, name, email, role, active`, [name, email, role, keycloakId ? issuer : null, keycloakId])
  return rows[0]
}

function management(provider: IdentityProvider) {
  if (!provider.management) throw new ApiError(503, 'Die Keycloak-Kontenverwaltung ist nicht eingerichtet.')
  return provider.management
}

async function member(db: PoolClient, id: string) {
  const { rows: [user] } = await db.query<User>('SELECT ' + adminFields + ' FROM users u WHERE u.id = $1', [id])
  if (!user) throw new ApiError(404, 'Benutzer nicht gefunden.')
  return user
}

async function uniqueEmail(db: PoolClient, email: string, id?: string) {
  const exists = await db.query('SELECT 1 FROM users WHERE email = $1 AND id IS DISTINCT FROM $2', [email, id])
  if (exists.rowCount) throw new ApiError(409, 'Diese E-Mail-Adresse ist bereits vergeben.')
}

function rolesOf(input: z.infer<typeof userPatch>) {
  if (input.role && input.roles) throw new ApiError(400, 'Bitte nur eine Rollenliste angeben.')
  return input.roles ?? (input.role ? [input.role] : undefined)
}

function validateLink(actor: User, input: z.infer<typeof userPatch>) {
  if (input.keycloakId && input.provision) throw new ApiError(400, 'Bitte Konto verknüpfen oder neu erstellen.')
  if (input.keycloakId && !actor.roles?.includes('admin')) {
    throw new ApiError(403, 'Nur die Praxisleitung kann bestehende Keycloak-Konten verknüpfen.')
  }
}

async function changeUser(
  pool: Pool,
  provider: IdentityProvider,
  req: Request,
  change: (db: PoolClient, actor: User, provision: (name: string, email: string) => Promise<string>) => Promise<UserResult>,
) {
  let created: { keycloakId: string, temporaryPassword: string } | undefined
  try {
    const user = await transaction(pool, async db => {
      const actor = await administrativeActor(db, req, 'core.users.manage')
      return change(db, actor, async (name, email) => {
        created = await management(provider).create({ name, email })
        return identifier.parse(created.keycloakId)
      })
    })
    return created ? { ...user, temporaryPassword: created.temporaryPassword } : user
  } catch (error) {
    // Only compensate an account just created in this request, never a
    // manually linked identity. No credentials or Keycloak payloads in logs.
    if (created) {
      try {
        await management(provider).remove(created.keycloakId)
      } catch {
        throw new ApiError(503, 'Die Verknüpfung ist fehlgeschlagen. Bitte das neue Konto in Keycloak prüfen.')
      }
    }
    throw error
  }
}

async function synchronizeActivation(provider: IdentityProvider, id: string, enabled: boolean) {
  // Do not hold session row locks during a Keycloak call. Backchannel
  // logout may synchronously invalidate these same sessions.
  try {
    const api = management(provider)
    await api.setEnabled(id, enabled)
    if (!enabled) await api.logout(id)
  } catch (error) {
    if (enabled) throw error
    // A Keycloak outage must never keep the local account active.
    return 'Das Konto ist in OpenHealth gesperrt. Bitte die Sperrung in Keycloak gesondert prüfen.'
  }
}

export function accountRouter(pool: Pool, provider: IdentityProvider) {
  const router = Router()
  const manage = requirePermission('core.users.manage')
  router.use(roleRouter(pool, !!provider.management))

  router.get('/users', async (req, res) => {
    const manager = can(req.user, 'core.users.manage')
    const fields = manager ? adminFields
      : `u.id, u.name, u.email, u.role, u.active, ${accessSql}, ${practitionerSql} AS "canTreat"`
    const { rows } = await pool.query<User>(
      `SELECT ${fields} FROM users u WHERE u.active OR $1 ORDER BY u.name, u.id`, [manager])
    const team:string[]|undefined=res.locals.pilot?.plan.team
    if(team) for(const row of rows) if(!team.includes(row.id)) row.canTreat=false
    res.json(rows)
  })

  router.post('/users', manage, async (req, res) => {
    const input = userInput.parse(req.body)
    const roles = rolesOf(input)
    if (!roles) throw new ApiError(400, 'Bitte mindestens eine Rolle auswählen.')
    const result = await changeUser(pool, provider, req, async (db, actor, provision) => {
      validateLink(actor, input)
      if (input.coverageOnly || input.teamOnly) requireOwner(actor)
      if (input.coverageOnly && input.teamOnly) throw new ApiError(400, 'Bitte nur einen Zugriffsmodus auswählen.')
      await validateAssignment(db, actor, roles)
      await uniqueEmail(db, input.email)
      const link = input.provision ? await provision(input.name, input.email) : input.keycloakId
      const { rows: [{ id }] } = await db.query(`
        INSERT INTO users (name, email, role, oidc_issuer, oidc_sub, managed, login_email, coverage_only, team_only)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`, [
        input.name, input.email, primaryRole(roles), link ? provider.issuer : null,
        link, !!input.provision, input.provision ? input.email : null, !!input.coverageOnly, !!input.teamOnly,
      ])
      await assign(db, id, roles)
      await audit(db, actor.id, 'user.created', id)
      if (input.coverageOnly) await audit(db, actor.id, 'coverage.restricted', id)
      if (input.teamOnly) await audit(db, actor.id, 'team.restricted', id)
      if (link) await audit(db, actor.id, input.provision ? 'user.provisioned' : 'user.linked', id)
      return member(db, id)
    })
    res.status(201).json(result)
  })

  router.patch('/users/:id', manage, async (req, res) => {
    const id = identifier.parse(req.params.id)
    const input = userPatch.parse(req.body)
    const roles = rolesOf(input)
    const result = await changeUser(pool, provider, req, async (db, actor, provision) => {
      const old = await member(db, id)
      assertManageable(actor, old)
      const changed = !!roles && roles.slice().sort().join() !== old.roles!.slice().sort().join()
      if (actor.id === id && (changed || input.active === false)) {
        throw new ApiError(409, 'Sie können Ihr eigenes Konto nicht deaktivieren oder Ihre eigenen Rollen ändern.')
      }
      if (old.keycloakId && input.keycloakId !== undefined && input.keycloakId !== old.keycloakId) {
        throw new ApiError(409, 'Eine bestehende Keycloak-Verknüpfung kann nicht geändert oder entfernt werden.')
      }
      if (old.keycloakId && input.provision) throw new ApiError(409, 'Das Konto ist bereits verknüpft.')
      const active = input.active ?? old.active
      if (input.provision && !active) throw new ApiError(409, 'Bitte das Konto vor der Einrichtung aktivieren.')
      if (!old.keycloakId) validateLink(actor, input)
      if (roles) await validateAssignment(db, actor, roles)
      const name = input.name ?? old.name
      const email = input.email ?? old.email
      await uniqueEmail(db, email, id)
      const link = input.provision ? await provision(name, email) : old.keycloakId ? null : input.keycloakId
      const warning = old.managed && old.keycloakId && input.active !== undefined && (!active || active !== old.active)
        ? await synchronizeActivation(provider, old.keycloakId, active) : undefined
      await db.query(`
        UPDATE users SET name = $2, email = $3, role = $4, active = $5,
          oidc_issuer = coalesce($6, oidc_issuer), oidc_sub = coalesce($7, oidc_sub),
          managed = managed OR $8, login_email = coalesce(login_email, $9)
        WHERE id = $1`, [id, name, email, roles ? primaryRole(roles) : old.role, active,
        link ? provider.issuer : null, link, !!input.provision, input.provision ? email : null])
      if (roles && changed) await assign(db, id, roles)
      if (active !== old.active || changed) await db.query('DELETE FROM sessions WHERE user_id = $1', [id])
      await audit(db, actor.id, 'user.updated', id)
      if (link) await audit(db, actor.id, input.provision ? 'user.provisioned' : 'user.linked', id)
      if (warning) await audit(db, actor.id, 'user.sync_failed', id)
      return { ...await member(db, id), warning }
    })
    res.json(result)
  })

  router.post('/users/:id/reset-password', manage, async (req, res) => {
    const id = identifier.parse(req.params.id)
    const result = await transaction(pool, async db => {
      const actor = await administrativeActor(db, req, 'core.users.manage')
      const target = await member(db, id)
      assertManageable(actor, target)
      if (id === actor.id || !target.active || !target.managed || !target.keycloakId) {
        throw new ApiError(409, 'Nur andere aktive, in OpenHealth erstellte Zugänge können zurückgesetzt werden.')
      }
      const api = management(provider)
      await api.logout(target.keycloakId)
      const temporary = await api.resetPassword(target.keycloakId)
      await db.query('DELETE FROM sessions WHERE user_id = $1', [id])
      await audit(db, actor.id, 'user.password_reset', id)
      return temporary
    })
    res.json({ temporaryPassword: result.temporaryPassword })
  })

  router.post('/users/:id/logout', requirePermission('core.sessions.manage'), async (req, res) => {
    const id = identifier.parse(req.params.id)
    if (id === req.user.id) throw new ApiError(409, 'Bitte melden Sie sich über das Benutzerprofil ab.')
    const target = await transaction(pool, async db => {
      const actor = await administrativeActor(db, req, 'core.sessions.manage')
      const user = await member(db, id)
      await db.query('DELETE FROM sessions WHERE user_id = $1', [id])
      await audit(db, actor.id, 'user.logout', id)
      return user
    })
    if (target.managed && target.keycloakId) {
      try {
        await management(provider).logout(target.keycloakId)
      } catch {
        throw new ApiError(503, 'Lokale Sitzungen wurden beendet. Bitte die Abmeldung in Keycloak prüfen.')
      }
    }
    res.status(204).end()
  })

  router.get('/sessions', async (req, res) => {
    const { rows } = await pool.query<ActiveSession>(`
      SELECT s.session_id AS id, u.id AS "userId", u.name AS "userName", s.device,
        s.auth_at AS "createdAt", s.last_activity AS "lastActivity", least(s.idle_until, s.expires_at) AS "idleUntil",
        s.expires_at AS "expiresAt", s.session_id = $1 AS current
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.oidc_issuer = $2 AND u.active AND (s.user_id = $3 OR $4)
        AND s.expires_at > now() AND s.idle_until > now()
      ORDER BY current DESC, s.last_activity DESC`, [req.sessionId, provider.issuer, req.user.id, can(req.user, 'core.sessions.manage')])
    res.json(rows)
  })

  router.delete('/sessions/:id', async (req, res) => {
    const id = identifier.parse(req.params.id)
    if (id === req.sessionId) throw new ApiError(409, 'Bitte melden Sie sich über das Benutzerprofil ab.')
    const sealed = await transaction(pool, async db => {
      const { rows: [old] } = await db.query(`
        DELETE FROM sessions WHERE session_id = $1 AND oidc_issuer = $2 AND (user_id = $3 OR $4)
        RETURNING user_id, sealed_refresh`, [id, provider.issuer, req.user.id, can(req.user, 'core.sessions.manage')])
      if (!old) throw new ApiError(404, 'Sitzung nicht gefunden.')
      await audit(db, req.user.id, 'session.terminated', old.user_id)
      return old.sealed_refresh
    })
    await provider.logout(sealed)
    res.status(204).end()
  })

  router.get('/credentials', async (req, res) => {
    const { rows: [user] } = await pool.query('SELECT oidc_sub FROM users WHERE id = $1 AND oidc_issuer = $2 AND active',
      [req.user.id, provider.issuer])
    if (!user) throw new ApiError(401, 'Bitte melden Sie sich erneut an.')
    const credentials = await management(provider).credentials(user.oidc_sub)
    res.json(credentials.map(({ type, label, createdAt }) => ({ type, label, createdAt })))
  })

  router.use(auditRouter(pool))
  return router
}
