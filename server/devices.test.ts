import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sampleMeasurement as m} from '../shared/devices.js'
import {testServer} from './testing.js'
import {readJson} from '../shared/exchange-lab.js'
import {measurement} from '../shared/devices.js'

test('Geräteadapter prüft Testprofil, vollständigen Inhalt und doppelte Schlüssel',()=>{
  assert.deepEqual(measurement.parse(readJson(JSON.stringify(m))),m)
  assert.throws(()=>readJson('{"count":3,"count":4}'))
  for(const field of [{synthetic:false},{count:-5},{adapter:'2.0.0'},{payload:'Test'},{date:'2099-12-30'}])
    assert.equal(measurement.safeParse({...m,...field}).success,false)
})

test('Geräteeingang · Unklarheit, Wiederholung, Korrektur und Abschaltung',{skip:!process.env.TEST_DATABASE_URL},async t=>{
  const {url,login,pool}=await testServer(t)
  const headers=await login()
  async function send(path:string,body?:object,status=200,session=headers) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,status,JSON.stringify(data))
    return data
  }
  const receive=(overrides:object,status=201)=>send('/devices',{file:JSON.stringify({...m,...overrides})},status)
  const sub=randomUUID()
  await send('/users',{name:'Technik',keycloakId:sub,email:'technik@example.invalid',role:'technical'},201)
  await send('/devices',undefined,403,await login(sub))
  await receive({synthetic:false},400)
  const row=await receive({})
  assert.equal((await receive({},200)).duplicate,true)
  await receive({count:27},409)
  assert.equal((await send('/devices'))[0].match,'missing')
  const patient=await send('/patients',m.person,201)
  assert.equal((await send('/devices'))[0].patientId,patient.id)
  const approve=(version:number,status=200)=>send('/devices/'+row.id+'/approve',{version,patientId:patient.id,confirmed:true},status)
  const approvals=await Promise.all([approve(1),approve(1)])
  assert.deepEqual(approvals.map(a=>a.duplicate).sort(),[false,true])
  await receive({version:3},409)
  await receive({version:2,person:{...m.person,firstName:'Nora'}},409)
  await receive({version:2,count:14})
  await approve(1,409)
  assert.equal((await approve(2)).entryId,approvals[0].entryId)
  assert.equal((await receive({},200)).duplicate,true)
  await receive({version:3,count:20})
  const similar={...m.person,lastName:'TESTFALL'}
  const duplicate=await send('/patients',similar,409)
  await send('/patients',{...similar,duplicateToken:duplicate.current.token},201)
  assert.equal((await send('/devices'))[0].match,'multiple')
  await approve(3,409)
  const stored=(await pool.query("SELECT encrypted FROM extension_records WHERE feature='devices'")).rows
  assert.equal(stored.length,1)
  assert.ok(!stored[0].encrypted.includes('Testfall'))
  const prev=process.env.OPENHEALTH_DISABLED_FEATURES
  t.after(()=>{if(prev===undefined)delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=prev})
  process.env.OPENHEALTH_DISABLED_FEATURES='devices'
  await send('/devices',undefined,404)
  const entries=await send('/patients/'+patient.id+'/entries')
  assert.equal(entries.length,1)
  assert.match(entries[0].content,/12 Wiederholungen/)
  const changes=await send('/patients/'+patient.id+'/amendments')
  assert.equal(changes.length,1)
  assert.equal(changes[0].entryId,entries[0].id)
  assert.match(changes[0].content,/14 Wiederholungen/)
})
