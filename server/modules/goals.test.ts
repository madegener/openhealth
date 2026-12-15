import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test,type TestContext} from 'node:test'
import {calendarDate,plusDays} from '../../shared/dates.js'
import {goalForms,goalSummaries} from '../../shared/goals.js'
import type {ImportReport} from '../../shared/import.js'
import {moduleManifest,type ModuleEntry,type ModuleInfo} from '../../shared/modules.js'
import type {User} from '../../shared/types.js'
import {syncAccess} from '../access.js'
import {transaction} from '../helpers.js'
import {testServer} from '../testing.js'
import {readCatalog} from './catalog.js'
import {dueGoals} from './goals.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const moduleId='occupational-therapy'
const base='/modules/'+moduleId
const manifest=readCatalog().get(moduleId)!
const date='2025-02-01'
const review='2025-02-10'
const assessmentData={title:'Büro',date,owner:'Team',request:'Material zuordnen',findings:'Zwei Teile fehlen.'}
const first={title:'Material auswählen',date,kind:'Erstziel',criterion:'Vier Materialien',reason:'Alltagsziel',review}
const sessionData={date,title:'Material sortieren',setting:'Praxis',course:'Zwei Teile vorhanden.',transfer:'Liste prüfen.'}
const evaluationData={date,outcome:'Teilweise erreicht',comparison:'Zwei Materialien',next:'Ziel prüfen.'}
const reportData={date,kind:'Zwischenbericht',owner:'Fachteam',summary:'Material fehlt.',handover:'Rückfrage'}

test('Zielverlauf · optionaler Rückverweis nur bei vollständigem Vertrag und expliziter Freigabe',()=>{
  assert.equal(manifest.goalSeries,true)
  assert.equal(moduleManifest.safeParse({...manifest,id:'eigene-ziele'}).success,true)
  for (const change of [{explicitAccess:undefined},{goalSeries:undefined},{forms:manifest.forms.slice(0,4)}]) {
    assert.equal(moduleManifest.safeParse({...manifest,...change}).success,false)
  }
  for (const id of ['previous','kind']) {
    const forms=structuredClone(manifest.forms)
    const field=forms.find(f=>f.id==='goal')!.fields.find(f=>f.id===id)!
    if (field.type==='reference') field.required=true
    if (field.type==='select') field.options.push('Unbekannt')
    assert.equal(moduleManifest.safeParse({...manifest,forms}).success,false)
  }
})

async function setup(t:TestContext,legacy=false) {
  const {url,login,pool}=await testServer(t)
  if (legacy) await transaction(pool,async db=>{
    const previous=JSON.parse(readFileSync('modules/occupational-therapy/1.0.0.json','utf8'))
    await db.query('INSERT INTO module_installations (id,manifest,active) VALUES ($1,$2,true)',[previous.id,previous])
    await syncAccess(db,false)
  })
  const headers=await login()
  const send=(path:string,body?:object,extra:Record<string,string>={})=>fetch(url+path,{
    method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json',...extra},body:JSON.stringify(body),
  })
  async function api(path:string,body?:object,status=200,extra?:Record<string,string>) {
    const response=await send(path,body,extra)
    const data=response.status===204?null:await response.json()
    assert.equal(response.status,status,path+' '+JSON.stringify(data))
    return data
  }
  if (!legacy) {
    await api(base+'/install',{})
    await api(base+'/activate',{})
  }
  const patient=await api('/patients',{firstName:'Filiz',lastName:'Zielprobe',birthDate:'1974-04-04'},201)
  const path='/patients/'+patient.id
  const entries=base+path+'/entries'
  const save=(formId:string,values:object,status=201,extra?:Record<string,string>)=>api(entries,{formId,values},status,extra)
  const summaries=async()=>goalSummaries(await api(entries))
  const {user}:{user:User}=await api('/me')
  const due=(scope:string[]|null=null,day=review)=>transaction(pool,db=>dueGoals(db,user,scope,day))
  async function account(permissions:string[]) {
    const {id}=await api('/roles',{name:'Rolle '+randomUUID(),permissions},201)
    const keycloakId=randomUUID()
    await api('/users',{name:'Zielprobe',keycloakId,email:keycloakId+'@example.invalid',roles:[id]},201)
    return login(keycloakId)
  }
  return {api,send,save,path,patient,entries,due,summaries,account}
}

