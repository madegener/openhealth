// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {EvidenceExamples,EvidencePanel} from './portfolio/DischargeEvidence.js'
import {actEvidence,actionTopic,evidenceActionSchema,evidenceMessageSchema,evidenceProgress,evidenceRoute,
  evidenceSteps,messageTopic,newEvidence,receiveEvidence,reviewedDetail,sampleLab,samplePlan,
  type EvidenceAction,type EvidenceMessage,type EvidenceState,type Station} from '../shared/discharge-evidence.js'

const day='Team Morgen',late='Team Abend'
function setup(){
  const local={practice:newEvidence('practice'),pharmacy:newEvidence('pharmacy'),lab:newEvidence('lab')}
  function step(station:Station,action:EvidenceAction,team=day){
    const previous=local[station]
    const before=JSON.stringify(previous)
    const result=actEvidence(previous,action,team)
    assert.equal(JSON.stringify(previous),before)
    local[station]=result.state
    if(result.message){
      assert.equal(actionTopic(action),messageTopic(result.message))
      assert.equal(evidenceRoute(result.message)[0],station)
    }
    return result.message
  }
  function deliver(message:EvidenceMessage){
    const [from,to]=evidenceRoute(message)
    assert.throws(()=>receiveEvidence(local[from],message))
    const data=evidenceMessageSchema.parse(JSON.parse(JSON.stringify(message)))
    local[to]=receiveEvidence(local[to],data)
    assert.equal(receiveEvidence(local[to],data),local[to])
  }
  return {local,step,deliver,progress:()=>evidenceProgress(local.practice)}
}
function html(state:EvidenceState,topic:'plan'|'lab'){
  return renderToStaticMarkup(createElement(EvidencePanel,{state,topic,team:day,act:()=>{}}))
}

test('Vorproben · Olga und Nelli mit getrennten Quellen aus Hausarzt · Verlauf',()=>{
  const data=JSON.parse(readFileSync('docs/examples/family-care.json','utf8'))
  assert.equal(data.synthetic,true)
  const record=(key:string)=>data.records.find((row:{key:string})=>row.key===key)
  for(const [patient,name] of [['F1',samplePlan.name],['F3',sampleLab.name]]){
    assert.equal(record(patient).firstName+' '+record(patient).lastName,name)
  }
  for(const {key,product,source,status} of samplePlan.entries){
    const row=record(key)
    assert.equal(row.patient,'F1')
    assert.deepEqual([product,source,status],[row.values.product,row.values.source,row.values.status])
  }
  const lab=record(sampleLab.key)
  assert.equal(lab.patient,'F3')
  for(const field of ['number','date','due','origin'] as const)assert.equal(lab.values[field],sampleLab[field])
  for(const step of sampleLab.steps){
    const row=record(step.key)
    assert.equal(row.patient,'F3')
    assert.equal(step.date,row.values.date)
    assert.equal(step.state,row.values.state??row.values.status)
    if(row.form==='review')assert.equal(row.values.lab,lab.key)
    else assert.equal(record(row.values.recall).values.source,sampleLab.number)
  }
  const out=renderToStaticMarkup(createElement(EvidenceExamples))
  assert.match(out,/Testplan A1/)
  assert.match(out,/Testplan A2/)
  assert.match(out,/TEST-L3/)
  assert.doesNotMatch(out,/Lea|PLAN-H9|TEST-H9|Carlo/)
})

