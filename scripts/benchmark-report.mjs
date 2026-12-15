// Keep both workloads independent. Only accept private samples from a complete test worker.
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {closeSync,constants,existsSync,fstatSync,fsyncSync,linkSync,lstatSync,mkdtempSync,
  openSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {cpus,tmpdir,totalmem} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {z} from 'zod'

const script = fileURLToPath(import.meta.url)
const root = dirname(dirname(script))
const release = () => JSON.parse(readFileSync(join(root,'package.json'),'utf8')).version
const keys = {
  list:['Patientenliste API',20], search:['Patientensuche API',100], browser:['Patientensuche Browser',100],
  rareFirst:['Akte selten · erste Seite',10], rareNext:['Akte selten · Folgeseite',390],
  rareTotal:['Akte selten · vollständig',10], commonFirst:['Akte häufig · erste Seite',10],
  commonNext:['Akte häufig · Folgeseite',790], commonTotal:['Akte häufig · vollständig',10],
}
const exact = z.strictObject
const ms = z.number().positive().max(300000)
const durations = n => z.array(ms).length(n)
const postgres = z.int().min(12).max(99)
const patients = exact({
  kind:z.literal('patients'), postgres, list:durations(20), search:durations(100),
  browser:exact({times:durations(100),clients:z.literal(10),chromium:z.int().min(80).max(999)}),
})
const group = (name,n) => exact({label:z.literal(name),first:durations(10),following:durations(n),complete:durations(10)})
const records = exact({kind:z.literal('records'),postgres,report:z.tuple([group('selten',390),group('häufig',790)])})
const bucket = z.enum(['≤4','5–8','9–16','17–32','>32'])
const machine = exact({
  os:z.enum(['darwin','linux','win32','freebsd','other']),
  arch:z.enum(['arm64','x64','arm','ia32','other']),
  logicalCpus:bucket, memoryGiB:bucket, node:z.int().min(22).max(99),
  postgres, chromium:z.int().min(80).max(999),
})
const protocol = exact({
  patients:z.literal(10000), entries:z.literal(10000), sessions:z.literal(10),
  browserSamples:z.literal(100), browserLimitMs:z.literal(500), requiredWithinLimit:z.literal(95),
})
const measuredMs = ms.min(.1).multipleOf(.1)
const metric = n => exact({n:z.literal(n),p50:measuredMs,p95:measuredMs,max:measuredMs})
  .refine(v => v.p50<=v.p95 && v.p95<=v.max && (n!==10 || v.p95===v.max))
const schema = exact({
  format:z.literal('openhealth-benchmark-v1'),
  release:z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}(-(alpha|beta|rc)\.\d{1,3})?$/),
  machine,protocol,
  timingsMs:exact(Object.fromEntries(Object.entries(keys).map(([k,[,n]])=>[k,metric(n)]))),
  withinLimit:z.int().min(0).max(100),targetMet:z.boolean(),
}).refine(value=>{
  const {withinLimit,targetMet,timingsMs:m}=value
  return targetMet===(withinLimit>=95) && targetMet===(m.browser.p95<=500)
    && (withinLimit>=50)===(m.browser.p50<=500) && (withinLimit===100)===(m.browser.max<=500)
    && m.rareTotal.max>=Math.max(m.rareFirst.max,m.rareNext.max)
    && m.commonTotal.max>=Math.max(m.commonFirst.max,m.commonNext.max)
})

function requireValue(condition) {
  if (!condition) throw Error('Unvollständige oder unpassende Messung.')
}
function profile() {
  const size = n => n<=4?'≤4':n<=8?'5–8':n<=16?'9–16':n<=32?'17–32':'>32'
  return {
    os:['darwin','linux','win32','freebsd'].includes(process.platform)?process.platform:'other',
    arch:['arm64','x64','arm','ia32'].includes(process.arch)?process.arch:'other',
    logicalCpus:size(cpus().length),memoryGiB:size(totalmem()/2**30),node:Number(process.versions.node.split('.')[0]),
  }
}
function summary(raw) {
  const data = [...raw].sort((a,b)=>a-b)
  // Round upwards to preserve the strict 500 ms decision even for 500.001 ms.
  const at = p => Math.ceil(data[Math.ceil(p*data.length)-1]*10)/10
  return {n:data.length,p50:at(.5),p95:at(.95),max:at(1)}
}

