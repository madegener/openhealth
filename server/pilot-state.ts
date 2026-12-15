import {createHash,randomUUID} from 'node:crypto'
import type {PoolClient} from 'pg'
import {calendarDate,plusDays} from '../shared/dates.js'
import {evaluate,sameBuild,type Build,type RecordData} from '../shared/rehearsal.js'
import type {PilotData,PilotRun,PilotState,PilotPlan,PilotSummary,IncidentKind} from '../shared/pilot.js'
import {registerBlockers} from '../shared/pilot-register.js'
import {assess} from '../shared/acceptance.js'
import {observe} from './modules/observation.js'
import {actorSql} from './access.js'
import {ApiError,audit} from './helpers.js'
import {sealJson,readJson} from './data-protection.js'
import {matchesCatalog,readCatalog} from './modules/catalog.js'
import {refreshCases} from './modules/physio-trial.js'
import {rehearsalBuild} from './rehearsal.js'

const columns='id,owner_id AS "ownerId",revision,phase,created_at AS "createdAt",updated_at AS "updatedAt",protected_data'
type Row=Omit<PilotRun,keyof PilotData> & {protected_data:Buffer}
const context=(id:string)=>'pilot/'+id
function decode({protected_data,...row}:Row):PilotRun {
  return {...row,...readJson<PilotData>(context(row.id),protected_data)}
}

// Changes to a run and ordinary business transactions take this lock in
// exclusive and shared mode respectively. Always acquire before the role lock.
export async function pilotLock(db:PoolClient,exclusive=true) {
  await db.query('SELECT pg_advisory_xact_lock'+(exclusive?'':'_shared')+'(1113,hashtext(current_schema()))')
}
export async function pilotById(db:PoolClient,id:string,revision?:number) {
  const {rows:[row]}=await db.query<Row>('SELECT '+columns+' FROM pilot_runs WHERE id=$1',[id])
  if (!row) throw new ApiError(404,'Pilotplan nicht gefunden.')
  if (revision!==undefined && revision!==row.revision) throw new ApiError(409,'Der Pilotplan wurde inzwischen geändert. Bitte neu laden.')
  return decode(row)
}
export const ongoing="phase IN ('active','paused')"
export async function livePilot(db:PoolClient) {
  const {rows:[row]}=await db.query<Row>('SELECT '+columns+' FROM pilot_runs WHERE '+ongoing)
  return row ? decode(row) : null
}
export function event(run:PilotRun,actor:string,action:string,detail:unknown) {
  run.events.push({actor,action,detail,revision:run.revision+1,at:new Date().toISOString()})
}
export function pause(run:PilotRun,actor:string,kind:IncidentKind,note:string) {
  run.phase='paused'
  run.incidents.push({id:randomUUID(),actor,kind,note,at:new Date().toISOString()})
  event(run,actor,'stop',{reason:kind,note})
}

export async function storePilot(db:PoolClient,run:PilotRun,actor:string) {
  const {id,revision,phase,ownerId,createdAt,updatedAt,...data}=run
  const body=sealJson(context(id),data)
  const {rows:[row]}=revision===0 ?
    await db.query<Row>(`INSERT INTO pilot_runs(id,owner_id,rehearsal_id,phase,protected_data)
      VALUES ($1,$2,$3,$4,$5) RETURNING ${columns}`,[id,ownerId,data.plan.rehearsalId||null,phase,body]) :
    await db.query<Row>(`UPDATE pilot_runs SET revision=revision+1,updated_at=clock_timestamp(),
      rehearsal_id=$3,phase=$4,protected_data=$5 WHERE id=$1 AND revision=$2 RETURNING ${columns}`,
      [id,revision,data.plan.rehearsalId||null,phase,body])
  if(!row) throw new ApiError(409,'Parallele Änderung. Bitte erneut laden.')
  for(const item of data.events.filter(e=>e.revision===revision+1))
    await audit(db,actor,'pilot.'+item.action,id+'.'+(revision+1))
  return decode(row)
}

export function outstanding(run:PilotRun,today:string) {
  const due:PilotState['due']=[]
  if (!run.started) return due
  const last=[run.plan.end,today,...(run.closed?[calendarDate(new Date(run.closed))]:[])].sort()[0]
  const done=new Set(run.days.filter(d=>d.ok).map(d=>d.date+'/'+d.process))
  for(let date=calendarDate(new Date(run.started));date<=last;date=plusDays(date,1)) {
    for(const {process} of run.plan.assignments)
      if(!done.has(date+'/'+process)) due.push({date,process})
  }
  return due
}
async function accountList(db:PoolClient) {
  const {rows}=await db.query(`SELECT ${actorSql},u.oidc_sub,u.oidc_issuer FROM users u
    WHERE u.active AND u.oidc_sub IS NOT NULL ORDER BY u.id`)
  return rows
}
function teamDigest(plan:PilotPlan,users:Awaited<ReturnType<typeof accountList>>){
  return createHash('sha256').update(JSON.stringify(users.filter(u=>plan.team.includes(u.id)))).digest('hex')
}
export async function validatePlan(db:PoolClient,plan:PilotPlan,owner:string) {
  const users=await accountList(db)
  if (!plan.team.includes(owner) || plan.team.some(id=>!users.some(u=>u.id===id)))
    throw new ApiError(409,'Das Team muss die zuständige Leitung und ausschließlich aktive Konten mit Anmeldung enthalten.')
  if(plan.rehearsalId && !(await db.query('SELECT id FROM rehearsal_runs WHERE id=$1',[plan.rehearsalId])).rowCount)
    throw new ApiError(400,'Die ausgewählte Generalprobe fehlt.')
}

