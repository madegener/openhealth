import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import type { NewPatient, Patient } from '../shared/types.js'
import { checkReadSession, ApiError, audit, identifier, requirePermission, transaction } from './helpers.js'
import { decodePatient, newPatient } from './patients.js'

type Row = Patient & { number: string }
const invalid = (message: string): never => { throw new ApiError(400, message) }

function toFhir(row: Row) {
  const telecom = [
    ...(row.phone ? [{ system: 'phone', value: row.phone }] : []),
    ...(row.email ? [{ system: 'email', value: row.email }] : []),
  ]
  return {
    resourceType: 'Patient', id: row.id, name: [{ family: row.lastName, given: [row.firstName] }],
    birthDate: row.birthDate, ...(telecom.length ? { telecom } : {}),
    ...(row.address ? { address: [{ text: row.address }] } : {}),
  }
}

const fhirPatient = z.object({
  resourceType: z.literal('Patient'),
  name: z.array(z.object({ use: z.string().optional(), family: z.string(), given: z.array(z.string()).min(1) })).min(1),
  birthDate: z.string(),
  telecom: z.array(z.object({ system: z.string(), value: z.string() })).default([]),
  address: z.array(z.object({
    text: z.string().optional(), line: z.array(z.string()).optional(), postalCode: z.string().optional(),
    city: z.string().optional(), country: z.string().optional(),
  })).default([]),
})

function fromFhir(data: string): NewPatient {
  let parsed: unknown
  try { parsed = JSON.parse(data) } catch { return invalid('Keine gültige JSON-Datei.') }
  const resource = fhirPatient.parse(parsed)
  const name = resource.name.find(n => n.use === 'official') ?? resource.name[0]
  const address = resource.address[0]
  const locality = [address?.postalCode, address?.city].filter(Boolean).join(' ')
  return newPatient.parse({
    firstName: name.given.join(' '), lastName: name.family, birthDate: resource.birthDate,
    phone: resource.telecom.find(item => item.system === 'phone')?.value,
    email: resource.telecom.find(item => item.system === 'email')?.value,
    address: address?.text ?? [...address?.line ?? [], locality, address?.country].filter(Boolean).join(', '),
  })
}

// GDT 2.1, Satzart 6301. Every field length includes its three digits,
// the four-digit identifier and the terminating CRLF. Count bytes, not UTF-8.
const number = z.string().regex(/^[0-9]{1,10}$/)
function field(code: string, value: string) {
  if (!/^[\x20-\x7e\xa0-\xff]+$/.test(value)) invalid('Dieses Zeichen ist in der GDT-Ausgabe nicht darstellbar.')
  return String(value.length + 9).padStart(3, '0') + code + value + '\r\n'
}

function toGdt(row: Row, override?: string) {
  const [year, month, day] = row.birthDate.split('-')
  if (row.firstName.length > 28 || row.lastName.length > 28) invalid('GDT erlaubt höchstens 28 Zeichen pro Namen.')
  const header = field('8000', '6301')
  const body = field('9206', '3') + field('9218', '02.10') + field('3000', number.parse(override ?? row.number)) +
    field('3101', row.lastName) + field('3102', row.firstName) + field('3103', day + month + year)
  const length = header.length + field('8100', '00000').length + body.length
  const record = header + field('8100', String(length).padStart(5, '0')) + body
  return { base64: Buffer.from(record, 'latin1').toString('base64') }
}

function fromGdt(data: string): NewPatient {
  const bytes = Buffer.from(data, 'base64')
  if (bytes.toString('base64') !== data || bytes.length > 99999) invalid('Ungültige GDT-Datei.')
  const fields = new Map<string, string>()
  const raw = bytes.toString('latin1')
  for (let offset = 0; offset < raw.length;) {
    const prefix = raw.slice(offset, offset + 7)
    if (!/^\d{7}$/.test(prefix)) invalid('GDT-Feldkopf ungültig.')
    const end = offset + Number(prefix.slice(0, 3))
    if (end < offset + 10 || end > raw.length || raw.slice(end - 2, end) !== '\r\n') invalid('GDT-Feldlänge ungültig.')
    const code = prefix.slice(3)
    const value = raw.slice(offset + 7, end - 2)
    if (fields.has(code) || !/^[\x20-\x7e\xa0-\xff]+$/.test(value)) invalid('Doppeltes oder ungültiges GDT-Feld.')
    fields.set(code, value)
    offset = end
  }
  if (fields.get('8000') !== '6301' || fields.get('9218') !== '02.10' ||
      fields.get('8100') !== String(bytes.length).padStart(5, '0')) invalid('Erwartet wird ein einzelner GDT-2.1-Stammdatensatz 6301.')
  const encoding = fields.get('9206')
  if (encoding !== '3' && !(encoding === '1' && /^[\x00-\x7f]*$/.test(raw))) invalid('Nicht unterstützter GDT-Zeichensatz.')
  number.parse(fields.get('3000'))
  const name = z.string().trim().min(1).max(28)
  const birth = z.string().regex(/^\d{8}$/).parse(fields.get('3103'))
  return newPatient.parse({
    firstName: name.parse(fields.get('3102')), lastName: name.parse(fields.get('3101')),
    birthDate: birth.slice(4) + '-' + birth.slice(2, 4) + '-' + birth.slice(0, 2),
    address: [fields.get('3107'), fields.get('3106')].filter(Boolean).join(', '),
  })
}

export function exchangeRouter(pool: Pool) {
  const router = Router()
  router.post('/patients/import/preview', requirePermission('core.patients.read', 'core.patients.write'), (req, res) => {
    const { format, data } = z.strictObject({
      format: z.enum(['fhir', 'gdt']), data: z.string().min(1).max(200000),
    }).parse(req.body)
    const patient = format === 'fhir' ? fromFhir(data) : fromGdt(data)
    if (Object.values(patient).some(value => /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))) invalid('Unzulässige Steuerzeichen.')
    res.json(patient)
  })
  router.get('/patients/:id/export/:format', requirePermission('core.patients.read', 'core.export.run'), async (req, res) => {
    const id = identifier.parse(req.params.id)
    const format = z.enum(['fhir', 'gdt']).parse(req.params.format)
    const override = number.optional().parse(req.query.number)
    const result = await transaction(pool, async db => {
      const {rows:[row]} = await db.query('SELECT id,protected_data,gdt_number::text AS number FROM patients WHERE id=$1',[id])
      if (!row) throw new ApiError(404,'Patient nicht gefunden.')
      const patient={...decodePatient(row), number:row.number}
      const payload = format === 'fhir' ? toFhir(patient) : toGdt(patient, override)
      await audit(db, req.user.id, 'patient.exported.' + format, id, id)
      return payload
    })
    if (format === 'fhir') res.type('application/fhir+json')
    await checkReadSession(pool,req)
    res.json(result)
  })
  return router
}
