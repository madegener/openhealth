// SPDX-License-Identifier: AGPL-3.0-only
// Personal lab companion. Not part of the practice server. It never listens
// for connections and never receives an appointment, a folder or a calendar.
import {createHash,randomBytes} from 'node:crypto'
import {constants,closeSync,fsyncSync,fstatSync,mkdirSync,openSync,readFileSync,renameSync,
  lstatSync,unlinkSync,writeFileSync} from 'node:fs'
import {request} from 'node:http'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {z} from 'zod'
import {parseFile} from '../shared/portfolio-copy.ts'
import {authorizedDevices,bridgeMappingSchema,bridgeFeedbackSchema,bridgePlanSchema,
  buttonActive,isDue,pairPlans,signalWindowMs} from '../shared/household-bridge.ts'

const hex=z.string().regex(/^[0-9a-f]{64}$/)
const history=z.strictObject({
  channel:z.uuid(),revision:z.int().positive(),digest:hex,
  // Store only digests of consumed signal IDs between revisions.
  seen:z.array(hex).max(50000),actions:bridgeFeedbackSchema.shape.actions,
})
const reviewSchema=z.strictObject({digest:hex,nonce:hex,expires:z.int().positive()})
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const failure=message=>{throw Error(message)}
function read(path,secret=false,limit=128*1024) {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try {
    const stat=fstatSync(fd)
    if(!stat.isFile()||stat.size>limit)failure('Reguläre lokale Datei in passender Größe erforderlich.')
    if(secret && (stat.uid!==process.getuid()||stat.mode&0o077))
      failure('Zugang und Gerätestand nur für das eigene Konto lesbar ablegen.')
    return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(fd))
  } finally {closeSync(fd)}
}
function decode(schema,text) {
  const result=schema.safeParse(parseFile(text))
  if(!result.success)failure('Ungültige Testdatei, doppelte Zuordnung oder unbekannte Felder.')
  return result.data
}
function persist(dir,name,value) {
  const temp=join(dir,randomBytes(16).toString('hex')+'.tmp')
  const fd=openSync(temp,'wx',0o600)
  try {
    writeFileSync(fd,JSON.stringify(value)+'\n')
    fsyncSync(fd)
  } finally {closeSync(fd)}
  renameSync(temp,join(dir,name))
  const directory=openSync(dir,'r')
  try {fsyncSync(directory)} finally {closeSync(directory)}
}

export function localClient(port,token) {
  if(!Number.isInteger(port)||port<1024||port>65535||!/^[a-zA-Z0-9._~-]{16,8192}$/.test(token))
    failure('Port oder lokales Testtoken fehlen.')
  // Fixed IPv4 loopback, no proxy, redirects, discovery or arbitrary services.
  return (path,entity)=>new Promise((resolve,reject)=>{
    const data=entity?JSON.stringify({entity_id:entity}):null
    const req=request({
      host:'127.0.0.1',port,path,method:data?'POST':'GET',agent:false,signal:AbortSignal.timeout(3000),
      headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json'},
    },res=>{
      if(res.statusCode!==200){res.destroy();reject(Error('Teststeuerung nicht bereit.'));return}
      const parts=[]
      let size=0
      res.on('data',chunk=>{
        size+=chunk.length
        if(size>65536)res.destroy(Error('Zu große Antwort.'))
        else parts.push(chunk)
      })
      res.on('error',reject)
      res.on('end',()=>{
        try {resolve(JSON.parse(Buffer.concat(parts).toString('utf8')))}
        catch {reject(Error('Antwort der Teststeuerung prüfen.'))}
      })
    })
    req.on('error',reject)
    req.end(data)
  })
}
export function homeAssistant(call) {
  return {
    async check(){
      const result=await call('/api/')
      if(!result?.message)failure('Lokale Steuerung nicht erreichbar.')
    },
    async light(entity) {
      if(!/^light\.openhealth_test_[a-z0-9][a-z0-9_]{0,60}$/.test(entity))failure('Keine Testlampe.')
      if(!Array.isArray(await call('/api/services/light/turn_on',entity)))failure('Unklare Lampenantwort.')
    },
    async press(entity) {
      if(!/^input_button\.openhealth_test_[a-z0-9][a-z0-9_]{0,60}$/.test(entity))failure('Keine Testtaste.')
      const result=await call('/api/states/'+entity)
      if(result?.entity_id!==entity)failure('Abweichende Taste.')
      if(result.state==='unknown')return
      if(typeof result.state!=='string'||!Number.isFinite(Date.parse(result.state)))failure('Taste nicht bereit.')
      return Date.parse(result.state)
    },
  }
}

