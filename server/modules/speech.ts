import {createHash} from 'node:crypto'
import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../../shared/access.js'
import {calendarDate} from '../../shared/dates.js'
import {formPermission,type ModuleEntry,type ModuleManifest} from '../../shared/modules.js'
import {exercises,exerciseScope,isSpeech,selectedExercises,speechBlockReason,speechCase,speechForms,speechId} from '../../shared/speech.js'
import {ApiError,audit,identifier,requirePermission} from '../helpers.js'
import {writeOnce} from '../operations.js'
import {matchesCatalog,readCatalog} from './catalog.js'
import {activeModule,insertModuleEntry,parseEntry} from './entries.js'
import {readEntries} from './series.js'

const original=readCatalog().get(speechId)
const binding={plan:identifier,request:identifier,confirmed:z.literal(true)}
const reason=z.string().trim().min(1).max(1000).regex(/^[^\0]+$/)
const command=z.discriminatedUnion('action',[
  z.strictObject({...binding,action:z.literal('release'),reason,expires:z.iso.date(),
    selection:z.array(z.strictObject({position:z.int().positive(),text:z.string().min(1).max(10000)})).min(1).max(50)}),
  z.strictObject({...binding,action:z.literal('withdraw'),review:identifier,reason}),
  z.strictObject({...binding,action:z.literal('print'),review:identifier}),
])

async function lock(db:PoolClient,patient:string) {
  if (!(await db.query('SELECT id FROM patients WHERE id=$1 FOR NO KEY UPDATE',[patient])).rowCount) {
    throw new ApiError(404,'Akte nicht gefunden.')
  }
}

// The same serialization point protects regular forms, import and disclosure.
// Only inspect the two forms required by the existing plan write permission.
export async function validateSpeechEntry(db:PoolClient,manifest:ModuleManifest,patient:string,
    form:string,values:ModuleEntry['values'],previousPlan?:unknown,imported=false) {
  if (previousPlan!==undefined && (!isSpeech(manifest) || form!=='plan')) throw new ApiError(400,'Kein Planbezug vorgesehen.')
  if (!isSpeech(manifest) || !matchesCatalog(manifest,original)) return
  await lock(db,patient)
  if (form!=='plan') return
  const entries=await readEntries(db,speechId,[patient],true,['goal','plan'])
  const goal=entries.find(e=>e.formId==='goal' && e.id===values.goal)
  const previous=entries.find(e=>e.formId==='plan' && e.values.goal===values.goal)
  if (!imported && previous?.id!==(previousPlan===undefined?undefined:identifier.parse(previousPlan))) {
    throw new ApiError(409,'Der Übungsplan wurde geändert. Bitte neu laden und die aktuelle Fassung wählen.')
  }
  if (!goal || values.date<goal.values.date || (previous && values.date<previous.values.date)) {
    throw new ApiError(400,'Plandatum vor dem Ziel oder der bisherigen Fassung.')
  }
}

// A manual or imported review is a record of the decision, never by itself
// an authorization. The receipt binds the approved lines to one exact chain.
function receipt(chain:string[],review:ModuleEntry) {
  const digest=createHash('sha256').update(JSON.stringify([chain,review.id,review.values.scope,review.values.expires])).digest('hex')
  return [speechId,review.id,digest].join('.')
}

export function speechRouter(pool:Pool) {
  const router=Router()
  const access=requirePermission('core.patients.read','core.records.read')
  router.post('/'+speechId+'/patients/:patientId/exercises',access,async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    const input=command.parse(req.body)
    const user=req.user
    const granted=speechForms.every(form=>can(user,formPermission(speechId,form,'read')))
    if (!granted || (input.action==='print' ? !can(user,'core.export.run') :
        !can(user,'core.records.write') || !can(user,formPermission(speechId,'review','write')))) {
      throw new ApiError(403,'Keine Berechtigung für diese Übungsausgabe.')
    }
    async function run(db:PoolClient,replay=false) {
      const manifest=await activeModule(db,speechId,input.action==='print'?'entries:read':'entries:write')
      if (!matchesCatalog(manifest,original)) throw new ApiError(409,'Die installierte Fassung unterstützt diese Ausgabe nicht.')
      await lock(db,patient)
      const entries=await readEntries(db,speechId,[patient],true,[...speechForms])
      const item=speechCase(entries,input.request)
      if (!item || item.plan.id!==input.plan) throw new ApiError(409,'Anfrage und Planfassung stimmen nicht überein.')
      const {plan,session,report,request,review}=item
      const today=calendarDate()
      const chain=[plan.id,session.id,report.id,request.id]
      const ids=review?[...chain,review.id]:chain
      // Corrections are append-only and reference these rows with an FK.
      // Serialize against a concurrent correction before authorizing a copy.
      await db.query('SELECT id FROM module_entries WHERE id=ANY($1) ORDER BY id FOR UPDATE',[ids])
      if (input.action!=='withdraw') {
        const blocked=speechBlockReason(item,today)
        if (blocked) throw new ApiError(409,blocked)
        if ((await db.query('SELECT 1 FROM amendments WHERE patient_id=$1 AND module_entry_id=ANY($2) LIMIT 1',[patient,ids])).rowCount) {
          throw new ApiError(409,'Nachtrag vorhanden. Für die Ausgabe neue, geprüfte Quellen anlegen.')
        }
      }
      if (input.action==='withdraw' && replay) return
      if (input.action==='release' && !replay) {
        if (review) throw new ApiError(409,'Diese Anfrage wurde bereits geprüft.')
        if (input.expires<today) throw new ApiError(400,'Freigabe bereits abgelaufen.')
        const lines=exercises(plan)
        const positions=input.selection.map(s=>s.position)
        if (input.selection.some(({position,text},i)=>lines[position-1]!==text || (i>0 && positions[i-1]>=position))) {
          throw new ApiError(400,'Auswahl stimmt nicht mit den Übungen dieser Planfassung überein.')
        }
        const values={decision:'Freigegeben',date:today,owner:user.name,request:request.id,
          reason:input.reason,scope:exerciseScope(positions),expires:input.expires}
        const {fields}=parseEntry(manifest,{formId:'review',values})
        const saved=await insertModuleEntry(db,user,speechId,patient,'review',fields)
        await audit(db,user.id,'speech.exercises.released',receipt(chain,saved),patient)
        return {review:saved.id}
      }
      if (!review || (input.action!=='release' && review.id!==input.review) ||
          review.values.decision!=='Freigegeben' || !(await db.query(`SELECT 1 FROM audit_log
            WHERE action='speech.exercises.released' AND patient_id=$1 AND entity_id=$2`,
            [patient,receipt(chain,review)])).rowCount) {
        throw new ApiError(409,'Keine gültige Übungsfreigabe für diese Anfrage.')
      }
      if (input.action==='withdraw') {
        const values={decision:'Abgelehnt',date:today,owner:user.name,request:request.id,reason:input.reason,scope:'Übungsfreigabe zurückgezogen'}
        const {fields}=parseEntry(manifest,{formId:'review',values})
        const saved=await insertModuleEntry(db,user,speechId,patient,'review',fields)
        await audit(db,user.id,'speech.exercises.withdrawn',speechId+'.'+review.id,patient)
        return {review:saved.id}
      }
      if (replay) return
      await audit(db,user.id,'speech.exercises.printed',speechId+'.'+review.id,patient)
      return {exercises:selectedExercises(plan,review)}
    }
    const data=await writeOnce(req,pool,db=>run(db),db=>run(db,true))
    res.json(data)
  })
  return router
}
