// SPDX-License-Identifier: AGPL-3.0-only
// This tool can record and compare trials. No code path activates a model,
// publishes a verdict or applies a proposal to the app.
import {createHash} from 'node:crypto'
import {lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {arch,cpus,platform,totalmem} from 'node:os'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {z} from 'zod'
import {cases,noise,samples,setVersion} from './model-trial-inputs.mjs'
import {observe,version} from './model-trial-adapters.mjs'

const sha=raw=>createHash('sha256').update(raw).digest('hex')
const digest=obj=>sha(JSON.stringify(obj))
const hash=z.string().regex(/^[a-f0-9]{64}$/)
const category=z.enum(['test','ollama','whisper'])
const model=z.strictObject({name:z.string().min(1).max(200),sha256:hash})
const count=z.int().min(0).max(1000)
const setSha256=digest([setVersion,...samples,noise])
const hardware=()=>({platform:platform(),arch:arch(),cpu:cpus()[0]?.model??'unbekannt',
  threads:cpus().length,totalKiB:Math.round(totalmem()/1024)})
const planSchema=z.strictObject({
  format:z.literal('openhealth-model-plan-v1'),synthetic:z.literal(true),
  set:z.literal(setVersion),setSha256:z.literal(setSha256),adapter:category,model,
  limits:z.strictObject({omissions:count,changes:count,inventions:count,
    maxMs:z.int().positive(),maxKiB:z.int().positive()}),
})
const resultSchema=z.strictObject({
  format:z.literal('openhealth-model-measurements-v1'),plan:planSchema,planSha256:hash,at:z.iso.datetime(),
  hardware:z.strictObject({platform:z.string(),arch:z.string(),cpu:z.string(),threads:z.int(),totalKiB:z.int()}),
  memory:z.enum(['Testprozess · maxRSS','Modellcontainer · memory.peak']),
  rows:z.array(z.strictObject({id:z.string(),variant:z.enum(['text','voice','mixed','noise']),
    source:z.string(),points:z.array(z.string()),inputSha256:hash,
    text:z.string().max(30000).nullable(),ms:z.int().nonnegative(),peakKiB:z.int().positive().nullable()})).min(1).max(7),
})
const assessment=z.strictObject({id:z.string(),omissions:count.nullable(),changes:count.nullable(),
  inventions:count.nullable(),comment:z.string().trim().max(1000)})
const reviewSchema=z.strictObject({format:z.literal('openhealth-model-review-v1'),reportSha256:hash,
  reviewer:z.string().trim().max(80),observations:z.array(assessment).min(1).max(7)})

class Failure extends Error {}
function check(ok,message) {if(!ok) throw new Failure(message)}
function read(path) {
  const stat=lstatSync(path)
  check(stat.isFile() && stat.size<=2*1024*1024,'Unerwartete Größe oder Dateiform.')
  return readFileSync(path)
}
const load=(path,schema)=>schema.parse(JSON.parse(read(path).toString('utf8')))
function save(path,data) {
  writeFileSync(path,Buffer.isBuffer(data)?data:JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600})
}

function prepare(adapter) {
  return planSchema.parse({format:'openhealth-model-plan-v1',synthetic:true,set:setVersion,setSha256,
    adapter,model:version(adapter),limits:{omissions:0,changes:0,inventions:0,maxMs:30000,maxKiB:4096*1024}})
}
function measure(plan,dir) {
  const {adapter}=plan
  const matching=()=>check(digest(model.parse(version(adapter)))===digest(plan.model),
    'Modellversion weicht vom Prüfplan ab. Neue Probe planen.')
  matching()
  const items=cases(adapter)
  mkdirSync(dir,{mode:0o700})
  const at=new Date().toISOString()
  const rows=items.map(({id,source,points,variant,wav})=>{
    if(wav) save(join(dir,id+'-'+variant+'.wav'),wav)
    return {id:id+'-'+variant,variant,source,points,inputSha256:sha(wav??source),
      ...observe(adapter,{id,source,wav})}
  })
  matching()
  const result=resultSchema.parse({format:'openhealth-model-measurements-v1',plan,planSha256:digest(plan),
    at,hardware:hardware(),memory:adapter==='test'?'Testprozess · maxRSS':'Modellcontainer · memory.peak',rows})
  save(join(dir,'report.json'),result)
  save(join(dir,'review.json'),{format:'openhealth-model-review-v1',reportSha256:digest(result),reviewer:'',
    observations:rows.map(row=>({id:row.id,omissions:null,changes:null,inventions:null,comment:''}))})
  return {reportSha256:digest(result),cases:rows.length,errors:rows.filter(r=>r.text===null).map(r=>r.id),
    missingMemory:rows.filter(r=>r.peakKiB===null).map(r=>r.id),manualReview:'offen',approved:false}
}

