// SPDX-License-Identifier: AGPL-3.0-only
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {moduleManifest,type ModuleInfo} from '../../shared/modules.js'
import {reserve,type ReservationUpdate,type Slot} from '../../shared/reservations.js'
import {testProvider} from '../test-provider.js'
import {testServer,servePool,requestCopy} from '../testing.js'
import {withLab,restorePractice,type Lab} from '../recovery-fixture.js'
import {readManifest} from './catalog.js'
import {reviewUpdate} from './reservation-update.js'
import {reservationRequest} from './reservations.js'

const example=readManifest('docs/examples/gruppenangebot')
const update=moduleManifest.parse({...example,version:'1.1.0',author:'Team C',
  publication:{...example.publication,changes:[{version:'1.1.0',summary:'Optionales Feld'},...example.publication!.changes]},
  forms:example.forms.map(f=>f.id==='booking'?f:{...f,fields:[...f.fields,{id:'material',type:'text',required:false,label:'Material'}]})})
const slot='2026-12-15T10:00'
const base='/modules/'+example.id
const chart=(id:string)=>base+'/patients/'+id
const booking=(id:string)=>chart(id)+'/reservations'
const notes=(id:string)=>chart(id)+'/entries'
const recovery=process.env.OPENHEALTH_TEST_GROUP_RECOVERY==='1'
const pg={skip:!process.env.TEST_DATABASE_URL && !recovery && 'TEST_DATABASE_URL fehlt'}

test('Platzvergabe · feste Formulare, eindeutige Uhrzeit, keine frei erfundenen Zustände',()=>{
  const [book,feedback]=example.forms
  for(const payload of [
    {explicitAccess:undefined},{permissions:['entries:read']},{publication:undefined},{dependencies:[{id:'foo',version:'1.0.0'}]},
    {reservations:{capacity:101,waitlist:true}},{reservations:{capacity:0,waitlist:true}},
    {forms:[book]},{forms:[feedback,book]},{forms:[{...book,fields:book.fields.slice(1)},feedback]},
    {forms:[{...book,fields:book.fields.map(f=>f.id==='status'?{...f,options:['Ok']}:f)},feedback]},
    {forms:[book,{...feedback,fields:[...feedback.fields,{id:'neu',type:'text',required:true,label:'Pflicht'}]}]},
  ]) assert.equal(moduleManifest.safeParse({...example,...payload}).success,false)
  for(const body of [{slot:slot+'Z'},{slot:'2026-02-29T10:00'},{slot:slot+':00'},{capacity:99},{action:'promote'},
    {action:'cancel'},{status:'Gebucht'},{patientId:randomUUID()}])
    assert.equal(reservationRequest.safeParse({slot,action:'book',...body}).success,false)
  const full={booked:['A'],waiting:[]}
  assert.throws(()=>reserve(full,'wait','B',1,false))
  assert.throws(()=>reserve(full,'book','B',1,true))
  const queue=reserve(full,'wait','B',1,true).state
  assert.throws(()=>reserve(queue,'promote','B',1,true))
  const next=reserve(queue,'wait','C',1,true).state
  const gap=reserve(next,'cancel','A',1,true).state
  assert.throws(()=>reserve(gap,'promote','C',1,true))
  assert.throws(()=>reserve(gap,'book','A',1,true))
  assert.deepEqual(reserve(gap,'promote','B',1,true).state,{booked:['B'],waiting:['C']})
  assert.deepEqual(full,{booked:['A'],waiting:[]})
})

test('Modulpflege · Rechteausweitung, Umdeutung, Feldverlust und ältere Fassungen bleiben gesperrt',()=>{
  for(const candidate of [example,{...update,reservations:undefined,explicitAccess:undefined},
    {...update,apiVersion:2},{...update,forms:update.forms.map(f=>({...f,name:'Neuer Sinn'}))}])
    assert.ok(reviewUpdate(example,moduleManifest.parse(candidate)).blocked)
  assert.ok(reviewUpdate(update,moduleManifest.parse({...example,version:'1.2.0',
    publication:{...example.publication,changes:[{version:'1.2.0',summary:'Ohne Feld'},...update.publication!.changes]}})).blocked)
})

