import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {priceSeries,schedule,type ReviewInput,type RemedyCase} from '../../shared/remedies.js'
import {testServer,requestCopy} from '../testing.js'
import {verifyAudit} from '../audit-chain.js'
import {snapshotTransaction} from '../helpers.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const pid='/modules/physiotherapy'
const base='/modules/remedies'
const dates=['2026-02-02','2026-02-09']
const prescribed='2026-01-30'
const birthDate='1990-01-01'
const input:ReviewInput={code:'X0501',type:'Regulär',copay:'Pflichtig',visit:'',visitDays:[]}
const sample={title:'Test',prescribed,dates,units:2,treatment:'Krankengymnastik',complete:true,
  amendments:0,id:'probe',revision:'v1'}

test('Heilmittel · Preisstand, Einzelzuzahlung, Hausbesuch, Alters- und Fristgrenzen',()=>{
  const result=priceSeries(sample,birthDate,input)
  assert.deepEqual(result.issues,[])
  assert.equal(result.calculation.subtotal,5926)
  assert.equal(result.calculation.copay,1592)
  assert.equal(result.calculation.payer,4334)
  const visit=priceSeries(sample,birthDate,{...input,visit:'X9950',visitDays:[dates[0]]})
  assert.deepEqual(visit.issues,[])
  assert.equal(visit.calculation.subtotal,8204)
  assert.equal(visit.calculation.copay,1820)
  assert.equal(priceSeries(sample,'2015-03-04',{...input,copay:'Unter 18'}).calculation.copay,0)
  assert.equal(priceSeries(sample,birthDate,{...input,copay:'Befreit',evidence:'Nachweis geprüft'}).calculation.payer,5926)
  for(const item of schedule.items) {
    const checked=priceSeries({...sample,treatment:item.treatment},birthDate,{...input,code:item.code})
    assert.deepEqual(checked.issues,[])
    assert.equal(checked.calculation.subtotal,2*item.price)
  }
  for(const options of [{visit:'X9951',visitDays:['2026-05-01']},{visitDays:dates},{code:'X1201'},
    {code:'X9999'},{copay:'Befreit' as const},{copay:'Unter 18' as const}]) {
    assert.ok(priceSeries(sample,birthDate,{...input,...options}).issues.length>0)
  }
  for(const d of ['2015-02-08','2008-02-05','2026-02-05']) assert.ok(priceSeries(sample,d,input).issues.length>0)
  for(const override of [{dates:['2025-12-30',dates[0]]},{dates:[dates[0],dates[0]]},{complete:false},
    {prescribed:'2026-01-04'},{dates:['2026-02-02','2026-02-18']}]) {
    assert.ok(priceSeries({...sample,...override},birthDate,input).issues.length)
  }
  assert.deepEqual(priceSeries({...sample,prescribed:'2026-01-05'},birthDate,input).issues,[])
  assert.deepEqual(priceSeries({...sample,prescribed:'2026-01-19'},birthDate,{...input,type:'Dringlich'}).issues,[])
  assert.ok(priceSeries({...sample,prescribed:'2026-01-18'},birthDate,{...input,type:'Dringlich'}).issues.length)
  assert.deepEqual(priceSeries({...sample,dates:['2026-02-02','2026-02-18']},birthDate,{...input,interruption:'Begründung geprüft'}).issues,[])
  const withBreak={...input,interruption:'Ausnahme geprüft'}
  const duration=(last:string,units:number)=>priceSeries({...sample,units,
    dates:[dates[0],...dates.slice(1,units-1),...Array.from({length:Math.max(0,units-3)},(_,i)=>'2026-03-0'+(i+1)),last]},
    birthDate,withBreak).issues
  assert.deepEqual(duration('2026-05-02',2),[])
  assert.match(duration('2026-05-03',2).join(),/Behandlungsdauer/)
  assert.deepEqual(duration('2026-08-02',7),[])
  assert.match(duration('2026-08-03',7).join(),/Behandlungsdauer/)
})

async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const headers=await login()
  async function send(path:string,body?:object,extra:Record<string,string>={}) {
    return fetch(url+path,{method:body?'POST':'GET',headers:{...headers,'Content-Type':'application/json',...extra},body:JSON.stringify(body)})
  }
  async function api(path:string,body?:object,status=body?201:200,extra?:Record<string,string>) {
    const response=await send(path,body,extra)
    if(response.status!==status) assert.fail(path+' '+response.status+' '+await response.text())
    return response.json()
  }
  for(const id of [pid,base]) {
    await api(id+'/install',{},200)
    await api(id+'/activate',{},200)
  }
  const {id:patientId}=await api('/patients',{firstName:'Sonja',lastName:'Übung',birthDate})
  const {user}=await api('/me')
  const patient='/patients/'+patientId
  const path=base+patient+'/review'
  const save=(formId:string,values:object)=>api(pid+patient+'/entries',{formId,values})
  const {id:seriesId}=await save('series',{title:'Übungsserie',prescribed,units:dates.length,treatment:sample.treatment})
  const state=async():Promise<RemedyCase>=>(await api(path))[0]
  const next=async(data:object)=>({seriesId,previous:(await state()).history[0]?.id,confirmed:true,...data})
  const release=async(data:object={})=>next({action:'release',revision:(await state()).revision,input,...data})
  async function close() {
    for(const date of dates) {
      const a=await api('/appointments',{patientId,date,seriesId,userId:user.id,start:'10:00',end:'10:30',type:'Behandlung',room:'West'})
      await save('session',{date,series:seriesId,appointment:a.id,appointmentRevision:a.revision,evidence:'Bestätigt',notes:'Nicht in der Ausgabe'})
    }
    const {id:report}=await save('report',{series:seriesId,date:dates[1],notes:'Vertraulicher Bericht'})
    await save('close',{series:seriesId,kind:'Abgeschlossen',checked:2,report})
  }
  return {api,send,seriesId,state,next,release,close,path,patient,url,pool,headers,login}
}