function snapshot(paths,port) {
  const [config,...plans]=paths
  const mapping=decode(bridgeMappingSchema,read(config))
  const list=plans.map(path=>decode(bridgePlanSchema,read(path)))
  return {pairs:pairPlans(mapping,list),digest:sha([port,mapping,list])}
}
function records(dir,pairs) {
  return pairs.map(({plan,assigned},i)=>{
    const name=sha(plan.channel)+'.json',digest=sha(plan)
    let past
    try {past=decode(history,read(join(dir,name),true,4*1024*1024))}
    catch(error){if(error.code!=='ENOENT')throw error}
    if(past&&(past.channel!==plan.channel||past.revision>plan.revision||
      past.revision===plan.revision&&past.digest!==digest))
      failure('Veraltete oder widersprüchliche Ausgabe. In Home erneut abgleichen.')
    const log={channel:plan.channel,revision:plan.revision,digest,seen:past?.seen??[],
      actions:past?.revision===plan.revision?past.actions:[]}
    const seen=new Set(log.seen)
    const save=()=>{
      persist(dir,name,history.parse(log))
      persist(dir,'Rueckmeldung-'+(i+1)+'.json',bridgeFeedbackSchema.parse({
        format:'openhealth-feedback-v1',synthetic:true,channel:plan.channel,revision:plan.revision,actions:log.actions,
      }))
    }
    return {log,plan,assigned,save,seen,open:new Map()}
  })
}

// Preview has no client, token or communication path to Home Assistant.
// Issuing another preview supersedes the last one. Starting consumes it.
function prepare(dir,paths,port,now) {
  const {pairs,digest}=snapshot(paths,port)
  const rows=records(dir,pairs)
  const view=rows.map(({plan,assigned,seen},i)=>({
    number:i+1,channel:plan.channel,revision:plan.revision,
    signals:plan.signals.map(s=>({at:s.at,...authorizedDevices(assigned,s),
      status:seen.has(sha(s.id))?'verbraucht':Date.parse(s.at)<now?'entfallen':'geplant'})),
  }))
  const proof=reviewSchema.parse({nonce:randomBytes(32).toString('hex'),digest,expires:now+5*60_000})
  persist(dir,'pruefung.json',proof)
  return {port,view,review:sha(proof)}
}

async function tick(row,ha,started,clock,current) {
  const {log,assigned,plan,save,seen,open}=row
  for(const s of plan.signals) {
    const now=clock()
    if(!isDue(s.at,started,now)||seen.has(sha(s.id)))continue
    const devices=authorizedDevices(assigned,s)
    // Elect at most one attempt before touching HA. If the HTTP response
    // disappears, a subsequent reconciliation must never try this ID again.
    current()
    const key=sha(s.id)
    log.seen.push(key)
    seen.add(key)
    save()
    const armed=clock()
    if(!isDue(s.at,started,armed))continue
    if(devices.light)await ha.light(devices.light)
    if(s.button)open.set(s.id,{s,armed})
  }
  const now=clock()
  const pending=[...open.values()].filter(({s})=>buttonActive(s.at,now))
  if(!pending.length)return
  const pressed=[]
  for(const action of ['ack','snooze']) {
    const entity=assigned[action]
    if(!entity)continue
    const time=await ha.press(entity)
    if(time===undefined||time>clock())continue
    // Never assign one press to two overlapping reminders. Keep even
    // expired windows in memory to disambiguate late and repeated reads.
    const candidates=[...open.values()].filter(({s,armed})=>time>=armed&&buttonActive(s.at,time))
    if(candidates.length!==1||!pending.includes(candidates[0]))continue
    pressed.push({id:candidates[0].s.id,action,at:new Date(time).toISOString()})
  }
  if(pressed.length!==1)return
  current()
  const [event]=pressed
  const active=open.get(event.id)
  if(!active||!buttonActive(active.s.at,clock()))return
  log.actions.push(event)
  save()
  open.delete(event.id)
}

