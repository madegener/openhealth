import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { Patient, PatientPage, User } from '../shared/types.js'
import { testServer } from './testing.js'
import { testProvider } from './test-provider.js'

const pg = {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const reason='Abklärung einer dringenden Rückfrage'
const review={result:'followup',note:'Rückmeldung der Leitung einholen'}

async function fixture(t:TestContext,teamOnly=true) {
  const sub = randomUUID()
  const provider = {...testProvider,
    async authorization({state}:{state:string}) {return 'https://test.example.invalid/?state='+state},
    async authenticate() {return {sub,sid:randomUUID(),authAt:Math.floor(Date.now()/1000),sealedRefresh:'test'}},
  }
  const {pool,url,login} = await testServer(t,false,provider)
  const client = (session:Awaited<ReturnType<typeof login>>)=>async <T=unknown>(
    route:string,status=200,method='GET',body?:unknown,key?:string
  ):Promise<T>=>{
    const response=await fetch(url+route,{method,headers:{
      ...session,'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{}),
    },body:JSON.stringify(body)})
    assert.equal(response.status,status,method+' '+route+' ('+response.status+')')
    return response.status===204?undefined as T:response.json()
  }
  const owner=client(await login())
  const p=await owner<Patient>('/patients',201,'POST',{firstName:'Lina',lastName:'Testfall',birthDate:'1992-03-19'})
  const other=await owner<Patient>('/patients',201,'POST',{firstName:'Lina',lastName:'Testfall',birthDate:'1998-06-30'})
  const user=await owner<User>('/users',201,'POST',{name:'Therapie',email:'therapie@example.invalid',keycloakId:sub,role:'practitioner',teamOnly})
  const base='/treatment/'+user.id
  const assign=base+'/assignments'
  const exception=base+'/exceptions'
  return {pool,url,login,client,owner,p,other,user,base,assign,exception,
    staff:async ()=>client(await login(sub))}
}

test('Behandlungsteam begrenzt Suche, Akte, Terminkalender, Dokumente, Aufgaben und Export gemeinsam',pg, async t=>{
  const {staff,owner,p,other,user,base,assign}=await fixture(t)
  const before=await staff()
  const me=await before<{user:User}>('/me')
  assert.ok(me.user.teamOnly && !me.user.coverageOnly)
  assert.ok(!me.user.permissions?.includes('core.patients.write'))
  assert.deepEqual(await before('/patients'),[])
  await before('/patients',403,'POST',{firstName:'A',lastName:'B',birthDate:'1980-03-03'})
  await before('/audit',403)
  await before('/treatment',403)
  await before(base,403)
  await before(assign,403,'POST',{patientId:p.id})
  await owner('/workflows/new',201,'PUT',{event:'chart.entry.created',name:'Übergabe',title:'Sichten',delay:1,assignee:user.id,active:true})
  const day='2029-03-01'
  for (const [i,patient] of [p,other].entries()) {
    await owner('/patients/'+patient.id+'/entries',201,'POST',{title:'Übergabe',content:'Probe'})
    await owner('/appointments',201,'POST',{patientId:patient.id,userId:user.id,date:day,type:'Kontrolle',
      start:i?'10:00':'09:00',end:i?'11:00':'10:00'})
  }
  const key=randomUUID()
  const first=await owner<{id:string}>(assign,201,'POST',{patientId:p.id},key)
  assert.deepEqual(await owner(assign,201,'POST',{patientId:p.id},key),first)
  await owner(assign,409,'POST',{patientId:p.id})
  await before('/patients',401)
  const active=await staff()
  const list=await active<PatientPage>('/patients/search',200,'POST',{q:'Testfall'})
  assert.equal(list.total,1)
  assert.equal(list.items[0].id,p.id)
  assert.deepEqual(await active('/patients/lookup',200,'POST',{ids:[p.id,other.id]}),list.items)
  await active('/patients/'+p.id+'/entries')
  await active('/patients/'+p.id+'/documents')
  for (const route of ['','/draft','/entries','/documents','/appointments','/amendments','/export/fhir','/links']){
    await active('/patients/'+other.id+route,404)
  }
  await active('/patients/'+other.id+'/archive/review',404,'POST',{})
  await active('/patients/'+p.id+'/links',403)
  await active('/patients/'+p.id,403,'PATCH',{revision:1,phone:'1234'})
  await active('/modules/physiotherapy/patients/'+other.id+'/entries',404)
  for(const path of ['/tasks','/appointments?from='+day+'&to='+day]){
    const rows=await active<{patientId:string}[]>(path)
    assert.deepEqual(rows.map(r=>r.patientId),[p.id])
  }
  await owner(base,409,'PUT',{teamOnly:false})
  await owner(assign+'/'+first.id,204,'DELETE')
  await active('/patients',401)
  const next=await staff()
  assert.deepEqual(await next('/patients'),[])
  await next('/patients/'+p.id,404)
})

test('Geschützte Ausnahme und Nachprüfung bleiben nachvollziehbar und getrennt von regulären Zuordnungen',pg,async t=>{
  const {pool,staff,owner,p,other,user,base,assign,exception}=await fixture(t)
  await owner(assign,201,'POST',{patientId:p.id})
  const request={patientId:other.id,minutes:20,reason}
  await owner(exception,409,'POST',{...request,patientId:p.id})
  await owner(exception,400,'POST',{...request,minutes:0})
  await owner(exception,400,'POST',{...request,minutes:121})
  await owner(exception,400,'POST',{...request,reason:'  '})
  await owner(exception,404,'POST',{...request,patientId:randomUUID()})
  const key=randomUUID()
  const created=await owner<{id:string,endsAt:string,createdAt:string}>(exception,201,'POST',request,key)
  assert.deepEqual(await owner(exception,201,'POST',request,key),created)
  assert.equal(Date.parse(created.endsAt)-Date.parse(created.createdAt),20*60_000)
  await owner(assign,409,'POST',{patientId:other.id})
  const member=await staff()
  const me=await member<{expiresAt:string}>('/me')
  assert.equal(me.expiresAt,created.endsAt)
  assert.ok(!JSON.stringify(me).includes(reason))
  assert.equal((await member<Patient[]>('/patients')).length,2)
  await member('/patients/'+other.id+'/entries')
  const item=exception+'/'+created.id
  await owner(item+'/review',409,'PUT',review)
  await owner(assign+'/'+created.id,404,'DELETE')
  await owner(item,204,'DELETE')
  await member('/patients',401)
  const restricted=await staff()
  await restricted('/patients/'+p.id)
  await restricted('/patients/'+other.id,404)
  await restricted(item+'/review',403,'PUT',review)
  assert.deepEqual(await owner('/treatment'),[{userId:user.id,pending:1}])
  await owner(item+'/review',400,'PUT',{...review,note:''})
  const reviewKey=randomUUID()
  await owner(item+'/review',204,'PUT',review,reviewKey)
  await owner(item+'/review',204,'PUT',review,reviewKey)
  await owner(item+'/review',409,'PUT',review)
  await restricted('/patients/'+p.id)
  const data=await owner<{exceptions:{reason:string,review:typeof review,eventCount:number}[]}>(base)
  assert.equal(data.exceptions[0].reason,reason)
  assert.deepEqual(data.exceptions[0].review,review)
  assert.ok(data.exceptions[0].eventCount>=1)
  assert.deepEqual(await owner('/treatment'),[{userId:user.id,pending:0}])
  const {rows:[row]}=await pool.query('SELECT reason, review FROM treatment_access WHERE id=$1',[created.id])
  assert.ok(!row.reason.includes(reason) && !row.review.includes(review.note))
  const {rows}=await pool.query("SELECT action,entity_id,patient_id FROM audit_log WHERE action LIKE 'exception.%' ORDER BY id")
  assert.deepEqual(rows.map(r=>r.action),['exception.granted','exception.revoked','exception.reviewed'])
  assert.ok(rows.every(r=>r.entity_id===created.id && r.patient_id===other.id))
})

test('Teammodus bleibt bei Rollenwechsel und Sperre erhalten. Unbeschränkter Wechsel erfordert eine abgeschlossene Kontrolle.',pg,async t=>{
  const {owner,staff,user,base,p,exception,client,login}=await fixture(t,false)
  const techSub=randomUUID()
  await owner('/users',201,'POST',{name:'Technik',email:'tech@example.invalid',keycloakId:techSub,role:'technical'})
  const tech=client(await login(techSub))
  await tech(base,403)
  await tech(base,403,'PUT',{teamOnly:true})
  await owner('/users',400,'POST',{name:'Doppelt',email:'test@example.invalid',role:'practitioner',coverageOnly:true,teamOnly:true})
  const unrestricted=await staff()
  assert.equal((await unrestricted<Patient[]>('/patients')).length,2)
  await owner(base,204,'PUT',{teamOnly:true})
  await unrestricted('/patients',401)
  await owner('/coverage/'+user.id,409,'PUT',{coverageOnly:true})
  const path='/users/'+user.id
  await owner(path,400,'PATCH',{teamOnly:false})
  await owner(path,409,'PATCH',{roles:['technical']})
  await owner(path,409,'PATCH',{roles:['admin']})
  const role=await owner<{id:string}>('/roles',201,'POST',{name:'Lesen',permissions:['core.records.read']})
  await owner(path,200,'PATCH',{roles:[role.id]})
  await owner('/roles/'+role.id,409,'PATCH',{permissions:['core.audit.read']})
  const access=await owner<{id:string}>(exception,201,'POST',{patientId:p.id,reason,minutes:30})
  const item=exception+'/'+access.id
  await owner(path,200,'PATCH',{active:false})
  await owner(item,204,'DELETE')
  await owner(base,409,'PUT',{teamOnly:false})
  await owner(item+'/review',204,'PUT',review)
  await owner(base,204,'PUT',{teamOnly:false})
  await owner(path,200,'PATCH',{active:true})
  assert.equal((await (await staff())<Patient[]>('/patients')).length,2)
})

test('OIDC-Sitzung endet mit der ersten Ausnahme und ein abgelaufener Zugriff darf geprüft werden',pg,async t=>{
  const {pool,url,owner,p,exception,user,staff}=await fixture(t)
  const granted=await owner<{id:string,endsAt:string}>(exception,201,'POST',{patientId:p.id,minutes:10,reason})
  const start=await fetch(url+'/auth/login',{redirect:'manual'})
  const state=new URL(start.headers.get('location')!).searchParams.get('state')
  const cookie=start.headers.getSetCookie().find(s=>s.startsWith('openhealth_flow='))!.split(';')[0]
  const callback=await fetch(url+'/auth/callback?code=ok&state='+state,{headers:{cookie},redirect:'manual'})
  assert.equal(callback.headers.get('location'),'/')
  const {rows:[session]}=await pool.query('SELECT expires_at FROM sessions WHERE user_id=$1',[user.id])
  assert.equal(session.expires_at.toISOString(),granted.endsAt)
  // Simulate elapsed server time without sleeping. A stale test session may
  // remain valid but must never expose an expired record.
  const limited=await staff()
  await limited('/patients/'+p.id)
  await pool.query("UPDATE treatment_access SET created_at=now()-interval '10 minutes',ends_at=now()-interval '1 second' WHERE id=$1",[granted.id])
  await limited('/patients/'+p.id,404)
  await owner(exception+'/'+granted.id+'/review',204,'PUT',review)
})