test('Heilmittel · freigegebene Serie, pseudonyme Testdatei, Prüfstelle, Abweisung, Korrektur und Annahme',pg,async t=>{
  const {api,send,seriesId,state,next,release,close,path,patient,url,pool,headers}=await setup(t)
  await api(path,await release(),400)
  await close()
  assert.equal((await state()).complete,true)
  await api(path,await release({input:{...input,price:1}}),400)
  await api(path,await release({confirmed:false}),400)
  const draft=await release()
  const race=await Promise.all([send(path,draft),send(path,draft)])
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409])
  const [saved]=await api(base+patient+'/entries')
  assert.equal(saved.values.stage,'Freigegeben')
  assert.equal(saved.values.packet,undefined)
  const cmd=await next({action:'download'})
  const key={'Idempotency-Key':randomUUID()}
  const download=await api(path,cmd,201,key)
  assert.deepEqual(await api(path,cmd,201,key),download)
  assert.deepEqual(await api(path,await next({action:'download'})),download)
  assert.equal(download.file.body.calculation.payer,4334)
  const content=JSON.stringify(download.file)
  for(const secret of ['Übung','Sonja',birthDate,'Bericht','Nicht in der Ausgabe',seriesId,patient.slice(10)]) {
    assert.ok(!content.includes(secret))
  }
  const folder=mkdtempSync(join(tmpdir(),'oh-pruefung-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  function respond(packet:object,mode:string,tamper=false) {
    const file=join(folder,'data.json'),reply=join(folder,randomUUID()+'.json')
    writeFileSync(file,JSON.stringify(packet))
    const result=spawnSync(process.execPath,['--import','tsx','scripts/remedy-lab.mjs',file,reply,mode],{encoding:'utf8'})
    if(tamper) {assert.notEqual(result.status,0);return}
    assert.equal(result.status,0,result.stderr)
    return JSON.parse(readFileSync(reply,'utf8'))
  }
  respond({...download.file,checksum:'0'.repeat(64)},'pruefen',true)
  const response=respond(download.file,'abweisen')
  await api(path,await next({action:'feedback',response:{...response,ticket:randomUUID()}}),409)
  const feedback=await next({action:'feedback',response})
  await api(path,feedback)
  await api(path,feedback,409)
  await api(path,await release(),400)
  await api(path,await release({input:{...input,correction:'Position nachgeprüft'}}))
  const again=await api(path,await next({action:'download'}))
  assert.equal(again.file.body.version,2)
  assert.notEqual(again.file.body.ticket,download.file.body.ticket)
  await api(path,await next({action:'feedback',response}),409)
  await api(path,await next({action:'feedback',response:respond(again.file,'pruefen')}))
  assert.equal((await state()).history[0].stage,'Angenommen')
  await api(path,await release(),409)
  const copy=await requestCopy(url+patient+'/archive',headers)
  assert.ok(copy.ok && Buffer.from(await copy.arrayBuffer()).includes('Position nachgeprüft'))
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Heilmittel · Berechtigungen, Nachträge und Dublettenschutz bleiben auch nach Stilllegung wirksam',pg,async t=>{
  const {api,state,next,release,close,path,patient,seriesId,login}=await setup(t)
  await close()
  const keycloakId=randomUUID()
  await api('/users',{roles:['practitioner'],name:'Probe',email:keycloakId+'@example.invalid',keycloakId})
  const session=await login(keycloakId)
  await api(path,undefined,403,session)
  await api(path,await release(),403,session)
  const other=await api('/patients',{firstName:'Maria',lastName:'Test',birthDate})
  await api(base+'/patients/'+other.id+'/review',await release(),404)
  const {id}=await api(path,await release())
  await api(base+patient+'/entries',{formId:'review',values:{}},403)
  const note={kind:'correction',reason:'Prüfung',content:'Korrektur',entryId:id,moduleId:'remedies'}
  await api(patient+'/amendments',note,403)
  await api(patient+'/amendments',{...note,entryId:seriesId,moduleId:'physiotherapy'})
  await api(path,await next({action:'download'}),409)
  await api(path,await next({action:'withdraw',reason:'Neue Angabe'}))
  await api(path,await release({input:{...input,correction:'Nachträge berücksichtigt'}}))
  assert.equal((await state()).amendments,1)
  await api(pid+'/deactivate',{},409)
  await api(base+'/deactivate',{},200)
  await api(path,undefined,409)
  await api(base+'/activate',{},200)
  assert.equal((await state()).history[0].version,2)
})
