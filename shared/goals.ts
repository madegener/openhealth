import type {ModuleEntry} from './modules.js'

export const goalForms=['assessment','goal','session','evaluation','report'] as const

export interface GoalSummary {
  goal:ModuleEntry
  assessment?:ModuleEntry
  previous?:ModuleEntry
  successor?:ModuleEntry
  sessions:ModuleEntry[]
  evaluations:ModuleEntry[]
  reports:ModuleEntry[]
  latestSession?:ModuleEntry
  latestEvaluation?:ModuleEntry
  latestReport?:ModuleEntry
  legacy:boolean
  closed:boolean
  status:'open'|'changed'|'completed'|'stopped'
}

// Entries are newest first, in the same order as readEntries. Only explicit
// links within one chart and module identify a chain, never labels or dates.
export function goalSummaries(entries:ModuleEntry[]):GoalSummary[] {
  const key=(e:ModuleEntry,id:string|number)=>[e.patientId,e.moduleId,id].join('/')
  const assessments=new Map<string,ModuleEntry>()
  const goals=new Map<string,GoalSummary>()
  for (const e of entries) {
    if (e.formId==='assessment') assessments.set(key(e,e.id),e)
    if (e.formId==='goal') goals.set(key(e,e.id),{
      goal:e,sessions:[],evaluations:[],reports:[],legacy:false,closed:false,status:'open',
    })
  }
  for (const state of goals.values()) {
    const {goal}=state
    state.assessment=assessments.get(key(goal,goal.values.assessment))
    if (goal.values.kind==='Erstziel') continue
    const parent=goals.get(key(goal,goal.values.previous))
    if (parent && parent.goal.values.assessment===goal.values.assessment) {
      state.previous=parent.goal
      parent.successor=goal
      parent.closed=true
      parent.status='changed'
    } else state.legacy=true
  }
  const sessions=new Map<string,GoalSummary>()
  const evaluations=new Map<string,GoalSummary>()
  for (const e of entries) {
    if (e.formId!=='session') continue
    const state=goals.get(key(e,e.values.goal))
    if (!state) continue
    state.sessions.push(e)
    state.latestSession??=e
    sessions.set(key(e,e.id),state)
  }
  for (const e of entries) {
    if (e.formId!=='evaluation') continue
    const state=sessions.get(key(e,e.values.session))
    if (!state) continue
    state.evaluations.push(e)
    if (e.values.session===state.latestSession?.id) state.latestEvaluation??=e
    evaluations.set(key(e,e.id),state)
  }
  for (const e of entries) {
    if (e.formId!=='report') continue
    const state=evaluations.get(key(e,e.values.evaluation))
    if (!state) continue
    state.reports.push(e)
    if (e.values.evaluation===state.latestEvaluation?.id) state.latestReport??=e
    if (!state.closed && e.values.kind!=='Zwischenbericht') {
      state.closed=true
      state.status=e.values.kind==='Abbruchbericht'?'stopped':'completed'
    }
  }
  return [...goals.values()]
}

export function goalDue(state:GoalSummary,today:string) {
  return !state.closed && !state.latestEvaluation && state.goal.values.review<=today
}
