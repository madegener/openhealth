import {test} from 'node:test'
import assert from 'node:assert/strict'
import {asDraft,copyable,prepare} from '../shared/form-builder.js'
import {moduleManifest,type ModuleInfo} from '../shared/modules.js'
import {testServer} from './testing.js'

const source=moduleManifest.parse({
  id:'praxis-aufnahme',name:'Aufnahme',version:'1.0.0',description:'Aufnahmebogen',
  kind:'declarative',apiVersion:1,explicitAccess:true,author:'Lokaler Entwurf',
  permissions:['entries:read','entries:write'],dependencies:[],forms:[
    {id:'entry',name:'Aufnahme',fields:[
      {id:'reason',label:'Anliegen',required:true,type:'text'},
      {id:'time',label:'Wunsch · Zeit',required:false,type:'select',options:['Vormittag','Nachmittag']},
    ]},
    {id:'follow',name:'Folgebogen',fields:[
      {id:'reference',label:'Bezug',required:true,type:'reference',formId:'entry'},
    ]},
  ],
})
const installed:ModuleInfo={...source,installed:true,active:true}

test('Baukasten kopiert nur einfache Formulare und erkennt entfernte Antworten und geänderte Verweise',()=>{
  assert.equal(copyable(installed),true)
  assert.equal(copyable({...installed,explicitAccess:undefined}),false)
  assert.equal(copyable({...installed,forms:[{...source.forms[0],output:{kind:'mail',to:'a',subject:'b',body:'c'}}]}),false)
  const data=asDraft(installed,[source.id,'praxis-aufnahme-v2'])
  assert.equal(data.id,'praxis-aufnahme-v3')
  assert.equal(data.forms[0].fields[1].group,'Wunsch')
  const preview=prepare(data,installed)
  assert.deepEqual(preview.errors,[])
  assert.deepEqual(preview.manifest.forms,source.forms)
  assert.deepEqual(moduleManifest.parse(preview.manifest),preview.manifest)
  assert.ok(preview.changes.every(c=>!c.incompatible))
  const [reason,time]=data.forms[0].fields
  reason.type='date'
  time.choices='Vormittag\nAbends'
  time.required=true
  data.forms[1].fields[0].target='follow'
  const result=prepare(data,installed)
  assert.equal(result.changes.filter(x=>x.incompatible).length,4)
  assert.match(result.errors[0],/früheres Formular/)
  data.forms[0].fields.shift()
  time.choices='doppelt\nDoppelt'
  const invalid=prepare(data,installed)
  assert.match(invalid.errors[0],/Auswahlwerte/)
  assert.ok(invalid.changes.some(c=>c.incompatible && c.change==='Feld entfernt'))
  assert.equal(source.forms[0].fields[0].type,'text')
})

test('Eine neue Fassung behält die ursprüngliche Antwort und Bezeichnung im eigenen Modul',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'},async t=>{
  const {url,login}=await testServer(t)
  const headers=await login()
  async function send(path:string,body?:object,status=200) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,status,JSON.stringify(data))
    return data
  }
  const patient=await send('/patients',{firstName:'Ava',lastName:'Bogen',birthDate:'1999-02-01'},201)
  const path=(id:string)=>'/modules/'+id+'/patients/'+patient.id+'/entries'
  await send('/modules/import',source,201)
  await send('/modules/'+source.id+'/activate',{})
  const before=await send(path(source.id),{formId:'entry',values:{reason:'Synthetische Antwort',time:'Nachmittag'}},201)
  const draft=asDraft(installed,[source.id])
  draft.forms[0].fields[0].label='Neue Frage'
  draft.forms[0].fields[0].type='number'
  const {manifest}=prepare(draft,source)
  await send('/modules/import',{...manifest,id:source.id},409)
  await send('/modules/import',manifest,201)
  await send('/modules/'+manifest.id+'/activate',{})
  const response=await send(path(manifest.id),{formId:'entry',values:{reason:123}},201)
  await send(path(manifest.id),{formId:'follow',values:{reference:before.id}},400)
  await send(path(manifest.id),{formId:'follow',values:{reference:response.id}},201)
  const all=await send('/modules') as ModuleInfo[]
  assert.deepEqual(all.find(m=>m.id===source.id)?.forms,source.forms)
  assert.equal(all.find(m=>m.id===manifest.id)?.forms[0].fields[0].label,'Neue Frage')
  assert.deepEqual(await send(path(source.id)),[before])
})