test('Pharmacy · nur ausgewählte Zeile, Antwort quellengebunden, Entscheidung ausdrücklich durch die Praxis',()=>{
  const {step,deliver,progress,local}=setup()
  assert.throws(()=>step('pharmacy',{kind:'answerPlan',version:2}))
  assert.throws(()=>step('practice',{kind:'askPlan',version:3}))
  const question=step('practice',{kind:'askPlan',version:2})!
  assert.equal(question.kind,'planQuestion')
  assert.deepEqual(Object.keys(question).sort(),['kind','question','product','reference','source','author','date','version','mark'].sort())
  for(const invalid of [{source:'Praxis am Markt'},{mark:'Kreis'},{reference:'PLAN-H9-1'},{unwanted:'Weitere Unterlagen'}])
    assert.throws(()=>receiveEvidence(local.pharmacy,{...question,...invalid}))
  deliver(question)
  const display=html(local.pharmacy,'plan')
  assert.match(display,/Klinik am Park/)
  assert.match(display,/14.01.2027/)
  assert.match(display,/K. Beispiel/)
  assert.doesNotMatch(display+JSON.stringify(local.pharmacy),/Lea|1992|PLAN-H9-1|Kreis|TEST-H9-41|H9-14|Testeinheiten/)
  assert.equal(html(local.pharmacy,'lab'),'')
  const answer=step('pharmacy',{kind:'answerPlan',version:2})!
  assert.equal(answer.kind,'planAnswer')
  assert.throws(()=>receiveEvidence(newEvidence('practice'),answer))
  assert.throws(()=>step('practice',{kind:'documentPlan',version:2}))
  deliver(answer)
  assert.equal(progress().planDone,false)
  assert.equal(progress().planValue,undefined)
  assert.match(html(local.practice,'plan'),/Kreis/)
  assert.match(html(local.practice,'plan'),/Quadrat/)
  step('practice',{kind:'documentPlan',version:2})
  assert.equal(progress().planDone,true)
  assert.equal(progress().planValue,'Testpräparat H · Quadrat')
  assert.equal(progress().planDate,'2027-01-15')
  assert.ok(local.practice.station==='practice')
  assert.deepEqual(local.practice.documents,[{version:2,team:day,reviewer:'M. Probe',checked:'2027-01-15'}])
  assert.doesNotMatch(JSON.stringify(progress()),/M\. Probe/)
  assert.throws(()=>step('practice',{kind:'documentPlan',version:2}))
})

test('Plan · alte Antworten bleiben an ihrer Frage, dritte Fassung öffnet nur die Planklärung',()=>{
  const {step,deliver,progress}=setup()
  deliver(step('practice',{kind:'askPlan',version:1})!)
  const old=step('pharmacy',{kind:'answerPlan',version:1})!
  deliver(step('practice',{kind:'askPlan',version:2})!)
  const current=step('pharmacy',{kind:'answerPlan',version:2})!
  deliver(current)
  step('practice',{kind:'documentPlan',version:2})
  const done=progress()
  deliver(old)
  assert.deepEqual(progress(),done)
  step('practice',{kind:'revisePlan',version:3})
  deliver(current)
  assert.deepEqual(progress(),{planVersion:3,labVersion:0,planDone:false,labDone:false})
  assert.throws(()=>step('practice',{kind:'documentPlan',version:2}))
  assert.throws(()=>step('practice',{kind:'documentPlan',version:3}))
  deliver(step('practice',{kind:'askPlan',version:3})!)
  deliver(step('pharmacy',{kind:'answerPlan',version:3})!)
  step('practice',{kind:'documentPlan',version:3},late)
  assert.equal(progress().planValue,'Testpräparat H · Dreieck')
  assert.equal(progress().planDate,'2027-01-19')
})

