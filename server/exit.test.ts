import {calendarDate,plusDays} from '../shared/dates.js'
import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createHash, randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {samplePdf,testServer} from './testing.js'
import {exportData} from './exit.js'
import {readJson} from './data-protection.js'
import {testProvider} from './test-provider.js'
import type {ImportReport} from '../shared/import.js'
import type {PilotPlan} from '../shared/pilot.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}

async function setup(t:TestContext) {
  const {pool,url,login}=await testServer(t)
  const session=await login()
  async function call(path:string,body?:object,method=body?'POST':'GET') {
    const binary=Buffer.isBuffer(body)
    const result=await fetch(url+path,{method,headers:{...session,
      ...(binary?{'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'Test.pdf'}:{'Content-Type':'application/json'})},
      body:binary?new Uint8Array(body):JSON.stringify(body)})
    if (!result.ok) assert.fail(path+' '+result.status+' '+await result.text())
    return result.json()
  }
  const {user}=await call('/me')
  const folder=mkdtempSync(join(tmpdir(),'oh-exit-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  return {user,session,pool,url,login,call,folder}
}

const reader=resolve('scripts/exit_reader.py')
function read(path:string,...args:string[]) {
  // Isolated Python: no import of the project, no App, no database, no network.
  const result=spawnSync('python3',['-I','-B',reader,path,...args],{encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  return JSON.parse(result.stdout)
}

test('Ausstieg mit unabhängiger Kontrolle von Wiederholungsimport, Dokumenten, Quellen und deaktivierten Modulen', pg,async t=>{
  const {pool,user,session,call,folder}=await setup(t)
  await call('/modules/physiotherapy/install',{})
  await call('/modules/physiotherapy/activate',{})
  const rule=await call('/workflows/new',{name:'Probe',event:'patient.created',title:'Abgleichen',active:true,
    delay:1,assignee:null,onlyActor:user.id,notify:true},'PUT')
  const data=await call('/imports/example')
  for (const repeat of [false,true]) {
    const {token}=await call('/imports/preview',{data})
    const report:ImportReport=await call('/imports/commit',{data,token,confirmed:true})
    assert.equal(report.items.filter(i=>i.status===(repeat?'existing':'imported')).length,8)
  }
  const imported=await pool.query('SELECT id,patient_id FROM chart_documents')
  const {id:quarantine,patient_id:pid}=imported.rows[0]
  const person='/patients/'+pid
  const receiver=await call('/users',{name:'Vertretung',email:'vertretung@example.invalid',keycloakId:randomUUID(),role:'practitioner'})
  await call('/desk/settings',{workspace:'reception',filter:{deadline:'today',incoming:true,event:'all'},revision:0},'PUT')
  const {id:task,revision}= (await call('/desk')).tasks[0]
  await call('/desk/handover',{ownerId:user.id,targetId:receiver.id,tasks:[{id:task,revision}]})
  await call(person+'/draft',{revision:0,title:'Privat',content:'Entwurf'},'PUT')
  const entry=await call(person+'/entries',{title:'Befund',content:'Bisheriger Stand'})
  await call(person+'/amendments',{entryId:entry.id,kind:'addendum',reason:'Weitere Angaben',content:'Ergänzung'})
  const doc=samplePdf('Ausgang')
  const uploaded=await call(person+'/documents',doc)
  await call(person+'/documents/'+uploaded.id+'/review',{decision:'release',revision:1,confirmed:true,source:'Lokale Testdatei'})
  const blocked=await call(person+'/documents',samplePdf('/JavaScript'))
  assert.equal(blocked.state,'blocked')
  const rejected=await call(person+'/documents',doc)
  await call(person+'/documents/'+rejected.id+'/review',{decision:'reject',revision:1,reason:'Testablehnung'})
  await call('/modules/physiotherapy/deactivate',{})
  const {id:rehearsalId}=await call('/rehearsals',{synthetic:true,profile:{site:'Probe',lead:'Leitung',source:'Fiktiv',devices:'Labor',risks:''}})
  const plan:PilotPlan={
    site:'Pilotlabor 1',purpose:'Ausfallprobe',allowedData:'Testdaten',roles:'Leitung',team:[user.id],capacity:10,
    existingSystem:'Labor',assignments:[{process:'records',place:'Testakte',owner:'Leitung'}],support:'8 bis 12 Uhr',
    fallback:'Papier',start:'2026-12-01',end:'2026-12-14',backupMinutes:60,rehearsalId:'',
  }
  const {id:pilotId,revision:pilotRevision}=await call('/pilots',{synthetic:true,plan})
  const pilot=await call('/pilots/'+pilotId,{kind:'plan',revision:pilotRevision,value:{...plan,rehearsalId}},'PATCH')
  const info=await call('/exit')
  assert.ok(!JSON.stringify(info).includes(pilot.plan.site))
  assert.deepEqual(info.counts,{patients:2,appointments:2,entries:2,amendments:1,documents:4,quarantined:3,moduleEntries:2,modules:1,drafts:1,tasks:2})
  const lines:string[]=[]
  const exported:string[]=[]
  await exportData(pool,user.id,async message=>{
    lines.push(JSON.stringify(message))
    if (message.table) exported.push(message.table)
    if (message.begin) await call('/patients',{firstName:'Neue',lastName:'Aufnahme',birthDate:'2005-01-03'})
  })
  // Every new table needs an explicit export decision.
  // The permanent appointment link is exported. Temporary room credentials and
  // the switch that enables a conference service belong to this installation.
  const excluded=['sessions','oidc_flows','oidc_logout_events','data_protection','saved_operations','event_consumers',
    'video_service','video_rooms']
  const actual=await pool.query('SELECT tablename FROM pg_tables WHERE schemaname=current_schema()')
  assert.deepEqual([...exported,...excluded].sort(),actual.rows.map(r=>r.tablename).sort())
  assert.equal((await call('/exit')).counts.patients,3)
  const wire=lines.join('\n')+'\n'
  for (const secret of [session['X-OpenHealth-Session'],testProvider.adminSub,process.env.OPENHEALTH_DATA_KEY!,
    'sealed_refresh','protected_data','operation','oidc_sub','search_terms']) assert.ok(!wire.includes(secret))
  const path=join(folder,'exit.zip')
  const build=spawnSync('python3',['-B','-c',`import sys
sys.path.insert(0,'scripts')
from exit_export import package
with open(sys.argv[1],'xb') as f:
    package(sys.stdin.buffer,f)
`,path],{input:wire,encoding:'utf8'})
  assert.equal(build.status,0,build.stderr)
  const receipt=read(path,'--report',join(folder,'receipt.json'))
  assert.deepEqual(receipt.counts,info.counts)
  assert.equal(receipt.sha256,createHash('sha256').update(readFileSync(path)).digest('hex'))
  const record=read(path,'--patient',pid,'--sha256',receipt.sha256)
  assert.equal(record.patients[0].details.firstName,'Lina')
  assert.equal(record.chart_drafts[0].draft.content,'Entwurf')
  assert.equal(record.amendments[0].amendment.content,'Ergänzung')
  assert.equal(record.workflow_tasks.length,1)
  assert.equal(record.module_entries.length,2)
  assert.equal(record.chart_documents.length,4)
  assert.equal(read(path,'--table','task_handovers')[0].next_owner,receiver.id)
  assert.equal(read(path,'--table','desk_settings')[0].settings.filters.reception.deadline,'today')
  assert.equal(read(path,'--table','import_records').length,20)
  assert.equal(read(path,'--table','module_installations')[0].active,false)
  assert.equal(read(path,'--table','rehearsal_runs')[0].protocol.profile.site,'Probe')
  assert.equal(receipt.schema,18)
  const versions=read(path,'--table','workflow_versions')
  assert.equal(versions.length,1)
  assert.equal(versions[0].original_rule,rule.id)
  assert.equal(versions[0].revision,1)
  assert.equal(versions[0].actor_id,user.id)
  assert.equal(versions[0].only_actor,user.id)
  assert.equal(versions[0].action,'created')
  assert.equal(versions[0].notify,true)
  assert.equal(record.workflow_tasks[0].version_id,versions[0].id)
  assert.equal(record.workflow_tasks[0].notify,true)
  assert.equal(read(path,'--table','workflow_rules')[0].revision,1)
  assert.ok(!('workflow_versions' in record))
  const pilots=read(path,'--table','pilot_runs')
  assert.equal(pilots.length,1)
  assert.equal(pilots[0].id,pilotId)
  assert.equal(pilots[0].rehearsal_id,rehearsalId)
  assert.deepEqual(pilots[0].protocol.plan,pilot.plan)
  assert.deepEqual(pilots[0].protocol.events,pilot.events)
  assert.equal(pilots[0].protocol.events.length,2)
  assert.ok(!JSON.stringify(record).includes(pilot.plan.site))
  assert.equal(read(path,'--list').length,2)
  const output=join(folder,'out.pdf')
  read(path,'--original',uploaded.id,'--out',output)
  assert.deepEqual(readFileSync(output),doc)
  for(const args of [['--original',uploaded.id,'--out',output],['--sha256','0'.repeat(64)],
    ...[quarantine,blocked.id,rejected.id,'../x'].map((id,i)=>['--original',id,'--out',join(folder,'blocked'+i)])]) {
    assert.notEqual(spawnSync('python3',['-I','-B',reader,path,...args]).status,0)
  }
  const mutate=spawnSync('python3',['-I','-B','-c',`import json,sys,zipfile,hashlib
with zipfile.ZipFile(sys.argv[1]) as z:
    original={path:z.read(path) for path in z.namelist()}
for case in ('damaged','missing','cross','unsafe','old','previous','schema13','schema15','schema16','schema17','future','nopilot','badlink','badteam','badactor','gap',
             'noversions','badversion','badrevision','badnotify','badcondition','migration','deleted'):
    files=original.copy()
    info=json.loads(files['manifest.json'])
    def update(key,rows):
        data=files[key]=''.join(json.dumps(row)+'\\n' for row in rows).encode()
        info['files'][key].update(rows=len(rows),bytes=len(data),sha256=hashlib.sha256(data).hexdigest())
    if case in ('old','previous','schema13','schema15','schema16','schema17'):
        key='tables/appointments.jsonl'
        update(key,[{k:v for k,v in json.loads(line).items() if k!='video_entry_id'} for line in files[key].splitlines()])
    if case in ('old','previous','schema13','schema15'):
        del files['tables/extension_records.jsonl'],info['files']['tables/extension_records.jsonl']
    if case=='schema17':
        info.update(schema=17,version='10.0.0-alpha.1')
        key='tables/schema_versions.jsonl'
        update(key,[json.loads(line) for line in files[key].splitlines()][:17])
    if case=='schema16':
        info.update(schema=16,version='3.0.0-alpha.1')
        key='tables/schema_versions.jsonl'
        update(key,[json.loads(line) for line in files[key].splitlines()][:16])
    if case=='schema15':
        info.update(schema=15,version='1.6.0-alpha.1')
        key='tables/schema_versions.jsonl'
        update(key,[json.loads(line) for line in files[key].splitlines()][:15])
    if case in ('old','previous','schema13'):
        del files['tables/module_drafts.jsonl'],info['files']['tables/module_drafts.jsonl']
    if case=='schema13':
        info.update(schema=13,version='1.4.0-alpha.1')
        key='tables/schema_versions.jsonl'
        update(key,[json.loads(line) for line in files[key].splitlines()][:13])
    if case in ('old','nopilot'):
        del files['tables/pilot_runs.jsonl'],info['files']['tables/pilot_runs.jsonl']
    if case in ('old','previous','noversions'):
        del files['tables/workflow_versions.jsonl'],info['files']['tables/workflow_versions.jsonl']
    if case in ('old','previous'):
        # 0.6 and 0.9 exports used the same older workflow projections.
        info.update(schema=11 if case=='old' else 12,version='0.6.0-alpha.1' if case=='old' else '0.9.0-alpha.1')
        key='tables/schema_versions.jsonl'
        update(key,[json.loads(line) for line in files[key].splitlines()][:info['schema']])
        for table,remove in [('workflow_rules',('only_actor','notify','revision')),('workflow_tasks',('notify','version_id'))]:
            key='tables/'+table+'.jsonl'
            update(key,[{k:v for k,v in json.loads(line).items() if k not in remove} for line in files[key].splitlines()])
    if case in ('badversion','badrevision','badnotify','badcondition','migration','deleted'):
        versions='tables/workflow_versions.jsonl'
        tasks='tables/workflow_tasks.jsonl'
        rules='tables/workflow_rules.jsonl'
        version=json.loads(files[versions])
        rule=json.loads(files[rules])
        jobs=[json.loads(line) for line in files[tasks].splitlines()]
        unknown='00000000-0000-4000-8000-000000000001'
        if case=='badversion':
            jobs[0]['version_id']=unknown
        if case=='badrevision':
            version['revision']=rule['revision']=2
        if case=='badnotify':
            jobs[0]['notify']=not jobs[0]['notify']
        if case=='badcondition':
            version['only_actor']=rule['only_actor']=unknown
        if case=='migration':
            version.update(actor_id=None,action='migrated')
            for item in (version,rule):
                item.update(notify=False,only_actor=None)
            for job in jobs:
                job.update(version_id=None,notify=False)
        if case=='deleted':
            for job in jobs:
                job.update(rule_id=None)
        update(tasks,jobs)
        update(versions,[version,dict(version,action='deleted',revision=2,id=unknown)] if case=='deleted' else [version])
        update(rules,[] if case=='deleted' else [rule])
    if case=='future':
        info['schema']=19
    if case in ('badlink','badteam','badactor','gap'):
        key='tables/pilot_runs.jsonl'
        row=json.loads(files[key])
        missing='00000000-0000-4000-8000-000000000000'
        if case=='badlink':
            row['rehearsal_id']=row['protocol']['plan']['rehearsalId']=missing
        if case=='badteam':
            row['protocol']['plan']['team'].append(missing)
        if case=='badactor':
            row['protocol']['events'][0]['actor']=missing
        if case=='gap':
            del row['protocol']['events'][0]
        update(key,[row])
    if case=='damaged':
        files[next(name for name in files if name.startswith('originals/'))]=b'bad'
    if case=='missing':
        del files['tables/appointments.jsonl']
    if case=='cross':
        # Checksums alone must not permit crossed clinical references.
        key='tables/module_entries.jsonl'
        rows=[json.loads(line) for line in files[key].splitlines()]
        next(row for row in rows if row['form_id']=='plan')['patient_id']=sys.argv[2]
        update(key,rows)
    if case=='unsafe':
        files['../unsafe.txt']=b'invalid'
    files['manifest.json']=json.dumps(info).encode()
    with zipfile.ZipFile(sys.argv[1]+case,'w') as archive:
        for name,data in files.items():
            archive.writestr(name,data)
`,path,read(path,'--list').find((p:{id:string})=>p.id!==pid).id],{encoding:'utf8'})
  assert.equal(mutate.status,0,mutate.stderr)
  assert.equal(read(path+'schema17').schema,17)
  assert.equal(read(path+'schema16').schema,16)
  assert.equal(read(path+'schema15').schema,15)
  assert.equal(read(path+'schema13').schema,13)
  assert.notEqual(spawnSync('python3',['-I','-B',reader,path+'schema13','--table','module_drafts']).status,0)
  assert.equal(read(path+'old').schema,11)
  assert.equal(read(path+'old','--patient',pid).patients[0].details.firstName,'Lina')
  assert.notEqual(spawnSync('python3',['-I','-B',reader,path+'old','--table','pilot_runs']).status,0)
  assert.equal(read(path+'previous').schema,12)
  assert.equal(read(path+'previous','--table','pilot_runs')[0].id,pilotId)
  for (const kind of ['old','previous']) {
    assert.ok(!('version_id' in read(path+kind,'--patient',pid).workflow_tasks[0]))
    assert.notEqual(spawnSync('python3',['-I','-B',reader,path+kind,'--table','workflow_versions']).status,0)
  }
  assert.equal(read(path+'migration','--patient',pid).workflow_tasks[0].version_id,null)
  assert.equal(read(path+'deleted','--table','workflow_versions')[1].action,'deleted')
  assert.equal(read(path+'deleted','--patient',pid).workflow_tasks[0].version_id,versions[0].id)
  for (const kind of ['damaged','missing','cross','unsafe','future','nopilot','badlink','badteam','badactor','gap',
    'noversions','badversion','badrevision','badnotify','badcondition']) {
    const result=spawnSync('python3',['-I','-B',reader,path+kind],{encoding:'utf8'})
    assert.notEqual(result.status,0,kind)
    assert.equal(result.stdout,'')
  }
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action='exit.exported'")).rows[0].n,1)
})

test('Praxisbestand für die Leitung, kein Datenstrom bei fehlenden Rechten oder falscher Prüfsumme',pg,async t=>{
  const {pool,user,login,url,call}=await setup(t)
  const keycloakId=randomUUID()
  const actor=await call('/users',{name:'Technik',email:'technik@example.invalid',keycloakId,role:'technical'})
  assert.equal((await fetch(url+'/exit',{headers:await login(keycloakId)})).status,403)
  await assert.rejects(exportData(pool,actor.id,async()=>assert.fail()),{status:403})
  const patient=await call('/patients',{firstName:'Sina',lastName:'Test',birthDate:'2000-02-29'})
  await call('/patients/'+patient.id+'/documents',samplePdf('Pruefung'))
  await pool.query("UPDATE chart_documents SET sha256=repeat('0',64)")
  let complete=false
  await assert.rejects(exportData(pool,user.id,async m=>{if(m.end) complete=true}),/Dokumentprüfung/)
  assert.equal(complete,false)
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action='exit.exported'")).rows[0].n,0)
})

test('Ausstieg · Kontingent, Mehrfacheinheiten und Bezüge bleiben auch nach Stilllegung lesbar',pg,async t=>{
  const {pool,user,call,folder}=await setup(t)
  const base='/modules/psychotherapy'
  await call(base+'/install',{})
  await call(base+'/activate',{})
  const data=JSON.parse(readFileSync('docs/examples/psychotherapie.json','utf8'))
  const {token}=await call('/imports/preview',{data})
  const report:ImportReport=await call('/imports/commit',{data,token,confirmed:true})
  const person=report.items[0].targetId!
  const path=base+'/patients/'+person+'/entries'
  const quota=report.items[4].targetId
  await call(base+'/patients/'+person+'/quota-drafts/'+quota+'/session',
    {revision:0,values:{report:'Nur im geschützten Gesamtausstieg'}},'PUT')
  const final=await call(path,{formId:'report',values:{quota,date:'2025-03-20',kind:'Abschlussbericht',notes:'Nur ein Muster'}})
  await call(path,{formId:'close',values:{quota,date:'2025-03-20',kind:'Abgeschlossen',reason:'Vorzeitig',report:final.id}})
  await call(base+'/deactivate',{})
  const chart=await exportedChart(pool,user,folder,person)
  assert.equal(chart.module_drafts[0].draft.report,'Nur im geschützten Gesamtausstieg')
  assert.equal(chart.module_drafts[0].parent_id,quota)
  const children=chart.module_entries.filter((row:{values:{quota?:string}})=>row.values.quota===quota)
  assert.equal(children.length,6)
  assert.equal(children.find((r:{form_id:string})=>r.form_id==='close').values.report,final.id)
  assert.deepEqual(children.filter((r:{form_id:string})=>r.form_id==='session')
    .map((r:{values:{units:number}})=>r.values.units).sort(),[1,2])
})

async function exportedChart(pool:Awaited<ReturnType<typeof setup>>['pool'],user:{id:string},folder:string,person:string) {
  const lines:string[]=[]
  await exportData(pool,user.id,async message=>{lines.push(JSON.stringify(message))})
  const file=join(folder,'case.zip')
  const result=spawnSync('python3',['-B','-c',`import sys
sys.path.insert(0,'scripts')
from exit_export import package
with open(sys.argv[1],'xb') as f:
    package(sys.stdin.buffer,f)
`,file],{input:lines.join('\n')+'\n',encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  const receipt=read(file)
  return read(file,'--patient',person,'--sha256',receipt.sha256)
}

test('Ausstieg · Rechnung, Storno und Gegenbuchungen behalten Beträge und Leistungsbezug',pg,async t=>{
  const {pool,user,call,folder}=await setup(t)
  const base='/modules/billing'
  await call(base+'/install',{})
  await call(base+'/activate',{})
  const {id}=await call('/patients',{firstName:'Ina',lastName:'Übung',birthDate:'1999-02-01'})
  const prefix=base+'/patients/'+id
  const path=prefix+'/billing'
  const date=calendarDate()
  const values={code:'TEST',amount:1000,quantity:2,date}
  const {id:serviceId}=await call(prefix+'/entries',{formId:'service',values:{...values,scheme:'Sonstige'}})
  const {id:draftId}=await call(path,{action:'draft',input:{issuer:'Übung',issuerAddress:'Testweg 1',taxId:'TEST',
    recipient:'Rechnungsempfang',recipientAddress:'Übungsweg 2',terms:'Probe',due:date,taxRate:19,
    items:[{...values,scheme:'Privat',description:'Übungsposition',version:'Vertrag 1',serviceId}]}})
  const {id:invoiceId}=await call(path,{action:'issue',draftId,confirmed:true})
  const {id:paymentId}=await call(path,{action:'pay',invoiceId,date,amount:2380,method:'Bar'})
  await call(path,{action:'correct',invoiceId,paymentId,reason:'Fehlbuchung'})
  await call(path,{action:'cancel',invoiceId,reason:'Probe',confirmed:true})
  await call(base+'/deactivate',{})
  const {module_entries}=await exportedChart(pool,user,folder,id)
  assert.equal(module_entries.length,6)
  const invoice=module_entries.find((r:{id:string})=>r.id===invoiceId).values
  assert.equal(JSON.parse(invoice.data).items[0].serviceId,serviceId)
  assert.equal(invoice.total,2380)
  assert.equal(module_entries.find((r:{form_id:string})=>r.form_id==='cancellation').values.total,-2380)
  assert.equal(module_entries.find((r:{values:{kind:string}})=>r.values.kind==='Korrektur').values.corrects,paymentId)
})

test('Ausstieg · Schema 18 mit beantworteter Planfrage und freiem Portalfenster im unabhängigen Leser',pg,async t=>{
  const {pool,user,call,folder}=await setup(t)
  const mod='/modules/physiotherapy'
  await call(mod+'/install',{})
  await call(mod+'/activate',{})
  const {id}=await call('/patients',{firstName:'Ina',lastName:'Ausgang',birthDate:'1999-02-01'})
  const {id:other}=await call('/patients',{firstName:'Tim',lastName:'Kontrolle',birthDate:'2001-02-01'})
  const path=mod+'/patients/'+id
  const date=calendarDate()
  const {id:series}=await call(path+'/series',{title:'Übergabeprobe',prescribed:date,units:6,treatment:'Krankengymnastik'})
  const {id:planId}=await call(path+'/entries',{formId:'plan',values:{series,date,exercises:'Testkarte A'}})
  const endpoint=path+'/series/'+series+'/exercises'
  const {id:releaseId,code}=await call(endpoint,{action:'release',planId,previous:null,portal:true,expires:date,confirmed:true})
  const text='Telefonische Frage zur ursprünglichen Fassung'
  const answer='Im Testgespräch beantwortet'
  const {id:questionId}=await call(endpoint,{action:'feedback',kind:'question',releaseId,text,operation:randomUUID(),confirmed:true})
  await call(endpoint,{action:'answer',releaseId,questionId,text:answer,confirmed:true})
  const slot={userId:user.id,date:plusDays(date,7),start:'09:00',end:'09:30',room:'Raum 2',type:'Behandlung'}
  const {id:slotId}=await call('/portal-staff/slots',slot)
  await call(mod+'/deactivate',{})
  const {rows:[row]}=await pool.query("SELECT encrypted FROM extension_records WHERE id=$1 AND feature='exercises'",[releaseId])
  assert.ok(Buffer.isBuffer(row.encrypted) && row.encrypted.length>0)
  assert.ok(!row.encrypted.includes(text) && !row.encrypted.includes(answer))
  const original=readJson('extension/'+releaseId,row.encrypted)
  const chart=await exportedChart(pool,user,folder,id)
  const file=join(folder,'case.zip')
  const receipt=read(file)
  assert.equal(receipt.schema,18)
  const all=read(file,'--table','extension_records','--sha256',receipt.sha256)
  assert.equal(all.length,2)
  assert.ok(!JSON.stringify(all).includes(code))
  const window=all.find((r:{id:string})=>r.id===slotId)
  assert.equal(window.feature,'portal')
  assert.equal(window.patient_id,null)
  assert.deepEqual(window.data,{...slot,kind:'slot',state:'open'})
  const release=all.find((r:{id:string})=>r.id===releaseId)
  assert.equal(release.feature,'exercises')
  assert.equal(release.patient_id,id)
  assert.equal(release.revision,3)
  assert.deepEqual(release.data,original)
  assert.equal(release.data.planId,planId)
  assert.equal(release.data.seriesId,series)
  assert.equal(release.data.feedback.length,1)
  assert.equal(release.data.feedback[0].text,text)
  assert.equal(release.data.feedback[0].answer,answer)
  assert.equal(release.data.feedback[0].answeredBy,user.id)
  assert.deepEqual(chart.extension_records,[release])
  assert.deepEqual(read(file,'--patient',other,'--sha256',receipt.sha256).extension_records,[])
  assert.equal(chart.module_entries.find((r:{id:string})=>r.id===release.data.planId).values.exercises,'Testkarte A')
  assert.equal(chart.workflow_tasks.find((r:{id:string})=>r.id===release.data.feedback[0].id).done,true)
})

test('Ausstieg · Geschützter Dokumentbereich bleibt für den unabhängigen Leser erkennbar',pg,async t=>{
  const {pool,user,call,folder}=await setup(t)
  const {id}=await call('/patients',{firstName:'Eva',lastName:'Übung',birthDate:'1999-02-01'})
  const docs='/patients/'+id+'/documents'
  const doc=await call(docs+'?scope=confidential',samplePdf('Probe'))
  await call(docs+'/'+doc.id+'/review',{decision:'release',revision:1,confirmed:true,source:'Lokale Testdatei'})
  const chart=await exportedChart(pool,user,folder,id)
  assert.deepEqual(chart.chart_documents[0].source,{scope:'confidential',value:'Lokale Testdatei'})
})
