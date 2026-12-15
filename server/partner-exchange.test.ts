// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {
  actionsFor,composeConnect,decodeConnect,decodePlan,encodeConnect,encodePlan,
  examplePlan,newInbox,receiveConnect,reviewedResult,runResearch,slots,
  type Inbox,
} from '../shared/partner-lab.js'

const request=()=>composeConnect(newInbox('A'),'request','A-01',slots[0])
const send=(desk:Inbox)=>decodeConnect(encodeConnect(desk.log.at(-1)!))
const receive=(desk:Inbox,sender:Inbox)=>receiveConnect(desk,send(sender),desk.assignment??desk.team+'-02')
const reply=(desk:Inbox)=>composeConnect(desk,'available','B-02',slots[0])

test('Connect · Zuordnung bleibt lokal, Rückfrage und erneuter Eingang sind eindeutig',()=>{
  let a=request()
  const first=send(a)
  assert.deepEqual(Object.keys(first),['format','synthetic','id','thread','previous','from','slot','kind'])
  assert.doesNotMatch(encodeConnect(first),/A-01|assignment|patient|notes|waiting|booked/)
  assert.throws(()=>receiveConnect(newInbox('B'),first,''),/Vorgang/)
  assert.throws(()=>receiveConnect(newInbox('B'),first,'A-01'),/Vorgang/)
  assert.throws(()=>receive(a,a),/eigenen Praxis/)
  let b=receive(newInbox('B'),a).inbox
  assert.equal(b.assignment,'B-02')
  assert.throws(()=>receiveConnect(b,first,'B-01'),/Vorgang/)
  assert.throws(()=>composeConnect(b,'withdraw','B-02',slots[0]),/nicht möglich/)
  b=composeConnect(b,'question','B-02',slots[0])
  a=receive(a,b).inbox
  assert.equal(a.assignment,'A-01')
  assert.throws(()=>reply(b),/nicht möglich/)
  a=composeConnect(a,'confirm','A-01',slots[0])
  b=reply(receive(b,a).inbox)
  a=receive(a,b).inbox
  assert.deepEqual(a.log.map(m=>m.kind),['request','question','confirm','available'])
  assert.deepEqual(a.log,b.log)
  assert.deepEqual(actionsFor(a,'A'),['withdraw'])
  assert.deepEqual(actionsFor(b,'B'),[])
  assert.deepEqual(receive(a,b),{status:'duplicate',inbox:a})
  assert.throws(()=>receiveConnect(a,{...send(b),kind:'full'},'A-01'),/anders belegt/)
})

test('Connect · Überholte Zusage öffnet einen zurückgezogenen Vorgang auch bei gekreuzten Dateien nicht',()=>{
  const original=request()
  const b=reply(receive(newInbox('B'),original).inbox)
  const a=composeConnect(original,'withdraw','A-01',slots[0])
  assert.deepEqual(receive(a,b),{inbox:a,status:'late'})
  const done=receive(b,a).inbox
  assert.equal(done.log.at(-1)?.kind,'withdraw')
  assert.deepEqual(actionsFor(done,'B'),[])
  assert.throws(()=>reply(done),/nicht möglich/)
  assert.equal(receive(done,a).status,'duplicate')
  const early=receive(newInbox('B'),a).inbox
  assert.deepEqual(receive(early,original),{inbox:early,status:'late'})
  assert.deepEqual(actionsFor(early,'B'),[])
  assert.throws(()=>receiveConnect(original,{...send(a),from:'B'},'A-01'),/anfragende Praxis/)
})

test('Connect · Eine überholte Antwort aus einer parallelen Kopie ersetzt die Rückfrage nicht',()=>{
  const first=request()
  const b=receive(newInbox('B'),first).inbox
  const old=reply(b)
  const question=composeConnect(b,'question','B-02',slots[0])
  const a=composeConnect(receive(first,question).inbox,'confirm','A-01',slots[0])
  // Both replies describe the same request and slot. Only the response
  // linked to the most recent confirmation belongs to the active chain.
  assert.throws(()=>receive(a,old),/Vorgänger/)
  const full=composeConnect(receive(question,a).inbox,'full','B-02',slots[0])
  const done=receive(a,full).inbox
  assert.equal(done.log.at(-1)?.kind,'full')
  assert.throws(()=>receive(done,old),/Vorgänger/)
  assert.equal(receive(done,question).status,'duplicate')
  assert.deepEqual(done.log,full.log)
})

