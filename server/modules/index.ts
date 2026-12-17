import {communityRouter, checkCommunityActivation} from './community.js'
import {finishQuotaDraft,quotaDraftRouter} from './quota-drafts.js'
import {quotaBoardRouter} from './quota-board.js'
import {hmvRouter} from './hmv.js'
import {remediesRouter,requireRemedySources} from './remedies.js'
import {isRemedies} from '../../shared/remedies.js'
import { writeOnce } from '../operations.js'
import { randomUUID } from 'node:crypto'
import { readJson } from '../data-protection.js'
import { Router } from 'express'
import { z } from 'zod'
import type { Pool } from 'pg'
import { can } from '../../shared/access.js'
import { formPermission, moduleManifest } from '../../shared/modules.js'
import { checkReadSession, ApiError, audit, identifier, requirePatient, requirePermission, transaction } from '../helpers.js'
import { administrativeActor, syncAccess } from '../access.js'
import { readModuleAmendments } from '../archive.js'
import { asDraft, asCsv } from './export.js'
import { assertSupported, inspectCatalog, inspectModule, listModules, manifestHash, readCatalog, readYaml, transition, upgradeModule } from './catalog.js'
import { requireOwner } from '../coverage-admin.js'

export { migrateModules } from './catalog.js'

export {parseEntry} from './entries.js'
import {activeModule,insertModuleEntry,parseEntry} from './entries.js'
import {readEntries,seriesRouter,validateSeriesEntry} from './series.js'
import {hasQuotaContext,validateQuotaEntry} from './quota.js'
import {hasGoalContext,validateGoalEntry} from './goals.js'
import {speechRouter,validateSpeechEntry} from './speech.js'
import {billingRouter} from './billing.js'
import {reservationRouter,validateFeedback} from './reservations.js'
import {reservationUpdateRouter} from './reservation-update.js'

