import type {PoolClient} from 'pg'
import {can} from '../../shared/access.js'
import {calendarDate} from '../../shared/dates.js'
import {goalDue,goalForms,goalSummaries} from '../../shared/goals.js'
import {formPermission,moduleManifest,type ModuleEntry,type ModuleManifest} from '../../shared/modules.js'
import type {User} from '../../shared/types.js'
import {ApiError} from '../helpers.js'
import {readEntries} from './series.js'

export function hasGoalContext(user:User,manifest:ModuleManifest,form:string) {
  return !manifest.goalSeries || form==='assessment' ||
    goalForms.every(id=>can(user,formPermission(manifest.id,id,'read')))
}

export async function validateGoalEntry(db:PoolClient,user:User,manifest:ModuleManifest,patientId:string,
    form:string,values:ModuleEntry['values']) {
  if (!hasGoalContext(user,manifest,form)) throw new ApiError(403,'Leserechte für den vollständigen Zielverlauf fehlen.')
  if (form==='assessment') return
  if (form==='goal') {
    if (values.review<values.date) throw new ApiError(400,'Die Auswertung liegt vor der Zielvereinbarung.')
    if (values.kind==='Erstziel' && values.previous) throw new ApiError(400,'Ein Erstziel hat keinen Vorgänger.')
    if (values.kind!=='Erstziel' && !values.previous) throw new ApiError(400,'Bitte das bisherige Ziel angeben.')
  } else if (values.date>calendarDate()) throw new ApiError(400,'Das Datum liegt in der Zukunft.')

  // All paths including imports take the same chart lock. Read *after* the
  // lock so a concurrent successor, assessment or final report is visible.
  const lock=await db.query('SELECT id FROM patients WHERE id=$1 FOR NO KEY UPDATE',[patientId])
  if (!lock.rowCount) throw new ApiError(404,'Patient nicht gefunden.')
  const entries=await readEntries(db,manifest.id,[patientId],true,[...goalForms])
  if (form==='goal') {
    const assessment=entries.find(e=>e.formId==='assessment' && e.id===values.assessment)
    if (!assessment || values.date<assessment.values.date) throw new ApiError(400,'Befund und Datum der Vereinbarung prüfen.')
    if (values.kind==='Erstziel') return
  }
  const state=goalSummaries(entries).find(s=>{
    if (form==='goal') return s.goal.id===values.previous
    if (form==='session') return s.goal.id===values.goal
    if (form==='evaluation') return s.sessions.some(e=>e.id===values.session)
    if (form==='report') return s.evaluations.some(e=>e.id===values.evaluation)
  })
  if (!state?.assessment || (form==='goal' && state.assessment.id!==values.assessment)) {
    throw new ApiError(400,'Ziel und Alltagsbefund passen nicht zusammen.')
  }
  if (state.closed) throw new ApiError(409,'Dieses Ziel wurde bereits ersetzt oder beendet. Bitte den Verlauf neu laden.')
  if (form==='goal' && !state.latestEvaluation) {
    throw new ApiError(409,'Vor der Änderung die aktuelle Maßnahme mit dem Ziel abgleichen.')
  }
  if (form==='evaluation' && state.latestSession?.id!==values.session) {
    throw new ApiError(409,'Bitte die jüngste Maßnahme auswerten.')
  }
  if (form==='report' && state.latestEvaluation?.id!==values.evaluation) {
    throw new ApiError(409,'Bitte den aktuellen Zielabgleich der jüngsten Maßnahme wählen.')
  }
  const history=[state.assessment,state.goal,...state.sessions,...state.evaluations,...state.reports]
  if (history.some(e=>values.date<e.values.date)) throw new ApiError(400,'Datum vor dem bisherigen Zielverlauf.')
}

type DueGoal={moduleId:string,patientId:string,goalId:string,review:string}

// Only people who can perform the review see the reminder. Return no
// clinical text. The caller audits access and checks the session again.
export async function dueGoals(db:PoolClient,user:User,scope:string[]|null,today:string):Promise<DueGoal[]> {
  const due:DueGoal[]=[]
  if (!can(user,'core.patients.read') || !can(user,'core.records.read') || !can(user,'core.records.write') ||
      scope?.length===0 || (!scope && (user.teamOnly || user.coverageOnly))) return due
  const {rows}=await db.query("SELECT manifest FROM module_installations WHERE active AND manifest ? 'goalSeries' ORDER BY id")
  for (const row of rows) {
    const manifest=moduleManifest.parse(row.manifest)
    const moduleId=manifest.id
    if (!manifest.goalSeries || !manifest.permissions.includes('entries:write') ||
        !hasGoalContext(user,manifest,'evaluation') || !can(user,formPermission(moduleId,'evaluation','write'))) continue
    const patients=await db.query<{patient_id:string}>(`SELECT DISTINCT patient_id FROM module_entries
      WHERE module_id=$1 AND form_id='goal' AND ($2::uuid[] IS NULL OR patient_id=ANY($2)) ORDER BY patient_id`,[moduleId,scope])
    for (let i=0;i<patients.rows.length;i+=50) {
      const ids=patients.rows.slice(i,i+50).map(r=>r.patient_id)
      const entries=await readEntries(db,moduleId,ids,true,[...goalForms])
      for (const state of goalSummaries(entries)) {
        const {goal}=state
        if (goalDue(state,today)) due.push({moduleId,patientId:goal.patientId,goalId:goal.id,review:String(goal.values.review)})
      }
    }
  }
  return due.sort((a,b)=>a.review.localeCompare(b.review) || a.goalId.localeCompare(b.goalId))
}
