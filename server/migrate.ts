import { migrateTeam } from './team.js'
import { migrateCalendar, migrateWaitingPreferences } from './calendar.js'
import { migrateAudit } from './audit.js'
import { migrateDocuments } from './documents.js'
import { migrateCoverage } from './coverage.js'
import { migrateArchive } from './archive.js'
import { buildSearchIndex } from './directory.js'
import type { Pool, PoolClient } from 'pg'
import type { User } from '../shared/types.js'
import { protectRecords } from './data-protection.js'
import { insertUser } from './accounts.js'
import { syncAccess } from './access.js'
import { insertAppointment } from './appointments.js'
import { demoData } from '../shared/demo.js'
import { identifier, transaction } from './helpers.js'
import { migrateModules } from './modules/index.js'
import { insertEntry, insertPatient } from './patients.js'
import { migrations } from './schema.js'
import { videoSchema } from './video-schema.js'

async function seedStaff(db: PoolClient, admin: User, issuer: string) {
  const users = [admin]
  for (const [name, username, role] of [
    ['Jonas Weber', 'jonas.weber', 'practitioner'],
    ['Dr. Lea Hoffmann', 'lea.hoffmann', 'practitioner'],
    ['Sophie Brandt', 'sophie.brandt', 'reception'],
  ] as const) {
    // Demo staff are available for scheduling without a login.
    users.push(await insertUser(db, issuer, { name, role, email: username + '@openhealth.local' }))
  }
  return users
}

async function seedExamples(db: PoolClient, users: User[]) {
  const { patients, appointments, entries } = demoData(users)
  for (const patient of patients) await insertPatient(db, patient, patient.id)
  for (const slot of appointments) await insertAppointment(db, slot, slot.id)
  for (const entry of entries) await insertEntry(db, entry, entry.id, entry.createdAt)
}

interface BootstrapIdentity {
  issuer: string
  adminSub: string
  existingAdminId?: string
}

export async function migrate(pool: Pool, identity: BootstrapIdentity, seedDemo: boolean) {
  await transaction(pool, async db => {
    const {rows:[maintenance]}=await db.query(`SELECT
      pg_try_advisory_xact_lock_shared(1105, hashtext(current_schema())) AS acquired,
      to_regclass('openhealth_key_rotation') IS NOT NULL AS paused`)
    if (!maintenance.acquired || maintenance.paused) throw new Error('Schlüsselwechsel aktiv oder unterbrochen. Zuerst fortsetzen oder abbrechen.')
    await db.query('SELECT pg_advisory_xact_lock(1100, 1)')
    await db.query('CREATE TABLE IF NOT EXISTS schema_versions (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
    const { rows: [{ current }] } = await db.query('SELECT coalesce(max(version), 0) AS current FROM schema_versions')
    if (current > migrations.length) throw new Error('Datenbankschema neuer als Anwendung.')
    for (let i = current; i < migrations.length; i++) {
      await db.query(migrations[i])
      await db.query('INSERT INTO schema_versions(version) VALUES ($1)', [i + 1])
    }
    // Bind exactly once during migration. Later configuration changes must
    // never grant administrator access to another Keycloak account.
    let examples: User[] | undefined
    if (current < 2) {
      const { issuer, adminSub, existingAdminId } = identity
      const keycloakId = identifier.safeParse(adminSub)
      if (!issuer || !keycloakId.success) {
        throw new Error('Zum Einrichten der Anmeldung werden OIDC_ISSUER und OIDC_ADMIN_SUB (Keycloak-Benutzer-ID) benötigt.')
      }
      if (current === 0) {
        const admin = await insertUser(db, issuer, {
          name: seedDemo ? 'Dr. Anna Keller' : 'Praxisadministration',
          role: 'admin', email: 'admin@openhealth.local', keycloakId: keycloakId.data,
        })
        if (seedDemo) examples = await seedStaff(db, admin, issuer)
      } else {
        const localId = identifier.safeParse(existingAdminId)
        if (!localId.success) throw new Error('Für das Upgrade ist EXISTING_ADMIN_ID (lokale Benutzer-ID) erforderlich.')
        const bound = await db.query(`
          UPDATE users SET oidc_issuer = $1, oidc_sub = $2
          WHERE id = $3 AND role = 'admin' AND active`, [issuer, keycloakId.data, localId.data])
        if (!bound.rowCount) throw new Error('EXISTING_ADMIN_ID gehört keinem aktiven lokalen Administratorkonto.')
      }
    }
    await migrateModules(db, current === 0 && seedDemo)
    await protectRecords(db, current < 7)
    if (current < 8) {
      await migrateCoverage(db)
      await migrateArchive(db)
      await buildSearchIndex(db)
    }
    if (current < 9) {
      await migrateTeam(db)
      await migrateDocuments(db)
      await migrateAudit(db)
    }
    if (current < 10) {
      await db.query('ALTER TABLE module_installations ADD COLUMN series_since timestamptz NOT NULL DEFAULT clock_timestamp()')
      await db.query('CREATE INDEX module_form_by_patient ON module_entries(module_id, form_id, patient_id, created_at)')
      await migrateCalendar(db)
    }
    if (current < 11) {
      // Keep search latency predictable even immediately after bulk imports.
      // Changing fastupdate does not flush entries already queued by older versions.
      await db.query('ALTER INDEX patient_search SET (fastupdate = off)')
      await db.query("SELECT gin_clean_pending_list('patient_search')")
    }
    // Older bootstrap paths create module_entries and its composite key after the numbered migrations.
    if (current < 14 && migrations.length>=14) {
      await db.query(`ALTER TABLE module_drafts
        ADD FOREIGN KEY (patient_id,parent_id) REFERENCES module_entries(patient_id,id),
        ADD FOREIGN KEY (module_id) REFERENCES module_installations(id)`)
    }
    if (current < 15 && migrations.length>=15) await migrateWaitingPreferences(db)
    // On fresh installations the calendar and chart foreign keys are created above.
    if (current < 18 && migrations.length>=18) await db.query(videoSchema)
    await syncAccess(db, current < 4)
    if (examples) await seedExamples(db, examples)
  })
}