const approved=readCatalog()
async function scope(db:PoolClient,run:PilotRun,today:string,current:Build,users:Awaited<ReturnType<typeof accountList>>,patients:number) {
  const {plan}=run
  const issues:string[]=[]
  if (current.demo) issues.push('Demo-Anmeldung aktiv. Die Simulation braucht eine getrennte Testinstallation.')
  if (process.env.OLLAMA_URL || process.env.OLLAMA_MODEL || process.env.WHISPER_URL) issues.push('KI-Dienste sind konfiguriert.')
  if (run.phase!=='closed' && (plan.start>today || plan.end<today)) issues.push('Außerhalb des vereinbarten Zeitraums.')
  if (patients>plan.capacity) issues.push('Der Bestand überschreitet die vereinbarte Personenzahl.')
  const ids=new Set(users.map(u=>u.id))
  const digest=teamDigest(plan,users)
  if (plan.team.some(id=>!ids.has(id))) issues.push('Mindestens ein Testkonto ist nicht mehr verfügbar.')
  if (run.teamDigest && run.teamDigest!==digest) issues.push('Team oder Berechtigungen geändert. Rückweg und Zugriffsrechte erneut prüfen.')
  if (run.build && !sameBuild(run.build,current)) issues.push('Software oder aktive Module seit dem Start geändert.')
  const {rows:modules}=await db.query('SELECT id,manifest FROM module_installations WHERE active')
  if (modules.some(m=>!matchesCatalog(m.manifest,approved.get(m.id)))) issues.push('Aktives Modul weicht vom lokalen Auslieferungsstand ab.')
  if (modules.some(m=>!m.manifest.series)) issues.push('Nur geprüfte Serienmodule dürfen in der Simulation aktiv sein.')
  const assigned=new Set(plan.assignments.map(a=>a.process))
  if (assigned.has('therapy') && !modules.some(m=>m.manifest.series)) issues.push('Für die Behandlungsserie fehlt ein aktives Serienmodul.')
  const rules=await db.query('SELECT assignee,only_actor FROM workflow_rules WHERE active')
  if(rules.rows.some(r=>[r.assignee,r.only_actor].some(id=>id && !plan.team.includes(id))) || (rules.rowCount && !assigned.has('tasks')))
    issues.push('Aktive Aufgabenregeln erfordern den Ablauf Aufgaben und benannte Konten im Pilotteam.')
  let revision:number|undefined
  if(!plan.rehearsalId) issues.push('Generalprobe verknüpfen.')
  else {
    const {rows:[row]}=await db.query('SELECT revision,protected_data FROM rehearsal_runs WHERE id=$1',[plan.rehearsalId])
    const rehearsal=readJson<RecordData>('rehearsal/'+plan.rehearsalId,row.protected_data)
    await refreshCases(db,rehearsal)
    revision=row.revision
    if(rehearsal.profile.site!==plan.site) issues.push('Standort stimmt nicht mit der Generalprobe überein.')
    if(run.rehearsalRevision && revision!==run.rehearsalRevision) issues.push('Generalprobe geändert. Rückweg und Zugriffsrechte erneut prüfen.')
    issues.push(...evaluate(rehearsal,current).blockers.map(b=>'Generalprobe · '+b))
  }
  issues.push(...registerBlockers(run.register,today))
  const due=outstanding(run,today)
  if(due.some(d=>d.date<today)) issues.push('Mindestens ein Tagesabgleich ist überfällig.')
  if(run.days.some(d=>!d.ok)) issues.push('Ungeklärte Abweichung im Tagesabgleich.')
  return {issues,due,digest,revision}
}

export async function readiness(db:PoolClient,run:PilotRun) {
  const current=await rehearsalBuild(db)
  const users=await accountList(db)
  const patients=Number((await db.query('SELECT count(*) FROM patients')).rows[0].count)
  return scope(db,run,calendarDate(),current,users,patients)
}

export async function state(db:PoolClient,selected?:string):Promise<PilotState>{
  const {rows}=await db.query<Row>('SELECT '+columns+' FROM pilot_runs ORDER BY ('+ongoing+') DESC,created_at DESC LIMIT 50')
  const runs:PilotSummary[]=rows.map(row=>({id:row.id,site:decode(row).plan.site,phase:row.phase,createdAt:row.createdAt}))
  const run=selected?await pilotById(db,selected):rows.length?decode(rows[0]):null
  const today=calendarDate()
  const current=await rehearsalBuild(db)
  const patients=Number((await db.query('SELECT count(*) FROM patients')).rows[0].count)
  const users=await accountList(db)
  const accounts=users.map(({id,name,roleNames})=>({id,name,roles:roleNames}))
  const {rows:probes}=await db.query(`SELECT id,revision,created_at AS "createdAt",protected_data FROM rehearsal_runs ORDER BY created_at DESC LIMIT 50`)
  const rehearsals=probes.map(({protected_data,...row})=>({...row,site:readJson<RecordData>('rehearsal/'+row.id,protected_data).profile.site}))
  const {issues:blockers,due}=run?await scope(db,run,today,current,users,patients):{issues:[] as string[],due:[]}
  if(run?.phase==='draft' && runs.some(p=>['active','paused'].includes(p.phase))) blockers.push('Eine andere Simulation ist noch nicht abgeschlossen.')
  const observation=run?.phase==='closed'?run.observation??null:
    run?.started?await observe(db,run,new Date().toISOString()):null
  const assessment=run?assess(run,observation,current,today,blockers,due.length):undefined
  return {current,today,patients,accounts,rehearsals,run,runs,blockers,due,assessment}
}
