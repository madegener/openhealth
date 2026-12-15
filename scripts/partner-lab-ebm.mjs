// SPDX-License-Identifier: AGPL-3.0-only
// Fictitious exercise. All codes and checks are invented for this lab.
import {z} from 'zod'
import {check,create,digest,hash,options,person,read} from './partner-lab-io.mjs'

const quarter=z.string().regex(/^20\d{2}-Q[1-4]$/)
const visit=z.string().regex(/^TEST-FALL-\d{4}$/)
const service=z.string().regex(/^TEST-ZEILE-\d{4}$/)
const date=z.iso.date()
const code=z.string().regex(/^TEST-[A-Z]$/)
const units=z.int().min(1).max(99)
const unique=items=>new Set(items.map(item=>item.id)).size===items.length
const correction=z.discriminatedUnion('field',[
  z.strictObject({field:z.literal('date'),value:date}),
  z.strictObject({field:z.literal('visit'),value:visit}),
  z.strictObject({field:z.literal('code'),value:code}),
  z.strictObject({field:z.literal('units'),value:units}),
  z.strictObject({field:z.literal('void'),value:z.literal('TEST-FEHLER')}),
])
const contract=z.strictObject({
  format:z.literal('openhealth-ebm-lab-v1'),synthetic:z.literal(true),quarter,
  ruleSet:z.literal('TEST-REGELN-1'),
  cases:z.array(z.strictObject({id:visit,person})).min(1).max(100).refine(unique),
  services:z.array(z.strictObject({id:service,visit,date,code,units})).min(1).max(500).refine(unique),
  changes:z.array(z.strictObject({previous:hash,id:service,correction})).max(100),
})

function example(value) {
  const [year,q]=quarter.parse(value).split('-Q')
  const date=year+'-'+String(Number(q)*3).padStart(2,'0')+'-03'
  return contract.parse({
    format:'openhealth-ebm-lab-v1',synthetic:true,quarter:value,ruleSet:'TEST-REGELN-1',
    cases:[{id:'TEST-FALL-0001',person:'TEST-PERSON-0001'},{id:'TEST-FALL-0002',person:'TEST-PERSON-0002'}],
    services:[
      {id:'TEST-ZEILE-0001',visit:'TEST-FALL-0001',date,code:'TEST-A',units:1},
      {id:'TEST-ZEILE-0002',visit:'TEST-FALL-0001',date,code:'TEST-C',units:3},
      {id:'TEST-ZEILE-0003',visit:'TEST-FALL-0002',date,code:'TEST-B',units:1},
    ],changes:[],
  })
}

function replay(source) {
  const rows=new Map(source.services.map(s=>[s.id,s]))
  for(const [index,entry] of source.changes.entries()) {
    const row=rows.get(entry.id)
    check(entry.previous===digest({...source,changes:source.changes.slice(0,index)}),'Vorversion der Korrektur stimmt nicht.')
    check(row,'Leistungszeile fehlt oder wurde bereits aufgehoben.')
    const {field,value}=entry.correction
    if(field==='void') rows.delete(row.id)
    else {
      check(row[field]!==value,'Korrektur enthält keine Änderung.')
      rows.set(row.id,{...row,[field]:value})
    }
  }
  return [...rows.values()]
}

function inspect(source,rows) {
  const issues=[]
  const people=new Map(source.cases.map(item=>[item.id,item.person]))
  const byDay=new Map()
  if(!rows.length) issues.push({rule:'KEINE-ZEILEN'})
  for(const row of rows) {
    const flag=rule=>issues.push({id:row.id,rule})
    const owner=people.get(row.visit)
    if(!owner) flag('FALL-FEHLT')
    const period=row.date.slice(0,4)+'-Q'+Math.ceil(Number(row.date.slice(5,7))/3)
    if(period!==source.quarter) flag('ANDERES-QUARTAL')
    if(!['TEST-A','TEST-B','TEST-C'].includes(row.code)) flag('POSITION-UNBEKANNT')
    if(row.units>(row.code==='TEST-C'?2:1)) flag('MENGE')
    if(!owner) continue
    const key=owner+'/'+row.date
    if(!byDay.has(key)) byDay.set(key,new Map())
    const siblings=byDay.get(key)
    if(siblings.has(row.code)) flag('DOPPELT')
    else siblings.set(row.code,row.id)
  }
  for(const group of byDay.values()) {
    if(group.has('TEST-A') && group.has('TEST-B')) issues.push({id:group.get('TEST-B'),rule:'KOMBINATION'})
    if(group.has('TEST-C') && !group.has('TEST-A')) issues.push({id:group.get('TEST-C'),rule:'BASIS-FEHLT'})
  }
  return {format:'openhealth-ebm-check-v1',synthetic:true,quarter:source.quarter,ruleSet:source.ruleSet,
    revision:source.changes.length,sha256:digest(source),cases:new Set(rows.map(r=>r.visit)).size,
    services:rows.length,units:rows.reduce((n,r)=>n+r.units,0),issues}
}

export function quarterLab(command,args) {
  const commands=new Map([
    ['example',['quarter','out']],['check',['file']],
    ['correct',['file','confirm','id','field','value','out']],
    ['export',['file','confirm','out']],['compare',['file','work']],
  ])
  check(commands.has(command),'EBM-Labor kennt example, check, correct, export und compare.')
  const values=options(args,commands.get(command))
  const source=command==='example'?example(values.quarter):read(values.file,contract)
  if(command==='correct' || command==='export')
    check(digest(source)===values.confirm,'Quellstand erneut prüfen und den aktuellen Prüfwert bestätigen.')
  if(command==='correct') {
    const {id,field,value}=values
    check(source.changes.length<100,'Höchstens 100 Korrekturen pro Laborfall.')
    const replacement=field==='units' && /^[1-9]\d?$/.test(value)?Number(value):value
    source.changes.push({previous:values.confirm,id:service.parse(id),correction:correction.parse({field,value:replacement})})
  }
  const rows=replay(source)
  const report=inspect(source,rows)
  if(command==='example' || command==='correct') create(values.out,source)
  if(command==='export' || command==='compare') {
    check(!report.issues.length,'Prüfliste offen. Keine Arbeitsdatei erstellt.')
    const cases=source.cases.map(c=>({...c,services:rows.filter(r=>r.visit===c.id)})).filter(c=>c.services.length)
    const work={format:'openhealth-ebm-work-v1',synthetic:true,submission:false,check:report,cases}
    if(command==='export') create(values.out,work)
    else check(digest(read(values.work,z.unknown()))===digest(work),'Arbeitsdatei weicht von der Fallprüfung ab.')
    return {...report,workSha256:digest(work)}
  }
  return report
}
