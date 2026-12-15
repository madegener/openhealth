import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {delivery,type Delivery,type DeliveryRecord,type ReportOption} from '../shared/handover.js'
import {can} from '../shared/access.js'
import type {PatientSummary} from '../shared/types.js'
import {requireOwner} from './coverage-admin.js'
import {identifier,ApiError,requirePatient,audit,checkReadSession,requirePermission,transaction} from './helpers.js'
import {open,seal,sealJson,readJson,indexKey} from './data-protection.js'
import {identityCheck} from './record-identity.js'
import {readEntries} from './modules/series.js'
import {readModuleAmendments} from './archive.js'
import {readPractice} from './practice.js'
import {requireFeature} from './features.js'
import {writeOnce} from './operations.js'

const mod='physiotherapy'
const label='openhealth-transfer-v1'
const text=z.string().trim().min(1).max(5000)
const input=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('send'),reportId:identifier,recipient:text.max(100),purpose:text.max(500)}),
  z.strictObject({action:z.literal('resend'),id:identifier}),
  z.strictObject({action:z.literal('reply'),previous:identifier,kind:z.enum(['question','answer','receipt']),text}),
  z.strictObject({action:z.literal('receive'),code:z.string().regex(/^[0-9a-f]{64}$/),
    file:z.strictObject({format:z.literal(label),payload:z.string().max(208000).regex(/^[\w-]+$/)})}),
])
const confirm=z.strictObject({input,token:z.string().regex(/^[a-f0-9]{64}$/),confirmed:z.literal(true)})
const error=()=>new ApiError(409,'Zuordnung, Fassung oder Empfänger unklar. Bitte den Vorgang erneut prüfen.')
const hash=(packet:Delivery)=>createHash('sha256').update(JSON.stringify(delivery.parse(packet))).digest('hex')

async function history(db:PoolClient,id:string) {
  const {rows}=await db.query("SELECT id,encrypted FROM extension_records WHERE patient_id=$1 AND feature='handover' ORDER BY created_at DESC,id",[id])
  return rows.map(r=>readJson<DeliveryRecord>('extension/'+r.id,r.encrypted))
}
async function reports(db:PoolClient,id:string):Promise<ReportOption[]> {
  const active=await db.query('SELECT 1 FROM module_installations WHERE id=$1 AND active FOR SHARE',[mod])
  if(!active.rowCount) return []
  const list=await readEntries(db,mod,[id],true,['report','series','close'])
  const changes=await readModuleAmendments(db,id,mod,['report'])
  return list.flatMap(r=>{
    if(r.formId!=='report' || !list.some(close=>close.formId==='close' && close.values.kind==='Abgeschlossen' &&
      close.values.series===r.values.series && close.values.report===r.id)) return []
    const change=changes.filter(c=>c.entryId===r.id && c.kind==='correction').at(-1)
    const series=list.find(s=>s.id===r.values.series)
    return [{id:r.id,title:String(series?.values.title ?? 'Serie'),date:String(r.values.date),
      text:change?.content ?? String(r.values.notes),source:change?.id ?? r.id}]
  })
}
async function identity(db:PoolClient,req:Request,id:string) {
  const {rows:[row]}=await db.query('SELECT revision,protected_data FROM patients WHERE id=$1 FOR SHARE',[id])
  if(!row) throw new ApiError(404,'Akte nicht gefunden.')
  const {firstName,lastName,birthDate}=readJson<PatientSummary>('patient/'+id,row.protected_data)
  const person={firstName,lastName,birthDate}
  // The intake override is deliberately not available during a handover.
  await identityCheck(db,req,person,undefined,id)
  return {person,revision:row.revision}
}

function validReply(kind:Delivery['kind'],previous:Delivery) {
  return previous.kind==='question'?kind==='answer':
    ['report','correction'].includes(previous.kind) && (kind==='question' || kind==='receipt')
}

