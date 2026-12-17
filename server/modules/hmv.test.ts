import {test} from 'node:test'
import assert from 'node:assert/strict'
import {z} from 'zod'
import {existsSync,readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {testServer} from '../testing.js'
import {testData,hmvCommand} from './hmv.js'
import {changeGroup,emptyLine,fresh,repeat,type Catalog,type Order,type RecordState} from '../../shared/hmv/model.js'
import {csv,select} from '../../shared/hmv/statistics.js'
import {evaluate,correct,ageFits,findCases} from '../../shared/hmv/rules.js'

const date='2026-12-16'
const state:RecordState={person:{id:'1',birth:'2010-01-31',first:'Ada',last:'Probe',card:{Versicherten_ID:'X'},
  region:'39',lanr:'1',bsnr:'1'},approvals:[],history:[],version:'1',revision:'1'}
const sample:Catalog={profile:'Fiktiv',versions:{},groups:[],needs:[],prices:{},icd:{A12:'A',B56:'B'},
  blank:[{first:'A12-',second:'B56',min:16,max:17,group:''}]}
test('PF06 · Blanko erfordert Entscheidung, Mengen bleiben gesperrt, Wiederholung wechselt das Datum',()=>{
  const o:Order={...fresh(date),codes:['B56','A12']}
  assert.equal(evaluate(o,sample,state).blocked,true)
  const blank={...o,blank:true}
  assert.equal(evaluate(blank,sample,state).blocked,false)
  assert.equal(evaluate({...blank,extra:emptyLine('X',1)},sample,state).blocked,true)
  assert.equal(repeat(blank,'2026-12-17',{}).blank,true)
  assert.equal(repeat({...blank,blank:false},date,{}).blank,null)
  assert.equal(ageFits('2010-12-17',date,sample.blank[0]),false)
  assert.equal(ageFits('2010-12-16',date,sample.blank[0]),true)
  assert.equal(ageFits('2010-12-00',date,sample.blank[0]),false)
})
const ready=existsSync((process.env.HMV_DATA_DIR||'tmp/hmv')+'/catalog.json')
if(ready&&process.env.TEST_DATABASE_URL) test('PF06 · API sperrt 4+4 und 7, schützt Wiederholungen und Storno',async t=>{
  process.env.SEED_DEMO='true'
  const {url,login}=await testServer(t)
  const headers=await login()
  const send=(path:string,body?:object,key=randomUUID())=>fetch(url+path,{method:body?'POST':'GET',
    headers:{...headers,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body)})
  const ok=async(path:string,body?:object)=>{
    const r=await send(path,body)
    if(!r.ok) assert.fail(path+' '+r.status+' '+await r.text())
    return r.json()
  }
  await ok('/modules/hmv/install',{})
  await ok('/modules/hmv/activate',{})
  const data=testData()
  const c=data.cards[0]
  const patient=await ok('/patients',{firstName:c.Vorname,lastName:c.Nachname,birthDate:c.birth})
  const path='/modules/hmv/patients/'+patient.id+'/orders'
  assert.deepEqual(JSON.parse(readFileSync('server/openapi-hmv.json','utf8')).components.schemas.HmvCommand,z.toJSONSchema(hmvCommand))
  const keycloakId=randomUUID()
  await ok('/users',{roles:['practitioner'],name:'Prüfkonto',email:keycloakId+'@example.invalid',keycloakId})
  const other=await login(keycloakId)
  for(const endpoint of [path,'/modules/hmv/statistics','/modules/hmv/catalog']) {
    assert.equal((await fetch(url+endpoint,{headers:other})).status,403)
  }
  const different=await ok('/patients',{firstName:'Maja',lastName:'Übung',birthDate:'1999-01-01'})
  let s:RecordState=await ok(path)
  const manual={type:'KVK',Kostentraegerkennung:'108416214',Versicherten_ID:'A123456789',WOP:'72',Versichertenart:'1',
    Vorname:'Eva',Nachname:'Test',Strasse:'Testweg',Hausnummer:'7',Postleitzahl:'10115',Ort:'Berlin',SKT4124:''}
  assert.equal((await send(path,{action:'manual',card:manual,revision:s.revision})).status,400)
  const otherPath=path.replace(patient.id,different.id)
  async function record(body:object) {
    const {revision}=await ok(otherPath)
    await ok(otherPath,{...body,revision})
    return ok(otherPath)
  }
  await record({action:'manual',card:manual})
  await record({action:'proof',date})
  const reread=await record({action:'proof',date:'2027-01-03'})
  assert.deepEqual(reread.proofs,['2027-01-03',date])
  assert.equal(reread.person.card.Strasse,'Testweg')
  assert.equal(reread.person.card.Vorname,'Eva')
  const skt=await record({action:'manual',card:{...manual,type:'SKT',Versicherten_ID:'',SKT4124:'123456789012345'}})
  assert.equal(skt.person.proof,undefined)
  assert.equal(skt.person.card.SKT4124,'123456789012345')
  await ok(path,{action:'proof',date,revision:s.revision})
  s=await ok(path)
  const group=data.groups.find(g=>g.id==='WS')!
  const o:Order={...changeGroup(fresh(date),group),codes:['M54.0-','Z98.8'],diagnosis:'Test',
    symptoms:['a','b'],blank:true,frequency:null,visit:false,report:true}
  const issue=(order:Order)=>({action:'issue',order,confirmed:true,acceptWarnings:false,revision:s.revision})
  const role=await ok('/roles',{name:'MFA Vorbereitung',permissions:['hmv.prepare.write']})
  const staffId=randomUUID()
  await ok('/users',{name:'MFA Test',email:staffId+'@example.invalid',keycloakId:staffId,roles:[role.id]})
  const staff=await login(staffId)
  const byStaff=(body:object)=>fetch(url+path,{method:'POST',
    headers:{...staff,'Content-Type':'application/json'},body:JSON.stringify(body)})
  assert.equal((await byStaff({action:'prepare',order:o,revision:s.revision})).status,201)
  s=await ok(path)
  assert.deepEqual(s.draft,o)
  assert.equal((await byStaff(issue(o))).status,403)
  assert.equal((await fetch(url+'/modules/hmv/statistics',{headers:staff})).status,403)
  const key=randomUUID()
  const cmd=issue(o)
  const responses=await Promise.all([send(path,cmd,key),send(path,cmd,key)])
  assert.deepEqual(responses.map(r=>r.status),[201,201])
  assert.equal((await send(path,cmd)).status,409)
  s=await ok(path)
  assert.equal(s.history.length,1)
  assert.equal(s.draft,undefined)
  const regular:Order={...o,blank:false,primary:[emptyLine('KG',3),emptyLine('MT',3)],
    extra:emptyLine('Wärmetherapie mittels heiße Rolle',6),frequency:group.frequencies[0]}
  assert.equal((await send(path,issue({...regular,blank:true}))).status,422)
  const saved=await ok(path,issue(regular))
  s=await ok(path)
  assert.equal(s.history[0].cents,19392)
  assert.equal((await send(path.replace(patient.id,different.id)+'/'+saved.id+'/pdf')).status,404)
  assert.equal((await send(path,issue({...regular,primary:[emptyLine('Ernährungstherapie',1)],extra:null}))).status,422)
  assert.equal((await send(path,issue({...regular,symptoms:['i','a']}))).status,422)
  assert.equal((await send(path,issue({...regular,symptoms:['i'],description:''}))).status,422)
  assert.equal((await send(path+'/'+saved.id+'/pdf')).status,200)
  const invalid={...regular,primary:[emptyLine('KG',4),emptyLine('MT',4)],extra:{...regular.extra!,qty:8}}
  assert.equal((await send(path,issue(invalid))).status,422)
  const single={...invalid,primary:[emptyLine('KG',7)],extra:{...regular.extra!,qty:7}}
  const fixed=correct(single,evaluate(single,data,s))
  assert.deepEqual([fixed.primary[0].qty,fixed.extra?.qty],[6,6])
  assert.equal((await send(path,issue(single))).status,422)
  assert.equal((await send(path.replace('/orders','/entries'),{formId:'prescription',values:{summary:'a',data:'{}'}})).status,403)
  await ok(path,{action:'cancel',target:saved.id,revision:s.revision})
  assert.equal((await ok('/modules/hmv/statistics')).length,1)
  const records=await ok(path)
  assert.ok(records.history[0].canceled)
  const stats='/modules/hmv/statistics'
  assert.equal((await send(stats,{ids:[saved.id]})).status,409)
  const full=await (await send(stats,{includeCanceled:true})).text()
  assert.equal(full.trim().split('\r\n').length,3)
  assert.ok(full.includes(saved.id)&&full.includes(records.history[0].canceled))
  const subset=await (await send(stats,{ids:[records.history[1].id]})).text()
  assert.ok(!subset.includes(saved.id)&&subset.includes(records.history[1].id))
  assert.equal((await send(path+'/'+saved.id+'/pdf')).status,404)
  const withoutProof={...regular,date:'2027-01-03'}
  s=records
  assert.equal((await send(path,issue(withoutProof))).status,422)
  assert.equal((await send(path,{...issue(withoutProof),acceptWarnings:true})).status,201)
  process.env.SEED_DEMO='false'
  assert.equal((await send(path)).status,403)
})

test('P3-09 · zwei Fallketten, Dreisteller, Sechsmonatsgrenze, Storno und LANR',()=>{
  function issue(id:string,code:string) {
    const order:Order={...fresh('2026-06-16'),codes:[code,''],group:'AA',blank:false}
    return {...evaluate(order,sample,state).receipt,id,author:'Ärztin',authorId:'a'}
  }
  const a=issue('a','C33.5'),b=issue('b','R11.8')
  const s={...state,history:[a,b]}
  const o:Order={...fresh(date),group:'AA',codes:['R11.1','C33.9']}
  assert.equal(findCases(o,s).length,2)
  assert.equal(findCases({...o,date:'2026-12-17'},s).length,0)
  assert.equal(findCases({...o,blank:true},s).length,0)
  const blank={...a,id:'blank',order:{...a.order,blank:true,date:'2026-07-01'}}
  assert.equal(findCases(o,{...s,history:[blank,a]}).length,0)
  assert.equal(findCases(o,{...s,history:[a,{...b,canceled:date}]}).length,1)
  assert.equal(findCases(o,{...s,person:{...s.person,lanr:'2'}}).length,0)
  assert.equal(findCases(o,{...s,person:{...s.person,id:'2'}}).length,0)
})
test('P3-18 · Akutzeitraum und regionale Ausnahme wirken unabhängig',()=>{
  const need={kind:'BVB' as const,first:'B5-',second:'A12',groups:['AA'],region:'39',note:'',months:6,min:15,max:null}
  const o:Order={...fresh(date),group:'AA',codes:['A12','B56'],acute:['','2026-06-16']}
  const data={...sample,needs:[need]}
  assert.equal(evaluate(o,data,state).receipt.bvb,true)
  assert.equal(evaluate({...o,acute:['','2026-06-15']},data,state).receipt.bvb,false)
  assert.equal(evaluate(o,data,state).extended,false)
  assert.equal(evaluate(o,{...data,needs:[{...need,region:''}]},state).extended,true)
  assert.equal(evaluate(o,{...data,needs:[{...need,region:'72'}]},state).receipt.bvb,false)
})
test('P3-34/36 · Bestandteile nicht einzeln filtern, CSV sicher und Storno ausgeschlossen',()=>{
  const o:Order={...fresh(date),combo:emptyLine('Kombination',2),parts:['A','B','C'],goal:' =1+1'}
  const i={...evaluate(o,sample,state).receipt,id:'1',author:'A',authorId:'2'}
  assert.equal(select([i],{Vorrangig:'A'}).length,0)
  assert.equal(select([i],{Kombination:'Kombination',Von:date,Bis:date}).length,1)
  assert.equal(select([{...i,canceled:date}],{}).length,0)
  assert.match(csv([i]),/"' =1\+1"/)
})
if(ready) test('P3-01/11 · Genehmigung nach Diagnose, Krankenkasse, Frist und Mittel',()=>{
  const data=testData()
  const group=data.groups.find(g=>g.id==='EX')!
  const o:Order={...changeGroup(fresh(date),group),codes:['S82.21',''],primary:[emptyLine('KG',7)]}
  const approval={id:'1',carrier:'108416214',group:'EX',codes:['S82.21'],until:'2027-01-01',remedies:['KG'],note:''}
  const s={...state,person:{...state.person,card:{Kostentraegerkennung:'108310400'}},approvals:[approval]}
  assert.equal(evaluate(o,data,s).extended,true)
  assert.equal(evaluate({...o,date:approval.until},data,s).extended,false)
  const wrongUnit=evaluate({...o,frequency:{low:3,high:null,unit:'einheiten_pro_tag'}},data,s)
  assert.ok(wrongUnit.messages.some(m=>m.rule==='P3-13'&&m.level==='block'))
  for(const field of ['massage','standard']) {
    const order=field==='massage'?{...o,primary:[emptyLine('KMT',13)]}:
      {...o,primary:[],combo:emptyLine(group.combo[0].name,13)}
    const r=evaluate(order,data,{...s,approvals:[{...approval,remedies:[]}]})
    assert.equal(r.extended,true)
    assert.ok(r.messages.some(m=>m.level==='block'&&m.text.includes('max. 12')))
  }
  for(const a of [{carrier:'2'},{codes:['S82.22']},{group:'WS'},{until:'2026-12-15'},{remedies:['MT']}])
    assert.equal(evaluate(o,data,{...s,approvals:[{...approval,...a}]}).extended,false)
})
