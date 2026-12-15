import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {exerciseFixture} from './exercises-fixture.js'
import {readJson,sealJson} from './data-protection.js'
import {calendarDate,plusDays} from '../shared/dates.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const path='/patient-app'
const share=(code:string)=>({action:'share',code,minutes:15,confirmed:true})
const read=(code:string)=>({action:'read',code})
const status=(code:string)=>({action:'status',code})
const withdraw=(code:string,id:string)=>({action:'withdraw',id,code,confirmed:true})

async function practice(t:TestContext,name:string) {
  const fix=await exerciseFixture(t)
  const {url,call,plan,exercises,release}=fix
  await call('/practice',{...await call('/practice'),name,phone:'030 5550199'},200,'PUT')
  const exercise=await plan('Übung aus '+name)
  const source=await call(exercises,{...release(exercise.id),expires:plusDays(calendarDate(),1)})
  async function web(route:string,body?:object,expected:number|number[]=200,headers:Record<string,string>={}) {
    const response=await fetch(url+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...headers},
      body:JSON.stringify(body)})
    assert.equal(response.headers.get('cache-control'),'no-store')
    assert.ok([expected].flat().includes(response.status),route+' · '+response.status)
    return {status:response.status,data:await response.json()}
  }
  const proxy=async(body:object,expected=200)=>(await web(path+'/proxy',body,expected)).data
  return {...fix,source,web,proxy}
}

test('Patienten-App · zwei Praxen, eigene Abrufbelege und genau eine freigegebene Fassung ohne Fragen oder Identität',pg,async t=>{
  const [a,b]=await Promise.all([practice(t,'Nord'),practice(t,'Süd')])
  const codes=[randomBytes(24).toString('hex'),randomBytes(24).toString('hex')]
  for (const [index,p] of [a,b].entries()) {
    const name=index===0?'Nord':'Süd'
    assert.deepEqual((await p.web(path)).data,{name,appointments:true,exercises:true,network:true})
    const {user}=await p.call('/me')
    const {id:slotId}=await p.call('/portal-staff/slots',{userId:user.id,date:plusDays(calendarDate(),7+index),
      start:'08:00',end:'08:30',room:'West',type:'Behandlung'},201)
    const {firstName,lastName,birthDate}=p.person
    await p.web('/portal/requests',{slotId,contact:{firstName,lastName,birthDate,phone:'030 5550199'},code:codes[index]},201)
    assert.equal((await p.web('/portal/status',{code:codes[index]})).data.status,'requested')
    assert.equal((await p.portal(read(p.source.code))).exercises,'Übung aus '+name)
  }
  await a.web('/portal/status',{code:codes[1]},404)
  await b.web('/portal/status',{code:codes[0]},404)
  await b.portal(read(a.source.code),410)
  await a.portal(read(b.source.code),410)
  await a.portal({action:'feedback',kind:'question',text:'Meine Rückfrage',operation:randomUUID(),confirmed:true,code:a.source.code})
  const {active,code}=await a.proxy(share(a.source.code))
  assert.match(code,/^BP-[A-Za-z0-9_-]{32}$/)
  assert.deepEqual(await a.proxy(status(a.source.code)),{active})
  const view=await a.proxy(read(code))
  assert.deepEqual(Object.keys(view).sort(),['expires','remainingMs','sheet'])
  assert.deepEqual(view.sheet,{date:calendarDate(),version:1,exercises:'Übung aus Nord',frequency:'Probewert'})
  assert.equal(view.expires,active.expires)
  assert.ok(view.remainingMs>0 && view.remainingMs<=900000)
  await b.proxy(read(code),410)
  await b.proxy(share(a.source.code),410)
  await b.proxy(withdraw(b.source.code,active.id),409)
  await a.portal(read(code),400)
  await a.proxy(share(code),400)
  await a.proxy(status(code),400)
  await a.proxy({...read(code),releaseId:a.source.id},400)
  await a.web('/portal/status',{code},400)
  await a.proxy(withdraw(a.source.code,randomUUID()),409)
  await a.proxy(withdraw(a.source.code,active.id))
  assert.deepEqual(await a.proxy(status(a.source.code)),{active:null})
  await a.proxy(read(code),410)
  assert.equal((await a.portal(read(a.source.code))).feedback[0].text,'Meine Rückfrage')
  const audit=(await a.pool.query("SELECT action,entity_id,patient_id FROM audit_log WHERE action LIKE 'proxy.%' ORDER BY id")).rows
  assert.deepEqual(audit.map(i=>i.action),['proxy.created','proxy.viewed','proxy.withdrawn','proxy.denied'])
  assert.ok(audit.every(i=>i.entity_id===active.id && i.patient_id===a.person.id))
  const {rows:[row]}=await a.pool.query("SELECT encrypted FROM extension_records WHERE feature='proxy'")
  const stored=JSON.stringify(readJson('extension/'+active.id,row.encrypted))
  for (const value of [code,a.source.code,'Übung aus Nord','Meine Rückfrage','Maja']) assert.ok(!stored.includes(value))
})

