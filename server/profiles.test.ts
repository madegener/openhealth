import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {testServer} from './testing.js'
import {initialPractice} from '../shared/practice.js'
import type {ModuleInfo} from '../shared/modules.js'
import type {ProfileSource,PracticeProfile,ProfilePreview} from '../shared/profiles.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const path='/profiles'
async function practice(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const headers=await login()
  async function send(route:string,body?:object,status=200,method=body?'POST':'GET',key?:string,user=headers) {
    const response=await fetch(url+route,{method,headers:{...user,'Content-Type':'application/json',...(key && {'Idempotency-Key':key})},
      body:JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,status,method+' '+route+' '+JSON.stringify(data))
    return data
  }
  return {login,send,pool}
}

test('Zwei Praxen · Konflikte, lokale Zuordnung und wiederholbarer Transfer ohne Identitäten oder ausgefüllte Formulare',pg,async t=>{
  const a=await practice(t)
  const b=await practice(t)
  const owner=(await a.send('/me')).user
  const secret='Privater Standort'
  const source={...initialPractice,name:'Quellname',locations:[{name:'Nord',address:secret,rooms:['Blau']}],
    templates:[{name:'Beispiel',text:'Fremder Text'},{name:'Planung',text:'Bitte in {{Raum}} bei {{Rolle}} melden.'}]}
  const target={...initialPractice,name:'Zielname',locations:[{name:'Süd',address:'Lokal',rooms:['Grün']}],
    templates:[{name:'Beispiel',text:'Eigener Text'}]}
  await a.send('/practice',source,200,'PUT')
  const original=await b.send('/practice',target,200,'PUT')
  const rule={name:'Plan',title:'Rückfrage bei {{Rolle}}',event:'appointment.created',active:false,onlyActor:owner.id,
    delay:3,assignee:owner.id,notify:true}
  await a.send('/workflows/new',rule,201,'PUT')
  await a.send('/workflows/new',{...rule,name:'Aktive Regel',active:true},201,'PUT')
  await a.send('/modules/physiotherapy/install',{})
  const {manifest}=await a.send('/ai/blueprint',{kind:'form',mode:'pattern',description:'Formular für Aufnahme mit Thema*'})
  await a.send('/modules/import',manifest,201)
  await a.send('/modules/'+manifest.id+'/activate',{})
  const patient=await a.send('/patients',{firstName:'Test',lastName:'Quellpatient',birthDate:'1999-02-02'},201)
  await a.send('/modules/'+manifest.id+'/patients/'+patient.id+'/entries',{formId:'entry',values:{field1:'Vertrauliche Antwort'}},201)
  const options=await a.send(path) as ProfileSource[]
  assert.equal(options.length,5)
  await a.send(path+'/export',{reviewed:[]},400)
  const packet=await a.send(path+'/export',{reviewed:options.map(s=>s.id)}) as PracticeProfile
  for(const value of [secret,'Quellname','Blau','Quellpatient',patient.id,'Vertrauliche Antwort',owner.id,'Aktive Regel','assignee','onlyActor','notify'])
    assert.ok(!JSON.stringify(packet).includes(value),value)
  const mapping={room:'Grün',role:'reception'}
  const preview=async(profile:PracticeProfile,assignment:object=mapping):Promise<ProfilePreview>=>
    b.send(path+'/preview',{profile,mapping:assignment})
  const blocked=await preview(packet,{})
  assert.equal(blocked.token,undefined)
  assert.ok(blocked.rows.some(r=>r.detail.includes('gleichen Namens')))
  assert.ok(blocked.rows.some(r=>r.detail.includes('Zuordnung')))
  assert.deepEqual(await b.send('/practice'),original)
  assert.deepEqual(await b.send('/workflows'),[])
  assert.equal((await b.send('/modules') as ModuleInfo[]).some(m=>m.installed),false)
  const profile={...packet,items:packet.items.filter(s=>s.kind!=='template' || s.name!=='Beispiel')}
  const valid=await preview(profile)
  assert.ok(valid.token,JSON.stringify(valid.rows))
  const request={profile,mapping,token:valid.token,confirmed:true}
  await b.send(path+'/commit',{...request,mapping:{...mapping,role:'admin'}},409)
  await b.send(path+'/commit',{...request,confirmed:false},400)
  const key=randomUUID()
  const save=()=>b.send(path+'/commit',request,200,'POST',key)
  const [booked,retry]=await Promise.all([save(),save()])
  assert.deepEqual(booked,{added:4,unchanged:0})
  assert.deepEqual(booked,retry)
  const second=await preview(profile)
  assert.ok(second.rows.every(r=>r.status==='same'),JSON.stringify(second.rows))
  assert.deepEqual(await b.send(path+'/commit',{...request,token:second.token}),{added:0,unchanged:4})
  const settings=await b.send('/practice')
  assert.deepEqual(settings.locations,target.locations)
  assert.deepEqual(settings.templates,[...target.templates,{name:'Planung',text:'Bitte in Grün bei Empfang melden.'}])
  const [saved]=await b.send('/workflows')
  assert.deepEqual([saved.title,saved.active,saved.notify,saved.onlyActor,saved.assignee],['Rückfrage bei Empfang',false,false,null,null])
  assert.equal((await b.send('/workflows/'+saved.id+'/history')).length,1)
  assert.equal((await b.send('/modules') as ModuleInfo[]).filter(m=>m.installed && !m.active).length,2)
  assert.equal((await b.pool.query('SELECT id FROM patients')).rowCount,0)
  assert.equal((await b.pool.query('SELECT id FROM module_entries')).rowCount,0)
  assert.equal((await b.pool.query("SELECT id FROM audit_log WHERE action='profile.imported'")).rowCount,1)
})

test('Praxisprofil · Rollen, Metadaten, aktive Regeln, Zusatzfelder und veraltete Freigaben sperren',pg,async t=>{
  const {send,login}=await practice(t)
  const keycloakId=randomUUID()
  await send('/users',{name:'Technik',role:'technical',email:'technik@example.invalid',keycloakId},201)
  const tech=await login(keycloakId)
  for(const route of ['', '/export','/preview','/commit']) await send(path+route,route?{}:undefined,403,route?'POST':'GET',undefined,tech)
  const profile={format:'openhealth-profile',version:1,items:[{kind:'template',name:'Zusatz',text:'Muster'}]}
  const check=(data:object,status=400)=>send(path+'/preview',{profile:data,mapping:{}},status)
  for(const key of ['users','roles','patients','entries','keys','locations','audit']) await check({...profile,[key]:[]})
  const rule={kind:'rule',name:'Aufgabe',event:'patient.created',title:'Prüfen',delay:1,active:false}
  for(const patch of [{active:true},{assignee:randomUUID()},{onlyActor:randomUUID()},{notify:true}])
    await check({...profile,items:[{...rule,...patch}]})
  const unavailable=await check({...profile,items:[{kind:'module',id:'physiotherapy',version:'99.0.0',sha256:'0'.repeat(64)}]},200)
  assert.equal(unavailable.rows[0].status,'conflict')
  const active=await check(profile,200)
  const options=await send(path) as ProfileSource[]
  const saved=await send('/practice',{...initialPractice,templates:[]},200,'PUT')
  await send(path+'/export',{reviewed:[options[0].id]},409)
  await send(path+'/commit',{profile,mapping:{},token:active.token,confirmed:true},409)
  assert.deepEqual(await send('/practice'),saved)
})
