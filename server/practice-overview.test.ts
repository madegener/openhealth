import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {calendarDate,clock,plusDays} from '../shared/dates.js'
import {privateVersion} from '../shared/fees.js'
import {formPermission} from '../shared/modules.js'
import {testServer} from './testing.js'
import {overviewDay} from './practice-overview.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const date='2028-03-20'
const path='/practice/overview'
const range=path+'?from='+date+'&to='+date
async function setup(t:TestContext) {
  const {url,login,pool}=await testServer(t)
  const client=(headers:Record<string,string>)=>async(route:string,data?:object,status=data?201:200)=>{
    const response=await fetch(url+route,{method:data?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(data)})
    const body=await response.json()
    if(response.status!==status) assert.fail(route+' '+response.status+' '+JSON.stringify(body))
    assert.equal(response.headers.get('cache-control'),'no-store')
    return body
  }
  const admin=client(await login())
  const {user}=await admin('/me')
  const patient=await admin('/patients',{firstName:'Klara',lastName:'Überblick',birthDate:'1999-12-01'})
  const other=await admin('/patients',{firstName:'Eva',lastName:'Probelauf',birthDate:'1996-11-02'})
  const slot={userId:user.id,patientId:patient.id,date,type:'Behandlung',room:'Beispielraum',notes:'Nicht in der Übersicht'}
  async function staff(params:object) {
    const keycloakId=randomUUID()
    const {id}=await admin('/users',{name:'Probe',email:keycloakId+'@example.invalid',keycloakId,...params})
    return {id,call:client(await login(keycloakId))}
  }
  return {admin,pool,slot,other,staff}
}

test('Praxisübersicht · zehn Fenster, zwei Absagen, ein neuer Termin im selben Fenster und ein Ersatz an einem anderen Tag',pg,async t=>{
  const {admin,pool,slot,other}=await setup(t)
  const ids:string[]=[]
  for(let i=0;i<10;i++) ids.push((await admin('/appointments',{...slot,start:clock(480+30*i),end:clock(510+30*i)})).id)
  for(const id of [ids[2],ids[5]]) await admin('/appointments/'+id+'/cancel',{revision:1,reason:'Vertraulicher Testgrund'},200)
  await pool.query(`UPDATE appointments SET cancelled_at=((day+starts_at) AT TIME ZONE 'Europe/Berlin')-
    CASE WHEN id=$1 THEN interval '24 hours' ELSE interval '24 hours 1 minute' END WHERE cancelled_at IS NOT NULL`,[ids[2]])
  await admin('/appointments',{...slot,start:'09:00',end:'09:30',patientId:other.id})
  await admin('/appointments',{...slot,date:plusDays(date,1),start:'10:30',end:'11:00',replacesId:ids[5]})
  const result=await admin(range)
  assert.deepEqual(result.totals,{windows:10,occupied:9,bookings:9,cancellations:2,shortNotice:1,
    refilled:1,partial:0,gaps:1,moved:1,releasedMinutes:60,refilledMinutes:30,gapMinutes:30,
    capacityMinutes:600,occupiedMinutes:270,freeMinutes:330})
  assert.deepEqual(result.days,[{date,...result.totals}])
  assert.equal('outstanding' in result,false)
  for(const value of [slot.patientId,slot.userId,other.id,ids[0],'Vertraulicher Testgrund','Überblick',slot.room,slot.notes]) {
    assert.ok(!JSON.stringify(result).includes(value))
  }
  const both=await admin(range.slice(0,-10)+plusDays(date,1))
  assert.equal(both.totals.windows,10)
  assert.equal(both.totals.bookings,10)
  assert.equal(both.totals.occupied,9)
  assert.equal(both.totals.moved,1)
  assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='practice.overview.viewed'")).rowCount,2)
})

test('Praxisübersicht · Teilbelegung, angrenzende und wiederholte Absagen sowie Öffnungszeiten',()=>{
  const slot=(start:number,end:number,cancelled=false,staff='A')=>({start,end,cancelled,staff,shortNotice:false,moved:false,replacement:false})
  const data=overviewDay({start:60,end:150},new Set(['A']),[
    slot(50,90,true),slot(50,90,true),slot(90,120,true),slot(40,70),slot(70,80),slot(90,120),slot(80,90,false,'B'),
  ])
  assert.equal(data.cancellations,3)
  assert.equal(data.releasedMinutes,70)
  assert.equal(data.refilledMinutes,60)
  assert.equal(data.partial,1)
  assert.equal(data.refilled,1)
  assert.equal(data.gapMinutes,10)
  assert.equal(data.capacityMinutes,90)
  assert.equal(data.freeMinutes,40)
})

test('Praxisübersicht · Zugang, Abwesenheit und begrenzte Zeiträume',pg,async t=>{
  const {staff,admin}=await setup(t)
  for(const config of [{role:'reception'},{role:'practitioner',teamOnly:true},{role:'practitioner',coverageOnly:true}]) {
    const {call,id}=await staff(config)
    await call(range,undefined,403)
    await call(range+'&billing=billing',undefined,403)
    if(config.role==='practitioner') await admin('/appointments/absences',{from:date,to:date,userId:id})
  }
  assert.equal((await admin(range)).totals.capacityMinutes,600)
  await admin(path,undefined,400)
  await admin(path+'?from=2028-02-01&to=2028-01-31',undefined,400)
  await admin(path+'?from=2028-01-01&to=2028-04-02',undefined,400)
  await admin(range+'&name=Test',undefined,400)
})

test('Praxisübersicht · offener Saldo und Erstattung getrennt, Finanzzugriff bei fehlendem Leserecht gesperrt',pg,async t=>{
  const {admin,pool,slot}=await setup(t)
  const bill=range+'&billing=billing'
  await admin('/modules/billing/install',{},200)
  await admin('/modules/billing/activate',{},200)
  const post=(cmd:object)=>admin('/modules/billing/patients/'+slot.patientId+'/billing',cmd)
  const today=calendarDate()
  const input={issuer:'Probe',issuerAddress:'Testweg 1',taxId:'TEST-123',recipient:'Rechnungsempfang',
    recipientAddress:'Übungsweg 2',terms:'Probe',due:today,taxRate:0,exemption:'Testgrund',
    items:[{scheme:'Privat',description:'Übungsposition',code:'TEST',date:today,quantity:1,amount:1234,version:privateVersion}]}
  for(const cancel of [false,true]) {
    const {id:draftId}=await post({action:'draft',input})
    const {id:invoiceId}=await post({action:'issue',draftId,confirmed:true})
    await post({action:'pay',invoiceId,date:today,amount:300,method:'Bar'})
    if(cancel) await post({action:'cancel',invoiceId,confirmed:true,reason:'Nur Test'})
  }
  await post({action:'draft',input})
  const result=await admin(bill)
  assert.deepEqual(result.outstanding,{moduleId:'billing',asOf:today,count:1,cents:934,overdue:0,overdueCents:0,refunds:1,refundCents:300})
  assert.doesNotMatch(JSON.stringify(result),/RE-|ST-|Rechnungsempfang|Übungsposition|Überblick/)
  assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='billing.overview.viewed'")).rowCount,1)
  await admin('/modules/billing/deactivate',{},200)
  await admin(bill,undefined,409)
  await admin('/modules/billing/activate',{},200)
  await pool.query("UPDATE access_roles SET permissions=array_remove(permissions,$1) WHERE id='admin'",[formPermission('billing','payment','read')])
  await admin(bill,undefined,403)
  assert.equal('outstanding' in await admin(range),false)
})
