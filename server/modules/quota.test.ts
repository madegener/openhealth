import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {calendarDate,plusDays} from '../../shared/dates.js'
import type {ModuleEntry} from '../../shared/modules.js'
import type {ImportReport} from '../../shared/import.js'
import {applicationSummary,quotaSummary} from '../../shared/quota.js'
import {syncAccess} from '../access.js'
import {verifyAudit} from '../audit-chain.js'
import {snapshotTransaction,transaction} from '../helpers.js'
import {requestCopy,testServer} from '../testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const base='/modules/psychotherapy'
const date='2025-02-01'
const applicationData={name:'Beispielverfahren',date,stage:'Bewilligt'}

async function setup(t:TestContext,legacy?:'1.0.0'|'1.1.0') {
  const {url,login,pool}=await testServer(t)
  if (legacy) await transaction(pool,async db=>{
    const previous=JSON.parse(readFileSync('modules/psychotherapy/'+legacy+'.json','utf8'))
    await db.query('INSERT INTO module_installations (id,manifest,active) VALUES ($1,$2,true)',[previous.id,previous])
    await syncAccess(db,false)
  })
  const headers=await login()
  async function send(path:string,body?:object,extra:Record<string,string>={}) {
    return fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json',...extra},body:JSON.stringify(body)})
  }
  async function api(path:string,body?:object,status=200,extra?:Record<string,string>) {
    const response=await send(path,body,extra)
    const result=response.status===204?null:await response.json()
    assert.equal(response.status,status,path+' '+JSON.stringify(result))
    return result
  }
  if (!legacy) {
    await api(base+'/install',{})
    await api(base+'/activate',{})
  }
  const patient=await api('/patients',{firstName:'Nina',lastName:'Übung',birthDate:'1999-02-01'},201)
  const path='/patients/'+patient.id
  const entries=base+path+'/entries'
  const save=(formId:string,values:object,status=201)=>api(entries,{formId,values},status)
  async function start(units=4) {
    const {id:application}=await save('applications',applicationData)
    return save('quota',{name:'Test',date,application,units})
  }
  return {api,send,save,start,path,patient,entries,login,headers,url,pool}
}

test('Kontingent · Statusfolge, abgelehnte Anträge, Datum und eindeutige Zuordnung auch bei Parallelzugriff',pg,async t=>{
  const {save,api,send,entries}=await setup(t)
  const {id:application}=await save('applications',{...applicationData,stage:'In Vorbereitung'})
  const state={date,application,stage:'Bewilligt'}
  const quota={application,units:2,date,name:'Serie'}
  await save('decision',state,409)
  await save('quota',quota,409)
  await save('decision',{...state,stage:'Eingereicht',date:'2025-01-31'},400)
  await save('decision',{...state,stage:'Eingereicht'})
  await save('decision',{...state,stage:'Abgelehnt'})
  await save('decision',state,409)
  await save('quota',quota,409)
  await save('quota',{name:'Ohne Antrag',units:3,date},400)
  await save('applications',{...applicationData,date:plusDays(calendarDate(),1)},400)
  const other=await api('/patients',{firstName:'Iris',lastName:'Test',birthDate:'1994-12-03'},201)
  const approved=await save('applications',applicationData)
  const input={formId:'quota',values:{...quota,application:approved.id}}
  await api(base+'/patients/'+other.id+'/entries',input,400)
  const results=await Promise.all([send(entries,input),send(entries,input)])
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409])
  assert.equal((await api(entries) as ModuleEntry[]).filter(e=>e.formId==='quota').length,1)
})

