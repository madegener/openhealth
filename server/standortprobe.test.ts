import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {initialPractice} from '../shared/practice.js'
import {calendarDate} from '../shared/dates.js'
import type {Appointment,User} from '../shared/types.js'
import type {SeriesState,WorkItem} from '../shared/series.js'
import type {PortalBoard} from '../shared/portal.js'
import {withLab,restorePractice,cluster,type Lab} from './recovery-fixture.js'
import {exportData} from './exit.js'
import {testProvider} from './test-provider.js'
import {requestCopy,samplePdf,testServer,servePool} from './testing.js'

const handoff=process.env.OPENHEALTH_TEST_IT_HANDOVER==='1'
const recovery=handoff || process.env.OPENHEALTH_TEST_SITE_RECOVERY==='1'
const pg={skip:!recovery && !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const physio='/modules/physiotherapy'
const contact={firstName:'Maja',lastName:'Testfall',birthDate:'1996-06-05',phone:'030 5550199'}
const other={...contact,birthDate:'1985-11-25'}
const code=()=>randomBytes(24).toString('hex')
// Synthetic logins and isolated schemas. No Keycloak or practice equipment.
async function practice(t:TestContext,site:string) {
  const identity={...testProvider,adminSub:randomUUID(),issuer:'https://'+site+'.example.invalid/realms/test'}
  let {url,login,pool}=await testServer(t,false,identity)
  const headers=await login()
  const resume=new Map<string,typeof headers>([[identity.adminSub,headers]])
  async function move(target:typeof pool) {
    const next=await servePool(t,target,identity)
    url=next.url
    pool=next.pool
    login=next.login
    assert.equal((await owner('/me')).user,null)
    for (const [sub,session] of resume) Object.assign(session,await login(sub))
    assert.equal((await owner('/me')).user.id,director.id)
  }
  function client(session:Record<string,string>) {
    return async (path:string,body?:object,status:number|number[]=body?201:200,method=body?'POST':'GET')=>{
      const response=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
      const result=response.status===204?undefined:await response.json()
      assert.ok([status].flat().includes(response.status),response.status+' '+site+' '+method+' '+path+' '+JSON.stringify(result))
      return result
    }
  }
  const owner=client(headers)
  const director:User=(await owner('/me')).user
  async function member(role:'reception'|'practitioner'|'technical',coverageOnly=false) {
    const keycloakId=randomUUID()
    const user:User=await owner('/users',{keycloakId,name:site+' '+(coverageOnly?'Vertretung':role),
      email:keycloakId+'@example.invalid',role,coverageOnly})
    const signIn=async()=>{
      const session=await login(keycloakId)
      if(!coverageOnly && role!=='technical') resume.set(keycloakId,session)
      return client(session)
    }
    return {user,signIn}
  }
  return {get url(){return url},get pool(){return pool},move,site,owner,headers,client,member,identity,director}
}

type Site=Awaited<ReturnType<typeof practice>>
type Call=Site['owner']
function mailbox(call:Call,patientId:string) {
  const path='/patients/'+patientId+'/handover'
  const preview=(data:object,status=200)=>call(path+'/preview',data,status)
  const commit=(input:object,token:string,status=200)=>call(path+'/commit',{input,token,confirmed:true},status)
  const save=async(input:object)=>commit(input,(await preview(input)).token)
  return {list:()=>call(path),preview,commit,save}
}
const incoming=({file,code}:{file:object,code:string})=>({action:'receive',file,code})

async function exchange(t:TestContext,site:Site,patientId:string,reportId:string) {
  const target=await practice(t,'Partner')
  await target.owner('/practice',{...initialPractice,name:target.site},200,'PUT')
  const patient=await target.owner('/patients',contact)
  const wrong=await target.owner('/patients',other)
  const sender=mailbox(site.owner,patientId)
  const receiver=mailbox(target.owner,patient.id)
  const otherBox=mailbox(target.owner,wrong.id)
  const data={action:'send',reportId,recipient:target.site,purpose:'Weiterbehandlung'}
  const view=await sender.preview(data)
  assert.equal(view.packet.text,'Nur dieser Abschlussbericht')
  assert.deepEqual(Object.keys(view.packet).sort(),['date','format','id','kind','person','previous','purpose',
    'recipient','reference','sender','text','thread','version'])
  assert.doesNotMatch(JSON.stringify(view.packet),/Notiz|Plan A|Plan B|Nachtrag|Kontrollserie|030 555|Fremdanlage/)
  for(const id of [patientId,reportId]) assert.ok(!JSON.stringify(view.packet).includes(id))
  await sender.commit({...data,purpose:'Anderer Zweck'},view.token,409)
  const out=await sender.commit(data,view.token)
  const first=incoming(out)
  assert.doesNotMatch(JSON.stringify(first.file),/Maja|Testfall|Abschlussbericht/)
  await otherBox.preview(first,409)
  await sender.preview(first,409)
  await receiver.preview({...first,code:'0'.repeat(64)},400)
  const valid=await receiver.preview(first)
  assert.deepEqual(valid.packet,view.packet)
  const copies=await Promise.all([receiver.commit(first,valid.token),receiver.commit(first,valid.token)])
  assert.deepEqual(copies.map(c=>c.duplicate).sort(),[false,true])
  assert.equal((await receiver.list()).items.length,1)
  const reply=async(kind:string,text:string)=>receiver.save({action:'reply',kind,text,previous:out.id})
  await sender.save(incoming(await reply('receipt','Erhalten')))
  const question=await reply('question','Zeitpunkt klären')
  await sender.save(incoming(question))
  const answer=await sender.save({action:'reply',previous:question.id,kind:'answer',text:'Antwort zur Fassung 1'})
  await receiver.save(incoming(answer))
  await site.owner('/patients/'+patientId+'/amendments',{moduleId:'physiotherapy',entryId:reportId,
    reason:'Fehler im Testbericht',kind:'correction',content:'Berichtigter Abschlussbericht'})
  await sender.commit(data,view.token,409)
  const corrected=incoming(await sender.save(data))
  const packet=(await receiver.preview(corrected)).packet
  assert.equal(packet.kind,'correction')
  assert.equal(packet.thread,out.id)
  assert.equal(packet.previous,out.id)
  assert.equal(packet.version,2)
  assert.equal(packet.text,'Berichtigter Abschlussbericht')
  assert.equal((await receiver.save(corrected)).duplicate,false)
  const reissue=await sender.save({action:'resend',id:out.id})
  assert.equal(reissue.id,out.id)
  assert.notEqual(reissue.code,out.code)
  assert.equal((await receiver.save(incoming(reissue))).duplicate,true)
  assert.equal((await receiver.save(first)).duplicate,true)
  const box=await receiver.list()
  assert.equal(box.items.length,5)
  assert.equal(box.items[0].packet.text,packet.text)
  assert.equal((await otherBox.list()).items.length,0)
  const match=await target.owner('/patients',contact,409)
  await target.owner('/patients',{...contact,duplicateToken:match.current.token})
  await receiver.preview(first,409)
  assert.equal((await target.pool.query('SELECT id FROM users')).rowCount,1)
  for(const r of (await target.pool.query("SELECT encrypted FROM extension_records WHERE feature='handover'")).rows) {
    assert.ok(!r.encrypted.includes('Abschlussbericht'))
  }
}

for(const digital of [true,false]) test((handoff?'4.0 · IT-Wechsel · ':'3.0 · ')+'sechs Einheiten in Nord und Süd · '+
  (digital?'Portal und Sprachvorschau':'Telefon, Ausdruck und getippter Nachtrag'),pg,async t=>{
  if(recovery) return withLab(t,(sub,lab)=>compare(sub,digital,lab))
  return compare(t,digital)
})

async function compare(t:TestContext,digital:boolean,lab?:Lab) {
  const previous=process.env.OPENHEALTH_DISABLED_FEATURES
  process.env.OPENHEALTH_DISABLED_FEATURES=digital?'':'portal,voice'
  t.after(()=>{if(previous===undefined) delete process.env.OPENHEALTH_DISABLED_FEATURES
    else process.env.OPENHEALTH_DISABLED_FEATURES=previous})
  const site=await practice(t,'Nord-Süd')
  const {owner,member}=site
  const web=site.client({})
  await owner(physio+'/install',{},200)
  await owner(physio+'/activate',{},200)
  const desk=await (await member('reception')).signIn()
  const desk2=await (await member('reception')).signIn()
  const treatment=await member('practitioner')
  const clinician=await treatment.signIn()
  const cover=await member('practitioner',true)
  const userId=treatment.user.id
  await owner('/practice',{...initialPractice,name:site.site,travelMinutes:20,locations:[
    {name:'Nord',rooms:['N1'],address:'',staffIds:[userId]},
    {name:'Süd',rooms:['S1'],address:'',staffIds:[userId,cover.user.id]}]},200,'PUT')
  const patient=await desk('/patients',{...contact,address:'Übungsweg 1'})
  const controlPerson=await desk('/patients',other)
  const foreign='/patients/'+controlPerson.id+'/documents'
  const upload=await fetch(site.url+foreign,{method:'POST',headers:{...site.headers,
    'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'Fremdanlage.pdf'},
    body:new Uint8Array(samplePdf('Fremdanlage'))})
  assert.equal(upload.status,201)
  const document=await upload.json()
  await owner(foreign+'/'+document.id+'/review',{decision:'release',revision:1,source:'Praxis',confirmed:true},200)
  const patientId=patient.id
  const prefix='/patients/'+patientId
  const chart=physio+prefix
  const date=calendarDate()
  const series={title:'Verordnung A',prescribed:date,units:6,treatment:'Krankengymnastik'}
  const control=await desk(chart+'/series',{...series,title:'Kontrollserie B',units:3})
  const main=await desk(chart+'/series',series)
  const work=async(id:string)=>(await owner(physio+'/worklist') as WorkItem[]).find(w=>w.seriesId===id)!
  const count=async(n:number)=>assert.equal((await work(main.id)).confirmed,n)
  const untouched=await work(control.id)
  const first={userId,date,type:'Behandlung',room:'N1',start:'08:00',end:'08:30'}
  const slot={...first,patientId,seriesId:main.id}
  const booked:Appointment[]=[]
  let bookingCode=''
  if(digital) {
    // Only the public availability check needs an early time on today's date.
    t.mock.timers.enable({apis:['Date'],now:Date.parse(date+'T04:30:00Z')})
    try {
      const {id:slotId}=await desk('/portal-staff/slots',first)
      const secret=bookingCode=code()
      await web('/portal/requests',{slotId,contact,code:secret})
      await desk2('/portal-staff/phone',{slotId,contact:other,code:code()})
      const board:PortalBoard=await desk('/portal-staff')
      const online=board.requests.find(r=>r.channel==='web')!
      booked.push(await desk('/portal-staff/requests/'+online.id+'/accept',{revision:online.revision,patientId,
        patientRevision:patient.revision,identityConfirmed:true,seriesId:main.id}))
      const status=()=>web('/portal/status',{code:secret},200)
      assert.equal((await status()).status,'booked')
      assert.deepEqual(await status(),await status())
      const calls:PortalBoard=await desk2('/portal-staff')
      assert.ok(calls.requests.find(r=>r.channel==='phone')?.conflict)
    } finally {t.mock.timers.reset()}
  } else {
    await web('/portal/slots',undefined,404)
    booked.push(await desk('/appointments',slot))
  }
  for(const hour of ['09','10','11','12','13']) {
    booked.push(await desk('/appointments',{...slot,room:hour==='11'?'S1':'N1',start:hour+':00',end:hour+':30'}))
  }
  await count(0)
  const evidence=(a:Appointment)=>({formId:'session',values:{series:main.id,date,appointment:a.id,
    appointmentRevision:a.revision,evidence:'Bestätigt',notes:'Interne Notiz'}})
  const save=(formId:string,values:object)=>clinician(chart+'/entries',{formId,values:{series:main.id,...values}})
  const endpoint=chart+'/series/'+main.id
  const exercises=endpoint+'/exercises'
  const voice=endpoint+'/voice'
  async function release(exercise:string,previous:string|null) {
    const plan=await save('plan',{date,frequency:'Probewert',exercises:exercise})
    return clinician(exercises,{action:'release',planId:plan.id,previous,portal:digital,expires:date,confirmed:true},200)
  }
  const print=(releaseId:string,status=200)=>clinician(exercises,{action:'print',releaseId,confirmed:true},status)
  await clinician(chart+'/entries',evidence(booked[0]))
  const a=await release('Plan A',null)
  if(!digital) assert.equal((await print(a.id)).version,1)
  const cancelled=booked[1]
  await desk('/appointments/'+cancelled.id+'/cancel',{revision:1,reason:'Termin verschoben'},200)
  const replace={...slot,start:'09:00',end:'09:30',room:'S1',userId:cover.user.id,replacesId:cancelled.id}
  const attempts=await Promise.all([desk,desk2].map(send=>send('/appointments',replace,[201,409])))
  const [replacement]=attempts.filter(r=>r.id)
  assert.equal(attempts.filter(r=>r.id).length,1)
  await count(1)
  const grants='/coverage/'+cover.user.id+'/grants'
  await (await cover.signIn())(chart+'/series',undefined,404)
  const grant=await owner(grants,{patientId,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+300000)})
  const substitute=await cover.signIn()
  await substitute('/patients/'+controlPerson.id,undefined,404)
  const session=await substitute(chart+'/entries',evidence(replacement))
  const preview={action:'preview',text:'Nachtrag Aufgabe zwei',sessionId:session.id}
  if(digital) {
    const confirm=(ticket:string,status=200)=>substitute(voice,{action:'confirm',ticket,confirmed:true},status)
    const abandoned=await substitute(voice,preview,200)
    await substitute(voice,{action:'cancel',ticket:abandoned.ticket},200)
    await confirm(abandoned.ticket,409)
    const renewed=await substitute(voice,preview,200)
    await confirm(renewed.ticket)
    await confirm(renewed.ticket,409)
  } else {
    await substitute(voice,preview,404)
    await substitute(prefix+'/amendments',{moduleId:'physiotherapy',entryId:session.id,
      kind:'addendum',reason:'Ergänzung der Übung',content:'Aufgabe zwei'})
  }
  await owner(grants+'/'+grant.id,undefined,204,'DELETE')
  await substitute(chart+'/series',undefined,401)
  const changes=await owner(prefix+'/amendments?moduleId=physiotherapy')
  assert.equal(changes.length,1)
  assert.equal(changes[0].entryId,session.id)
  await count(2)
  const visit=(operation:string,body:object)=>clinician('/visits/'+booked[2].id+'/'+operation,body,200)
  const stamp={appointmentRevision:1,confirmed:true}
  await visit('travel',{...stamp,revision:0,before:15,after:10})
  const packet=await visit('prepare',{...stamp,revision:1,include:['address','plan']})
  const draft={receipt:packet.receipt,notes:'Unterwegs',exercises:'Test Übung A',evidence:'Bestätigt'}
  const staged=await visit('review',draft)
  assert.deepEqual(await visit('review',draft),staged)
  const apply=()=>visit('apply',{id:staged.id,revision:staged.revision,confirmed:true})
  const accepted=await apply()
  assert.deepEqual(await apply(),accepted)
  await count(3)
  if (lab && handoff) {
    const {marketplaceFixture}=await import('./marketplace-fixture.js')
    const market=marketplaceFixture(t)
    const previous=await member('technical')
    const former=await previous.signIn()
    await former(prefix+'/entries',undefined,403)
    await market.prepare(site.url,site.headers,controlPerson.id)
    const proxy='/patient-app/proxy'
    const delegated=digital?await web(proxy,{action:'share',code:a.code,minutes:60,confirmed:true},200):null
    if(delegated) await web(proxy,{action:'read',code:delegated.code},200)
    const started=Date.now()
    const third=cluster(t)
    return restorePractice(lab,site,async target=>{
      await site.move(target)
      if(delegated) {
        await web(proxy,{action:'read',code:delegated.code},410)
        await web('/exercises/access',{action:'read',code:a.code},410)
        await web('/portal/status',{code:bookingCode},404)
      }
      await market.assertHeld(site.url,site.headers,controlPerson.id)
      market.recall()
      assert.equal((await former('/me')).user,null)
      await former(prefix+'/entries',undefined,401)
      assert.equal((await target.query('SELECT active FROM users WHERE id=$1',[previous.user.id])).rows[0].active,false)
      const technician=await (await member('technical')).signIn()
      await technician('/me')
      await technician(prefix,undefined,403)
      await technician(prefix+'/entries',undefined,403)
      await market.restore(site.url,site.headers,controlPerson.id)
      await count(3)
      const resumed:SeriesState=await clinician(chart+'/series')
      assert.equal(resumed.appointments.find(a=>a.id===replacement.id)?.replacesId,cancelled.id)
      t.diagnostic('Lokale Unterbrechung inkl. Sperrlistenabgleich '+(Date.now()-started)+' ms, 3/3 Nachweise und Ersatztermin erhalten')
      await finish({source:lab.target,target:third})
    },[previous.user.id])
  }
  await finish(lab)
  async function finish(lab?:Lab) {
    await clinician(chart+'/entries',evidence(booked[3]))
    const b=await release('Plan B',a.id)
    await print(a.id,409)
    assert.equal((await print(b.id)).version,2)
    const question={action:'feedback',kind:'question',text:'Frage zu A',operation:randomUUID(),confirmed:true}
    const feedback=digital && !handoff?await web('/exercises/access',{...question,code:a.code},200):
      await clinician(exercises,{...question,releaseId:a.id},200)
    await count(4)
    await clinician(exercises,{action:'answer',releaseId:a.id,questionId:feedback.id,text:'Antwort zu A',confirmed:true},200)
    assert.equal((await clinician(exercises)).releases[1].feedback[0].answer,'Antwort zu A')
    await clinician(chart+'/entries',evidence(booked[4]))
    await save('interim',{date,notes:'Zwischenbefund'})
    await count(5)
    const extra={patientId:controlPerson.id,userId,room:'S1',date,start:'13:00',end:'13:30'}
    await owner('/appointments',{...extra,type:'Behandlung'},409)
    assert.equal((await desk('/appointments/suggest',extra,200)).start,'13:50')
    await clinician(chart+'/entries',evidence(booked[5]))
    const report=await save('report',{date,notes:'Nur dieser Abschlussbericht'})
    assert.equal((await owner(prefix+'/handover')).reports.length,0)
    await save('close',{kind:'Abgeschlossen',checked:6,report:report.id})
    const state:SeriesState=await clinician(chart+'/series')
    assert.deepEqual(await work(control.id),untouched)
    assert.equal(untouched.units,3)
    assert.equal((await site.pool.query('SELECT 1 FROM calendar_waitlist WHERE series_id=$1',[control.id])).rowCount,0)
    assert.equal(state.appointments.length,7)
    assert.ok(state.appointments.every(a=>a.seriesId===main.id))
    assert.equal(state.appointments.find(a=>a.id===replacement.id)?.replacesId,cancelled.id)
    const {status,confirmed,missing,planned,extra:surplus}=await work(main.id)
    assert.deepEqual({status,confirmed,missing,planned,surplus,cancelled:state.appointments.filter(a=>a.cancelledAt).length,
      completed:state.appointments.filter(a=>a.status==='completed' && a.locked).length},
      {status:'Abgeschlossen',confirmed:6,missing:0,planned:0,surplus:0,cancelled:1,completed:6})
    await desk(prefix+'/handover',undefined,403)
    await clinician(prefix+'/handover',undefined,403)
    await exchange(t,site,patientId,report.id)
    const copy=await requestCopy(site.url+prefix+'/archive',site.headers)
    assert.equal(copy.status,200)
    assert.equal(copy.headers.get('content-type'),'application/zip')
    const archive=Buffer.from(await copy.arrayBuffer())
    assert.ok(!archive.includes(Buffer.from('Fremdanlage')))
    assert.ok(!archive.includes(Buffer.from(document.id)))
    if(lab) {
      // Compare decrypted business data rather than file sizes or row counts.
      async function contents(pool:Site['pool']) {
        const tables:Record<string,unknown[]>={}
        let table=''
        await exportData(pool,site.director.id,async part=>{
          if(part.table) table=part.table
          if(part.row && ['practice_settings','appointments','extension_records','amendments','module_entries',
            'workflow_tasks','patients','coverage_grants'].includes(table)) (tables[table]??=[]).push(part.row)
        })
        return tables
      }
      const before=await contents(site.pool)
      assert.equal(before.appointments.length,7)
      assert.match(JSON.stringify(before.extension_records),/Berichtigter Abschlussbericht/)
      assert.match(JSON.stringify(before.extension_records),/Antwort zu A/)
      if(handoff) {
        // Only the registry receives a new mandatory hold during recovery.
        const market=before.extension_records.find(r=>(r as {feature:string}).feature==='marketplace') as
          {revision:number,data:{revision:number,sources:{requiresReview?:boolean}[]}}
        market.revision++
        market.data.revision++
        for(const source of market.data.sources) source.requiresReview=true
      }
      await restorePractice(lab,site,async pool=>assert.deepEqual(await contents(pool),before))
    }
  }
}
