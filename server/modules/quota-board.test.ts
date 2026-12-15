import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {calendarDate, plusDays} from '../../shared/dates.js'
import {quotaAdminForms, quotaClinicalForms} from '../../shared/quota.js'
import {quotaClinicalFilters, type QuotaBoard} from '../../shared/quota-board.js'
import type {PatientSummary, User} from '../../shared/types.js'
import {syncAccess} from '../access.js'
import {verifyAudit} from '../audit-chain.js'
import {snapshotTransaction, transaction} from '../helpers.js'
import {insertPatient} from '../patients.js'
import {testServer} from '../testing.js'
import {insertModuleEntry} from './entries.js'

const pg = {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const base = '/modules/psychotherapy'
const path = base+'/quota-board'
const date = '2025-01-03'
const today = calendarDate()
const yesterday = plusDays(today,-1)
const tomorrow = plusDays(today,1)
const office = quotaAdminForms.map(id=>'psychotherapy.'+id+'.read')
const clinical = [...office,...quotaClinicalForms.map(id=>'psychotherapy.'+id+'.read')]
const old = (version:string)=>JSON.parse(readFileSync('modules/psychotherapy/'+version+'.json','utf8'))

async function setup(t:TestContext,legacy=false) {
  const {pool,url,login} = await testServer(t)
  async function client(sub?:string) {
    const session = await login(sub)
    return async (route:string, status=200, body?:object, method=body?'POST':'GET')=>{
      const response = await fetch(url+route,{method,headers:{...session,'Content-Type':'application/json'},
        body:JSON.stringify(body)})
      assert.equal(response.status,status,method+' '+route+' ('+response.status+')')
      return status===204 ? undefined : response.json()
    }
  }
  const owner = await client()
  if (legacy) {
    await transaction(pool,async db=>{
      await db.query('INSERT INTO module_installations (id,manifest,active) VALUES ($1,$2,true)',
        ['psychotherapy',old('1.0.0')])
      await syncAccess(db,false)
    })
  } else {
    await owner(base+'/install',200,{})
    await owner(base+'/activate',200,{})
  }
  async function patient(firstName:string):Promise<PatientSummary> {
    const {id} = await owner('/patients',201,{firstName,lastName:'Übungsfall',birthDate:'1999-02-01',
      phone:'099912345',insurance:'Geheime Kasse'})
    return {id,firstName,lastName:'Übungsfall',birthDate:'1999-02-01'}
  }
  async function member(name:string,permissions:string[],scope:object={}) {
    const role = await owner('/roles',201,{name,permissions})
    const keycloakId = randomUUID()
    const {id} = await owner('/users',201,{name,email:keycloakId+'@example.invalid',keycloakId,roles:[role.id],...scope})
    return {id,role:role.id,call:await client(keycloakId),again:()=>client(keycloakId)}
  }
  const save = (patient:PatientSummary,formId:string,values:object,module=base)=>
    owner(module+'/patients/'+patient.id+'/entries',201,{formId,values:{date,...values}})
  const list = (suffix=''):Promise<QuotaBoard>=>owner(path+suffix)
  return {url,pool,owner,patient,member,save,list}
}

test('Kontingentliste · Verwaltungsantwort bleibt bei klinischen Änderungen bytegleich',pg,async t=>{
  const {owner,patient,member,save,list,pool} = await setup(t)
  const {call} = await member('Verwaltung',office)
  const partial = await member('Teilrechte',[...office,'psychotherapy.session.read'])
  const p = await patient('Emil')
  const {id:application} = await save(p,'applications',{name:'Antrag A',stage:'Bewilligt',notes:'Privatnotiz'})
  const {id:quota} = await save(p,'quota',{application,units:2,name:'Eigenes Kontingent',reviewOn:today})
  await save(p,'adjustment',{quota,delta:1,reason:'Privatvermerk'})
  const before = await call(path)
  assert.deepEqual(before,{
    today,clinical:false,offset:0,total:1,counts:{all:1,due:1,today:1,pending:0,approved:0,rejected:0},
    items:[{patient:p,rootId:application,stage:'Bewilligt',name:'Antrag A',date,quotaId:quota,approved:3,reviewOn:today}],
  })
  for (const filter of quotaClinicalFilters) {
    await call(path+'?filter='+filter,403)
    await partial.call(path+'/search',403,{filter})
  }
  await save(p,'session',{quota,units:2,report:'Nur klinisch'})
  assert.equal((await list('?filter=low')).items[0].remaining,1)
  await save(p,'report',{quota,kind:'Abschlussbericht',notes:'Geheimtext'})
  const sessionDay = plusDays(date,1)
  await save(p,'session',{quota,date:sessionDay,report:'Nur klinisch'})
  const exhausted = await list('?filter=report')
  assert.equal(exhausted.total,1)
  assert.deepEqual(exhausted.items[0],{...before.items[0],used:3,remaining:0,sessions:2,status:'Offen',reportDue:true})
  const {id:report} = await save(p,'report',{quota,kind:'Abschlussbericht',date:sessionDay,notes:'Geheimtext'})
  assert.equal((await list()).counts.report,0)
  await save(p,'close',{quota,kind:'Abgeschlossen',date:sessionDay,report})
  const closed = await list('?filter=closed')
  assert.equal(closed.items[0].status,'Abgeschlossen')
  assert.equal(closed.items[0].reviewOn,undefined)
  assert.equal(closed.counts.open,0)
  assert.equal(closed.counts.low,0)
  assert.equal(closed.counts.due,0)
  assert.doesNotMatch(JSON.stringify(closed),/Privat|Geheim|klinisch|author|2025-01-04|099912345/)
  assert.equal(JSON.stringify(await call(path)),JSON.stringify(before))
  assert.deepEqual(await partial.call(path+'?filter=today'),before)
  assert.deepEqual(await call(path+'/search',200,{q:'EMIL Antrag'}),before)
  for (const q of ['Privatnotiz','Geheimtext','Nur klinisch',sessionDay,'099912345']) {
    const result = await call(path+'/search',200,{q})
    assert.equal(result.total,0)
    assert.equal(result.counts.all,0)
  }
  const {rows} = await pool.query("SELECT action,entity_id,patient_id FROM audit_log WHERE action LIKE 'quota.board.%'")
  assert.deepEqual(new Set(rows.map(r=>r.action)),new Set(['quota.board.viewed','quota.board.clinical.viewed']))
  assert.ok(rows.every(row=>row.entity_id==='psychotherapy' && row.patient_id===null))
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
  await owner(base+'/deactivate',200,{})
  await call(path,409)
})

test('Kontingentliste · Abbruch ohne Bericht ändert keine Verwaltungsseite oder Wiedervorlage',pg,async t=>{
  const {patient,member,save,list} = await setup(t)
  const {call} = await member('Antragsstelle',office)
  const p = await patient('Lena')
  const {id:application} = await save(p,'applications',{name:'Probe',stage:'Bewilligt'})
  const {id:quota} = await save(p,'quota',{application,units:2,name:'Reihe',reviewOn:yesterday})
  await save(p,'applications',{name:'Probe',stage:'Eingereicht',followUp:today})
  const pages = async()=>Promise.all([
    call(path+'?limit=1'),call(path+'?limit=1&offset=1'),call(path+'?filter=due'),
    call(path+'/search',200,{q:'Probe',filter:'today'}),
  ])
  const before = await pages()
  assert.equal(before[0].items[0].rootId,application)
  assert.equal(before[2].total,2)
  await save(p,'close',{quota,kind:'Abgebrochen',reason:'Synthetischer Ausnahmefall'})
  const result = await list('?filter=closed')
  assert.equal(result.total,1)
  assert.equal(result.items[0].status,'Abgebrochen')
  assert.equal(result.items[0].reportDue,false)
  assert.equal(result.items[0].reviewOn,undefined)
  assert.equal(result.counts.due,1)
  assert.equal(result.counts.low,0)
  assert.equal(result.counts.report,0)
  assert.deepEqual(await pages(),before)
})

test('Kontingentliste · jüngster Antragsstand, Wiedervorlage, Filter, Berechtigungsentzug und Eingabegrenzen',pg,async t=>{
  const {owner,patient,member,save,list,url} = await setup(t)
  const p = await patient('Alina')
  const {id:application} = await save(p,'applications',{stage:'In Vorbereitung',name:'Nord',followUp:yesterday})
  assert.equal((await list('?filter=due')).total,1)
  await save(p,'decision',{application,stage:'Eingereicht',date:plusDays(date,1),followUp:tomorrow})
  assert.equal((await list('?filter=due')).total,0)
  const pending = await list('?filter=pending')
  assert.equal(pending.items[0].followUp,tomorrow)
  assert.equal(pending.items[0].date,plusDays(date,1))
  await save(p,'decision',{application,stage:'Abgelehnt',date:plusDays(date,2)})
  const second = await save(p,'applications',{stage:'In Vorbereitung',name:'Nord',followUp:today})
  await save(p,'decision',{application:second.id,stage:'Eingereicht'})
  await save(p,'applications',{stage:'Bewilligt',name:'Nord'})
  await save(p,'applications',{stage:'Eingereicht',name:'Süd',followUp:yesterday})
  const {call,role,again} = await member('Büro',office)
  const all = await call(path)
  assert.equal(all.items[0].name,'Süd')
  assert.deepEqual(all.counts,{all:4,due:1,today:0,pending:2,approved:1,rejected:1})
  assert.deepEqual((await call(path+'?offset=1&limit=2')).items,all.items.slice(1,3))
  const result = await call(path+'/search',200,{q:'ubungsfall nord',filter:'rejected',limit:1})
  assert.deepEqual(result.counts,{all:3,due:0,today:0,pending:1,approved:1,rejected:1})
  assert.equal(result.items[0].rootId,application)
  assert.equal(result.items[0].followUp,undefined)
  assert.equal(result.total,1)
  const invalid = await call(path+'/search',400,{q:'Privat'.repeat(20)})
  assert.doesNotMatch(JSON.stringify(invalid),/Privat/)
  for (const suffix of ['?limit=101','?offset=-1','?sort=used','?filter=unknown','?q=Test']) await call(path+suffix,400)
  assert.equal((await fetch(url+path)).status,401)
  await owner('/roles/'+role,200,{permissions:office.slice(0,-1)},'PATCH')
  await call(path,401)
  await (await again())(path,403)
})

test('Kontingentliste · Vertretung und Behandlungsteam sehen nur zugeordnete Fälle und Zähler',pg,async t=>{
  const {owner,patient,member,save} = await setup(t)
  const p = await patient('Eins')
  const other = await patient('Zwei')
  await save(p,'applications',{name:'Sichtbar',stage:'Eingereicht',followUp:today})
  await save(other,'applications',{name:'Fremder Fall',stage:'Eingereicht',followUp:yesterday})
  for (const teamOnly of [false,true]) {
    const user = await member(teamOnly?'Team':'Vertretung',teamOnly?clinical:office,{teamOnly,coverageOnly:!teamOnly})
    assert.equal((await user.call(path)).counts.all,0)
    const control = teamOnly ? '/treatment/'+user.id+'/assignments' : '/coverage/'+user.id+'/grants'
    const times = teamOnly ? {} : {startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000)}
    const {id} = await owner(control,201,{patientId:p.id,...times})
    await user.call(path,401)
    const active = await user.again()
    const board = await active(path+'?filter=due')
    assert.equal(board.clinical,teamOnly)
    assert.deepEqual(board.items.map((row:{patient:PatientSummary})=>row.patient),[p])
    assert.equal(board.counts.all,1)
    assert.equal(board.counts.due,1)
    assert.equal((await active(path+'/search',200,{q:'Zwei'})).total,0)
    await owner(control+'/'+id,204,undefined,'DELETE')
    await active(path,401)
    assert.equal((await (await user.again())(path)).total,0)
  }
})

