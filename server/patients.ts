import { identityCheck, linkRouter } from './record-identity.js'
import { allowedPatients } from './coverage.js'
import { findPatients, lookupPatients, searchTerms } from './directory.js'
import { writeOnce } from './operations.js'
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { readJson, sealJson } from './data-protection.js'
import { saveDraft, treatmentTime } from './clinical.js'
import { calendarDate } from '../shared/dates.js'
import type { ChartEntry, NewEntry, NewPatient, Patient } from '../shared/types.js'
import { checkReadSession, ApiError, audit, identifier, requirePatient, requirePermission, transaction } from './helpers.js'

const patientInput = z.strictObject({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  birthDate: z.iso.date().refine(day => day >= '0001-01-01' && day <= calendarDate(), {
    error: 'Das Geburtsdatum ist ungültig oder liegt in der Zukunft.',
  }),
  phone: z.string().trim().max(80),
  email: z.string().trim().max(254).email().or(z.literal('')),
  address: z.string().trim().max(500),
  insurance: z.string().trim().max(200),
})
export const newPatient = patientInput.extend({
  phone: patientInput.shape.phone.default(''),
  email: patientInput.shape.email.default(''),
  address: patientInput.shape.address.default(''),
  insurance: patientInput.shape.insurance.default(''),
})
const confirmation = {duplicateToken:z.string().regex(/^[0-9a-f]{64}$/).optional()}
const patientPatch = patientInput.partial().extend({revision:z.int().positive(),...confirmation})
  .refine(({revision:_,duplicateToken:__,...fields})=>Object.keys(fields).length>0)

export function decodePatient(row: {id:string, revision?:number, protected_data:Buffer}):Patient {
  return {id:row.id,revision:row.revision ?? 1,...readJson<NewPatient>('patient/'+row.id,row.protected_data)}
}

export async function insertPatient(db: PoolClient, patient: NewPatient, id: string = randomUUID()) {
  const {firstName,lastName,birthDate,phone,email,address,insurance} = patient
  const values = {firstName,lastName,birthDate,phone,email,address,insurance}
  await db.query('INSERT INTO patients (id,protected_data,search_terms) VALUES ($1,$2,$3)', [id, sealJson('patient/'+id,values),searchTerms(values)])
  return {id,revision:1,...values}
}

const entryInput = z.strictObject({ title: z.string().trim().min(1).max(200), content: z.string().trim().min(1).max(30_000), treatedAt:treatmentTime })
const entryFields = `id, patient_id AS "patientId", author_id AS "authorId",
  (SELECT name FROM users WHERE users.id = author_id) AS "authorName", created_at AS "createdAt", protected_data`

type StoredEntry = Omit<ChartEntry,'title'|'content'> & {protected_data:Buffer}
function decodeEntry({protected_data,...entry}:StoredEntry):ChartEntry {
  return {...entry,...readJson<NewEntry>('chart/'+entry.patientId+'/'+entry.authorId+'/'+entry.id,protected_data)}
}

export async function insertEntry(
  db: PoolClient, entry: NewEntry & Pick<ChartEntry, 'patientId' | 'authorId'>,
  id: string = randomUUID(), createdAt?: string,
) {
  const { patientId, authorId, title, content, treatedAt } = entry
  const { rows } = await db.query<StoredEntry>(`
    INSERT INTO chart_entries (id, patient_id, author_id, protected_data, created_at)
    VALUES ($1, $2, $3, $4, coalesce($5, now())) RETURNING ${entryFields}`,
  [id, patientId, authorId, sealJson('chart/'+patientId+'/'+authorId+'/'+id,{title,content,treatedAt}), createdAt])
  return decodeEntry(rows[0])
}