test('Kontingent · Einheiten, letzter freier Platz, sicherer Wiederholungsversuch und Abschlussbericht',pg,async t=>{
  const {save,start,pool,entries,send,api,url,path,headers}=await setup(t)
  const parent=await start(2)
  const quota=parent.id
  const trial={date,quota,delta:1,reason:'Testbescheid'}
  await save('adjustment',{...trial,delta:0},400)
  await save('adjustment',{...trial,delta:999},400)
  await save('adjustment',{...trial,reason:'  '},400)
  await save('adjustment',trial)
  const note={quota,date,report:'Vertraulicher Testtext'}
  const retry={'Idempotency-Key':randomUUID()}
  const first={formId:'session',values:{...note,units:2}}
  const saved=await api(entries,first,201,retry)
  assert.deepEqual(await api(entries,first,201,retry),saved)
  await save('adjustment',{...trial,delta:-2},409)
  const report={quota,date,kind:'Abschlussbericht',notes:'Abschluss im Test'}
  const end={quota,date,kind:'Abgeschlossen'}
  const previous=await save('report',report)
  await save('close',{...end,report:previous.id},400)
  await save('session',{...note,units:2},409)
  const results=await Promise.all([1,2].map(()=>send(entries,{formId:'session',values:note})))
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409])
  await save('close',{...end,report:previous.id},409)
  const interim=await save('report',{...report,kind:'Zwischenbericht'})
  await save('close',{...end,report:interim.id},409)
  const final=await save('report',report)
  const other=await start()
  const wrong=await save('report',{...report,quota:other.id})
  await save('close',{...end,report:wrong.id},409)
  await save('close',{...end,report:final.id})
  for (const [form,values] of [['adjustment',trial],['report',report],['session',note],['close',end]] as const) {
    await save(form,values,409)
  }
  await api(path+'/amendments',{moduleId:'psychotherapy',entryId:saved.id,kind:'correction',reason:'Test',content:'Korrektur'},201)
  assert.deepEqual(quotaSummary(parent,await api(entries)),{approved:3,used:3,remaining:0,sessions:2,status:'Abgeschlossen',lastDate:date})
  const copy=await requestCopy(url+path+'/archive',headers)
  assert.ok(copy.ok)
  const bytes=Buffer.from(await copy.arrayBuffer())
  assert.ok(bytes.includes('Kontingent nach Änderungen  3 · Genutzt  3 · Rest  0 · Sitzungen  2 · Abgeschlossen'))
  assert.ok(bytes.includes('Letzter Antragsstand  Bewilligt'))
  const {rows}=await pool.query('SELECT protected_data FROM module_entries')
  assert.ok(rows.every(r=>!r.protected_data.includes(note.report)))
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Kontingent · Abbruch und Restmenge begründen, keine rückdatierten oder veralteten Abschlüsse',pg,async t=>{
  const {start,save}=await setup(t)
  const {id:quota}=await start()
  const end={quota,kind:'Abgeschlossen',date:'2025-02-03',reason:'Rest offen'}
  const report={quota,date:'2025-02-02',kind:'Abschlussbericht',notes:'Nur Probe'}
  const {id}=await save('report',report)
  await save('close',{...end,report:id},409)
  await save('session',{quota,date,report:'Früher'},400)
  await save('session',{quota,date:report.date,report:'Einheit'})
  const older=await save('report',report)
  await save('adjustment',{quota,date:report.date,delta:-1,reason:'Kürzung'})
  await save('close',{...end,report:older.id},409)
  const fresh=await save('report',report)
  await save('close',{...end,report:fresh.id})
  const stop={quota:(await start()).id,kind:'Abgebrochen',date}
  await save('close',stop,400)
  await save('close',{...stop,reason:'Auf Wunsch beendet'})
  await save('session',{quota:stop.quota,date,report:'Zu spät'},409)
})

test('Kontingent · Wiedervorlagen folgen dem Antragsstand und dem Kontingentdatum',pg,async t=>{
  const {save,api,entries}=await setup(t)
  const later=plusDays(calendarDate(),7)
  const earlier=plusDays(date,-1)
  const open={...applicationData,stage:'In Vorbereitung'}
  await save('applications',{...open,followUp:earlier},400)
  await save('applications',{...open,followUp:'2025-02-29'},400)
  for (const stage of ['Bewilligt','Abgelehnt']) {
    await save('applications',{...open,stage,followUp:later},400)
  }
  const created=await save('applications',{...open,followUp:date})
  const application=created.id
  const sent={date,application,stage:'Eingereicht'}
  await save('decision',{...sent,followUp:earlier},400)
  await save('decision',{...sent,followUp:later})
  assert.equal(applicationSummary(created,await api(entries)).followUp,later)
  for (const stage of ['Bewilligt','Abgelehnt']) {
    await save('decision',{date,application,stage,followUp:later},400)
  }
  await save('decision',{date,application,stage:'Bewilligt'})
  assert.equal(applicationSummary(created,await api(entries)).followUp,undefined)
  const values={application,name:'Serie',date,units:3}
  await save('quota',{...values,reviewOn:earlier},400)
  await save('quota',{...values,reviewOn:'kein Datum'},400)
  const quota=await save('quota',{...values,reviewOn:date})
  assert.equal(quotaSummary(quota,await api(entries)).reviewOn,date)
  await save('close',{quota:quota.id,kind:'Abgebrochen',date,reason:'Probe beendet'})
  assert.equal(quotaSummary(quota,await api(entries)).reviewOn,undefined)
})

