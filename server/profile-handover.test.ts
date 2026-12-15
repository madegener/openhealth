import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {withLab,restorePractice,type Lab} from './recovery-fixture.js'
import {asDraft,prepare} from '../shared/form-builder.js'
import {formPermission,type ModuleInfo,type ModuleManifest,type ModuleEntry} from '../shared/modules.js'
import {initialPractice,type Workflow} from '../shared/practice.js'
import type {PracticeProfile,ProfilePreview,ProfileSource} from '../shared/profiles.js'
import type {SeriesState,WorkItem} from '../shared/series.js'
import type {Appointment,User} from '../shared/types.js'
import {testProvider} from './test-provider.js'
import {testServer} from './testing.js'
import {exportData} from './exit.js'

const recovery=process.env.OPENHEALTH_TEST_PROFILE_RECOVERY==='1'
const pg={skip:!recovery && !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const physio='/modules/physiotherapy'
const appointment='/appointments'
const formPath=(moduleId:string,patientId:string)=>'/modules/'+moduleId+'/patients/'+patientId

// Synthetic logins and isolated schemas. No Keycloak or practice equipment.
async function practice(t:TestContext,site:string) {
  const identity={...testProvider,adminSub:randomUUID(),issuer:'https://'+site+'.example.invalid/realms/test'}
  const {url,login,pool}=await testServer(t,false,identity)
  const headers=await login()
  function client(session:Record<string,string>) {
    return async (path:string,body?:object,status=body?201:200,method=body?'POST':'GET')=>{
      const response=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
      const result=response.status===204?undefined:await response.json()
      assert.equal(response.status,status,site+' '+method+' '+path+' '+JSON.stringify(result))
      return result
    }
  }
  const owner=client(headers)
  const director:User=(await owner('/me')).user
  const room='Laborraum '+site
  async function member(role:'reception'|'practitioner',coverageOnly=false) {
    const keycloakId=randomUUID()
    const user:User=await owner('/users',{keycloakId,name:site+' '+(coverageOnly?'Vertretung':role),
      email:keycloakId+'@example.invalid',role,coverageOnly})
    const signIn=async()=>client(await login(keycloakId))
    return {user,signIn}
  }
  return {pool,site,room,owner,headers,client,director,member,identity}
}
type Site=Awaited<ReturnType<typeof practice>>

async function runCase(site:Site,form:ModuleManifest,activateRule:boolean) {
  const {owner,room}=site
  const reception=await site.member('reception')
  const treatment=await site.member('practitioner')
  const cover=await site.member('practitioner',true)
  const desk=await reception.signIn()
  const clinician=await treatment.signIn()
  const rules:Workflow[]=await owner('/workflows')
  assert.equal(rules.length,2)
  assert.ok(rules.every(r=>!r.active))
  if(activateRule) {
    const {id,...paused}=rules.find(r=>r.event==='appointment.cancelled')!
    assert.equal(paused.assignee,null)
    await owner('/workflows/'+id,{...paused,active:true,assignee:reception.user.id},200,'PUT')
    assert.equal((await owner('/workflows')).filter((r:Workflow)=>r.active).length,1)
  }

  const patient=await desk('/patients',{firstName:'Maja',lastName:'Übungsfall '+site.site,birthDate:'1999-02-02'})
  const prefix='/patients/'+patient.id
  const chart=physio+prefix
  const local=formPath(form.id,patient.id)
  const answer=await owner(local+'/entries',{formId:'entry',values:{field1:'Antwort '+site.site}})
  await clinician(local+'/entries',undefined,403)
  const series={title:'Verordnung A',prescribed:'2020-03-01',units:6,treatment:'Krankengymnastik'}
  const control=await desk(chart+'/series',{...series,title:'Kontrollserie B',units:3})
  const main=await desk(chart+'/series',series)
  const work=async(id:string)=>(await owner(physio+'/worklist') as WorkItem[]).find(w=>w.seriesId===id)!
  const untouched=await work(control.id)
  const slot={seriesId:main.id,userId:treatment.user.id,patientId:patient.id,date:'2020-03-02',room,
    type:'Behandlung',start:'10:00',end:'10:30'}
  const booked:Appointment[]=await desk(appointment+'/repeat',{...slot,count:6,intervalWeeks:1})
  assert.equal(booked.length,6)
  const evidence=(a:Appointment)=>({formId:'session',values:{series:main.id,date:a.date,appointment:a.id,
    appointmentRevision:a.revision,evidence:'Bestätigt',goal:'Testziel',notes:'Synthetischer Verlauf '+site.site,exercises:'Aufgabe eins'}})
  await clinician(chart+'/entries',evidence(booked[0]))
  const cancelled=booked[1]
  await desk(appointment+'/'+cancelled.id+'/cancel',{revision:1,reason:'Termin verschoben'},200)
  const replacement:Appointment=await desk(appointment,{...slot,userId:cover.user.id,date:cancelled.date,replacesId:cancelled.id})
  const tasks=await desk('/tasks')
  assert.equal(tasks.length,activateRule?1:0)
  if(activateRule) {
    assert.equal(tasks[0].patientId,patient.id)
    assert.equal(tasks[0].title,'Empfang prüft Ersatz in '+room)
    await desk('/tasks/'+tasks[0].id,{done:true},204,'PATCH')
  }

  const grants='/coverage/'+cover.user.id+'/grants'
  await (await cover.signIn())(chart+'/series',undefined,404)
  const grant=await owner(grants,{patientId:patient.id,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+300000)})
  const substitute=await cover.signIn()
  const entry=await substitute(chart+'/entries',evidence(replacement))
  assert.equal(entry.authorId,cover.user.id)
  const amendment=await substitute(prefix+'/amendments',{moduleId:'physiotherapy',entryId:entry.id,
    kind:'addendum',reason:'Ergänzung der Übung',content:'Aufgabe zwei '+site.site})
  await owner(grants+'/'+grant.id,undefined,204,'DELETE')
  await substitute(chart+'/series',undefined,401)
  await (await cover.signIn())(chart+'/series',undefined,404)

  const save=(formId:string,values:object)=>clinician(chart+'/entries',{formId,values:{series:main.id,...values}})
  await save('plan',{date:slot.date,frequency:'Probewert',exercises:'Testplan'})
  await save('interim',{date:replacement.date,notes:'Zwischenbefund'})
  for(const a of booked.slice(2)) await clinician(chart+'/entries',evidence(a))
  const report=await save('report',{date:'2020-05-01',notes:'Bericht '+site.site})
  await save('close',{kind:'Abgeschlossen',checked:6,report:report.id})
  const state:SeriesState=await clinician(chart+'/series')
  assert.equal(state.entries.find(e=>e.id===entry.id)?.values.exercises,'Aufgabe eins')
  assert.deepEqual(await work(control.id),untouched)
  assert.equal(untouched.units,3)
  assert.ok(state.appointments.every(a=>a.seriesId===main.id && a.room===room))
  assert.equal(state.appointments.find(a=>a.id===replacement.id)?.replacesId,cancelled.id)
  const {status,confirmed,missing,planned,extra}=await work(main.id)
  const result={status,confirmed,missing,planned,extra,cancelled:state.appointments.filter(a=>a.cancelledAt).length,
    completed:state.appointments.filter(a=>a.status==='completed' && a.locked).length}
  assert.deepEqual(result,{status:'Abgeschlossen',confirmed:6,missing:0,planned:0,extra:0,cancelled:1,completed:6})
  return {patient,answer,chart,entry,amendment,report,replacement,cancelled,result}
}