type Headers=Record<string,string>
function client(url:string,session:Headers) {
  return async(path:string,body?:object,status=body?201:200,key?:string)=>{
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...session,'Content-Type':'application/json',
      ...(key && {'Idempotency-Key':key})},body:JSON.stringify(body)})
    const data=response.status===204?undefined:await response.json()
    assert.equal(response.status,status,path+' '+JSON.stringify(data))
    return data
  }
}

async function practice(t:TestContext,capacity:number) {
  const identity={...testProvider,adminSub:randomUUID(),issuer:'https://test-'+capacity+'.example.invalid'}
  const {url,login,pool}=await testServer(t,false,identity)
  const admin=await login()
  const owner=client(url,admin)
  const director=(await owner('/me')).user
  const manifest={...example,reservations:{capacity,waitlist:true}}
  assert.equal((await owner('/modules/import',manifest)).active,false)
  await owner(base+'/activate',{},200)
  const member=async(roles:string[])=>{
    const keycloakId=randomUUID()
    await owner('/users',{keycloakId,name:'Team '+roles[0],email:keycloakId+'@example.invalid',roles})
    return client(url,await login(keycloakId))
  }
  const front=await owner('/roles',{name:'Gruppenempfang',permissions:[example.id+'.booking.write']})
  assert.deepEqual(front.permissions.sort(),['core.patients.read',example.id+'.booking.read',example.id+'.booking.write'])
  const treatment=await owner('/roles',{name:'Gruppenleitung',permissions:[example.id+'.feedback.write']})
  const [desk,second,clinician]=await Promise.all([member([front.id]),member([front.id]),member([treatment.id])])
  const people:string[]=[]
  for(const firstName of ['Maja','Helena','Karl','Nora','Otto','Erik']) {
    const person=await owner('/patients',{firstName,lastName:'Gruppentest',birthDate:'2000-03-0'+(people.length+1)})
    people.push(person.id)
  }
  const [a,b,c,d,e,f]=people
  const send=(id:string)=>desk(booking(id),{slot,action:'wait'})
  await (await member(['reception']))(booking(a),undefined,403)
  await (await member(['practitioner']))(notes(a),undefined,403)
  await clinician(booking(a),{slot,action:'book'},403)
  await desk(notes(a),undefined,403)
  await desk('/patients/'+a+'/entries',undefined,403)
  await owner(notes(a),{formId:'booking',values:{slot,capacity,status:'Gebucht'}},403)
  const key=randomUUID()
  const first=await desk(booking(a),{slot,action:'book'},201,key)
  assert.deepEqual(await desk(booking(a),{slot,action:'book'},201,key),first)
  await send(b)
  await send(c)
  const race=await Promise.all([send(d),second(booking(e),{slot,action:'wait'})])
  const display=async(id:string):Promise<Slot>=>(await desk(booking(id))).slots[0]
  assert.deepEqual(await display(f),{slot,capacity,booked:Math.min(capacity,5),waiting:capacity===4?1:0})
  const feedback=(booking:string,notes:string)=>({formId:'feedback',values:{booking,notes}})
  if(capacity===4) {
    assert.deepEqual(race.map(r=>r.values.status).sort(),['Gebucht','Warteliste'])
    const waiting=race.find(r=>r.values.status==='Warteliste')
    const person=waiting.patientId
    await clinician(notes(person),feedback(waiting.id,'Noch nicht bestätigt'),409)
    await desk(booking(f),{slot,action:'book'},409)
    await desk(booking(a),{slot,action:'cancel',previous:first.id})
    await desk(booking(a),{slot,action:'cancel',previous:first.id},409)
    await clinician(notes(a),feedback(first.id,'Zu spät'),409)
    await desk(booking(f),{slot,action:'book'},409)
    const openings=await desk(base+'/reservations/openings')
    assert.equal(openings.length,1)
    assert.equal(openings[0].patient.id,person)
    await clinician(base+'/reservations/openings',undefined,403)
    await desk(booking(person),{slot,action:'promote',previous:waiting.id})
    await second(booking(person),{slot,action:'promote',previous:waiting.id},409)
    assert.deepEqual(await display(f),{slot,capacity,booked:4,waiting:0})
    assert.deepEqual(await desk(base+'/reservations/openings'),[])
  }
  const one=(await display(b)).own!.id,two=(await display(c)).own!.id
  await clinician(notes(b),feedback(two,'Falsche Akte'),400)
  const own=await clinician(notes(b),feedback(one,'Rückmeldung Birke'))
  const other=await clinician(notes(c),feedback(two,'Rückmeldung Zeder'))
  assert.ok(!JSON.stringify(await display(b)).includes('Birke'))
  const copy=await requestCopy(url+'/patients/'+b+'/archive',admin)
  assert.equal(copy.status,200)
  const archive=Buffer.from(await copy.arrayBuffer())
  assert.ok(archive.includes('Rückmeldung Birke'))
  for (const token of ['Rückmeldung Zeder',other.id,two,...people.filter(p=>p!==b)])
    assert.ok(!archive.includes(token),'Fremde Angaben in der Kopie')
  return {owner,clinician,desk,director,identity,pool,capacity,b,one,own,display}
}

