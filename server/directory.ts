import { createHmac } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { NewPatient, PatientSummary } from '../shared/types.js'
import { indexKey, readJson } from './data-protection.js'

// The database sees repeated prefixes, not plaintext names or a copy of the
// chart. Cover German spelling variants and both birthday formats.
function normalize(s: string) {
  return s.toLowerCase().replaceAll('ß','ss').normalize('NFD').replace(/\p{M}/gu,'')
}
function digest(key: Buffer, word: string) {
  return createHmac('sha256', key).update(word).digest('base64url').slice(0,22)
}

export function searchTerms(patient: NewPatient, key: Buffer=indexKey('directory')) {
  const [y,m,d] = patient.birthDate.split('-')
  const terms = new Set<string>()
  const names = [patient.firstName,patient.lastName]
    .flatMap(name=>[name,...name.split(/[-\s]+/)])
    .flatMap(name=>[name,name.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue')])
  const words = [...names, patient.phone.replace(/\D/g,''),patient.email,patient.birthDate,d+'.'+m+'.'+y]
  for (const word of words) {
    const normalized = normalize(word)
    for (let i=1;i<=Math.min(120,normalized.length);i++) terms.add(normalized.slice(0,i))
  }
  return [...terms].map(word => digest(key,word)).sort()
}

export function queryTerms(q: string) {
  const text = /^[+()0-9 /-]+$/.test(q) && !/^[12]\d{3}-(?:\d{0,2}|\d{2}-\d{0,2})$/.test(q) ? q.replace(/\D/g,'') : normalize(q)
  const key = indexKey('directory')
  return (text || q).split(/\s+/).filter(Boolean).map(word => digest(key,word))
}

export async function buildSearchIndex(db: PoolClient) {
  for (;;) {
    const {rows} = await db.query('SELECT id, protected_data FROM patients WHERE search_terms IS NULL ORDER BY id LIMIT 200')
    if (!rows.length) break
    const updates = rows.map(row=>({id:row.id,terms:searchTerms(readJson<NewPatient>('patient/'+row.id,row.protected_data))}))
    await db.query(`UPDATE patients p SET search_terms=s.terms FROM
      jsonb_to_recordset($1::jsonb) AS s(id uuid,terms text[]) WHERE p.id=s.id`,[JSON.stringify(updates)])
  }
  await db.query(`ALTER TABLE patients ALTER COLUMN search_terms SET NOT NULL;
    CREATE INDEX patient_search ON patients USING gin (search_terms)`)
}

function summary(row: {id:string,protected_data:Buffer}):PatientSummary {
  const {firstName,lastName,birthDate} = readJson<NewPatient>('patient/'+row.id,row.protected_data)
  return {id:row.id,firstName,lastName,birthDate}
}

const search = z.strictObject({
  q:z.string().trim().max(120).default(''),
  offset:z.coerce.number().int().min(0).max(10000000).default(0),
  limit:z.coerce.number().int().min(1).max(50).default(50),
})

export async function findPatients(pool: Pool, scope: string[] | null, input: unknown) {
  const {q, offset, limit} = search.parse(input)
  const terms = queryTerms(q)
  // Count and page from a single snapshot. Decrypt only rows on this page.
  const filter = '($1::uuid[] IS NULL OR id=ANY($1))' + (terms.length ? ' AND search_terms @> $4::text[]' : '')
  const {rows} = await pool.query(`
    SELECT t.total, p.id, p.protected_data
    FROM (SELECT count(*)::int AS total FROM patients WHERE ${filter}) t
    LEFT JOIN (SELECT id, protected_data, gdt_number FROM patients WHERE ${filter}
        ORDER BY gdt_number DESC LIMIT $2 OFFSET $3) p ON true
    ORDER BY p.gdt_number DESC`, terms.length ? [scope,limit,offset,terms] : [scope,limit,offset])
  return {items:rows.filter(r=>r.id).map(summary), offset, total:rows[0].total}
}

export async function lookupPatients(pool:Pool, scope:string[]|null, ids:string[]) {
  const {rows} = await pool.query(`SELECT id,protected_data FROM patients
    WHERE id=ANY($1::uuid[]) AND ($2::uuid[] IS NULL OR id=ANY($2))`,[ids,scope])
  return rows.map(summary)
}