export function createModuleRouter(pool: Pool): Router {
  const router = Router()
  const catalog = readCatalog()
  router.use(communityRouter(pool,catalog))
  router.use(quotaBoardRouter(pool))
  router.use(quotaDraftRouter(pool))
  router.use(seriesRouter(pool))
  router.use(billingRouter(pool))
  router.use(hmvRouter(pool))
  router.use(remediesRouter(pool))
  router.use(speechRouter(pool))
  router.use(reservationRouter(pool))
  router.use(reservationUpdateRouter(pool))

  router.get('/', async (req, res) => {
    const result=await inspectCatalog(pool, catalog)
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.get('/:id/history',requirePermission('core.audit.read'),async(req,res)=>{
    const id=z.string().regex(/^[a-z][a-z0-9-]{0,62}$/).parse(req.params.id)
    const events=await transaction(pool,async db=>{
      const {rows}=await db.query(`
        SELECT a.action,a.entity_id AS "entityId",a.created_at AS "createdAt",u.name AS "userName"
          FROM audit_log a JOIN users u ON u.id=a.user_id
         WHERE a.patient_id IS NULL AND a.action IN
           ('module.installed','module.imported','module.community','module.activated','module.deactivated','module.upgraded')
           AND split_part(a.entity_id,'.',1)=$1 ORDER BY a.chain_position DESC LIMIT 25`,[id])
      await audit(db,req.user.id,'audit.viewed','module.'+id)
      return rows
    })
    await checkReadSession(pool,req)
    res.json(events)
  })
  function parseManifest(input: unknown) {
    const manifest=moduleManifest.parse(input)
    if (Buffer.byteLength(JSON.stringify(manifest))>128*1024) throw new ApiError(413,'Manifest zu groß.')
    assertSupported(manifest)
    if (!manifest.permissions.includes('entries:read')) throw new ApiError(400,'Formulare benötigen Leserechte.')
    return manifest
  }
  const install = requirePermission('core.modules.install')
  router.post('/:id/upgrade',install,async(req,res)=>{
    await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      const actor=await administrativeActor(db,req,'core.modules.install')
      requireOwner(actor)
      await upgradeModule(db,catalog,req.params.id,actor.id,req.body)
      await syncAccess(db,false,actor.id)
    })
    res.status(204).end()
  })
  router.post('/preview', install, async (req,res) => {
    const input=req.body?.format==='yaml'
      ? readYaml(z.strictObject({format:z.literal('yaml'),source:z.string()}).parse(req.body).source) : req.body
    const manifest=parseManifest(input)
    if(req.query.inspection==='true') {
      res.json({manifest,inspection:inspectModule(manifest,'offline',await listModules(pool,catalog),true)})
    } else res.json(manifest)
  })
  router.post('/import', install, async(req,res)=>{
    const manifest = parseManifest(req.body)
    const result=await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      await administrativeActor(db,req,'core.modules.install')
      await db.query('LOCK TABLE module_installations IN SHARE ROW EXCLUSIVE MODE')
      if ((await listModules(db,catalog)).some(m=>m.id===manifest.id)) throw new ApiError(409,'Diese Modulkennung existiert bereits.')
      const uploaded = new Map(catalog)
      uploaded.set(manifest.id,manifest)
      const info=await transition(db,uploaded,manifest.id,'install',req.user.id)
      await audit(db,req.user.id,'module.imported',manifest.id+'.'+manifestHash(manifest))
      await syncAccess(db,false)
      return info
    })
    res.status(201).json(result)
  })
  for (const action of ['install', 'activate', 'deactivate'] as const) {
    router.post(`/:id/${action}`, install, async (req, res) => {
      res.json(await transaction(pool, async db => {
        await req.pilotCheck?.(db)
        const actor = await administrativeActor(db,req,'core.modules.install')
        if (action==='activate') {
          await db.query('LOCK TABLE module_installations IN SHARE ROW EXCLUSIVE MODE')
          await checkCommunityActivation(db,catalog,req.params.id)
        }
        return transition(db, catalog, req.params.id, action, actor.id)
      }))
    })
  }

  const entries = '/:id/patients/:patientId/entries'
  const clinical = requirePermission('core.patients.read', 'core.records.read')
  router.get('/:id/patients/:patientId/archive',clinical,async(req,res)=>{
    requireOwner(req.user)
    const {id}=req.params
    const patient=identifier.parse(req.params.patientId)
    const {purpose}=z.strictObject({purpose:z.enum(['review','treatment','inquiry'])}).parse(req.query)
    const result=await transaction(pool,async db=>{
      const {rows:[row]}=await db.query('SELECT manifest FROM module_installations WHERE id=$1 AND NOT active FOR SHARE',[id])
      if (!row) throw new ApiError(409,'Nur inaktive installierte Module können im Archiv geöffnet werden.')
      const manifest=moduleManifest.parse(row.manifest)
      const forms=manifest.forms.map(f=>f.id)
      if (!manifest.permissions.includes('entries:read') || !forms.length ||
          !forms.every(form=>can(req.user,formPermission(id,form,'read')))) {
        throw new ApiError(403,'Für das Archiv sind alle Formularleserechte erforderlich.')
      }
      await requirePatient(db,patient)
      if(isRemedies(manifest)) requireRemedySources(req.user)
      const records=await readEntries(db,id,[patient],true,forms)
      if(isRemedies(manifest)) for(const entry of records) delete entry.values.packet
      const amendments=await readModuleAmendments(db,patient,id,forms)
      await audit(db,req.user.id,'module.archive.viewed',id+'.'+purpose,patient)
      return {manifest,entries:records,amendments}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.get(entries, clinical, async (req, res) => {
    const { id } = req.params
    const patientId = identifier.parse(req.params.patientId)
    const result = await transaction(pool, async db => {
      const manifest = await activeModule(db, id, 'entries:read')
      const forms = manifest.forms.filter(f => can(req.user, formPermission(id, f.id, 'read'))).map(f => f.id)
      if (!forms.length) throw new ApiError(403, 'Keine Leseberechtigung für dieses Modul.')
      await requirePatient(db, patientId)
      if(isRemedies(manifest)) requireRemedySources(req.user)
      const records=await readEntries(db,id,[patientId],true,forms)
      // Only the reviewed, audited download operation returns a test packet.
      if(isRemedies(manifest)) for(const entry of records) delete entry.values.packet
      await audit(db, req.user.id, 'module.entries.viewed', id, patientId)
      return records
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post(entries, clinical, requirePermission('core.records.write'), async (req, res) => {
    const { id } = req.params
    const patientId = identifier.parse(req.params.patientId)
    const entry = await writeOnce(req,pool, async db => {
      const manifest = await activeModule(db, id, 'entries:write')
      await requirePatient(db, patientId)
      const formId = req.body?.formId
      if (manifest.reservations && formId!=='feedback')
        throw new ApiError(403,'Anmeldungen nur über die Platzvergabe vornehmen.')
      if (manifest.id==='hmv' || isRemedies(manifest)) throw new ApiError(403,'Nur über den Heilmittel-Prüflauf erfassen.')
      if (manifest.invoicing && formId!=='service') {
        throw new ApiError(403,'Finanzvorgänge nur über die Privatabrechnung buchen.')
      }
      if (typeof formId !== 'string' || !can(req.user, formPermission(id, formId, 'write')) ||
          !can(req.user, formPermission(id, formId, 'read')) || !hasGoalContext(req.user,manifest,formId)) {
        throw new ApiError(403, 'Keine Schreibberechtigung für dieses Formular.')
      }
      const {draftRevision,previousPlan,...body}=req.body
      if(draftRevision!==undefined && (!manifest.quotaSeries || !['session','report'].includes(formId)))
        throw new ApiError(400,'Für dieses Formular ist kein Serienentwurf vorgesehen.')
      const { fields, form } = parseEntry(manifest, body)
      for (const field of form.fields) {
        if (field.type !== 'reference' || !fields[field.id]) continue
        if (!can(req.user, formPermission(id, field.formId, 'read')) || !manifest.permissions.includes('entries:read')) throw new ApiError(403, 'Keine Leseberechtigung für Verweise.')
        const match = await db.query(`
          SELECT 1 FROM module_entries WHERE module_id = $1 AND patient_id = $2 AND form_id = $3 AND id = $4`,
          [id, patientId, field.formId, fields[field.id]])
        if (!match.rowCount) throw new ApiError(400, `Ungültiger Verweis in „${field.label}“.`)
      }
      const key=randomUUID()
      if (manifest.reservations) await validateFeedback(db,manifest,patientId,String(fields.booking))
      if (manifest.series) await validateSeriesEntry(db,req.user,manifest,patientId,form.id,fields,key)
      if (manifest.quotaSeries) await validateQuotaEntry(db,req.user,manifest,patientId,form.id,fields)
      if (manifest.goalSeries) await validateGoalEntry(db,req.user,manifest,patientId,form.id,fields)
      await validateSpeechEntry(db,manifest,patientId,form.id,fields,previousPlan)
      if(draftRevision!==undefined)
        await finishQuotaDraft(db,req.user.id,patientId,id,String(fields.quota),form.id,draftRevision)
      return insertModuleEntry(db,req.user,id,patientId,form.id,fields,key)
    },async db=>{
      const manifest=await activeModule(db,id,'entries:write')
      await requirePatient(db,patientId)
      const form=req.body.formId
      if (!can(req.user,formPermission(id,form,'write')) || !can(req.user,formPermission(id,form,'read')) ||
          !hasQuotaContext(req.user,manifest,form) || !hasGoalContext(req.user,manifest,form)) {
        throw new ApiError(403,'Kein Zugriff auf diesen Vorgang.')
      }
    })
    res.status(201).json(entry)
  })
  router.get('/:id/patients/:patientId/forms/:formId/export',clinical,requirePermission('core.export.run'),async(req,res)=>{
    const {id,formId} = req.params
    const patientId=identifier.parse(req.params.patientId)
    if (!can(req.user,formPermission(id,formId,'read'))) throw new ApiError(403,'Keine Leseberechtigung für dieses Formular.')
    const result = await transaction(pool,async db=>{
      const manifest = await activeModule(db,id,'entries:read')
      const form = manifest.forms.find(f=>f.id===formId)
      if (!form?.output) throw new ApiError(404,'Keine Ausgabe definiert.')
      const entry = form.output.kind==='mail' ? identifier.parse(req.query.entry) : null
      const {rows} = await db.query(`SELECT id,author_id,protected_data FROM module_entries WHERE module_id=$1 AND patient_id=$2 AND form_id=$3
        AND ($4::uuid IS NULL OR id=$4) ORDER BY created_at,id`,[id,patientId,formId,entry])
      if (!rows.length) throw new ApiError(404,'Keine Einträge gefunden.')
      const data = rows.map(r=>readJson<Record<string,string|number>>(['module',patientId,r.author_id,id,formId,r.id].join('/'),r.protected_data))
      const text = entry ? asDraft(form,data[0]) : asCsv(form,data)
      await audit(db,req.user.id,'module.exported',entry || id+'.'+formId,patientId)
      return {text}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  return router
}