test('Kontingent · Sitzungsangaben validieren und verschlüsseln, Minuten ändern den Verbrauch nicht',pg,async t=>{
  const {save,api,entries,pool,start}=await setup(t)
  const quota=await start()
  const note={quota:quota.id,date,report:'Nur ein Muster',goal:'Vertrauliches Prüfziel',methods:'Fiktive Interventionen'}
  for(const duration of [0,481,0.5,1.5,'50']) await save('session',{...note,duration},400)
  await save('session',{...note,setting:'Unbekannt'},400)
  await save('session',{...note,goal:'   '},400)
  await save('session',{...note,methods:'x'.repeat(10001)},400)
  const first={...note,duration:1,setting:'Einzelgespräch'}
  await save('session',first)
  await save('session',{...note,duration:480,setting:'Gruppengespräch',units:2})
  await save('session',{...note,setting:'Bezugspersonengespräch'})
  const all:ModuleEntry[]=await api(entries)
  assert.deepEqual(all.find(e=>e.values.duration===1)?.values,first)
  assert.deepEqual(quotaSummary(quota,all),{approved:4,used:4,remaining:0,sessions:3,status:'Offen',lastDate:date})
  const {rows}=await pool.query("SELECT protected_data FROM module_entries WHERE form_id='session'")
  assert.equal(rows.length,3)
  for (const row of rows) for (const value of [note.goal,note.methods,first.setting]) {
    assert.ok(!row.protected_data.includes(value))
  }
})

for (const from of ['1.0.0','1.1.0'] as const) test('Kontingent · Update von '+from+' erhält verschlüsselten Altbestand, Nachträge und Zugriff im Modularchiv',pg,async t=>{
  const {save,api,path,pool,entries,start}=await setup(t,from)
  const parent=from==='1.0.0'?await save('quota',{name:'Alt',date,units:2}):await start(2)
  const note=await save('session',{quota:parent.id,date,report:'Altbestand'})
  await save('session',{quota:parent.id,date,report:'Vor Update',duration:30},400)
  const original=async()=>(await pool.query('SELECT * FROM module_entries ORDER BY id')).rows
  const before=await original()
  await api(base+'/upgrade',{from,version:'1.1.0',confirmed:true},409)
  await api(base+'/upgrade',{from,version:'1.2.0',confirmed:false},400)
  await api(base+'/upgrade',{from,version:'1.2.0',confirmed:true},204)
  await api(base+'/upgrade',{from,version:'1.2.0',confirmed:true},409)
  assert.deepEqual(await original(),before)
  assert.equal(quotaSummary(parent,await api(entries)).remaining,1)
  const extra=await save('session',{quota:parent.id,date,report:'Neuer Eintrag',duration:30,setting:'Einzelgespräch'})
  await save('session',{quota:parent.id,date,report:'Überbucht'},409)
  await api(path+'/amendments',{moduleId:'psychotherapy',entryId:note.id,kind:'addendum',reason:'Test',content:'Ergänzung'},201)
  await api(base+'/deactivate',{})
  await api(entries,undefined,409)
  const archived=await api(base+path+'/archive?purpose=review')
  assert.equal(quotaSummary(parent,archived.entries).remaining,0)
  assert.deepEqual(archived.entries.find((e:ModuleEntry)=>e.id===extra.id).values,extra.values)
  assert.equal(archived.amendments[0].content,'Ergänzung')
})

