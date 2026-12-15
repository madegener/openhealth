import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { open, readJson, seal } from './data-protection.js'
import { migrate } from './migrate.js'
import { migrateModules } from './modules/index.js'
import { migrations } from './schema.js'
import { transaction } from './helpers.js'
import { testPool } from './testing.js'
import { testProvider } from './test-provider.js'

test('Authentifizierte Verschlüsselung bindet Inhalt an die jeweilige Akte',()=>{
  const text=Buffer.from('Beispieltext')
  const encrypted=seal('patient/one',text)
  assert.ok(!encrypted.includes(text))
  assert.notDeepEqual(encrypted,seal('patient/one',text))
  assert.deepEqual(open('patient/one',encrypted),text)
  assert.throws(()=>open('patient/two',encrypted))
  encrypted[13]^=1
  assert.throws(()=>open('patient/one',encrypted))
})

test('Umstieg von v6 erhält Stammdaten, Akte, Terminhinweis und Modulwerte. Falscher Schlüssel bricht Start ab',
  { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt' },async t=>{
    const db = await testPool(t)
    await transaction(db,async client=>{
      for (const sql of migrations.slice(0,6)) await client.query(sql)
      await client.query(`
        CREATE TABLE schema_versions (version integer PRIMARY KEY);
        INSERT INTO schema_versions VALUES(6);
        INSERT INTO users (name, email, role, active) VALUES ('Test','demo@example.invalid','admin',true);
        INSERT INTO patients(first_name,last_name,birth_date,phone,email,address,insurance)
          VALUES ('Klara','Muster','2000-02-29','','','','Privat');
        INSERT INTO chart_entries(patient_id,author_id,title,content)
          SELECT p.id,u.id,'Beispiel','Testinhalt' FROM patients p CROSS JOIN users u;
        INSERT INTO appointments(patient_id,user_id,day,starts_at,ends_at,type,room,notes,status)
          SELECT p.id,u.id,'2030-01-02','08:00','08:30','Kontrolle','1','Notiz','planned' FROM patients p CROSS JOIN users u;`)
      await migrateModules(client,true)
      await client.query(`INSERT INTO module_entries(module_id,patient_id,form_id,fields,author_id)
        SELECT 'physiotherapy',p.id,'series','{"title":"Testserie"}',u.id FROM patients p CROSS JOIN users u`)
    })
    await migrate(db,testProvider,false)
    const row=(await db.query(`SELECT p.id,p.protected_data AS person,a.id AS appointment,a.protected_data AS notes,
      c.author_id,c.id AS chart,c.protected_data AS entry,m.id AS module,m.protected_data AS fields
      FROM patients p CROSS JOIN appointments a CROSS JOIN chart_entries c CROSS JOIN module_entries m`)).rows[0]
    assert.equal(readJson<{birthDate:string}>('patient/'+row.id,row.person).birthDate,'2000-02-29')
    assert.equal(readJson('appointment/'+row.id+'/'+row.appointment,row.notes),'Notiz')
    assert.deepEqual(readJson(['chart',row.id,row.author_id,row.chart].join('/'),row.entry),{title:'Beispiel',content:'Testinhalt'})
    assert.deepEqual(readJson(['module',row.id,row.author_id,'physiotherapy','series',row.module].join('/'),row.fields),{title:'Testserie'})
    const saved=process.env.OPENHEALTH_DATA_KEY!
    process.env.OPENHEALTH_DATA_KEY=randomBytes(32).toString('hex')
    try { await assert.rejects(migrate(db,testProvider,false),/Datenschlüssel passt nicht/) }
    finally { process.env.OPENHEALTH_DATA_KEY=saved }
    await migrate(db,testProvider,false)
  })