test('Lab · getrennte Schritte, Namensgleichheit, überholte Kenntnisnahme und Prüfer nach Schichtwechsel',()=>{
  const {local,step,deliver,progress}=setup()
  assert.throws(()=>step('lab',{kind:'issueLab',version:1}))
  const order=step('practice',{kind:'orderLab'})!
  assert.deepEqual(order,{kind:'labOrder',order:'TEST-H9-41'})
  deliver(order)
  assert.throws(()=>step('lab',{kind:'issueLab',version:2}))
  const first=step('lab',{kind:'issueLab',version:1})!
  assert.equal(first.kind,'labResult')
  assert.throws(()=>receiveEvidence(newEvidence('practice'),first))
  for(const bad of [{order:'TEST-L3'},{value:'9'},{corrects:'BEF-H9-1'},{person:'Lea'}])
    assert.equal(evidenceMessageSchema.safeParse({...first,...bad}).success,false)
  deliver(first)
  assert.throws(()=>step('practice',{kind:'assignLab',version:1,record:'H9-14'}),/Namensgleichheit/)
  assert.throws(()=>step('practice',{kind:'reviewLab',version:1}))
  step('practice',{kind:'assignLab',version:1,record:'H9-41'})
  assert.throws(()=>step('practice',{kind:'informLab',version:1,channel:'phone'}))
  step('practice',{kind:'reviewLab',version:1})
  assert.equal(progress().labValue,undefined)
  step('practice',{kind:'informLab',version:1,channel:'phone'},late)
  assert.equal(progress().labDate,'2027-01-18')
  assert.equal(progress().labDone,true)
  deliver(first)
  const second=step('lab',{kind:'issueLab',version:2})!
  deliver(second)
  assert.deepEqual(progress(),{planDone:false,labDone:false,planVersion:2,labVersion:2})
  assert.throws(()=>step('practice',{kind:'informLab',version:1,channel:'personal'},late))
  assert.throws(()=>step('practice',{kind:'informLab',version:2,channel:'personal'},late))
  assert.throws(()=>step('practice',{kind:'reviewLab',version:2},late))
  step('practice',{kind:'assignLab',version:2,record:'H9-41'},late)
  step('practice',{kind:'reviewLab',version:2},late)
  step('practice',{kind:'informLab',version:2,channel:'personal'},late)
  assert.equal(progress().labValue,'9')
  assert.equal(progress().labUnit,'Testeinheiten')
  assert.equal(progress().labDate,'2027-01-19')
  assert.ok(local.practice.station==='practice')
  const [newer,older]=local.practice.findings
  assert.equal(local.practice.findings.length,2)
  assert.equal(newer.reviewed,late)
  assert.equal(older.reviewed,day)
  assert.deepEqual(older.signoff,{reviewer:'M. Probe',checked:'2027-01-18'})
  assert.deepEqual(newer.signoff,{reviewer:'A. Probe',checked:'2027-01-19'})
  assert.doesNotMatch(JSON.stringify(progress()),/A\. Probe/)
  assert.deepEqual(older.informed,{team:late,channel:'phone'})
  assert.deepEqual(newer.informed,{team:late,channel:'personal'})
  assert.doesNotMatch(JSON.stringify(local.lab)+html(local.lab,'lab'),/Lea|H9-14|PLAN-H9|Testpräparat|Geburt|Team Morgen/)
  assert.equal(html(local.lab,'plan'),'')
})

test('Lab · bei früherer Zustellung der Berichtigung bleibt sie die aktive Fassung',()=>{
  const {step,deliver,progress,local}=setup()
  deliver(step('practice',{kind:'orderLab'})!)
  const first=step('lab',{kind:'issueLab',version:1})!
  const corrected=step('lab',{kind:'issueLab',version:2})!
  deliver(corrected)
  deliver(first)
  assert.equal(progress().labVersion,2)
  assert.throws(()=>step('practice',{kind:'assignLab',version:1,record:'H9-41'}))
  assert.ok(local.practice.station==='practice')
  assert.deepEqual(local.practice.findings.map(f=>f.report.reference),['BEF-H9-2','BEF-H9-1'])
})

test('Entlassungsprobe · nach dem Abschluss öffnet sich genau der berichtigte Vorgang',()=>{
  const {step,deliver,progress}=setup()
  const states=[]
  for(const [i,{station,action}] of evidenceSteps.entries()){
    assert.equal(evidenceActionSchema.safeParse({...action,extra:'Andere Akte'}).success,false)
    const packet=step(station,action,i<8?day:late)
    if(packet)deliver(packet)
    const {planDone,labDone}=progress()
    states.push(Number(!planDone)+Number(!labDone))
  }
  assert.deepEqual(states,[2,2,1,1,1,1,1,0,1,1,1,0])
  assert.equal(progress().planDate,reviewedDetail('plan',2,day).checked)
  assert.equal(progress().labDate,reviewedDetail('lab',2,late).checked)
  assert.throws(()=>reviewedDetail('lab',0,day))
  assert.throws(()=>reviewedDetail('plan',1,day))
})
