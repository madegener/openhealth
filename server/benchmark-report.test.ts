import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const code = new URL('../scripts/benchmark-report.mjs',import.meta.url)
const load = () => import(code.href)
const copy = (n:number,v:number) => Array<number>(n).fill(v)

// Numeric boundary fixtures only. These are never shipped as measured results.
function inputs(within=95) {
  const people = {kind:'patients',postgres:17,list:copy(20,1),search:copy(100,2),
    browser:{times:[...copy(within,500),...copy(100-within,500.001)],chromium:130,clients:10}}
  const group = (label:string,n:number)=>({label,first:copy(10,1),following:copy(n,2),complete:copy(10,1000)})
  const records = {kind:'records',postgres:17,report:[group('selten',390),group('häufig',790)]}
  return {people,records}
}
function setup(t:TestContext) {
  const root=mkdtempSync(join(tmpdir(),'oh-report-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return {base:join(root,'basis.json'),other:join(root,'zweite.json'),out:join(root,'vergleich.json')}
}
function cli(args:string[],status:number) {
  const result=spawnSync(process.execPath,['scripts/benchmark-report.mjs',...args],{
    encoding:'utf8',timeout:15000,env:{...process.env,TEST_DATABASE_URL:'',HOSTNAME:'forbidden-host'}})
  assert.ifError(result.error)
  assert.equal(result.status,status,result.stderr)
  const output = result.stdout+result.stderr
  assert.doesNotMatch(output,/forbidden|password|postgresql:|\/Users\/|OpenHealth\//i)
  return output
}

test('Lastbericht · exakte Browsergrenze statt gerundeter Prozentwerte',async ()=>{
  const {aggregate}=await load()
  for (const n of [100,95,94,0]) {
    const {people,records}=inputs(n)
    const result=aggregate(people,records)
    assert.equal(result.withinLimit,n)
    assert.equal(result.targetMet,n>=95)
    assert.equal(result.timingsMs.browser.p95,n>=95?500:500.1)
    assert.equal(result.timingsMs.rareNext.n,390)
    assert.equal(result.timingsMs.commonNext.n,790)
    assert.doesNotMatch(JSON.stringify(result),/cookie|postgresql:|hostname|token|password|"id"|"times"/i)
  }
})

test('Lastbericht · fehlende, fremde und fehlerhafte Stichproben verwerfen',async ()=>{
  const {aggregate}=await load()
  const {people:a,records:b}=inputs()
  for(const wrong of [
    {...a,browser:undefined},{...a,browser:{...a.browser,clients:9}},
    {...a,browser:{...a.browser,times:copy(99,1)}},{...a,list:copy(20,-1)},
    {...a,list:copy(20,Infinity)},{...a,search:copy(100,NaN)},{...a,host:'forbidden-host'},
    {...a,kind:'records'},{...a,postgres:16},
  ]) assert.throws(()=>aggregate(wrong,b))
  for(const wrong of [
    {...b,report:b.report.slice(1)},{...b,report:[...b.report].reverse()},
    {...b,report:[{...b.report[0],following:copy(389,1)},b.report[1]]},
    {...b,report:[b.report[0],{...b.report[1],complete:copy(10,1)}]},
  ]) assert.throws(()=>aggregate(a,wrong))
})

test('Lastbericht · Abbruch, Signal, Timeout, Auslassung und unvollständiges TAP verwerfen',async ()=>{
  const {requireSuccess}=await load()
  const stdout='TAP version 13\nok 1 - Probe\n1..1\n# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n'
  const ok={status:0,signal:null,stdout}
  requireSuccess(ok)
  for(const result of [
    {...ok,status:1},{...ok,signal:'SIGINT'},{...ok,error:Error('timeout')},
    {...ok,stdout:stdout.replace('skipped 0','skipped 1')},{...ok,stdout:stdout.replace('todo 0','todo 1')},
    {...ok,stdout:stdout.replace('cancelled 0','cancelled 1')},{...ok,stdout:stdout.replace('ok 1','not ok 1')},
    {...ok,stdout:stdout+'# pass 1\n'},{...ok,stdout:stdout.slice(0,-6)},
    {...ok,stdout:stdout.replace('Probe','Probe # SKIP')},{...ok,stdout:'Bail out!\n'+stdout},
  ]) assert.throws(()=>requireSuccess(result))
})

test('Lastbericht · privater Einmalexport, Lesetest und Vergleich mit langsamerem Gerät',async t=>{
  const {aggregate,saveReport,readReport}=await load()
  const {base,other,out}=setup(t)
  const a=inputs(95), b=inputs(94)
  b.people.list=copy(20,2)
  const baseline=aggregate(a.people,a.records)
  saveReport(base,baseline)
  saveReport(other,aggregate(b.people,b.records))
  if(process.platform!=='win32') assert.equal(statSync(base).mode&0o777,0o600)
  assert.deepEqual(readReport(base),baseline)
  assert.throws(()=>saveReport(base,baseline))
  assert.match(cli(['show','--report',base],0),/95\/100/)
  assert.match(cli(['show','--report',other],2),/verfehlt/)
  const command=['compare','--base',base,'--other',other,'--out',out]
  assert.match(cli(command,2),/p95 Basis/)
  const contents=readFileSync(out,'utf8')
  const result=JSON.parse(contents)
  assert.deepEqual(result.change.list,{p95ChangeMs:1,p95ChangePercent:100})
  if(process.platform!=='win32') assert.equal(statSync(out).mode&0o777,0o600)
  cli(command,1)
  assert.equal(readFileSync(out,'utf8'),contents)
  cli(['compare','--base',base,'--other',out],1)
})

test('Lastbericht · identische, inkompatible, manipulierte oder verlinkte Berichte sperren',async t=>{
  const {aggregate,saveReport,readReport,compare}=await load()
  const {base,other,out}=setup(t)
  const {people,records}=inputs()
  const valid=aggregate(people,records)
  assert.throws(()=>compare(valid,valid))
  assert.throws(()=>compare(valid,{...valid,release:'9.0.0'}))
  assert.throws(()=>compare(valid,{...valid,targetMet:false}))
  assert.throws(()=>compare(valid,{...valid,machine:{...valid.machine,host:'forbidden-host'}}))
  const timingsMs={...valid.timingsMs,rareFirst:{...valid.timingsMs.rareFirst,max:3}}
  assert.throws(()=>compare(valid,{...valid,timingsMs}))
  saveReport(base,valid)
  const forged=JSON.parse(readFileSync(base,'utf8'))
  forged.report.timingsMs.browser.max=1234
  writeFileSync(base,JSON.stringify(forged))
  assert.throws(()=>readReport(base))
  symlinkSync(base,other)
  assert.throws(()=>saveReport(other,valid))
  assert.throws(()=>readReport(other))
  writeFileSync(base,'{"forbidden":"postgresql://password"')
  cli(['show','--report',base],1)
  cli(['compare','--base',base,'--other',other,'--out',out],1)
  cli(['run','--out',out],1)
  cli(['run','--out',out,'--out','forbidden-host'],1)
  assert.equal(existsSync(out),false)
})
