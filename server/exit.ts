import {openSource} from './document-scope.js'
import {createHash, randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {Router} from 'express'
import {Pool, type PoolClient} from 'pg'
import {exitFormat, type ExitInventory} from '../shared/exit.js'
import {initialPractice} from '../shared/practice.js'
import type {User} from '../shared/types.js'
import {actorSql, permissionCatalog} from './access.js'
import {verifyAudit} from './audit-chain.js'
import {open, protectRecords, readJson} from './data-protection.js'
import {ApiError, audit, checkReadSession, identifier, snapshotTransaction, transaction} from './helpers.js'
import {migrations} from './schema.js'

const {version} = JSON.parse(readFileSync('package.json','utf8'))

// The web interface can only see aggregate counts. Neither the personal
// drafts of others nor the quarantine originals are exposed over HTTP.
async function inventory(db:PoolClient):Promise<ExitInventory> {
  const {rows:[data]}=await db.query(`
    SELECT (SELECT max(version) FROM schema_versions) AS schema,
           (SELECT count(*)::int FROM patients) AS patients,
           (SELECT count(*)::int FROM appointments) AS appointments,
           (SELECT count(*)::int FROM chart_entries) AS entries,
           (SELECT count(*)::int FROM amendments) AS amendments,
           (SELECT count(*)::int FROM module_entries) AS "moduleEntries",
           (SELECT count(*)::int FROM module_installations) AS modules,
           (SELECT count(*)::int FROM chart_drafts WHERE encrypted IS NOT NULL) +
           (SELECT count(*)::int FROM module_drafts WHERE encrypted IS NOT NULL) AS drafts,
           (SELECT count(*)::int FROM workflow_tasks) AS tasks,
           count(*)::int AS documents, count(*) FILTER(WHERE review_state<>'released')::int AS quarantined,
           coalesce(sum(bytes),0) AS bytes
    FROM chart_documents`)
  const {schema,bytes,...counts}=data
  if (schema!==migrations.length) throw new ApiError(409,'Datenbankschema stimmt nicht mit dem Programmstand überein.')
  return {format:exitFormat,schema,version,counts,documentBytes:Number(bytes)}
}

async function requireDirector(db:PoolClient,owner:string) {
  const {rows:[user]}=await db.query<User>(
    'SELECT '+actorSql+' FROM users u WHERE u.id=$1 AND u.active AND u.oidc_sub IS NOT NULL',[owner])
  if (!user || user.coverageOnly || user.teamOnly || !user.roles?.includes('admin') ||
      !(await permissionCatalog(db)).every(r=>user.permissions?.includes(r.id))) {
    throw new ApiError(403,'Nur für die aktive Praxisleitung mit uneingeschränktem Zugriff.')
  }
}

export function exitRouter(pool:Pool) {
  const router=Router()
  router.get('/exit',async(req,res)=>{
    const info=await snapshotTransaction(pool,async db=>{
      await requireDirector(db,req.user.id)
      const result=await inventory(db)
      await audit(db,req.user.id,'exit.inventory','practice')
      return result
    })
    await checkReadSession(pool,req)
    res.json(info)
  })
  return router
}

type Row = Record<string,any>
type Table = {select:string, key?:string, transform?:(row:Row)=>Row}

// Explicit projections prevent new authentication fields from entering the
// portable format. SQL dates remain calendar dates and instant strings retain
// the database's microsecond precision. All ciphertext is unpacked in Node.
const projections:Record<string,Table>={
  schema_versions:{select:'version,applied_at::text FROM schema_versions',key:'version'},
  users:{select:'id,name,email,active,team_only,coverage_only FROM users'},
  access_roles:{select:'id,name,permissions,built_in FROM access_roles'},
  user_roles:{select:'user_id,role_id FROM user_roles',key:'user_id,role_id'},
  practice_settings:{select:'id,settings,revision FROM practice_settings'},
  desk_settings:{select:'user_id,settings,revision FROM desk_settings',key:'user_id'},
  patients:{
    select:'id,gdt_number,revision,protected_data FROM patients',
    transform:({protected_data,...r})=>({...r,details:readJson('patient/'+r.id,protected_data)}),
  },
  patient_links:{
    select:'id,primary_id,related_id,created_by,created_at::text,reason,removed_at::text,removed_by,removal_reason FROM patient_links',
    transform:r=>({...r,reason:readJson('link/'+r.id,r.reason),
      removal_reason:r.removal_reason && readJson('unlink/'+r.id,r.removal_reason)}),
  },
  coverage_grants:{select:`id,user_id,patient_id,starts_at::text,ends_at::text,created_at::text,
    created_by,revoked_at::text,revoked_by FROM coverage_grants`},
  treatment_access:{
    select:`id,user_id,patient_id,created_by,created_at::text,ends_at::text,reason,revoked_at::text,
      revoked_by,reviewed_at::text,reviewed_by,review FROM treatment_access`,
    transform:r=>{
      const context=['treatment',r.user_id,r.patient_id,r.id].join('/')
      return {...r,reason:r.reason && readJson(context+'/reason/'+r.created_by,r.reason),
        review:r.review && readJson(context+'/review/'+r.reviewed_by,r.review)}
    },
  },
  chart_entries:{
    select:'id,patient_id,author_id,created_at::text,protected_data FROM chart_entries',
    transform:({protected_data,...r})=>({...r,entry:readJson(['chart',r.patient_id,r.author_id,r.id].join('/'),protected_data)}),
  },
  chart_drafts:{
    select:'author_id,patient_id,revision,updated_at::text,encrypted FROM chart_drafts',key:'author_id,patient_id',
    transform:({encrypted,...r})=>({...r,draft:encrypted && readJson('draft/'+r.author_id+'/'+r.patient_id,encrypted)}),
  },
  module_installations:{select:'id,manifest,active,series_since::text FROM module_installations'},
  module_entries:{
    select:'id,module_id,patient_id,form_id,author_id,created_at::text,protected_data FROM module_entries',
    transform:({protected_data,...r})=>({...r,values:readJson(
      ['module',r.patient_id,r.author_id,r.module_id,r.form_id,r.id].join('/'),protected_data)}),
  },
  amendments:{
    select:`a.id,a.patient_id,a.chart_id,a.module_entry_id,a.author_id,a.created_at::text,a.protected_data,e.module_id
      FROM amendments a LEFT JOIN module_entries e ON e.id=a.module_entry_id`,
    transform:({protected_data,...r})=>({...r,amendment:readJson(
      ['amendment',r.patient_id,r.author_id,r.module_id ?? 'core',r.chart_id ?? r.module_entry_id,r.id].join('/'),protected_data)}),
  },
  appointments:{
    select:`id,revision,patient_id,user_id,day::text,starts_at::text,ends_at::text,type,room,status,series_id,
      session_id AS treatment_entry_id,video_entry_id,replaces_id,cancelled_at::text,cancelled_by,cancellation_reason,protected_data FROM appointments`,
    transform:({protected_data,...r})=>({...r,notes:readJson('appointment/'+r.patient_id+'/'+r.id,protected_data),
      cancellation_reason:r.cancellation_reason && readJson('cancellation/'+r.patient_id+'/'+r.id,r.cancellation_reason)}),
  },
  calendar_absences:{select:'id,user_id,starts_on::text,ends_on::text FROM calendar_absences'},
  calendar_waitlist:{select:`id,patient_id,series_id,type,starts_on::text,ends_on::text,starts_at::text,
    ends_at::text,created_at::text,duration,preferred_staff,preferred_room FROM calendar_waitlist`},
  chart_documents:{
    select:`id,patient_id,author_id,created_at::text,mime,bytes,series_id,version,revision,sha256,review_state,issue,
      reviewed_by,reviewed_at::text,protected_source,substring(encrypted from 1 for 284) AS header FROM chart_documents`,
    transform:({protected_source,header,...r})=>({...r,
      filename:open('filename/'+r.patient_id+'/'+r.id,header).toString().replace(/\0+$/,''),
      source:openSource(['source',r.patient_id,r.id,r.review_state,r.revision].join('/'),protected_source),
      path:(r.review_state==='released'?'originals/':'quarantine/')+r.id+'.bin'}),
  },
  document_decisions:{
    select:`id,document_id,revision,version,series_id,patient_id,next_patient_id,action,author_id,created_at::text,
      protected_data FROM document_decisions`,
    transform:({protected_data,...r})=>({...r,decision:readJson('document-decision/'+r.document_id+'/'+r.id,protected_data)}),
  },
  audit_log:{select:'id,created_at::text,user_id,action,entity_id,patient_id,chain_position,seal FROM audit_log',key:'chain_position'},
  audit_head:{select:'singleton,position,digest FROM audit_head',key:'singleton'},
  workflow_rules:{select:'id,name,event,title,active,delay,assignee,only_actor,notify,revision FROM workflow_rules'},
  workflow_tasks:{select:'id,rule_id,source,event_id,patient_id,owner_id,title,due::text,done,revision,version_id,notify FROM workflow_tasks'},
  task_handovers:{select:'id,task_id,previous_owner,next_owner,actor_id,created_at::text,revision FROM task_handovers'},
  import_records:{
    select:'id,run_id,row_number,actor_id,created_at::text,kind,target_id,patient_id,protected_data FROM import_records',
    transform:({protected_data,...r})=>({...r,origin:readJson('import/'+r.id,protected_data)}),
  },
  rehearsal_runs:{
    select:'id,owner_id,created_at::text,updated_at::text,revision,protected_data FROM rehearsal_runs',
    transform:({protected_data,...r})=>({...r,protocol:readJson('rehearsal/'+r.id,protected_data)}),
  },
  pilot_runs:{
    select:'id,owner_id,rehearsal_id,phase,created_at::text,updated_at::text,revision,protected_data FROM pilot_runs',
    transform:({protected_data,...r})=>({...r,protocol:readJson('pilot/'+r.id,protected_data)}),
  },
  workflow_versions:{
    select:`id,original_rule,revision,event,active,delay,assignee,only_actor,notify,action,created_at::text,actor_id
      FROM workflow_versions`,key:'original_rule,revision',
  },
  module_drafts:{
    select:'id,author_id,patient_id,module_id,parent_id,form_id,revision,updated_at::text,encrypted FROM module_drafts',
    transform:({encrypted,...r})=>({...r,draft:encrypted && readJson(
      ['module-draft',r.author_id,r.patient_id,r.module_id,r.parent_id,r.form_id,r.revision].join('/'),encrypted)}),
  },
  extension_records:{
    select:'id,feature,patient_id,created_at::text,revision,encrypted FROM extension_records',
    transform:({encrypted,...r})=>{
      const data=readJson<Row>('extension/'+r.id,encrypted)
      // An exit archive carries correspondence, never a reusable invitation secret.
      if(r.feature==='proxy' && data.kind==='network') delete data.code
      return {...r,data}
    },
  },
}

type Send = (message:Row)=>Promise<void>

async function rows(db:PoolClient,sql:string,batch:number,send:(row:Row)=>Promise<void>) {
  await db.query('DECLARE exit_rows NO SCROLL CURSOR FOR SELECT '+sql)
  for (;;) {
    const {rows}=await db.query('FETCH '+batch+' FROM exit_rows')
    for (const row of rows) await send(row)
    if (rows.length<batch) break
  }
  await db.query('CLOSE exit_rows')
}

// This command runs only on the local operator's host. Audit attempts before
// any data leaves the process. Do not retry a partially emitted stream.
export async function exportData(pool:Pool,owner:string,send:Send) {
  owner=identifier.parse(owner)
  const exportId=randomUUID()
  await transaction(pool,async db=>{
    await requireDirector(db,owner)
    await audit(db,owner,'exit.started',exportId)
  })
  await transaction(pool,async db=>{
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
    await db.query("SET LOCAL TIME ZONE 'UTC'")
    await db.query("SET LOCAL DateStyle TO 'ISO, YMD'")
    const {rows:[lock]}=await db.query(`SELECT pg_try_advisory_xact_lock_shared(1105, hashtext(current_schema())) AS acquired,
      to_regclass('openhealth_key_rotation') IS NOT NULL AS paused`)
    if (!lock.acquired || lock.paused) throw new Error('Schlüsselwechsel aktiv.')
    await requireDirector(db,owner)
    await protectRecords(db,false)
    if (!(await verifyAudit(db)).ok) throw new Error('Protokollkette beschädigt.')
    const info=await inventory(db)
    const {rows:[stamp]}=await db.query('SELECT transaction_timestamp() AS "createdAt"')
    await send({begin:{...info,...stamp,exportId,owner,origin:'OpenHealth',timeZone:'Europe/Berlin',
      defaultPractice:initialPractice}})
    for (const [table,spec] of Object.entries(projections)) {
      const {rows:[{count}]}=await db.query('SELECT count(*)::int FROM '+table)
      await send({table,count})
      const batch=['rehearsal_runs','pilot_runs'].includes(table)?1:100
      await rows(db,spec.select+' ORDER BY '+(spec.key ?? 'id'),batch,async row=>{
        await send({row:spec.transform ? spec.transform(row) : row})
      })
    }
    await send({originals:info.counts.documents})
    await rows(db,'id,patient_id,sha256,bytes,review_state,encrypted FROM chart_documents ORDER BY id',1,async row=>{
      const data=open('document/'+row.patient_id+'/'+row.id,row.encrypted.subarray(284))
      if (data.length!==row.bytes || createHash('sha256').update(data).digest('hex')!==row.sha256) {
        throw new Error('Dokumentprüfung fehlgeschlagen.')
      }
      await send({id:row.id,quarantine:row.review_state!=='released',content:data.toString('base64')})
    })
  })
  await transaction(pool,async db=>{
    await requireDirector(db,owner)
    await audit(db,owner,'exit.exported',exportId)
  })
  await send({end:exportId})
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const pool=new Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:10000,max:1})
  try {
    if (process.stdout.isTTY || process.argv.length!==4 || process.argv[2]!=='--confirmed' ||
        (!process.env.DATABASE_URL && !process.env.PGDATABASE)) throw new Error()
    await exportData(pool,process.argv[3],message=>new Promise((resolve,reject)=>{
      process.stdout.write(JSON.stringify(message)+'\n',error=>error?reject(error):resolve())
    }))
  } catch {
    console.error('Ausstieg abgebrochen. Praxisleitung, Betriebszustand und Datenintegrität prüfen.')
    process.exitCode=1
  } finally {await pool.end()}
}
