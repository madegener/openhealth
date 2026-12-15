import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {calendarDate,plusDays} from '../../shared/dates.js'
import {feeCatalog,privateVersion} from '../../shared/fees.js'
import {type BillingState,type LedgerRow} from '../../shared/billing.js'
import {verifyAudit} from '../audit-chain.js'
import {snapshotTransaction} from '../helpers.js'
import {requestCopy,testServer} from '../testing.js'
import {billingState} from './billing-state.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const base='/modules/billing'
const date=calendarDate()
const item={scheme:'Privat',description:'Übungsposition',code:'TEST',date,quantity:2,amount:1234,version:privateVersion}
const input={issuer:'Übungspraxis',issuerAddress:'Testweg 1, Teststadt',taxId:'TEST-123',recipient:'Rechnungsempfang',
  recipientAddress:'Übungsweg 2, Dorf',terms:'Zahlung an die Testpraxis',due:date,taxRate:0,exemption:'Testgrund',items:[item]}
const draft={action:'draft',input}
const issue=(draftId:string)=>({action:'issue',draftId,confirmed:true})
const reason='Testkorrektur'
const cancel=(invoiceId:string)=>({action:'cancel',invoiceId,confirmed:true,reason})
const pay=(invoiceId:string,amount:number)=>({action:'pay',invoiceId,date,amount,method:'Bar',reference:'Referenzprobe'})

async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const headers=await login()
  async function send(path:string,body?:object,extra:Record<string,string>={},method=body?'POST':'GET') {
    return fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json',...extra},body:JSON.stringify(body)})
  }
  async function api(path:string,body?:object,status=body?201:200,extra?:Record<string,string>) {
    const res=await send(path,body,extra)
    if(res.status!==status) assert.fail(path+' '+res.status+' '+await res.text())
    return res.json()
  }
  await api(base+'/install',{},200)
  await api(base+'/activate',{},200)
  const person=async(firstName:string)=>'/patients/'+(await api('/patients',{firstName,lastName:'Übung',birthDate:'1999-02-01'})).id
  const path=await person('Nina')
  const billing=base+path+'/billing'
  const state=():Promise<BillingState>=>api(billing)
  const book=(data:object,status=201)=>api(billing,data,status)
  const ledger=():Promise<LedgerRow[]>=>api(base+'/billing')
  const print=async(id:string)=>{
    const res=await send(billing+'/'+id+'/print')
    assert.equal(res.status,200)
    assert.equal(res.headers.get('content-type'),'application/pdf')
    const bytes=Buffer.from(await res.arrayBuffer())
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-')
    return bytes
  }
  return {api,send,person,path,billing,state,book,ledger,print,pool,url,login,headers}
}

test('Privatabrechnung · Entwürfe mit Versionskonflikt, Leistungsbezug und Freigabe nach Verwerfen oder Storno',pg,async t=>{
  const {api,send,person,path,billing,book,state,ledger}=await setup(t)
  const {code,quantity,amount}=item
  const entries=base+path+'/entries'
  const {id:serviceId}=await api(entries,{formId:'service',values:{scheme:'Sonstige',code,date,quantity,amount}})
  const linked={...item,serviceId}
  const create={...draft,input:{...input,items:[linked]}}
  await api(base+await person('Andreas')+'/billing',create,400)
  for(const patch of [{amount:80},{quantity:3},{date:plusDays(date,-1)},{code:'ABC'},{serviceId:randomUUID()}]) {
    await book({...draft,input:{...input,items:[{...linked,...patch}]}},400)
  }
  await book({...draft,input:{...input,items:[linked,linked]}},409)
  const race=await Promise.all([send(billing,create),send(billing,create)])
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409])
  const first=(await state()).drafts[0]
  assert.equal((await state()).reserved[serviceId],first.id)
  const {id}=await book({...create,previous:first.id})
  assert.equal((await state()).drafts[0].revision,2)
  await book({...create,previous:first.id},409)
  await book(issue(first.id),409)
  await book({...issue(id),confirmed:false},400)
  await book({action:'discard',draftId:id})
  assert.equal((await state()).drafts[0].status,'Verworfen')
  assert.deepEqual(await ledger(),[])
  await book(issue(id),409)
  const next=await book(create)
  const invoice=await book(issue(next.id))
  assert.equal((await state()).reserved[serviceId],invoice.id)
  await book(create,409)
  await book(cancel(invoice.id))
  assert.deepEqual((await state()).reserved,{})
  await book(create)
  assert.equal((await ledger()).length,2)
})

