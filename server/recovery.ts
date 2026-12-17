// Maintenance commands run only as one-off containers, never on a public route.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { Pool } from 'pg'
import { z } from 'zod'
import { verifyAudit } from './audit-chain.js'
import { declaredPermissions } from './access.js'
import { audit, transaction } from './helpers.js'
import { readCatalog } from './modules/catalog.js'
import { migrations } from './schema.js'
import { createKeycloak } from './keycloak.js'
import { migrate } from './migrate.js'
import { protectRecords } from './data-protection.js'
import {holdRestoredSources} from './marketplace-store.js'
import { pauseRecoveredPilot } from './pilot-control.js'

const digest = (value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function contract() {
  const {version}=JSON.parse(readFileSync('package.json','utf8'))
  const modules=Array.from(readCatalog().values()).sort((a,b)=>a.id.localeCompare(b.id))
  const permissions=declaredPermissions(modules.map(m=>({...m,installed:false,active:false})))
  const guarded=(id:string)=>{
    const [moduleId,form]=id.split('.')
    const m=modules.find(m=>m.id===moduleId)
    return id.startsWith('core.documents.confidential.') || m?.explicitAccess || m?.quotaSeries ||
      (m?.invoicing && form!=='service')
  }
  return {version,api:1,schema:migrations.length,
    modules:modules.map(m=>({id:m.id,version:m.version,dependencies:m.dependencies,sha256:digest(m)})),
    permissions:permissions.map(({id,requires})=>({id,requires:[...requires].sort(),
      ...(guarded(id)?{explicitAccess:true}:{})})).sort((a,b)=>a.id.localeCompare(b.id))}
}

const decision=z.strictObject({owner:z.uuid().toLowerCase(),disable:z.array(z.uuid().toLowerCase()),snapshot:z.string().regex(/^[0-9a-f]{64}$/)})
export async function reconcile(pool:Pool,data:unknown) {
  const {owner,disable,snapshot}=decision.parse(data)
  return transaction(pool,async db=>{
    await protectRecords(db,false)
    const result=await verifyAudit(db)
    if (!result.ok) throw new Error('Ereigniskette fehlerhaft')
    if (disable.includes(owner) || !(await db.query(`
      SELECT 1 FROM users u JOIN user_roles r ON r.user_id=u.id
      WHERE u.id=$1 AND u.active AND u.oidc_sub IS NOT NULL AND r.role_id='admin'`,[owner])).rowCount) {
      throw new Error('Praxisleitung nicht in Freigabeliste')
    }
    await db.query('DELETE FROM sessions')
    await db.query('DELETE FROM oidc_flows')
    // A snapshot must never bring back usable room invitations or live connections.
    await db.query('DELETE FROM video_rooms')
    await db.query('UPDATE video_service SET enabled=false')
    const {rows}=await db.query('UPDATE users SET active=false WHERE id=ANY($1::uuid[]) AND active RETURNING id',[disable])
    if (rows.length!==disable.length) throw new Error('Sperrliste stimmt nicht mit aktiven Konten überein.')
    for(const row of rows) await audit(db,owner,'recovery.blocked',row.id)
    // Applying a recovery decision precedes publishing any ports. Keep the
    // pause, session invalidation and access review in a single transaction.
    await holdRestoredSources(db)
    await pauseRecoveredPilot(db,owner)
    const {rows:[pilot]}=await db.query("SELECT phase FROM pilot_runs WHERE phase IN ('active','paused')")
    if (pilot?.phase==='active') throw new Error('Pilot konnte nicht angehalten werden.')
    await audit(db,owner,'recovery.reviewed',snapshot)
    return {checked:result.checked,blocked:rows.length,pilotPaused:pilot?.phase==='paused'}
  })
}

async function main(mode:string) {
  if (mode==='contract') return contract()
  if(mode==='disable') {
    const ids=z.array(z.uuid().toLowerCase()).parse(JSON.parse(readFileSync(0,'utf8')))
    const admin=createKeycloak().management
    if(!admin) throw new Error('Kontoverwaltung fehlt')
    for(const id of ids) {
      await admin.setEnabled(id,false)
      await admin.logout(id)
    }
    return {disabled:ids.length}
  }
  const pool=new Pool({connectionTimeoutMillis:10000})
  try {
    if(mode==='prepare') {
      const provider=createKeycloak()
      await migrate(pool,provider,false)
      return await reconcileChecked(pool)
    }
    if(mode==='check') return await reconcileChecked(pool)
    if(mode==='apply') return await reconcile(pool,JSON.parse(readFileSync(0,'utf8')))
    throw new Error('Unbekannter Befehl')
  } finally {await pool.end()}
}

async function reconcileChecked(pool:Pool) {
  return transaction(pool,async db=>{
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    await protectRecords(db,false)
    const result=await verifyAudit(db)
    if (!result.ok) throw new Error('Ereigniskette fehlerhaft')
    return {checked:result.checked}
  })
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).then(v=>console.log(JSON.stringify(v))).catch(()=>{
    console.error('Wiederanlaufprüfung abgebrochen. Schlüssel, Zugriff, Protokoll und Schema prüfen.')
    process.exitCode=1
  })
}
