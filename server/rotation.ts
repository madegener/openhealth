import {isPrivate,privateContext,privateTag} from './document-scope.js'
import {createHash, createHmac} from 'node:crypto'
import type { Pool, PoolClient, QueryResultRow } from 'pg'
import {rotateAudit,verifyAudit} from './audit-chain.js'
import {dataKey,indexKey,open,seal} from './data-protection.js'
import {searchTerms} from './directory.js'
import {migrations} from './schema.js'

export class RotationError extends Error {}
type Options = {next:string,pauseAfter?:number,status?:boolean} | {abort:true}
type Position = {a:string,b:string}
type Staged = {payload:Buffer|null,extra:Buffer|null,terms:string[]|null}
type Source = QueryResultRow & Position
interface Table {
  name:string
  keys?:[string,string]
  fields:[string,string?]
  contexts:(s:Source)=>[string,string?]
}

// Only identifiers declared here are interpolated into SQL. All keys and
// contexts derive from the original rows, never from the staging area.
const tables:Table[]=[
  {name:'extension_records',fields:['encrypted'],contexts:s=>['extension/'+s.id]},
  {name:'import_records',fields:['protected_data'],contexts:s=>['import/'+s.id]},
  {name:'rehearsal_runs',fields:['protected_data'],contexts:s=>['rehearsal/'+s.id]},
  {name:'pilot_runs',fields:['protected_data'],contexts:s=>['pilot/'+s.id]},
  {name:'patients',fields:['protected_data'],contexts:s=>['patient/'+s.id]},
  {name:'chart_entries',fields:['protected_data'],contexts:s=>[['chart',s.patient_id,s.author_id,s.id].join('/')]},
  {name:'module_entries',fields:['protected_data'],contexts:s=>[
    ['module',s.patient_id,s.author_id,s.module_id,s.form_id,s.id].join('/')]},
  {name:'appointments',fields:['protected_data','cancellation_reason'],contexts:s=>[
    'appointment/'+s.patient_id+'/'+s.id,'cancellation/'+s.patient_id+'/'+s.id]},
  {name:'module_drafts',fields:['encrypted'],contexts:s=>[
    ['module-draft',s.author_id,s.patient_id,s.module_id,s.parent_id,s.form_id,s.revision].join('/')]},
  {name:'chart_drafts',keys:['author_id','patient_id'],fields:['encrypted'],
    contexts:s=>['draft/'+s.author_id+'/'+s.patient_id]},
  {name:'amendments',fields:['protected_data'],contexts:s=>[
    ['amendment',s.patient_id,s.author_id,s.module_id ?? 'core',s.chart_id ?? s.module_entry_id,s.id].join('/')]},
  {name:'patient_links',fields:['reason','removal_reason'],contexts:s=>['link/'+s.id,'unlink/'+s.id]},
  {name:'treatment_access',fields:['reason','review'],contexts:s=>{
    const prefix=['treatment',s.user_id,s.patient_id,s.id].join('/')
    return [prefix+'/reason/'+s.created_by,prefix+'/review/'+s.reviewed_by]
  }},
  {name:'chart_documents',fields:['encrypted','protected_source'],contexts:s=>[
    'document/'+s.patient_id+'/'+s.id,['source',s.patient_id,s.id,s.review_state,s.revision].join('/')]},
  {name:'document_decisions',fields:['protected_data'],contexts:s=>['document-decision/'+s.document_id+'/'+s.id]},
  {name:'saved_operations',keys:['actor','operation'],fields:['result','fingerprint'],contexts:s=>[
    ['operation',s.actor,s.operation,s.session_id].join('/')]},
]

function check(condition:unknown,message='Prüfung der vorbereiteten Daten fehlgeschlagen.'): asserts condition {
  if (!condition) throw new RotationError(message)
}
const equal=(left:Buffer|null,right:Buffer|null)=>left===null ? right===null : Buffer.isBuffer(right) && left.equals(right)