test('Zielverlauf · identische Erstziele, Termine und konkurrierende Nachfolger bleiben eindeutig',pg,async t=>{
  const {save,send,api,entries,summaries,patient,due}=await setup(t)
  const {id:assessment}=await save('assessment',assessmentData)
  const {id:other}=await save('assessment',assessmentData)
  await save('goal',{...first,assessment,date:'2025-01-31'},400)
  await save('goal',{...first,assessment,review:'2025-01-31'},400)
  const {id:previous}=await save('goal',{...first,assessment})
  const {id:parallel}=await save('goal',{...first,assessment,review:'2099-12-01'})
  const next={...first,assessment,kind:'Zieländerung',previous,criterion:'Zwei Materialien',review:'2025-03-01'}
  await save('goal',{...first,assessment,previous},400)
  await save('goal',{...next,previous:undefined},400)
  await save('goal',{...next,assessment:other},400)
  await save('goal',next,409)
  assert.deepEqual(await due(null,date),[])
  assert.deepEqual(await due([patient.id]),[{moduleId,goalId:previous,patientId:patient.id,review}])
  assert.deepEqual(await due([randomUUID()]),[])
  assert.deepEqual(await due([]),[])
  const reminder=await api('/today/evaluation/'+previous)
  assert.equal(reminder.patient.id,patient.id)
  assert.equal(reminder.reference,previous)
  assert.ok(!JSON.stringify(reminder).includes(first.title))
  const session=await save('session',{...sessionData,goal:previous})
  await save('session',{...sessionData,date:plusDays(calendarDate(),1),goal:previous},400)
  await save('evaluation',{...evaluationData,session:session.id,date:'2025-02-03'})
  assert.deepEqual(await due(),[])
  await api('/today/evaluation/'+previous,undefined,404)
  await save('goal',next,400)
  const proposals=['Zieländerung','Folgeziel'].map(kind=>({formId:'goal',values:{...next,kind,date:'2025-02-04'}}))
  const results=await Promise.all(proposals.map(input=>send(entries,input)))
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409])
  const winner=await results.find(r=>r.ok)!.json()
  const states=await summaries()
  assert.equal(states.length,3)
  assert.equal(states.find(s=>s.goal.id===previous)?.successor?.id,winner.id)
  assert.equal(states.find(s=>s.goal.id===parallel)?.closed,false)
  assert.equal(states.find(s=>s.goal.id===winner.id)?.previous?.id,previous)
  assert.deepEqual(await due(null,next.review),[{moduleId,goalId:winner.id,patientId:patient.id,review:next.review}])
  await save('session',{...sessionData,goal:previous},409)
  await save('evaluation',{...evaluationData,session:session.id},409)
})

test('Zielverlauf · jüngste Maßnahme und jüngster Abgleich bestimmen Bericht und Abschluss',pg,async t=>{
  const {save,summaries,due}=await setup(t)
  const {id:assessment}=await save('assessment',assessmentData)
  for (const kind of ['Abschlussbericht','Abbruchbericht']) {
    const {id:goal}=await save('goal',{...first,assessment})
    const firstSession=await save('session',{...sessionData,goal})
    const early=await save('evaluation',{...evaluationData,session:firstSession.id})
    await save('report',{...reportData,evaluation:early.id})
    const {id:session}=await save('session',{...sessionData,goal})
    assert.equal((await due())[0].goalId,goal)
    await save('evaluation',{...evaluationData,session:firstSession.id},409)
    await save('report',{...reportData,evaluation:early.id,kind},409)
    await save('goal',{...first,kind:'Folgeziel',assessment,previous:goal},409)
    const stale=await save('evaluation',{...evaluationData,session})
    const {id:evaluation}=await save('evaluation',{...evaluationData,session,outcome:'Erreicht'})
    await save('report',{...reportData,evaluation:stale.id,kind},409)
    const replay={'Idempotency-Key':randomUUID()}
    const report={...reportData,evaluation,kind}
    const saved=await save('report',report,201,replay)
    assert.deepEqual(await save('report',report,201,replay),saved)
    await save('report',report,409)
    await save('session',{...sessionData,goal},409)
    await save('goal',{...first,kind:'Folgeziel',assessment,previous:goal},409)
    const current=(await summaries()).find(s=>s.goal.id===goal)!
    assert.equal(current.latestReport?.id,saved.id)
    assert.equal(current.status,kind==='Abbruchbericht'?'stopped':'completed')
    assert.deepEqual(await due(),[])
  }
})

