import type {ModuleEntry,ModuleManifest} from './modules.js'

export const speechId='speech-therapy'
export const speechForms=['goal','plan','session','report','request','review'] as const

// The server additionally checks the full installed manifest against the bundle.
export function isSpeech(module:ModuleManifest) {
  return module.id===speechId && module.version==='1.0.0' && module.explicitAccess &&
    speechForms.every((id,i)=>module.forms[i]?.id===id)
}

export function exercises(plan:ModuleEntry) {
  return String(plan.values.tasks).split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
}

const prefix='Nur Übungen für zu Hause · Positionen '
export function exerciseScope(positions:number[]) {
  return prefix+positions.join(', ')
}
export function selectedExercises(plan:ModuleEntry,review:ModuleEntry) {
  const scope=String(review.values.scope)
  const lines=exercises(plan)
  const positions=scope.slice(prefix.length).split(', ').map(Number)
  if (scope!==exerciseScope(positions) || !positions.every((p,i)=>Number.isInteger(p) && p>0 &&
      p<=lines.length && (!i || p>positions[i-1]))) return []
  return positions.map(p=>lines[p-1])
}

// One immutable plan entry per version, with the goal as the series key.
// The existing request already points to exactly one version via report and session.
export function speechCase(entries:ModuleEntry[],requestId:string) {
  const find=(form:string,id:string|number|undefined)=>entries.find(e=>e.formId===form && e.id===id)
  const request=find('request',requestId)
  const report=find('report',request?.values.report)
  const session=find('session',report?.values.session)
  const plan=find('plan',session?.values.plan)
  const goal=find('goal',plan?.values.goal)
  if (!request || !report || !session || !plan || !goal) return
  const latest=entries.find(e=>e.formId==='plan' && e.values.goal===goal.id)
  const reviews=entries.filter(e=>e.formId==='review' && e.values.request===requestId)
  const review:ModuleEntry|undefined=reviews[0]
  return {request,report,session,plan,goal,review,reviews,current:latest?.id===plan.id}
}

export type SpeechCase=NonNullable<ReturnType<typeof speechCase>>

export function speechBlockReason(item:SpeechCase,today:string) {
  const {request,report,session,plan,review,reviews}=item
  if (!item.current) return 'Diese Planfassung wurde ersetzt.'
  if (reviews.some(r=>r.values.decision==='Abgelehnt')) return 'Anfrage abgelehnt oder Freigabe zurückgezogen.'
  if (request.values.date>today || request.values.date<report.values.date ||
      report.values.date<session.values.date || session.values.date<plan.values.date) return 'Datumsfolge der Quellen prüfen.'
  if (!review) return
  if (review.values.date>today || review.values.date<request.values.date) return 'Prüfdatum stimmt nicht mit der Anfrage überein.'
  if (review.values.decision!=='Freigegeben') return 'Anfrage zurückgestellt.'
  if (review.values.expires && review.values.expires<today) return 'Freigabe abgelaufen. Neue Anfrage erforderlich.'
  if (!review.values.expires || !selectedExercises(plan,review).length) return 'Keine einzelne Übung freigegeben. Neue Anfrage erforderlich.'
}