async function handoff(t:TestContext,lab?:Lab) {
  const first=await practice(t,6),second=await practice(t,4)
  for(const site of [first,second]) {
    const {owner,capacity,b,one,own,desk,clinician,display}=site
    const path=base+'/reservations/'
    const card=async(call:typeof owner)=>((await call('/modules')) as ModuleInfo[]).find(m=>m.id===example.id)!
    const body={manifest:update}
    await desk(path+'preview',body,403)
    const review:ReservationUpdate=await owner(path+'preview',body,200)
    assert.equal(review.blocked,undefined)
    assert.deepEqual(review.addedFields,['Material'])
    assert.equal(review.capacity,capacity)
    const apply={...body,sha256:review.sha256,confirmed:true}
    await owner(path+'upgrade',{...apply,manifest:{...update,author:'Anderes Team'}},409)
    await owner(path+'upgrade',{...apply,confirmed:false},400)
    const original=await display(b)
    // Keep an actual pre-update dump on a separate server for the return path.
    if(lab && site===second) await restorePractice(lab,site,async pool=>{
      const restored=await servePool(t,pool,site.identity)
      const check=client(restored.url,await restored.login())
      await upgrade()
      assert.equal((await card(check)).version,example.version)
      assert.deepEqual((await check(booking(b))).slots,[original])
      assert.ok((await check(notes(b))).some((item:{id:string})=>item.id===own.id))
    })
    else await upgrade()
    async function upgrade() {
      await owner(path+'upgrade',apply,204)
      await owner(path+'upgrade',apply,409)
      assert.equal((await card(owner)).version,update.version)
      assert.equal((await card(owner)).inspection?.origin,'offline')
      assert.deepEqual(await display(b),original)
      assert.deepEqual((await clinician(notes(b)))[0],own)
      await clinician(notes(b),{formId:'feedback',values:{booking:one,notes:'Zweite Fassung',material:'Holz'}})
      await desk(notes(b),undefined,403)
      await owner(base+'/deactivate',{},200)
      await desk(booking(b),undefined,409)
      const archived=await owner(chart(b)+'/archive?purpose=review')
      assert.equal(archived.manifest.reservations.capacity,capacity)
      assert.equal(archived.entries[0].values.material,'Holz')
      assert.deepEqual(archived.entries[1],own)
      assert.equal(archived.entries.length,3)
    }
  }
}

test('5.0 · zwei Praxen, gleichzeitige Anmeldungen, Aktenkopie, Teamwechsel und Stilllegung',pg,async t=>{
  if(recovery) return withLab(t,handoff)
  await handoff(t)
})