test('Kontingent · Import prüft den vollständigen Beispielfall, Wiederholung und Überbelegung',pg,async t=>{
  const {api}=await setup(t)
  const data=JSON.parse(readFileSync('docs/examples/psychotherapie.json','utf8'))
  const preview=async():Promise<ImportReport>=>api('/imports/preview',{data})
  const first=await preview()
  assert.ok(first.items.every(i=>i.status==='ready'),JSON.stringify(first.items))
  const report:ImportReport=await api('/imports/commit',{data,token:first.token,confirmed:true})
  const path=base+'/patients/'+report.items[0].targetId+'/entries'
  const entries:ModuleEntry[]=await api(path)
  assert.deepEqual(quotaSummary(entries.find(e=>e.formId==='quota')!,entries),
    {approved:6,used:3,remaining:3,sessions:2,status:'Offen',lastDate:'2025-03-19',reviewOn:'2025-03-27'})
  assert.equal(applicationSummary(entries.find(e=>e.formId==='applications')!,entries).followUp,undefined)
  assert.equal(entries.find(e=>e.values.setting==='Einzelgespräch')?.values.duration,50)
  assert.equal(entries.find(e=>e.values.setting==='Gruppengespräch')?.values.duration,100)
  assert.ok((await preview()).items.every(i=>i.status==='existing'))
  data.records.push({...data.records[7],key:'S3',values:{quota:'K1',date:'2025-03-20',units:4,report:'Zu viel'}})
  const invalid=(await preview()).items.at(-1)!
  assert.equal(invalid.status,'error')
  assert.match(invalid.message,/Kontingent/)
  assert.equal((await api(path)).length,entries.length)
})

test('Kontingent · Importvorschau blockiert ungültige Wiedervorlagen, Minuten und Zielversionen vor der Übernahme',pg,async t=>{
  const {api,pool}=await setup(t)
  for (const [index,patch] of [[1,{followUp:'2025-03-02'}],[2,{followUp:'2025-03-03'}],
    [3,{followUp:'2025-03-11'}],[4,{reviewOn:'2025-03-09'}],[5,{duration:481}],[7,{setting:'Unbekannt'}],
    [1,null]] as const) {
    const data=JSON.parse(readFileSync('docs/examples/psychotherapie.json','utf8'))
    if (patch) Object.assign(data.records[index].values,patch)
    else data.records[index].version='1.1.0'
    const preview:ImportReport=await api('/imports/preview',{data})
    assert.equal(preview.items[index].status,'error')
    assert.equal((await pool.query('SELECT id FROM module_entries')).rowCount,0)
  }
})

test('Kontingent · bereits importierte 1.1-Einträge bleiben beim Update identisch und ohne Dubletten',pg,async t=>{
  const {api}=await setup(t,'1.1.0')
  const data=JSON.parse(readFileSync('docs/examples/psychotherapie.json','utf8'))
  data.source='Kontingentprobe-11'
  for (const row of data.records) {
    if (row.kind!=='module') continue
    row.version='1.1.0'
    for (const field of ['followUp','reviewOn','duration','setting','goal','methods']) delete row.values[field]
  }
  const preview=async():Promise<ImportReport>=>api('/imports/preview',{data})
  const first=await preview()
  assert.ok(first.items.every(i=>i.status==='ready'))
  const report:ImportReport=await api('/imports/commit',{data,token:first.token,confirmed:true})
  const path=base+'/patients/'+report.items[0].targetId+'/entries'
  const entries:ModuleEntry[]=await api(path)
  assert.equal(entries.length,8)
  await api(base+'/upgrade',{from:'1.1.0',version:'1.2.0',confirmed:true},204)
  assert.ok((await preview()).items.every(i=>i.status==='existing'))
  assert.deepEqual(await api(path),entries)
  const parent=entries.find(e=>e.formId==='quota')!
  assert.deepEqual(quotaSummary(parent,entries),
    {approved:6,used:3,remaining:3,sessions:2,status:'Offen',lastDate:'2025-03-19'})
})