test('Connect · Falsche Reihenfolge, Zuordnung und versteckte Nutzdaten scheitern',()=>{
  const a=request()
  const other=request()
  const m=send(reply(receive(newInbox('B'),a).inbox))
  assert.throws(()=>receiveConnect(newInbox('A'),m,'A-01'),/Vorgänger/)
  assert.throws(()=>receiveConnect(other,m,'A-01'),/anderen Anfrage/)
  assert.throws(()=>receiveConnect(a,{...m,slot:slots[1]},'A-01'),/anderen Anfrage/)
  assert.throws(()=>receiveConnect(a,{...m,previous:randomUUID()},'A-01'),/Vorgänger/)
  for (const patch of [{waitlist:[]},{notes:'Privat'},{synthetic:false},{kind:'book'},
    {previous:null},{format:'fremd'},{from:'C'},{slot:'Termin'},{thread:'fremd'}]) {
    assert.throws(()=>decodeConnect(JSON.stringify({...m,...patch},null,2)),/abgelehnt/)
    assert.throws(()=>encodeConnect({...m,...patch} as typeof m),/Ungültige Testdaten/)
  }
  assert.throws(()=>decodeConnect(encodeConnect(m).replace('{','{"from":"A",')),/abgelehnt/)
  assert.throws(()=>decodeConnect('ä'.repeat(17000)),/32 KiB/)
  assert.throws(()=>decodeConnect(encodePlan(examplePlan())),/abgelehnt/)
})

test('Research · Offline-Gegenprobe reproduziert Grenzfälle und macht Unsicherheit zählbar',()=>{
  const a=examplePlan()
  const b=decodePlan(encodePlan(a))
  const run=runResearch(a)
  assert.deepEqual(run,runResearch(b))
  assert.deepEqual(run.report,{
    format:'openhealth-research-result-v1',synthetic:true,question:a.question,method:a.method,
    inclusion:a.inclusion,hours:24,total:6,eligible:4,rebooked:2,vacant:1,outside:1,
    unknown:1,missingTime:1,maximum:4,
  })
  b.examples[1].minutesBefore=0
  b.examples[4].outcome='vacant'
  b.examples[5].outcome='vacant'
  const complete=runResearch(b).report
  assert.equal(complete.maximum,2)
  assert.equal(complete.rebooked,2)
  assert.equal(complete.missingTime,1)
  assert.equal(runResearch({...a,hours:12}).report.rebooked,1)
  assert.equal(runResearch({...a,hours:48}).report.rebooked,3)
  const missing=runResearch({...a,examples:[{seat:1,minutesBefore:null,outcome:'unknown'}]}).report
  assert.deepEqual([missing.eligible,missing.rebooked,missing.missingTime,missing.maximum],[0,0,1,1])
})

test('Research · Eine Prüfung gilt nur für die bewerteten Eingaben und das unveränderte Ergebnis',()=>{
  const a=examplePlan(),run=runResearch(a)
  assert.throws(()=>reviewedResult(a,run,false),/prüfen/)
  const summary=reviewedResult(a,run,true)
  assert.deepEqual(JSON.parse(summary),{...run.report,reviewed:true})
  assert.doesNotMatch(summary,/source|examples|seat|minutesBefore/)
  assert.throws(()=>reviewedResult(a,{...run,report:{...run.report,rebooked:5}},true),/prüfen/)
  a.examples[0].minutesBefore=31
  assert.deepEqual(runResearch(a).report,run.report)
  assert.throws(()=>reviewedResult(a,run,true),/prüfen/)
})

test('Research · Nur eindeutige synthetische Zeilen und die feste Rechenregel sind zulässig',()=>{
  const a=examplePlan(),row=a.examples[0]
  for (const patch of [{synthetic:false},{hours:0},{hours:169},{hours:1.5},
    {method:'code'},{question:'Diagnose'},{inclusion:'alle'},{examples:[]},{examples:[row,row]},
    {examples:[{...row,outcome:'invalid'}]},{examples:[{...row,minutesBefore:-1}]},
    {examples:[{...row,minutesBefore:1.25}]},{examples:[{...row,name:'Testfall'}]}]) {
    assert.throws(()=>decodePlan(JSON.stringify({...a,...patch},null,2)),/abgelehnt/)
  }
  assert.throws(()=>decodePlan(reviewedResult(a,runResearch(a),true)),/abgelehnt/)
})