test('Zielverlauf · Teilrechte, Fälligkeit, Nachtrag, Deaktivierung und erneute Freigabe',pg,async t=>{
  const {api,save,path,account,due,entries}=await setup(t)
  const reads=goalForms.map(id=>moduleId+'.'+id+'.read')
  const limited=await account([moduleId+'.assessment.write',moduleId+'.evaluation.write',moduleId+'.goal.write'])
  const reader=await account(reads)
  const writer=await account([...reads,moduleId+'.evaluation.write'])
  const {id:assessment}=await save('assessment',assessmentData,201,limited)
  await save('goal',{...first,assessment},403,limited)
  const {id:goal}=await save('goal',{...first,assessment})
  const {id:session}=await save('session',{...sessionData,goal})
  const current='/today/evaluation/'+goal
  for (const account of [reader,limited]) {
    const list=await api('/today',undefined,200,account)
    assert.deepEqual(list.failed,[])
    assert.deepEqual(list.items,[])
    await api(current,undefined,404,account)
    await save('evaluation',{...evaluationData,session},403,account)
  }
  // The account can amend assessments, so the lookup conceals the other entries.
  await api(path+'/amendments',{moduleId,entryId:goal,kind:'addendum',reason:'Probe',content:'Zusatz'},404,limited)
  assert.deepEqual(await api(path+'/amendments?moduleId='+moduleId),[])
  assert.equal((await api(current,undefined,200,writer)).reference,goal)
  await api(base+'/deactivate',{})
  assert.deepEqual(await due(),[])
  await api(current,undefined,404,writer)
  await api(entries,undefined,409,writer)
  await api(base+'/activate',{})
  assert.equal((await api(current,undefined,200,writer)).reference,goal)
  await save('evaluation',{...evaluationData,session},201,writer)
  await api(current,undefined,404,writer)
})

test('Zielverlauf · Aktualisierung 1.0 auf 1.1 behält ungeklärte Altziele und bestehende Rollen',pg,async t=>{
  const {api,save,entries,due,summaries,account}=await setup(t,true)
  const partial=await account([moduleId+'.goal.write'])
  const {id:assessment}=await save('assessment',assessmentData)
  const old=await save('goal',{...first,assessment},201,partial)
  const changed=await save('goal',{...first,assessment,kind:'Zieländerung'},201,partial)
  const before=await api(entries)
  assert.deepEqual(await due(),[])
  const installed=(await api('/modules') as ModuleInfo[]).find(m=>m.id===moduleId)!
  assert.equal(installed.upgrade?.goalSeries,true)
  await api(base+'/upgrade',{from:'1.0.0',version:'1.1.0',confirmed:true},204)
  assert.deepEqual(await api(entries),before)
  const states=await summaries()
  assert.equal(states.find(s=>s.goal.id===old.id)?.successor,undefined)
  const legacy=states.find(s=>s.goal.id===changed.id)!
  assert.equal(legacy.legacy,true)
  assert.equal(legacy.previous,undefined)
  assert.equal((await due()).length,2)
  await save('goal',{...first,assessment,kind:'Zieländerung'},400)
  await save('goal',{...first,assessment},403,partial)
})

test('Zielverlauf · Import prüft Vorgänger, Duplikate und eindeutige Kette bei Filiz',pg,async t=>{
  const {api}=await setup(t)
  const data=JSON.parse(readFileSync('docs/examples/occupational-therapy.json','utf8'))
  const clone=structuredClone(data)
  const row=clone.records.find((r:{key:string})=>r.key==='F3-goal-17')
  delete row.values.previous
  const invalid:ImportReport=await api('/imports/preview',{data:clone})
  assert.equal(invalid.items.find(i=>i.key===row.key)?.status,'error')
  row.values.previous='F3-goal-14'
  clone.records.push({...row,key:'F3-duplicate'})
  const duplicate:ImportReport=await api('/imports/preview',{data:clone})
  assert.equal(duplicate.items.at(-1)?.status,'error')
  const preview:ImportReport=await api('/imports/preview',{data})
  assert.deepEqual(preview.items.filter(i=>i.status!=='ready'),[])
  const report:ImportReport=await api('/imports/commit',{data,token:preview.token,confirmed:true})
  const id=(key:string)=>report.items.find(i=>i.key===key)!.targetId!
  const entries:ModuleEntry[]=await api(base+'/patients/'+id('F3')+'/entries')
  const [changed,original]=goalSummaries(entries)
  assert.equal(original.goal.id,id('F3-goal-14'))
  assert.equal(original.successor?.id,id('F3-goal-17'))
  assert.equal(changed.previous?.id,original.goal.id)
  assert.equal(changed.status,'completed')
  assert.equal(changed.legacy,false)
  const repeat:ImportReport=await api('/imports/preview',{data})
  assert.deepEqual(repeat.items.filter(i=>i.status!=='existing'),[])
})