// The final pass opens both versions and compares the complete plaintext.
// Never pass plaintext or key material to PostgreSQL, including in error paths.
function transform(table:Table,s:Source,target:Buffer,staged?:Staged):Staged {
  function convert(context:string,bytes:Buffer|null,candidate?:Buffer|null,checkData?:(plain:Buffer)=>void) {
    if (bytes===null) {
      if (staged) check(candidate===null)
      return null
    }
    const plain=open(context,bytes)
    checkData?.(plain)
    if (!staged) return seal(context,plain,target)
    check(candidate && plain.equals(open(context,candidate,target)))
    return candidate
  }
  const [first,second]=table.fields
  const [one,two]=table.contexts(s)
  let terms:string[]|null=null
  let payload:Buffer|null
  if (table.name==='chart_documents') {
    const file:Buffer=s[first]
    const header=convert('filename/'+s.patient_id+'/'+s.id,file.subarray(0,284),staged?.payload?.subarray(0,284))
    const data=convert(one,file.subarray(284),staged?.payload?.subarray(284),bytes=>{
      check(s.bytes===bytes.length && createHash('sha256').update(bytes).digest('hex')===s.sha256,
        'Dokumentgröße oder Prüfsumme abweichend.')
    })
    check(header && data)
    payload=Buffer.concat([header,data])
  } else {
    payload=convert(one,s[first],staged?.payload,plain=>{
      if (table.name==='patients') terms=searchTerms(JSON.parse(plain.toString()),indexKey('directory',target))
    })
  }
  let extra:Buffer|null=null
  if (table.name==='saved_operations') {
    // All sessions expire at cutover. Without the original request body its
    // fingerprint cannot be regenerated. Keep the reservation to reject replay.
    extra=createHmac('sha256',indexKey('operation',target)).update('expired/').update(s.fingerprint).digest()
  } else if (table.name==='chart_documents' && second && two && isPrivate(s[second])) {
    if(staged) check(staged.extra && isPrivate(staged.extra))
    const offset=privateTag.length
    const source=convert(privateContext(two),s[second].subarray(offset),staged?.extra?.subarray(offset))
    check(source)
    extra=Buffer.concat([privateTag,source])
  } else if (second && two) extra=convert(two,s[second],staged?.extra)
  if (staged) check(equal(extra,staged.extra) && JSON.stringify(terms)===JSON.stringify(staged.terms))
  return {payload,extra,terms}
}

async function transaction<T>(db:PoolClient,fn:()=>Promise<T>) {
  await db.query('BEGIN')
  try {
    await db.query("SET LOCAL lock_timeout='10s'")
    const result=await fn()
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  }
}

// The wrapped sentinel also makes older servers reject a paused database.
// No live payload changes before the single atomic cutover.
async function start(db:PoolClient,target:Buffer|null,statusOnly:boolean) {
  return transaction(db,async()=>{
    const {rows:[status]}=await db.query(`SELECT max(version) AS version,
      to_regclass('openhealth_key_rotation') IS NOT NULL AS paused FROM schema_versions`)
    check(status.version===18 && status.version===migrations.length,'Nicht unterstütztes Datenbankschema.')
    const {rows:[row]}=await db.query('SELECT sentinel FROM data_protection FOR UPDATE')
    if (statusOnly && target && !status.paused) {
      try {
        if (open('check',row.sentinel,target).toString()==='OpenHealth/v1') return 'complete' as const
      } catch {
        // The target does not unlock this database. Also test the source key.
      }
    }
    const old:Buffer=status.paused ? open('rotation/v1',row.sentinel) : row.sentinel
    check(open('check',old).toString()==='OpenHealth/v1','Der bisherige Datenschlüssel stimmt nicht.')
    if (statusOnly && !status.paused) return 'ready' as const
    if (!target) {
      check(status.paused,'Kein unterbrochener Schlüsselwechsel vorhanden.')
      await db.query('UPDATE data_protection SET sentinel=$1',[old])
      await db.query('DROP TABLE openhealth_key_staging,openhealth_key_rotation')
      return 'aborted' as const
    }
    if (status.paused) {
      const {rows:[proof]}=await db.query('SELECT challenge FROM openhealth_key_rotation')
      check(open('rotation/target/v1',proof.challenge,target).equals(row.sentinel))
      return 'paused' as const
    }
    check((await verifyAudit(db)).ok,'Die Ereigniskette ist beschädigt.')
    await db.query(`CREATE TABLE openhealth_key_rotation (
        singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
        started_at timestamptz NOT NULL DEFAULT clock_timestamp(), challenge bytea NOT NULL
      );
      CREATE TABLE openhealth_key_staging (
        scope text NOT NULL,a uuid NOT NULL,b uuid NOT NULL,payload bytea,extra bytea,terms text[],
        PRIMARY KEY(scope,a,b)
      )`)
    const wrapped=seal('rotation/v1',old)
    await db.query('UPDATE data_protection SET sentinel=$1',[wrapped])
    await db.query('INSERT INTO openhealth_key_rotation(challenge) VALUES ($1)',[seal('rotation/target/v1',wrapped,target)])
    return 'paused' as const
  })
}

function keys(table:Table) {
  const [a,b]=table.keys ?? ['id','id']
  return {a,b,join:'k.a=s.'+a+' AND k.b=s.'+b}
}