export function aggregate(patientSamples,recordSamples) {
  const a=patients.parse(patientSamples), b=records.parse(recordSamples)
  requireValue(a.postgres===b.postgres)
  const [rare,common]=b.report
  const withinLimit = a.browser.times.filter(x=>x<=500).length
  return schema.parse({
    format:'openhealth-benchmark-v1', release:release(),
    machine:{...profile(),postgres:a.postgres,chromium:a.browser.chromium},
    protocol:{patients:10000,entries:10000,sessions:10,browserSamples:100,browserLimitMs:500,requiredWithinLimit:95},
    timingsMs:{
      list:summary(a.list),search:summary(a.search),browser:summary(a.browser.times),
      rareFirst:summary(rare.first),rareNext:summary(rare.following),rareTotal:summary(rare.complete),
      commonFirst:summary(common.first),commonNext:summary(common.following),commonTotal:summary(common.complete),
    },
    withinLimit,targetMet:withinLimit>=95,
  })
}

export function requireSuccess(result) {
  requireValue(!result.error && result.status===0 && result.signal===null)
  const lines=result.stdout.split(/\r?\n/)
  for (const [label,total] of Object.entries({tests:1,pass:1,fail:0,cancelled:0,skipped:0,todo:0})) {
    const found=lines.filter(line=>line.startsWith('# '+label+' '))
    requireValue(found.length===1 && found[0]==='# '+label+' '+total)
  }
  requireValue(lines.filter(line=>line==='1..1').length===1 && lines.filter(line=>line.startsWith('ok 1 - ')).length===1)
  requireValue(!lines.some(line=>/^not ok |^Bail out!|^ok .*# (skip|todo)/i.test(line)))
}

function parseFile(path,limit=65536) {
  requireValue(lstatSync(path).isFile())
  const fd=openSync(path,constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const stat=fstatSync(fd)
    requireValue(stat.isFile() && stat.size>0 && stat.size<=limit)
    return JSON.parse(readFileSync(fd,'utf8'))
  } finally { closeSync(fd) }
}

function collect() {
  requireValue(process.env.TEST_DATABASE_URL?.trim() && existsSync(join(root,'dist/client/index.html')))
  const temp=mkdtempSync(join(tmpdir(),'openhealth-messung-'))
  try {
    function worker(name) {
      const file=join(temp,name+'.json')
      const env={PILOT_BROWSER:'1',OPENHEALTH_BENCHMARK_STAGE:file,NODE_DISABLE_COLORS:'1'}
      for (const key of ['PATH','HOME','LANG','TMPDIR','TMP','TEMP','SystemRoot','LOCALAPPDATA','USERPROFILE',
        'TEST_DATABASE_URL','BROWSER_CHANNEL','PLAYWRIGHT_MODULE','PLAYWRIGHT_BROWSERS_PATH']) {
        if (process.env[key]) env[key]=process.env[key]
      }
      const result=spawnSync(process.execPath,['--import','tsx','--test','--test-reporter=tap',
        'scripts/'+name+'-benchmark.ts'],{cwd:root,env,encoding:'utf8',timeout:330000,maxBuffer:1024*1024})
      requireSuccess(result)
      return parseFile(file,256*1024)
    }
    const version=release()
    console.error('Patientenliste, API und zehn Browserkontexte werden geprüft.')
    const a=patients.parse(worker('patient'))
    console.error('Aktensuche mit seltenen und häufigen Treffern wird geprüft.')
    const report=aggregate(a,worker('search'))
    requireValue(version===report.release)
    return report
  } finally { rmSync(temp,{recursive:true,force:true}) }
}

function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}
export function readReport(file) {
  const {report,sha256}=exact({report:schema,sha256:z.string().regex(/^[a-f0-9]{64}$/)}).parse(parseFile(file))
  requireValue(sha256===digest(report))
  return report
}
function outputPath(path) {
  const out=resolve(path)
  requireValue(!lstatSync(out,{throwIfNoEntry:false}) && lstatSync(dirname(out)).isDirectory())
  return out
}
function publish(path,value) {
  const out=outputPath(path)
  const tmp=mkdtempSync(join(dirname(out),'.messung-'))
  try {
    const data=join(tmp,'data')
    const fd=openSync(data,'wx',0o600)
    try {
      writeFileSync(fd,JSON.stringify(value,null,2)+'\n')
      fsyncSync(fd)
    } finally { closeSync(fd) }
    // Same-filesystem link is atomic and refuses an existing file or link, including a race.
    linkSync(data,out)
  } finally { rmSync(tmp,{recursive:true,force:true}) }
}
export function saveReport(path,value) {
  const report=schema.parse(value)
  publish(path,{report,sha256:digest(report)})
}
export function compare(base,other) {
  const a=schema.parse(base),b=schema.parse(other)
  requireValue(a.release===b.release && digest(a)!==digest(b))
  const change=Object.fromEntries(Object.keys(keys).map(key=>{
    const left=a.timingsMs[key].p95,right=b.timingsMs[key].p95
    return [key,{p95ChangeMs:Number((right-left).toFixed(1)),p95ChangePercent:Number(((right-left)*100/left).toFixed(1))}]
  }))
  return {format:'openhealth-benchmark-comparison-v1',base:a,other:b,change}
}

function display(a,b) {
  const m=a.machine
  const lines=[
    'OpenHealth '+a.release+' · '+m.os+' '+m.arch+' · logische CPUs '+m.logicalCpus+' · RAM '+m.memoryGiB+' GiB',
    'Node '+m.node+' · PostgreSQL '+m.postgres+' · Chromium '+m.chromium,
    'Patientensuche im Browser · '+a.withinLimit+'/100 in höchstens 500 ms · Ziel '+(a.targetMet?'erreicht':'verfehlt'),
  ]
  if (b) {
    const n=b.other.machine
    lines.push('Vergleichsgerät · '+n.os+' '+n.arch+' · logische CPUs '+n.logicalCpus+' · RAM '+n.memoryGiB+' GiB',
      'Node '+n.node+' · PostgreSQL '+n.postgres+' · Chromium '+n.chromium,
      'Patientensuche im Browser · '+b.other.withinLimit+'/100 in höchstens 500 ms · Ziel '+(b.other.targetMet?'erreicht':'verfehlt'))
  }
  lines.push('Laufzeiten in ms'.padEnd(32)+(b?'  p95 Basis  p95 Neu    Δ ms      Δ %':'   p50      p95      Max'))
  const cell=x=>x.toFixed(1).replace('.',',').padStart(9)
  for(const [key,[label]] of Object.entries(keys)) {
    const m=a.timingsMs[key]
    const row=b ? [m.p95,b.other.timingsMs[key].p95,b.change[key].p95ChangeMs,b.change[key].p95ChangePercent] : [m.p50,m.p95,m.max]
    lines.push(label.padEnd(31)+row.map(cell).join(''))
  }
  return lines.join('\n')
}

function main(argv) {
  const [cmd,...args]=argv
  const options={run:['out'],show:['report'],compare:['base','other','out']}[cmd]
  requireValue(Array.isArray(options))
  const {values,tokens}=parseArgs({args,tokens:true,options:Object.fromEntries(options.map(k=>[k,{type:'string'}]))})
  requireValue(tokens.length===Object.keys(values).length)
  for(const key of options) if(cmd!=='compare' || key!=='out') requireValue(values[key]?.trim())
  if(values.out!==undefined) outputPath(values.out)
  let result
  if(cmd==='compare') {
    const pair=compare(readReport(values.base),readReport(values.other))
    if(values.out) publish(values.out,pair)
    console.log(display(pair.base,pair))
    result=pair.other
  } else {
    result=cmd==='run'?collect():readReport(values.report)
    if(cmd==='run') saveReport(values.out,result)
    console.log(display(result))
  }
  process.exitCode=result.targetMet?0:2
}

if (process.argv[1] && resolve(process.argv[1])===script) {
  process.umask(0o077)
  try { main(process.argv.slice(2)) }
  catch {
    // Never echo exception text, CLI values, database details, test errors, environment or browser logs.
    console.error('Messung abgebrochen. Testdatenbank, Browser, Build, neue Ausgabedatei und vollständige Berichte derselben Version prüfen.')
    console.error('Aufrufe · run --out DATEI | show --report DATEI | compare --base DATEI --other DATEI [--out DATEI]')
    process.exitCode=1
  }
}