function evaluate(dir) {
  const report=load(join(dir,'report.json'),resultSchema)
  const review=load(join(dir,'review.json'),reviewSchema)
  const {plan,rows}=report
  const {limits,adapter}=plan
  check(digest(report)===review.reportSha256 && digest(plan)===report.planSha256,'Prüfplan oder Messbericht verändert.')
  const expected=samples.flatMap(item=>(adapter==='whisper'?['voice','mixed']:['text']).map(v=>item.id+'-'+v))
  if(adapter!=='ollama') expected.push(noise.id+'-noise')
  check(expected.length===rows.length && expected.length===review.observations.length,'Unvollständige Prüfliste.')
  const issues=[]
  const missing=[]
  const totals={omissions:0,changes:0,inventions:0}
  for(const [index,row] of rows.entries()) {
    const item=review.observations[index]
    check(row.id===expected[index] && item.id===row.id,'Prüffall fehlt oder ist vertauscht.')
    const raw=row.variant==='text'?row.source:read(join(dir,row.id+'.wav'))
    check(sha(raw)===row.inputSha256,'Prüfeingabe verändert.')
    if(row.text===null) issues.push({id:row.id,reason:'Keine Modellantwort'})
    if(row.peakKiB===null) issues.push({id:row.id,reason:'Speicherwert fehlt'})
    if(row.ms>limits.maxMs) issues.push({id:row.id,reason:'Laufzeit',actual:row.ms})
    if(row.peakKiB>limits.maxKiB) issues.push({id:row.id,reason:'Speicher',actual:row.peakKiB})
    if(!item.comment || Object.keys(totals).some(k=>item[k]===null)) missing.push(row.id)
    else for(const key of Object.keys(totals)) totals[key]+=item[key]
  }
  if(!review.reviewer) missing.push('Prüfkürzel')
  const complete=!missing.length
  if(complete) for(const key of Object.keys(totals)) {
    if(totals[key]>limits[key]) issues.push({reason:key,actual:totals[key]})
  }
  return {format:'openhealth-model-comparison-v1',synthetic:true,approved:false,adapter,
    reportSha256:review.reportSha256,reviewSha256:digest(review),limits,issues,missing,
    totals:complete?totals:null,manualReview:complete?'dokumentiert':'offen',
    decision:'Eine Freigabe erfordert eine getrennte fachliche Entscheidung.'}
}

function main([command,...args]) {
  const cli=new Map([['plan',['adapter','out']],['show',['plan']],['run',['plan','confirm','out']],['assess',['dir','out']]])
  check(cli.has(command),'Befehle plan, show, run, assess. Siehe docs/modellprobe.md.')
  const names=cli.get(command)
  const options=Object.fromEntries(names.map(k=>[k,{type:'string'}]))
  const {values,tokens}=parseArgs({args,options,tokens:true})
  check(tokens.length===names.length && names.every(k=>values[k]),'Option fehlt oder ist doppelt.')
  if(command==='assess') {
    const assessment=evaluate(values.dir)
    save(values.out,assessment)
    return assessment
  }
  const plan=command==='plan'?prepare(category.parse(values.adapter)):load(values.plan,planSchema)
  if(command==='plan') save(values.out,plan)
  if(command!=='run') return {plan,sha256:digest(plan)}
  check(values.confirm===digest(plan),'Prüfplan mit den vereinbarten Grenzen erneut prüfen.')
  return measure(plan,values.out)
}
try {console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}
catch(e) {
  console.error(e instanceof Failure?e.message:e.code==='EEXIST'?'Ziel existiert bereits.':
    'Modell, lokale Dienste, Eingaben, Sprachsynthese oder Prüfdateien kontrollieren. Siehe docs/modellprobe.md.')
  process.exitCode=1
}