// A committed staging row is its own checkpoint. Process large documents
// and protocols with embedded histories one at a time.
async function batch(db:PoolClient,table:Table,target:Buffer,after?:Position,verify=false) {
  const {a,b,join}=keys(table)
  const amendment=table.name==='amendments'
  const limit=['chart_documents','rehearsal_runs','pilot_runs'].includes(table.name)?1:100
  const {rows}=await db.query<Source & Staged>(`SELECT s.*,s.${a} AS a,s.${b} AS b
      ${amendment?',e.module_id':''} ${verify?',k.scope,k.payload,k.extra,k.terms':''}
    FROM ${table.name} s
      ${amendment?'LEFT JOIN module_entries e ON e.id=s.module_entry_id':''}
      ${verify?'LEFT JOIN openhealth_key_staging k ON k.scope=$3 AND '+join:''}
    WHERE ($1::uuid IS NULL OR (s.${a},s.${b})>($1::uuid,$2::uuid))
    ORDER BY s.${a},s.${b} LIMIT ${limit}`,
    [after?.a,after?.b,...(verify?[table.name]:[])])
  for (const source of rows) {
    if (verify) {
      check(source.scope===table.name)
      transform(table,source,target,source)
    } else {
      const {payload,extra,terms}=transform(table,source,target)
      await db.query('INSERT INTO openhealth_key_staging(scope,a,b,payload,extra,terms) VALUES ($1,$2,$3,$4,$5,$6)',
        [table.name,source.a,source.b,payload,extra,terms])
    }
  }
  const last=rows.at(-1)
  return {count:rows.length,position:last?{a:last.a,b:last.b}:undefined}
}

async function commit(db:PoolClient,target:Buffer) {
  return transaction(db,async()=>{
    await db.query('LOCK TABLE '+tables.map(t=>t.name).join(',')+
      ',audit_log,audit_head,event_consumers,data_protection,openhealth_key_rotation,openhealth_key_staging,sessions,oidc_flows IN ACCESS EXCLUSIVE MODE')
    const {rows:[expected]}=await db.query('SELECT count(*) FROM openhealth_key_staging')
    let rows=0
    for (const table of tables) {
      let after:Position|undefined
      let verified=0
      do {
        const part=await batch(db,table,target,after,true)
        verified+=part.count
        after=part.position
      } while (after)
      const [first,second]=table.fields
      const {rowCount}=await db.query(`UPDATE ${table.name} s SET ${first}=k.payload
        ${second?', '+second+'=k.extra':''} ${table.name==='patients'?', search_terms=k.terms':''}
        FROM openhealth_key_staging k WHERE k.scope=$1 AND ${keys(table).join}`,[table.name])
      check(rowCount===verified)
      rows+=verified
    }
    check(String(rows)===expected.count)
    await rotateAudit(db,target)
    await db.query('DELETE FROM sessions; DELETE FROM oidc_flows')
    const sentinel=seal('check',Buffer.from('OpenHealth/v1'),target)
    const update=await db.query('UPDATE data_protection SET sentinel=$1',[sentinel])
    check(update.rowCount===1)
    await db.query('DROP TABLE openhealth_key_staging,openhealth_key_rotation')
    return {status:'complete' as const,rows}
  })
}

export async function rotate(pool:Pool,options:Options) {
  const target='next' in options ? dataKey(options.next) : null
  if (target) check(!target.equals(dataKey()),'Bisheriger und neuer Schlüssel sind identisch.')
  const limit='next' in options ? options.pauseAfter : undefined
  if (limit!==undefined) check(Number.isSafeInteger(limit) && limit>0,'Ungültige Anzahl der Arbeitspakete.')
  const db=await pool.connect()
  try {
    const {rows:[lease]}=await db.query('SELECT pg_try_advisory_lock(1105, hashtext(current_schema())) AS acquired')
    check(lease.acquired,'Anwendung oder Wartung aktiv. Zuerst alle App-Instanzen stoppen.')
    const statusOnly='next' in options && options.status===true
    const status=await start(db,target,statusOnly)
    if (!target || statusOnly) return {status}
    let batches=0
    for (const table of tables) {
      const {rows:[last]}=await db.query<Position>(`SELECT a,b FROM openhealth_key_staging
        WHERE scope=$1 ORDER BY a DESC,b DESC LIMIT 1`,[table.name])
      let after:Position|undefined=last
      for (;;) {
        const part=await transaction(db,()=>batch(db,table,target,after))
        if (!part.position) break
        after=part.position
        if (++batches===limit) return {status:'paused' as const,batches}
      }
    }
    return await commit(db,target)
  } finally {
    // Closing rather than pooling the connection releases the session lock.
    db.release(true)
    target?.fill(0)
  }
}