test('Kontingentliste · alte Serie nach Upgrade, unabhängiges 1.1-Profil und fachfremdes Modul',pg,async t=>{
  const {save,owner,patient,list} = await setup(t,true)
  const p = await patient('Altbestand')
  const {id:quota} = await save(p,'quota',{name:'Alt',units:3})
  await save(p,'session',{quota,report:'Alttext'})
  await owner(path,404)
  await owner(base+'/upgrade',204,{from:'1.0.0',version:'1.2.0',confirmed:true})
  const result = await list()
  assert.deepEqual(result.items,[{patient:p,rootId:quota,name:'Alt',stage:'Altserie',date,quotaId:quota,
    used:1,approved:3,remaining:2,sessions:1,status:'Offen',reportDue:false}])
  await owner('/modules/import',201,{...old('1.1.0'),id:'kontingentprobe'})
  const second = '/modules/kontingentprobe'
  await owner(second+'/activate',200,{})
  await save(p,'applications',{name:'Eigenständig',stage:'Bewilligt'},second)
  const board = await owner(second+'/quota-board')
  assert.equal(board.total,1)
  assert.equal(board.items[0].name,'Eigenständig')
  assert.deepEqual(await list(),result)
  await owner('/modules/gespraech/install',200,{})
  await owner('/modules/gespraech/activate',200,{})
  await owner('/modules/gespraech/quota-board',404)
})

test('Kontingentliste · Seitengrenze über einen vollständigen Entschlüsselungsblock hinweg',pg,async t=>{
  const {owner,pool,list} = await setup(t)
  const {user}:{user:User} = await owner('/me')
  await transaction(pool,async db=>{
    for (let i=0;i<51;i++) {
      const {id} = await insertPatient(db,{firstName:'Serie',lastName:'Fall '+i,birthDate:'1980-01-01',
        phone:'',email:'',address:'',insurance:''})
      await insertModuleEntry(db,user,'psychotherapy',id,'applications',
        {date,name:'Probe',stage:'Eingereicht',followUp:plusDays(today,i)},randomUUID())
    }
  })
  const head = await list()
  const tail = await list('?limit=1&offset=50')
  assert.equal(head.total,51)
  assert.equal(head.items.length,50)
  assert.deepEqual(tail.counts,head.counts)
  assert.equal(tail.items[0].patient.lastName,'Fall 50')
  assert.equal(new Set([...head.items,...tail.items].map(r=>r.patient.id)).size,51)
})
