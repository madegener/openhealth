import { createHmac, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import type { PoolClient } from 'pg'
import { ApiError } from './helpers.js'

export function dataKey(value=process.env.OPENHEALTH_DATA_KEY) {
  if (!value || !/^[0-9a-f]{64}$/i.test(value) ||
      [process.env.OIDC_CLIENT_SECRET,process.env.OIDC_MANAGEMENT_SECRET].some(s=>s?.toLowerCase()===value.toLowerCase())) {
    throw new ApiError(503,'Ein separater OPENHEALTH_DATA_KEY mit 32 zufälligen Bytes in Hexadezimaldarstellung ist erforderlich.')
  }
  return Buffer.from(value,'hex')
}

// Separate cryptographic domains for keyed equality tests, independent of AES-GCM.
export function indexKey(purpose: 'directory' | 'operation' | 'audit' | 'review', key: Buffer=dataKey()) {
  return createHmac('sha256',key).update('OpenHealth/index/v1/'+purpose).digest()
}

// The authenticated context binds each value to its purpose and owning row.
// Ciphertext layout is a 12-byte IV, encrypted bytes and 16-byte GCM tag.
export function seal(context: string, value: Buffer, key: Buffer=dataKey()) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(context))
  return Buffer.concat([iv, cipher.update(value), cipher.final(), cipher.getAuthTag()])
}
export function open(context: string, value: Buffer, key: Buffer=dataKey()) {
  const cipher = createDecipheriv('aes-256-gcm', key, value.subarray(0,12))
  cipher.setAAD(Buffer.from(context))
  cipher.setAuthTag(value.subarray(-16))
  return Buffer.concat([cipher.update(value.subarray(12,-16)),cipher.final()])
}

export const sealJson = (context:string, value:unknown) => seal(context,Buffer.from(JSON.stringify(value)))
export const readJson = <T>(context:string, data:Buffer):T => JSON.parse(open(context,data).toString('utf8'))

// Hold this session lock for the entire lifetime of the HTTP listener.
// The maintenance command takes the matching exclusive session lock.
export async function holdRuntimeLease(db:PoolClient) {
  const {rows:[row]}=await db.query('SELECT pg_try_advisory_lock_shared(1105, hashtext(current_schema())) AS acquired')
  if (!row.acquired) throw new Error('Der Datenschlüssel wird gerade gewechselt.')
}

// Runs under the same advisory lock and transaction as schema_versions.
// Keep the original columns until every row has been successfully protected.
export async function protectRecords(db: PoolClient, upgrade: boolean) {
  dataKey()
  if (!upgrade) {
    const {rows:[row]} = await db.query('SELECT sentinel FROM data_protection')
    try {
      if (!row || open('check',row.sentinel).toString()!=='OpenHealth/v1') throw new Error()
    } catch {
      throw new Error('Der Datenschlüssel passt nicht zur Datenbank. Ursprünglichen OPENHEALTH_DATA_KEY aus der gesicherten Konfiguration wiederherstellen.')
    }
    return
  }
  // Existing draft/document data predates the sentinel. Verify the key before migrating.
  const {rows:[sample]} = await db.query('SELECT author_id,patient_id,encrypted FROM chart_drafts WHERE encrypted IS NOT NULL LIMIT 1')
  if (sample) open('draft/'+sample.author_id+'/'+sample.patient_id,sample.encrypted)
  const {rows:[doc]}=await db.query('SELECT id,patient_id,substring(encrypted from 1 for 284) AS header FROM chart_documents LIMIT 1')
  if (doc) open('filename/'+doc.patient_id+'/'+doc.id,doc.header)
  await db.query('INSERT INTO data_protection(sentinel) VALUES ($1)',[seal('check',Buffer.from('OpenHealth/v1'))])
  for (const table of ['patients','chart_entries','module_entries','appointments'] as const) {
    await db.query('ALTER TABLE '+table+' ADD COLUMN protected_data bytea')
    let after='00000000-0000-0000-0000-000000000000'
    const select={
      patients:`id, first_name AS "firstName", last_name AS "lastName", to_char(birth_date,'YYYY-MM-DD') AS "birthDate", phone,email,address,insurance`,
      chart_entries:'id,patient_id,author_id,title,content',
      module_entries:'id,patient_id,author_id,module_id,form_id,fields',
      appointments:'id,patient_id,notes',
    }[table]
    for (;;) {
      const {rows} = await db.query('SELECT '+select+' FROM '+table+' WHERE id>$1 ORDER BY id LIMIT 200',[after])
      if (!rows.length) break
      const ids:string[]=[]
      const values:Buffer[]=[]
      for (const {id,...row} of rows) {
        ids.push(id)
        switch(table) {
          case 'patients': values.push(sealJson('patient/'+id,row)); break
          case 'chart_entries': values.push(sealJson('chart/'+row.patient_id+'/'+row.author_id+'/'+id,{title:row.title,content:row.content})); break
          case 'module_entries': values.push(sealJson(['module',row.patient_id,row.author_id,row.module_id,row.form_id,id].join('/'),row.fields)); break
          case 'appointments': values.push(sealJson('appointment/'+row.patient_id+'/'+id,row.notes)); break
        }
        after=id
      }
      await db.query('UPDATE '+table+' t SET protected_data=s.data FROM unnest($1::uuid[], $2::bytea[]) AS s(id,data) WHERE t.id=s.id',[ids,values])
    }
    const remove={
      patients:['first_name','last_name','birth_date','phone','email','address','insurance'],
      chart_entries:['title','content'],module_entries:['fields'],appointments:['notes'],
    }[table]
    await db.query('ALTER TABLE '+table+' ALTER COLUMN protected_data SET NOT NULL, '+remove.map(col=>'DROP COLUMN '+col).join(', '))
  }
}
