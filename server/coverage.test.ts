import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { User, Patient, PatientPage, Appointment } from '../shared/types.js'
import type { Task } from '../shared/practice.js'
import { requestCopy, testServer } from './testing.js'
import { testProvider } from './test-provider.js'

const pgTest = {skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const when = (minutes:number)=>new Date(Date.now()+minutes*60000).toISOString()
const active = (patientId:string)=>({patientId,startsAt:when(-1),endsAt:when(60)})

async function setup(t:TestContext) {
  const sub = randomUUID()
  const provider = {...testProvider,
    async authorization({state}:{state:string}) {return 'https://test.example.invalid/?state='+state},
    async authenticate() {return {sub,sid:randomUUID(),authAt:Math.floor(Date.now()/1000),sealedRefresh:'test'}},
  }
  const {url,login,pool} = await testServer(t,false,provider)
  function call(headers:Record<string,string>) {
    return async<T=unknown>(path:string, expected=200, method='GET', data?:unknown, extra:Record<string,string>={}):Promise<T>=>{
      const response = await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json',...extra},body:JSON.stringify(data)})
      assert.equal(response.status,expected,method+' '+path+' ('+response.status+')')
      if (response.headers.get('content-type')?.includes('zip')) return await response.arrayBuffer() as T
      return expected===204 ? undefined as T : response.json()
    }
  }
  const original = await login()
  const owner = call(original)
  const [first,second] = await Promise.all(['Frei','Privat'].map(lastName=>
    owner<Patient>('/patients',201,'POST',{firstName:'Test',lastName,birthDate:'1982-02-13'})))
  const details = {name:'Vertretung',email:'vertretung@example.invalid',keycloakId:sub,role:'practitioner'}
  return {owner,original,login,call,pool,first,second,details,sub,url}
}

test('Vertretung begrenzt Suche, Termine, Einzelzugriff, Dokumente, Module, Aufgaben und beide Exporte',pgTest,async t=>{
  const {owner,original,login,call,pool,first,second,details,sub,url} = await setup(t)
  const role = await owner<{id:string}>('/roles',201,'POST',{name:'Ausgabe',permissions:['core.export.run']})
  const {role:_,...info} = details
  const user = await owner<User>('/users',201,'POST',{...info,roles:['practitioner',role.id],coverageOnly:true})
  const coverage = '/coverage/'+user.id
  assert.ok(user.coverageOnly)
  const empty = call(await login(sub))
  assert.deepEqual(await empty('/patients'),[])
  await empty('/patients',403,'POST',{firstName:'Falsch',lastName:'Falsch',birthDate:'2000-01-01'})
  await empty('/audit',403)
  await empty(coverage,403)
  await empty(coverage,403,'PUT',{coverageOnly:false})
  await owner('/modules/physiotherapy/install',200,'POST',{})
  await owner('/modules/physiotherapy/activate',200,'POST',{})
  await owner('/workflows/new',201,'PUT',{name:'Nachtrag',title:'Prüfen',event:'chart.entry.created',assignee:user.id,delay:0,active:true})
  const day = '2029-01-12'
  const appointments: Appointment[] = []
  for (const [i,p] of [first,second].entries()) {
    await owner('/patients/'+p.id+'/entries',201,'POST',{title:'Befund',content:p.lastName})
    appointments.push(await owner<Appointment>('/appointments',201,'POST',{
      patientId:p.id,userId:user.id,date:day,type:'Behandlung',start:i?'12:00':'10:00',end:i?'13:00':'11:00',
    }))
  }
  const path = coverage+'/grants'
  const key = {'Idempotency-Key':randomUUID()}
  const data = active(first.id)
  const grant = await owner<{id:string}>(path,201,'POST',data,key)
  assert.deepEqual(await owner(path,201,'POST',data,key),grant)
  await owner(path,409,'POST',data)
  await owner(path,201,'POST',{patientId:second.id,startsAt:when(180),endsAt:when(240)})
  await empty('/patients',401)
  const creds = await login(sub)
  const limited = call(creds)
  const me = await limited<{user:User,expiresAt:string}>('/me')
  assert.equal(me.expiresAt,data.endsAt)
  assert.ok(me.user.coverageOnly)
  assert.ok(!me.user.permissions?.includes('core.patients.write'))
  assert.ok(!JSON.stringify(me).includes(first.id))
  const page = await limited<PatientPage>('/patients/search',200,'POST',{q:'Test'})
  assert.equal(page.total,1)
  assert.deepEqual(page.items.map(row=>row.id),[first.id])
  assert.deepEqual(await limited('/patients/lookup',200,'POST',{ids:[first.id,second.id]}),page.items)
  assert.deepEqual(await limited('/patients?q=Privat'),[])
  assert.deepEqual(await limited('/patients/'+first.id.toUpperCase()),first)
  for (const route of ['', '/entries','/draft','/appointments','/amendments','/documents','/export/fhir','/export/gdt','/archive']) {
    await limited('/patients/'+second.id+route,404)
  }
  await limited('/patients/'+second.id+'/entries',404,'POST',{title:'X',content:'Y'})
  await limited('/patients/'+second.id+'/documents/'+randomUUID(),404)
  await limited('/patients/'+second.id+'/amendments',404,'POST',{})
  await limited('/patients/'+first.id+'/entries')
  await limited('/patients/'+first.id+'/documents')
  await limited('/patients/'+first.id+'/export/fhir')
  assert.equal((await requestCopy(url+'/patients/'+first.id+'/archive',creds)).status,200)
  await limited('/modules/physiotherapy/patients/'+first.id+'/entries')
  await limited('/modules/physiotherapy/patients/'+second.id+'/entries',404)
  await limited('/modules/physiotherapy/patients/'+second.id+'/forms/session/export',404)
  assert.deepEqual(await limited('/appointments?from='+day+'&to='+day),[appointments[0]])
  await limited('/appointments/'+appointments[0].id,404,'PATCH',{revision:1,patientId:second.id})
  await limited('/appointments/'+appointments[1].id,404,'PATCH',{revision:1,patientId:first.id})
  await limited('/appointments/'+appointments[1].id+'?revision=1',404,'DELETE')
  const tasks = await limited<Task[]>('/tasks')
  assert.deepEqual(tasks.map(t=>t.patientId),[first.id])
  const hidden = (await pool.query('SELECT id FROM workflow_tasks WHERE patient_id=$1',[second.id])).rows[0]
  await limited('/tasks/'+hidden.id,404,'PATCH',{done:true})
  await limited('/tasks/'+tasks[0].id,204,'PATCH',{done:true})
  await owner(coverage,409,'PUT',{coverageOnly:false})
  await owner(path+'/'+grant.id,204,'DELETE')
  await limited('/patients',401)
  await call({...original,'X-OpenHealth-Session':creds['X-OpenHealth-Session']})('/patients',401)
  const next = call(await login(sub))
  assert.deepEqual(await next('/patients'),[])
  await next('/patients/'+first.id+'/archive',404)
  await next('/patients/'+first.id+'/draft',404)
  assert.deepEqual(await next('/tasks'),[])
  await next('/tasks/'+tasks[0].id,404,'PATCH',{done:false})
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='coverage.granted'")).rowCount,2)
  assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='coverage.revoked'")).rowCount,1)
})

test('Praxisleitung allein begrenzt vorhandene Konten. Wechsel und veränderte Rollen verleihen keinen unbegrenzten Zugriff',pgTest,async t=>{
  const {owner,login,call,first,details,sub} = await setup(t)
  const user = await owner<User>('/users',201,'POST',details)
  const coverage = '/coverage/'+user.id
  const unrestricted = call(await login(sub))
  const role = await owner<{id:string}>('/roles',201,'POST',{name:'Aushilfe',permissions:['core.records.read']})
  const managerId = randomUUID()
  await owner('/users',201,'POST',{name:'Technik',email:'technik@example.invalid',keycloakId:managerId,role:'technical'})
  const technical = call(await login(managerId))
  await technical(coverage,403,'PUT',{coverageOnly:true})
  await owner(coverage,204,'PUT',{coverageOnly:true})
  await unrestricted('/patients',401)
  await owner('/users/'+user.id,400,'PATCH',{coverageOnly:false})
  await owner('/users/'+user.id,409,'PATCH',{roles:['admin']})
  await owner('/users/'+user.id,409,'PATCH',{roles:['technical']})
  await owner('/users/'+user.id,200,'PATCH',{roles:[role.id]})
  await owner('/roles/'+role.id,409,'PATCH',{permissions:['core.users.manage']})
  await owner(coverage+'/grants',400,'POST',{patientId:first.id,startsAt:when(-2),endsAt:when(-1)})
  await owner(coverage+'/grants',400,'POST',{patientId:first.id,startsAt:when(5),endsAt:when(1)})
  await owner(coverage+'/grants',404,'POST',active(randomUUID()))
  const me = await owner<{user:User}>('/me')
  await owner('/coverage/'+me.user.id,409,'PUT',{coverageOnly:true})
  const limited = call(await login(sub))
  assert.deepEqual(await limited('/patients'),[])
  await owner(coverage,204,'PUT',{coverageOnly:false})
  await limited('/patients',401)
  assert.equal((await call(await login(sub))<Patient[]>('/patients')).length,2)
})

test('Anmeldung begrenzt die Sitzung auf das früheste Freigabeende. Eine abgelaufene Vertretung bleibt eingeschränkt',pgTest,async t=>{
  const {owner,pool,url,login,call,first,details,sub} = await setup(t)
  const user = await owner<User>('/users',201,'POST',{...details,coverageOnly:true})
  const data = active(first.id)
  await owner('/coverage/'+user.id+'/grants',201,'POST',data)
  const start = await fetch(url+'/auth/login',{redirect:'manual'})
  const state = new URL(start.headers.get('location')!).searchParams.get('state')
  const cookie = start.headers.getSetCookie().find(s=>s.startsWith('openhealth_flow='))!.split(';')[0]
  const callback = await fetch(url+'/auth/callback?code=ok&state='+state,{headers:{cookie},redirect:'manual'})
  assert.equal(callback.headers.get('location'),'/')
  const {rows:[session]} = await pool.query('SELECT expires_at FROM sessions WHERE user_id=$1',[user.id])
  assert.equal(session.expires_at.toISOString(),data.endsAt)
  const headers = await login(sub)
  const client = call(headers)
  await client('/patients/'+first.id)
  await pool.query("UPDATE coverage_grants SET ends_at=now()-interval '1 second' WHERE user_id=$1",[user.id])
  await client('/patients/'+first.id,404)
  assert.deepEqual(await client('/patients'),[])
  assert.ok((await client<{user:User}>('/me')).user.coverageOnly)
})