test('Privatabrechnung · Preisprüfung, Steuer, eingefrorene Identität, Ausdruck und Aktenkopie',pg,async t=>{
  const {api,send,path,book,state,print,pool,url,headers}=await setup(t)
  const gop={...feeCatalog.find(f=>f.scheme==='GOP' && f.code==='870')!,date}
  const goae={...feeCatalog.find(f=>f.scheme==='GOÄ' && f.code==='1')!,date}
  for(const patch of [{items:[]},{total:1},{exemption:''},{taxRate:7},{due:plusDays(date,-1)},
    {items:[{...item,date:plusDays(date,1)}]},{items:[{...item,amount:0.1}]},{items:[{...item,scheme:'EBM'}]},
    {items:[{...goae,factor:260}]},{items:[{...gop,points:10}]}]) {
    await book({...draft,input:{...input,...patch}},400)
  }
  const combined={...draft,input:{...input,taxRate:19,exemption:'',items:[item,goae,gop]}}
  const {id}=await book(combined)
  const {data}= (await state()).drafts[0]
  assert.equal(data.net,2468+1072+10055)
  assert.equal(data.tax,Math.round(data.net*0.19))
  assert.equal(data.total,data.net+data.tax)
  assert.equal((await send(path,{revision:1,firstName:'Martina'},{},'PATCH')).status,200)
  await book(issue(id),409)
  const revision=await book({...combined,previous:id})
  const invoice=await book(issue(revision.id))
  assert.equal((await state()).invoices[0].data.patientName,'Martina Übung')
  const original=await print(invoice.id)
  assert.equal((await send(path,{revision:2,firstName:'Sabine'},{},'PATCH')).status,200)
  const payment=await book(pay(invoice.id,100))
  await print(payment.id)
  const reversal=await book(cancel(invoice.id))
  await print(reversal.id)
  assert.ok(original.equals(await print(invoice.id)))
  const copy=await requestCopy(url+path+'/archive',headers)
  assert.ok(copy.ok)
  const bytes=Buffer.from(await copy.arrayBuffer())
  assert.ok(bytes.includes('Behandelt  Martina Übung'))
  assert.ok(bytes.includes('GOÄ 1'))
  assert.ok(bytes.includes('Referenzprobe'))
  assert.ok(bytes.includes('ST-'+date.slice(0,4)))
  const {rows}=await pool.query('SELECT protected_data FROM module_entries')
  assert.ok(rows.every(r=>!r.protected_data.includes(input.issuer) && !r.protected_data.includes('Referenzprobe')))
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
  const log=await api('/audit/search',{action:'billing.paid'},200)
  assert.equal(log.items.length,1)
  assert.ok(!JSON.stringify(log).includes('Referenzprobe'))
})

test('Privatabrechnung · Teilzahlung, Wiederholung, Überzahlung, Korrekturen und Erstattung',pg,async t=>{
  const {api,send,billing,path,book,state,ledger,pool}=await setup(t)
  const {id}=await book(issue((await book(draft)).id))
  const invoice=async()=> (await state()).invoices[0]
  const entries=await api(base+path+'/entries')
  assert.equal(billingState(entries,plusDays(date,1)).invoices[0].overdue,true)
  assert.equal((await invoice()).overdue,false)
  const key={'Idempotency-Key':randomUUID()}
  const partial={...pay(id,1000),expectedRevision:0}
  const [a,b]=await Promise.all([api(billing,partial,201,key),api(billing,partial,201,key)])
  assert.deepEqual(a,b)
  await api(billing,pay(id,1),409,key)
  assert.equal((await invoice()).status,'Teilbezahlt')
  assert.equal((await ledger())[0].balance,1468)
  for(const patch of [{date:plusDays(date,-1)},{date:plusDays(date,1)},{amount:-1},{amount:0},{amount:0.001}]) {
    await book({...pay(id,1000),...patch},400)
  }
  await book(partial,409)
  await book({...cancel(id),expectedRevision:0},409)
  const refund={...pay(id,1000),action:'refund',reason}
  await book(refund,409)
  await book(pay(id,1469),409)
  const concurrent=await Promise.all([send(billing,pay(id,1468)),send(billing,pay(id,1468))])
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[201,409])
  assert.equal((await invoice()).status,'Bezahlt')
  const correct=(paymentId:string)=>({action:'correct',invoiceId:id,paymentId,reason})
  const correction=await book(correct(a.id))
  await book(correct(a.id),409)
  await book(correct(correction.id),409)
  assert.equal((await invoice()).balance,1000)
  const part=await book({...partial,expectedRevision:3})
  await book({...cancel(id),reason:' '},400)
  await book(cancel(id))
  await book(cancel(id),409)
  await book(pay(id,1),409)
  assert.equal((await invoice()).balance,-2468)
  assert.equal((await invoice()).status,'Erstattung offen')
  const first=await book(refund)
  await book({...refund,amount:1469},409)
  await book(correct(first.id))
  await book({...refund,amount:2468})
  await book(correct(part.id),409)
  await book(refund,409)
  const [row]=await ledger()
  assert.equal(row.status,'Storniert')
  assert.equal(row.paid,0)
  assert.equal(row.balance,0)
  assert.equal((await invoice()).payments.length,7)
  const csv=await (await send(base+'/billing/export')).text()
  assert.match(csv,/RE-\d{4}-000001.+Storniert.+ST-\d{4}-000002";"-2468";"0";"0"/)
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})

