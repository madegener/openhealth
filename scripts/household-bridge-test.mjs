// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {bridge,homeAssistant,localClient} from './household-bridge.mjs'
import {bind,emptyHousehold,planFor,receiveAppointment,setRule,issuePlan,applyFeedback} from '../shared/household.ts'
import {defaultRule,originalSlot,moved} from '../shared/household-rules.ts'

const rule={...defaultRule(),light:true,button:true}
function schedule(){
  const initial=bind(setRule(emptyHousehold(),rule),{light:true,button:true})
  const booked=receiveAppointment(initial,originalSlot)
  const issued=issuePlan(booked,planFor(booked,booked.appointments.map(e=>e.signal.id)))
  const changed=receiveAppointment(issued,moved)
  return [issued,issuePlan(changed,planFor(changed,changed.appointments.map(e=>e.signal.id)))]
}

function fixture(t,pair) {
  const temp=mkdtempSync(join(tmpdir(),'oh-devices-'))
  t.after(()=>rmSync(temp,{recursive:true,force:true}))
  const mappings=pair.map(({channel},i)=>({
    channel,light:'light.openhealth_test_'+i,ack:'input_button.openhealth_test_ack_'+i,snooze:'input_button.openhealth_test_snooze_'+i,
  }))
  const config=join(temp,'mapping.json')
  writeFileSync(config,JSON.stringify({format:'openhealth-mapping-v1',synthetic:true,mappings}))
  const paths=[config,...pair.map((h,i)=>{
    const path=join(temp,'plan'+i+'.json')
    writeFileSync(path,JSON.stringify(h.issued))
    return path
  })]
  const dir=join(temp,'state')
  return {dir,paths,mappings,read:n=>JSON.parse(readFileSync(join(dir,'Rueckmeldung-'+n+'.json'),'utf8'))}
}
test('REST-Doppel · nur neutrale Lampe, getrennte Tasten und kein Nachholen nach Neustart',async t=>{
  const [before,a]=schedule(),[,b]=schedule()
  const {dir,paths,mappings,read}=fixture(t,[before,b])
  const token=randomBytes(32).toString('hex')
  const requests=[],presses=new Map()
  const server=createServer(async(req,res)=>{
    const chunks=[]
    for await(const part of req)chunks.push(part)
    const raw=Buffer.concat(chunks).toString('utf8')
    if(req.headers.authorization!=='Bearer '+token) {res.writeHead(401).end();return}
    requests.push({method:req.method,url:req.url,raw})
    res.setHeader('content-type','application/json')
    const entity=req.url.split('/').pop()
    if(req.method==='GET'&&req.url==='/api/')res.end('{"message":"API running."}')
    else if(req.method==='GET'&&req.url.startsWith('/api/states/input_button.'))
      res.end(JSON.stringify({entity_id:entity,state:presses.get(entity)??'unknown'}))
    else if(req.method==='POST'&&req.url==='/api/services/light/turn_on')res.end('[]')
    else res.writeHead(404).end()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const port=server.address().port
  const client=()=>homeAssistant(localClient(port,token))
  let now=Date.parse(before.issued.signals[0].at)-1000
  const due=Date.parse(a.issued.signals[0].at)
  const shell={dir,paths,port,client,clock:()=>now}
  const review=async()=>(await bridge(shell)).review
  const first=await review()
  assert.equal(requests.length,0)
  await bridge({...shell,review:first,stop:()=>false,wait:()=>{now+=61000}}).then(
    ()=>assert.fail('Ausfall wurde nicht erkannt.'),error=>assert.match(error.message,/Zeitunterbrechung/))
  await assert.rejects(bridge({...shell,review:first}))
  now=Date.parse(before.issued.signals[0].at)+15*60000
  writeFileSync(paths[1],JSON.stringify(a.issued))
  const pending=await review()
  assert.equal(requests.filter(r=>r.method==='POST').length,0)
  // Deterministic clock advance after the 10:15 reconciliation, no real sleeping.
  now=due-1000
  await assert.rejects(bridge({...shell,review:pending}),/Bestätigung/)
  presses.set(mappings[0].ack,new Date(now-3000).toISOString())
  let step=0
  await bridge({...shell,review:await review(),stop:()=>step===4,wait:()=>{
    if(++step===2)presses.set(mappings[0].ack,new Date(now+250).toISOString())
    if(step===3) {
      assert.equal(read(1).actions.length,1)
      assert.equal(read(2).actions.length,0)
      presses.set(mappings[1].snooze,new Date(now+250).toISOString())
    }
    now+=1000
  }})
  assert.equal(applyFeedback(a,read(1),now).appointments[0].signal.ack,read(1).actions[0].at)
  assert.ok(applyFeedback(b,read(2),now).appointments[0].signal.postponed)
  assert.throws(()=>applyFeedback(a,read(2),now))
  const posts=requests.filter(r=>r.method==='POST')
  assert.deepEqual(posts,mappings.map(m=>({method:'POST',url:'/api/services/light/turn_on',
    raw:JSON.stringify({entity_id:m.light})})))
  for(const value of [a.channel,b.channel,a.issued.signals[0].id,b.issued.signals[0].id,'Testfall','Termin','Praxis','Tagebuch','2026-12-'])
    assert.ok(!JSON.stringify(requests).includes(value))
  await bridge({...shell,review:await review()})
  assert.equal(requests.filter(r=>r.method==='POST').length,2)
  writeFileSync(paths[1],JSON.stringify(before.issued))
  await assert.rejects(review(),/Veraltete/)
})
test('Steuerung · Abbruch nach unklarer Antwort, keine Wiederholung, keine Freigabe mit verändertem Plan',async t=>{
  const [,a]=schedule()
  const {dir,paths}=fixture(t,[a])
  const signal=a.issued.signals[0]
  let calls=0
  const client=()=>({check:async()=>{},light:async()=>{calls++;throw Error('Abbruch')}})
  const shell={dir,paths,client,clock:()=>Date.parse(signal.at)}
  const review=async()=>(await bridge(shell)).review
  const first=await review()
  writeFileSync(paths[1],JSON.stringify({...a.issued,signals:[]}))
  await assert.rejects(bridge({...shell,review:first}),/Bestätigung/)
  writeFileSync(paths[1],JSON.stringify(a.issued))
  await assert.rejects(bridge({...shell,review:await review()}),/Abbruch/)
  await bridge({...shell,review:await review()})
  assert.equal(calls,1)
  writeFileSync(paths[1],JSON.stringify({...a.issued,signals:[{...signal,id:randomUUID()}]}))
  await assert.rejects(review(),/widersprüchliche/)
  const clear={...a.issued,revision:a.issued.revision+1,signals:[]}
  writeFileSync(paths[1],JSON.stringify(clear))
  await bridge({...shell,review:await review(),client:()=>assert.fail()})
  writeFileSync(paths[1],JSON.stringify(a.issued))
  await assert.rejects(review(),/Veraltete/)
})
test('Adapter · keine Weiterleitung, keine unbekannte Lampe oder Taste, keine doppelten Dateischlüssel',async t=>{
  const [,a]=schedule()
  const {dir,paths}=fixture(t,[a])
  const content=readFileSync(paths[1],'utf8')
  writeFileSync(paths[1],content.replace('{"format"','{"format":null,"format"'))
  await assert.rejects(bridge({dir,paths}),/doppelte/)
  const client=homeAssistant(()=>assert.fail())
  await assert.rejects(client.light('light.wohnzimmer'),/Testlampe/)
  await assert.rejects(client.press('input_button.other'),/Testtaste/)
  let calls=0
  const server=createServer((_,res)=>{
    calls++
    res.writeHead(302,{Location:'/unbekannt'}).end()
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  await assert.rejects(homeAssistant(localClient(server.address().port,randomBytes(32).toString('hex'))).check())
  assert.equal(calls,1)
})
test('CLI · bewusste Freigabe, Testtoken nur aus privater Datei und Halt bei Planwechsel',async t=>{
  const [,a]=schedule()
  const {dir,paths}=fixture(t,[a])
  const token=randomBytes(32).toString('hex')
  const credential=join(dir,'test.token')
  let reads=0
  const server=createServer((req,res)=>{
    assert.equal(req.method,'GET')
    assert.equal(req.url,'/api/')
    assert.equal(req.headers.authorization,'Bearer '+token)
    reads++
    writeFileSync(paths[1],JSON.stringify({...a.issued,revision:a.issued.revision+1,signals:[]}))
    res.writeHead(200).end('{"message":"API running."}')
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  writeFileSync(paths[1],JSON.stringify({...a.issued,signals:[{...a.issued.signals[0],at:new Date(Date.now()+60_000).toISOString()}]}))
  const script=fileURLToPath(new URL('./household-bridge.mjs',import.meta.url))
  const invoke=(...args)=>promisify(execFile)(process.execPath,[
    '--import','tsx',script,...args,'--state',dir,'--port',String(server.address().port),...paths,
  ],{timeout:10000})
  const preview=async()=>{
    const result=JSON.parse((await invoke('preview')).stdout)
    assert.equal(result.view[0].signals[0].status,'geplant')
    return result.review
  }
  const attempt=review=>assert.rejects(invoke('run','--token-file',credential,'--review',review),err=>{
    assert.equal(err.code,1)
    assert.ok(!err.stderr.includes(token))
    return true
  })
  const review=await preview()
  writeFileSync(credential,token,{mode:0o600})
  const {chmodSync}=await import('node:fs')
  chmodSync(credential,0o644)
  await attempt(review)
  assert.equal(reads,0)
  chmodSync(credential,0o600)
  await attempt(await preview())
  assert.equal(reads,1)
})
