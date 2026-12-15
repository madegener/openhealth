import {randomUUID} from 'node:crypto'
import type {PoolClient} from 'pg'
import {z} from 'zod'
import type {User} from '../../shared/types.js'
import {moduleManifest,type ModuleEntry,type ModuleField,type ModuleManifest} from '../../shared/modules.js'
import {ApiError,audit,identifier} from '../helpers.js'
import {sealJson} from '../data-protection.js'
import {assertSupported,isBundled} from './catalog.js'
import {checkMarketModule} from '../marketplace-store.js'

function fieldSchema(field: ModuleField) {
  switch (field.type) {
    case 'text': return z.string().trim().min(1).max(500).regex(/^[^\0]+$/)
    case 'textarea': return z.string().trim().min(1).max(10000).regex(/^[^\0]+$/)
    case 'number': return z.int().min(field.min ?? Number.MIN_SAFE_INTEGER).max(field.max ?? Number.MAX_SAFE_INTEGER)
    case 'date': return z.iso.date()
    case 'select': return z.enum(field.options)
    case 'reference': return identifier.toLowerCase()
  }
}

export function parseEntry(manifest: ModuleManifest, body: unknown) {
  const { formId, values } = z.strictObject({
    formId: z.string(),
    values: z.record(z.string(), z.union([z.string(), z.number()])),
  }).parse(body)
  const form = manifest.forms.find(item => item.id === formId)
  if (!form) throw new ApiError(400, 'Unbekanntes Formular.')
  if (Object.keys(values).some(key => !form.fields.some(field => field.id === key))) {
    throw new ApiError(400, 'Unbekanntes Eingabefeld.')
  }
  const fields: Record<string, string | number> = {}
  for (const field of form.fields) {
    const value = values[field.id]
    if (!field.required && (value === undefined || value === '')) continue
    const result = fieldSchema(field).safeParse(value)
    if (!result.success) throw new ApiError(400, `Bitte das Feld „${field.label}“ prüfen.`)
    fields[field.id] = result.data
  }
  if (!Object.keys(fields).length) throw new ApiError(400, 'Bitte mindestens ein Feld ausfüllen.')
  return { form, fields }
}

export async function activeModule(db: PoolClient, id: string, permission: ModuleManifest['permissions'][number]) {
  // A concurrent deactivation waits until this read or write is committed.
  const { rows } = await db.query('SELECT manifest FROM module_installations WHERE id = $1 AND active FOR SHARE', [id])
  if (!rows.length) throw new ApiError(409, 'Das Modul ist nicht aktiv.')
  const manifest = moduleManifest.parse(rows[0].manifest)
  assertSupported(manifest)
  if(permission==='entries:write' && !isBundled(id)) await checkMarketModule(db,id,'write',manifest)
  if (!manifest.permissions.includes(permission)) throw new ApiError(403, 'Dem Modul fehlt die Berechtigung.')
  return manifest
}

export async function insertModuleEntry(db:PoolClient,user:User,id:string,patientId:string,
    formId:string,fields:ModuleEntry['values'],key:string=randomUUID()):Promise<ModuleEntry> {
  const encrypted=sealJson(['module',patientId,user.id,id,formId,key].join('/'),fields)
  const {rows:[saved]}=await db.query(`
    INSERT INTO module_entries(module_id,patient_id,form_id,protected_data,author_id,id,created_at)
    VALUES ($1,$2,$3,$4,$5,$6,clock_timestamp())
    RETURNING id,module_id AS "moduleId",patient_id AS "patientId",form_id AS "formId",
      author_id AS "authorId",created_at AS "createdAt"`,[id,patientId,formId,encrypted,user.id,key])
  await audit(db,user.id,'module.entry.created',saved.id,patientId)
  return {...saved,values:fields,authorName:user.name}
}