function unpack(data:Extract<z.infer<typeof input>,{action:'receive'}>) {
  try {
    const bytes=Buffer.from(data.file.payload,'base64url')
    if(bytes.toString('base64url')!==data.file.payload) throw error()
    return delivery.parse(JSON.parse(open(label,bytes,Buffer.from(data.code,'hex')).toString()))
  } catch {throw new ApiError(400,'Datei oder Übergabecode ist ungültig.')}
}

// A new one-time file key is shown only to the reviewer. Neither practice
// sends credentials or patient, employee or module identifiers to its peer.
function pack(packet:Delivery) {
  const key=randomBytes(32)
  return {file:{format:label,payload:seal(label,Buffer.from(JSON.stringify(packet)),key).toString('base64url')},code:key.toString('hex')}
}

async function prepare(db:PoolClient,req:Request,id:string,data:z.infer<typeof input>) {
  const {person,revision}=await identity(db,req,id)
  await db.query('SELECT pg_advisory_xact_lock_shared(1103,1)')
  const sender=(await readPractice(db)).name
  const items=await history(db,id)
  let record:DeliveryRecord
  let duplicate=false
  // Deterministic message IDs bind preview and commit, including retry after
  // a lost response. IDs are opaque and specific to the source installation.
  function messageId(parts:string[]) {
    const bytes=createHmac('sha256',indexKey('review')).update(JSON.stringify(['delivery',id,...parts])).digest()
    bytes[6]=(bytes[6]&15)|64
    bytes[8]=(bytes[8]&63)|128
    return [bytes.subarray(0,4),bytes.subarray(4,6),bytes.subarray(6,8),bytes.subarray(8,10),bytes.subarray(10,16)].map(b=>b.toString('hex')).join('-')
  }
  if(data.action==='receive') {
    const packet=unpack(data)
    if(packet.recipient!==sender || sender===packet.sender || JSON.stringify(person)!==JSON.stringify(packet.person)) throw error()
    const seen=items.find(r=>r.packet.id===packet.id)
    if(seen) {
      if(seen.direction!=='in' || hash(seen.packet)!==hash(packet)) throw error()
      duplicate=true
    } else if((await db.query('SELECT 1 FROM extension_records WHERE id=$1',[packet.id])).rowCount) {
      // A corrected local identity must not permit linking an old delivery to another chart.
      throw error()
    } else if(packet.kind==='report') {
      if(packet.thread!==packet.id || packet.version!==1 || packet.previous || packet.reference) throw error()
    } else {
      const prior=items.find(r=>r.packet.id===packet.previous)
      if(!prior || prior.packet.thread!==packet.thread || hash(prior.packet)!==packet.reference ||
         prior.packet.purpose!==packet.purpose || prior.packet.date!==packet.date) throw error()
      if(packet.kind==='correction') {
        if(prior.direction!=='in' || !['report','correction'].includes(prior.packet.kind) ||
          prior.packet.sender!==packet.sender || prior.packet.version+1!==packet.version ||
          items.some(r=>r.packet.kind==='correction' && r.packet.previous===prior.packet.id)) throw error()
      } else if(prior.direction!=='out' || prior.packet.recipient!==packet.sender ||
           prior.packet.version!==packet.version || !validReply(packet.kind,prior.packet)) throw error()
    }
    record={direction:'in',packet}
  } else if(data.action==='resend') {
    const prior=items.find(r=>r.direction==='out' && r.packet.id===data.id)
    if(!prior || prior.packet.sender!==sender || JSON.stringify(person)!==JSON.stringify(prior.packet.person)) throw error()
    if(prior.reportId && (!can(req.user,'physiotherapy.report.read') ||
      !(await reports(db,id)).some(r=>r.id===prior.reportId))) throw error()
    record=prior
    duplicate=true
  } else if(data.action==='send') {
    if(!can(req.user,'physiotherapy.report.read')) throw new ApiError(403,'Leserecht für den Abschlussbericht fehlt.')
    if(data.recipient===sender) throw error()
    // Coordinate with concurrent amendments and re-read the reviewed text.
    await db.query('LOCK TABLE amendments IN SHARE MODE')
    const report=(await reports(db,id)).find(r=>r.id===data.reportId)
    if(!report) throw error()
    const previous=items.find(r=>r.reportId===report.id && r.packet.recipient===data.recipient)
    if(previous && (previous.packet.purpose!==data.purpose || previous.packet.sender!==sender ||
      JSON.stringify(person)!==JSON.stringify(previous.packet.person))) throw error()
    if(previous?.source===report.source) {
      record=previous
      duplicate=true
    } else {
      const key=messageId([report.id,report.source,data.recipient])
      record={direction:'out',reportId:report.id,source:report.source,packet:delivery.parse({
        format:'openhealth-report-lab-v1',id:key,thread:previous?.packet.thread ?? key,
        previous:previous?.packet.id ?? null,reference:previous?hash(previous.packet):null,
        sender,recipient:data.recipient,kind:previous?'correction':'report',person,date:report.date,
        version:(previous?.packet.version ?? 0)+1,purpose:data.purpose,text:report.text,
      })}
    }
  } else {
    const prior=items.find(r=>r.packet.id===data.previous && r.direction==='in')?.packet
    if(!prior || !validReply(data.kind,prior) || prior.recipient!==sender || JSON.stringify(prior.person)!==JSON.stringify(person)) throw error()
    const key=messageId([prior.id,data.kind,data.text])
    duplicate=items.some(r=>r.packet.id===key)
    record={direction:'out',packet:delivery.parse({...prior,id:key,previous:prior.id,reference:hash(prior),
      kind:data.kind,sender,recipient:prior.sender,text:data.text})}
  }
  const token=createHmac('sha256',indexKey('review')).update(JSON.stringify([req.sessionId,id,revision,record])).digest('hex')
  return {record,duplicate,token}
}