test('Privatabrechnung · praxisweit eindeutige Nummern und keine fremden Belege',pg,async t=>{
  const {api,send,person,billing,book,ledger}=await setup(t)
  const other=base+await person('Bastian')+'/billing'
  const a=issue((await book(draft)).id)
  const b=issue((await api(other,draft)).id)
  const race=await Promise.all([send(billing,a),send(other,b),send(billing,a)])
  assert.deepEqual(race.map(r=>r.status).sort(),[201,201,409])
  const rows=await ledger()
  assert.deepEqual(rows.map(row=>row.number.slice(-6)),['000002','000001'])
  const id=rows.find(row=>row.patient.firstName==='Bastian')!.id
  await book(pay(id,100),404)
  await book(cancel(id),404)
  assert.equal((await send(billing+'/'+id+'/print')).status,404)
  const first=rows.find(row=>row.id!==id)!
  const payment=await api(other,pay(id,10))
  await book({action:'correct',invoiceId:first.id,paymentId:payment.id,reason},409)
})

test('Privatabrechnung · gesonderte Rechte für Entwürfe, Zahlungen und Dateiausgabe',pg,async t=>{
  const {api,send,billing,book,login}=await setup(t)
  const {id}=await book(issue((await book(draft)).id))
  const {id:role}=await api('/roles',{name:'Kasse',permissions:['billing.payment.write']})
  async function account(roles:string[]) {
    const keycloakId=randomUUID()
    await api('/users',{name:'Kasse',email:keycloakId+'@example.invalid',roles,keycloakId})
    return login(keycloakId)
  }
  const cashier=await account([role])
  const staff=await account(['practitioner'])
  for(const path of [billing,base+'/billing']) {
    assert.equal((await send(path,undefined,staff)).status,403)
    assert.equal((await send(path,undefined,cashier)).status,200)
  }
  for(const path of [billing+'/'+id+'/print',base+'/billing/export']) {
    assert.equal((await send(path,undefined,cashier)).status,403)
  }
  for(const cmd of [draft,issue(randomUUID()),cancel(id)]) assert.equal((await send(billing,cmd,cashier)).status,403)
  assert.equal((await send(billing,pay(id,100),staff)).status,403)
  assert.equal((await send(billing,pay(id,100),cashier)).status,201)
})

test('Privatabrechnung · Vertretung sieht nur freigegebene Akten in Liste, CSV, PDF und Buchungen',pg,async t=>{
  const {api,send,person,path,billing,book,login}=await setup(t)
  const {id}=await book(issue((await book(draft)).id))
  const other=base+await person('Bruno')+'/billing'
  const {id:second}=await api(other,issue((await api(other,draft)).id))
  const {id:role}=await api('/roles',{name:'Vertretung Kasse',permissions:['billing.payment.write','core.export.run']})
  const keycloakId=randomUUID()
  const actor=await api('/users',{name:'Vertretung',email:keycloakId+'@example.invalid',roles:[role],keycloakId,coverageOnly:true})
  const list=base+'/billing'
  assert.deepEqual(await api(list,undefined,200,await login(keycloakId)),[])
  await api('/coverage/'+actor.id+'/grants',{patientId:path.split('/').pop(),
    startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString()})
  const session=await login(keycloakId)
  const rows:LedgerRow[]=await api(list,undefined,200,session)
  assert.deepEqual(rows.map(row=>row.id),[id])
  const csv=await (await send(list+'/export',undefined,session)).text()
  assert.match(csv,/Nina/)
  assert.doesNotMatch(csv,/Bruno/)
  assert.equal((await send(billing+'/'+id+'/print',undefined,session)).status,200)
  assert.equal((await send(other+'/'+second+'/print',undefined,session)).status,404)
  assert.equal((await send(other,pay(second,100),session)).status,404)
  assert.equal((await send(other,undefined,session)).status,404)
})