test('Patienten-App · paralleles Freigeben, Ablauf, alte Rücknahme und Fassungstausch',pg,async t=>{
  const {source,web,proxy,portal,pool,plan,call,release,exercises}=await practice(t,'Praxis West')
  const create=()=>web(path+'/proxy',share(source.code),[200,409])
  const pair=await Promise.all([create(),create()])
  assert.deepEqual(pair.map(p=>p.status).sort(),[200,409])
  const {active,code}=pair.find(p=>p.status===200)!.data
  const key='extension/'+active.id
  // Move only the encrypted deadline into the past. No client time controls validity.
  const {rows:[stored]}=await pool.query("SELECT encrypted FROM extension_records WHERE feature='proxy' AND id=$1",[active.id])
  const expired={...readJson<object>(key,stored.encrypted),expires:new Date(Date.now()-1000).toISOString()}
  await pool.query('UPDATE extension_records SET encrypted=$2 WHERE id=$1',[active.id,sealJson(key,expired)])
  await proxy(read(code),410)
  assert.deepEqual(await proxy(status(source.code)),{active:null})
  const next=await proxy(share(source.code))
  await proxy(withdraw(source.code,active.id),409)
  await proxy(read(next.code))
  const other=await plan('Neue Fassung')
  const newer=await call(exercises,release(other.id,source.id))
  assert.equal((await portal(read(source.code))).status,'replaced')
  await proxy(read(next.code),410)
  await proxy(share(source.code),410)
  assert.deepEqual(await proxy(status(newer.code)),{active:null})
  const last=await proxy({...share(newer.code),minutes:1440})
  assert.equal(calendarDate(new Date(Date.parse(last.active.expires)-1)),calendarDate())
  await call(exercises,{action:'withdraw',releaseId:newer.id,confirmed:true})
  await proxy(read(last.code),410)
})

test('Patienten-App · Ursprung, Praxisanmeldung, ausdrückliche Bestätigung, Pilot, Funktionen, Konto und Modul',pg,async t=>{
  const {source,web,proxy,call,owner,pool}=await practice(t,'Praxis Mitte')
  const {user}=await call('/me')
  const endpoint=path+'/proxy'
  await web(endpoint,share(source.code),403,{Origin:'https://fremd.invalid'})
  await web(endpoint,share(source.code),403,{'Sec-Fetch-Site':'cross-site'})
  await web(endpoint,share(source.code),403,owner)
  await web(path,undefined,403,{Authorization:'Bearer Test'})
  await proxy({...share(source.code),minutes:9999},400)
  await proxy({...share(source.code),confirmed:false},400)
  const {code}=await proxy(share(source.code))
  const previous=process.env.OPENHEALTH_DISABLED_FEATURES
  try {
    process.env.OPENHEALTH_DISABLED_FEATURES='patientApp'
    await web(path,undefined,404)
    await proxy(read(code),404)
    process.env.OPENHEALTH_DISABLED_FEATURES='exercises'
    assert.equal((await web(path)).data.exercises,false)
    await proxy(read(code),404)
    process.env.OPENHEALTH_DISABLED_FEATURES='portal'
    assert.equal((await web(path)).data.appointments,false)
    await proxy(read(code))
  } finally {
    if (previous===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=previous
  }
  const id=randomUUID()
  const data={plan:{site:'Test',team:[user.id],rehearsalId:''},register:[],events:[],days:[],incidents:[]}
  await pool.query("INSERT INTO pilot_runs(id,owner_id,phase,protected_data) VALUES ($1,$2,'paused',$3)",
    [id,user.id,sealJson('pilot/'+id,data)])
  await web(path,undefined,423)
  await proxy(read(code),423)
  await proxy(status(source.code),423)
  await pool.query("UPDATE pilot_runs SET phase='closed' WHERE id=$1",[id])
  await pool.query('UPDATE users SET active=false WHERE id=$1',[user.id])
  await proxy(read(code),410)
  await pool.query('UPDATE users SET active=true WHERE id=$1',[user.id])
  await proxy(read(code))
  await call('/modules/physiotherapy/deactivate',{})
  await proxy(read(code),410)
})

test('Patienten-App · ein früherer Portalzugang erhält keine zusätzlichen Rechte',pg,async t=>{
  const {source,pool,portal,proxy}=await practice(t,'Praxis Altbestand')
  const key='extension/'+source.id
  const {rows:[row]}=await pool.query("SELECT encrypted FROM extension_records WHERE feature='exercises' AND id=$1",[source.id])
  const previous=readJson<{shareable?:boolean}>(key,row.encrypted)
  delete previous.shareable
  await pool.query('UPDATE extension_records SET encrypted=$2 WHERE id=$1',[source.id,sealJson(key,previous)])
  const own=await portal(read(source.code))
  assert.equal(own.exercises,'Übung aus Praxis Altbestand')
  assert.equal(own.shareable,undefined)
  await proxy(share(source.code),410)
  assert.equal((await pool.query("SELECT id FROM extension_records WHERE feature='proxy'")).rowCount,0)
})