async function checkExit(t:TestContext,target:Site,local:Awaited<ReturnType<typeof runCase>>,excluded:string[]) {
  const folder=mkdtempSync(join(tmpdir(),'oh-profile-handover-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  const lines:string[]=[]
  await exportData(target.pool,target.director.id,async row=>{lines.push(JSON.stringify(row))})
  const wire=lines.join('\n')+'\n'
  for(const marker of excluded) assert.ok(!wire.includes(marker),'Fremddaten im Zielausstieg')
  const path=join(folder,'target.zip')
  const packed=spawnSync('python3',['-B','-c',`import sys
sys.path.insert(0,'scripts')
from exit_export import package
with open(sys.argv[1],'xb') as f:
    package(sys.stdin.buffer,f)
`,path],{input:wire,encoding:'utf8'})
  assert.equal(packed.status,0,packed.stderr)
  const sha256=createHash('sha256').update(readFileSync(path)).digest('hex')
  const read=(...args:string[])=>{
    const response=spawnSync('python3',['-I','-B',resolve('scripts/exit_reader.py'),path,'--sha256',sha256,...args],{encoding:'utf8'})
    assert.equal(response.status,0,response.stderr)
    return JSON.parse(response.stdout)
  }
  const record=read('--patient',local.patient.id)
  assert.equal(record.patients[0].details.lastName,local.patient.lastName)
  assert.equal(record.workflow_tasks.length,1)
  assert.equal(record.workflow_tasks[0].done,true)
  const replacement=record.appointments.find((a:{id:string})=>a.id===local.replacement.id)
  assert.equal(replacement.replaces_id,local.cancelled.id)
  assert.equal(replacement.treatment_entry_id,local.entry.id)
  assert.equal(record.amendments[0].module_entry_id,local.entry.id)
  assert.equal(record.amendments[0].amendment.content,'Aufgabe zwei '+target.site)
  assert.equal(record.module_entries.filter((row:{form_id:string})=>row.form_id==='session').length,6)
  assert.equal(record.module_entries.find((row:{id:string})=>row.id===local.report.id).values.notes,'Bericht '+target.site)
  const installed=read('--table','module_installations')
  assert.equal(installed.length,3)
  assert.ok(installed.every((m:{active:boolean})=>!m.active))
}

test('Zielbild 2.0 im Labor · Profilübergabe, lokales Team, Physiotherapiefall, Archiv und unabhängiger Ausstiegsleser',pg,async t=>{
  if (!recovery) return handover(t)
  await withLab(t,handover)
})

async function handover(t:TestContext,lab?:Lab) {
  const first=await practice(t,'nord')
  const second=await practice(t,'sued')
  for(const site of [first,second]) {
    const locations=[{name:site.site,address:'Testadresse '+site.site,rooms:[site.room]}]
    const templates=site===first?[{name:'Probe',text:'{{Rolle}} · {{Raum}}'}]:[]
    await site.owner('/practice',{...initialPractice,locations,templates},200,'PUT')
  }
  await first.owner(physio+'/install',{},200)
  await first.owner(physio+'/activate',{},200)
  const form:ModuleManifest=(await first.owner('/ai/blueprint',{kind:'form',mode:'pattern',
    description:'Formular für Ankunft mit Anliegen*'},200)).manifest
  await first.owner('/modules/import',form)
  await first.owner('/modules/'+form.id+'/activate',{},200)
  for(const event of ['appointment.cancelled','patient.created']) {
    await first.owner('/workflows/new',{event,name:event,title:'{{Rolle}} prüft Ersatz in {{Raum}}',
      active:false,assignee:first.director.id,delay:1},201,'PUT')
  }
  const original=await runCase(first,form,false)
  const accounts:User[]=await first.owner('/users')
  const excluded=[...accounts.map(u=>u.id),original.patient.id,original.patient.lastName,original.answer.id,
    original.entry.id,'Testadresse nord',first.room,'Antwort nord','Synthetischer Verlauf nord']
  const choices:ProfileSource[]=await first.owner('/profiles')
  const reviewed=choices.filter(({item})=>item.kind==='module'?item.id==='physiotherapy':
    item.kind==='form'?item.manifest.id===form.id:item.kind==='template'?item.name==='Probe':item.delay===1).map(s=>s.id)
  assert.equal(reviewed.length,5)
  const profile:PracticeProfile=await first.owner('/profiles/export',{reviewed},200)
  for(const marker of excluded) assert.ok(!JSON.stringify(profile).includes(marker),'Fremddaten im Profil')
  const mapping={room:second.room,role:'reception'}
  const preview:ProfilePreview=await second.owner('/profiles/preview',{profile,mapping},200)
  assert.ok(preview.token && preview.rows.every(r=>r.status==='new'))
  assert.match(preview.rows.find((_,i)=>profile.items[i].kind==='module')!.detail,/entries:read.*entries:write/)
  await second.owner('/profiles/commit',{profile,mapping,token:preview.token,confirmed:true},200)
  assert.deepEqual((await second.owner('/practice')).templates,[{name:'Probe',text:'Empfang · '+second.room}])
  assert.deepEqual(await second.owner('/patients'),[])
  assert.deepEqual((await second.owner('/users') as User[]).map(u=>u.id),[second.director.id])
  assert.equal((await second.client(first.headers)('/me')).user,null)
  await second.client(first.headers)('/patients',undefined,401)
  await second.owner('/patients/'+original.patient.id,undefined,404)
  const modules:ModuleInfo[]=await second.owner('/modules')
  assert.equal(modules.filter(m=>m.installed && !m.active).length,2)
  await second.owner(physio+'/activate',{},200)
  await second.owner('/modules/'+form.id+'/activate',{},200)
  const local=await runCase(second,form,true)
  assert.deepEqual(local.result,original.result)
  assert.notEqual(local.patient.id,original.patient.id)
  await first.owner('/patients/'+local.patient.id,undefined,404)
  assert.deepEqual(await first.owner('/tasks'),[])

  // A local successor has its own form permissions. The old answer must
  // retain its exact label, including while both versions are inactive.
  const draft=asDraft(form,modules.map(m=>m.id))
  draft.forms[0].fields[0].label='Neue Frage'
  const {manifest:next}=prepare(draft,form)
  const inspected=await second.owner('/modules/preview?inspection=true',next,200)
  assert.equal(inspected.inspection.blocked,undefined)
  const permission=formPermission(next.id,'entry','read')
  const granted=async()=>(await second.owner('/me')).user.permissions.includes(permission)
  assert.equal(await granted(),false)
  await second.owner('/modules/import',inspected.manifest)
  assert.equal(await granted(),true)
  await second.owner('/modules/'+next.id+'/activate',{},200)
  const newer=await second.owner(formPath(next.id,local.patient.id)+'/entries',{formId:'entry',values:{field1:'Zweite Antwort'}})
  for(const [manifest,answer] of [[form,local.answer],[next,newer]] as const) {
    const path=formPath(manifest.id,local.patient.id)
    assert.deepEqual(await second.owner(path+'/entries'),[answer])
    await second.owner('/modules/'+manifest.id+'/deactivate',{},200)
    const archived=await second.owner(path+'/archive?purpose=review')
    assert.deepEqual(archived.manifest.forms,manifest.forms)
    assert.deepEqual(archived.entries,[answer])
  }
  await second.owner(physio+'/deactivate',{},200)
  const archive=await second.owner(local.chart+'/archive?purpose=review')
  assert.equal(archive.entries.filter((entry:ModuleEntry)=>entry.formId==='session').length,6)
  assert.deepEqual(archive.amendments,[local.amendment])
  await checkExit(t,second,local,excluded)
  if (lab) await restorePractice(lab,second,pool=>checkExit(t,{...second,pool},local,excluded))
}