export function handoverRouter(pool:Pool) {
  const router=Router()
  const path='/patients/:patientId/handover'
  router.use(path,requireFeature('handover'),requirePermission('core.patients.read','core.records.read','core.records.write','core.export.run'),
    (req,_res,next)=>{requireOwner(req.user);next()})
  router.get(path,async(req,res)=>{
    const id=identifier.parse(req.params.patientId)
    const result=await transaction(pool,async db=>{
      await requirePatient(db,id)
      const options=can(req.user,'physiotherapy.report.read')?await reports(db,id):[]
      await audit(db,req.user.id,'handover.viewed',mod,id)
      return {practice:(await readPractice(db)).name,reports:options,items:await history(db,id)}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post(path+'/preview',async(req,res)=>{
    const id=identifier.parse(req.params.patientId)
    const {record,token,duplicate}=await transaction(pool,async db=>{
      const view=await prepare(db,req,id,input.parse(req.body))
      await audit(db,req.user.id,'handover.reviewed',mod,id)
      return view
    })
    await checkReadSession(pool,req)
    res.json({packet:record.packet,token,duplicate})
  })
  router.post(path+'/commit',async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    if(req.get('Idempotency-Key')) throw new ApiError(400,'Bitte die Prüfkennung der Übergabe verwenden.')
    const body=confirm.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      const {record,token,duplicate}=await prepare(db,req,patient,body.input)
      if(token!==body.token) throw error()
      if(!duplicate) {
        const id=record.direction==='in'?record.packet.id:randomUUID()
        await db.query("INSERT INTO extension_records(id,feature,patient_id,encrypted) VALUES($1,'handover',$2,$3)",
          [id,patient,sealJson('extension/'+id,record)])
      }
      await audit(db,req.user.id,record.direction==='out'?'handover.exported':duplicate?'handover.repeated':'handover.received',
        mod+'.'+record.packet.id,patient)
      return {duplicate,id:record.packet.id,...(record.direction==='out'?pack(record.packet):{})}
    },async()=>{throw error()})
    res.json(result)
  })
  return router
}