export function patientRouter(pool: Pool) {
  const router = Router()
  router.use(requirePermission('core.patients.read'))
  router.use(linkRouter(pool))
  router.get('/', async (req, res) => {
    const page = await findPatients(pool,allowedPatients(req),req.query)
    await checkReadSession(pool,req)
    res.set('X-Total-Count',String(page.total)).json(page.items)
  })
  router.post('/search', async (req,res) => {
    const result=await findPatients(pool,allowedPatients(req),req.body)
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post('/lookup', async (req,res) => {
    const {ids} = z.strictObject({ids:z.array(identifier).max(200)}).parse(req.body)
    const result=await lookupPatients(pool,allowedPatients(req),ids)
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.get('/:id', async (req,res) => {
    const id = identifier.parse(req.params.id)
    const {rows:[row]} = await pool.query('SELECT id,revision,protected_data FROM patients WHERE id=$1',[id])
    if (!row) throw new ApiError(404,'Patient nicht gefunden.')
    await checkReadSession(pool,req)
    res.json(decodePatient(row))
  })

  router.post('/', requirePermission('core.patients.write'), async (req, res) => {
    const {duplicateToken,...input} = newPatient.extend(confirmation).parse(req.body)
    const result = await writeOnce(req,pool, async db => {
      const confirmed = await identityCheck(db,req,input,duplicateToken)
      const patient = await insertPatient(db, input)
      if (confirmed) await audit(db,req.user.id,'patient.duplicate.confirmed',patient.id,patient.id)
      await audit(db, req.user.id, 'patient.created', patient.id, patient.id)
      return patient
    })
    res.status(201).json(result)
  })

  router.patch('/:id', requirePermission('core.patients.write'), async (req, res) => {
    const id = identifier.parse(req.params.id)
    const {revision,duplicateToken,...patch} = patientPatch.parse(req.body)
    const result = await writeOnce(req,pool, async db => {
      const {rows:[row]}=await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1 FOR UPDATE',[id])
      if (!row) throw new ApiError(404,'Patient nicht gefunden.')
      const current = decodePatient(row)
      if (current.revision !== revision) throw new ApiError(409,'Die Stammdaten wurden inzwischen geändert.',current)
      const {id: _id,revision: _version,...original} = current
      const values = {...original,...patch}
      if ((['firstName','lastName','birthDate'] as const).some(k=>values[k]!==original[k]) &&
          await identityCheck(db,req,values,duplicateToken,id)) {
        await audit(db,req.user.id,'patient.duplicate.confirmed',id,id)
      }
      await db.query('UPDATE patients SET protected_data=$2, search_terms=$3, revision=revision+1 WHERE id=$1',
        [id,sealJson('patient/'+id,values),searchTerms(values)])
      const patient = {id,revision:revision+1,...values}
      await audit(db, req.user.id, 'patient.updated', id, id)
      return patient
    })
    res.json(result)
  })

  const chartAccess = requirePermission('core.records.read')
  router.get('/:id/entries', chartAccess, async (req, res) => {
    const id = identifier.parse(req.params.id)
    const entries = await transaction(pool, async db => {
      await requirePatient(db, id)
      const { rows } = await db.query<StoredEntry>(`
        SELECT ${entryFields} FROM chart_entries WHERE patient_id = $1 ORDER BY created_at DESC, id`, [id])
      await audit(db, req.user.id, 'chart.viewed', id, id)
      return rows.map(decodeEntry)
    })
    await checkReadSession(pool,req)
    res.json(entries)
  })

  router.post('/:id/entries', chartAccess, requirePermission('core.records.write'), async (req, res) => {
    const patientId = identifier.parse(req.params.id)
    const {draftRevision,...input} = entryInput.extend({draftRevision:z.int().nonnegative().optional()}).parse(req.body)
    const result = await writeOnce(req,pool, async db => {
      await requirePatient(db, patientId)
      if (draftRevision !== undefined) await saveDraft(db,req.user.id,patientId,draftRevision)
      const entry = await insertEntry(db, { ...input, patientId, authorId: req.user.id })
      await audit(db, req.user.id, 'chart.entry.created', entry.id, patientId)
      return entry
    })
    res.status(201).json(result)
  })

  return router
}