// The same lifecycle is used by the CLI and the isolated integration tests.
export async function bridge({dir,paths,port=8123,review,client,clock=Date.now,wait=()=>delay(2000),stop=()=>false}) {
  if(!Number.isInteger(port)||port<1024||port>65535)failure('Ungültiger lokaler Testport.')
  mkdirSync(dir,{recursive:true,mode:0o700})
  const stat=lstatSync(dir)
  if(!stat.isDirectory()||stat.uid!==process.getuid()||stat.mode&0o077)
    failure('Eigenes, privates Verzeichnis für den Gerätestand verwenden.')
  const lock=join(dir,'aktiv')
  const fd=openSync(lock,'wx',0o600)
  try {
    if(review===undefined)return prepare(dir,paths,port,clock())
    const {pairs,digest}=snapshot(paths,port)
    const proof=decode(reviewSchema,read(join(dir,'pruefung.json'),true))
    if(!review||sha(proof)!==review||proof.digest!==digest||clock()>=proof.expires)
      failure('Erneute Vorschau und Bestätigung notwendig.')
    unlinkSync(join(dir,'pruefung.json'))
    const rows=records(dir,pairs)
    for(const row of rows)row.save()
    if(rows.every(r=>!r.plan.signals.length))return
    const ha=client()
    const current=()=>{
      if(stop()||snapshot(paths,port).digest!==digest)
        failure('Abgleich beendet. Neue Ausgabe prüfen und erneut bestätigen.')
    }
    await ha.check()
    const started=clock()
    let last=started
    for(;;) {
      if(stop())return
      current()
      const now=clock()
      if(now<last||now-last>=signalWindowMs)failure('Zeitunterbrechung. Bitte erneut abgleichen.')
      last=now
      if(!rows.some(({seen,plan,open})=>
        plan.signals.some(s=>Date.parse(s.at)>=started&&Date.parse(s.at)+signalWindowMs>now&&!seen.has(sha(s.id))) ||
        [...open.values()].some(({s})=>buttonActive(s.at,now))))return
      await ha.check()
      for(const row of rows)await tick(row,ha,started,clock,current)
      await wait()
    }
  } finally {closeSync(fd);unlinkSync(lock)}
}

async function main(){
  const {values,positionals:[cmd,...paths]}=parseArgs({
    options:{state:{type:'string'},port:{type:'string'},review:{type:'string'},'token-file':{type:'string'}},
    allowPositionals:true,strict:true,
  })
  if(!['preview','run'].includes(cmd)||!values.state||paths.length<2||
    cmd==='run'&&(!values.review||!values['token-file'])||cmd==='preview'&&(values.review||values['token-file']))
    failure('Vorschau oder bestätigten Lauf gemäß docs/haussteuerung.md wählen.')
  let stopped=false
  process.on('SIGINT',()=>{stopped=true})
  process.on('SIGTERM',()=>{stopped=true})
  const port=Number(values.port??8123)
  const result=await bridge({
    dir:values.state,paths,port,review:values.review,stop:()=>stopped,
    client:()=>homeAssistant(localClient(port,read(values['token-file'],true,8192).trim())),
  })
  if(result)console.log(JSON.stringify(result,null,2))
  else console.log('Abgleich beendet. Rückmeldung je Kanal im lokalen Zustandsordner prüfen.')
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(error=>{
  // Do not display input fragments, filenames, upstream responses or tokens.
  console.error(error.code==='EEXIST'?'Lauf bereits aktiv. Bitte zuerst beenden.':
    'Abgleich gestoppt. Dateien, Zuordnung, aktuelle Vorschau, Steuerung und Zugang prüfen. Keine automatische Wiederholung.')
  process.exitCode=1
})
