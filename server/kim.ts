// SPDX-License-Identifier: AGPL-3.0-only
import {createHmac,randomUUID} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import {addresses,digest,draft,letter,type KimDraft,type KimItem,type KimLetter,type KimReport,type Mailbox} from '../shared/kim.js'
import {administrativeActor} from './access.js'
import {readModuleAmendments} from './archive.js'
import {requireOwner} from './coverage-admin.js'
import {indexKey,readJson,sealJson} from './data-protection.js'
import {queryTerms} from './directory.js'
import {requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,identifier,requirePatient,requirePermission,transaction} from './helpers.js'
import {fingerprint,kimTransport,receiptFor} from './kim-transfer.js'
import {readEntries} from './modules/series.js'
import {writeOnce} from './operations.js'
import {decodePatient,insertEntry} from './patients.js'
import {identityCheck} from './record-identity.js'

type Stored=Omit<KimItem,'blocked'> & {source?:KimDraft,paired:boolean,reportRequired?:boolean}
type Adapter=ReturnType<typeof kimTransport>
type Report=KimReport & {revision:string}
const rights=['core.patients.read','core.records.read','core.records.write','core.export.run'] as const
const conflict=()=>new ApiError(409,'Quelle, Zuordnung oder Postfach hat sich geändert. Bitte erneut prüfen.')
const mailboxOf=(row:Stored)=>row.direction==='in'?row.letter.to:row.letter.from
const stamp=()=>new Date().toISOString()
const testReport:Report={id:'example',title:'Musterbericht',revision:'1',text:'Fiktiver Bericht für die Prüfung des Briefwechsels. Bitte den Eingang fachlich bestätigen.'}

async function load(db:PoolClient,req:Request,{boxes,paired}:Adapter,patientId?:string) {
  const {rows}=await db.query(`SELECT id,patient_id,encrypted FROM extension_records
    WHERE feature='kim' AND ($1::uuid IS NULL OR patient_id=$1) ORDER BY created_at DESC,id`,[patientId])
  return rows.map(({id,patient_id,encrypted})=>{
    const row=readJson<Stored>('extension/'+id,encrypted)
    if(row.id!==id || (row.patientId??null)!==patient_id) throw conflict()
    return row
  }).filter(row=>row.paired===paired && boxes.includes(mailboxOf(row)) &&
    (!row.reportRequired || can(req.user,'psychotherapy.report.read')))
}
async function save(db:PoolClient,row:Stored) {
  const result=await db.query(`INSERT INTO extension_records(id,patient_id,feature,encrypted) VALUES($1,$2,'kim',$3)
    ON CONFLICT(id) DO UPDATE SET patient_id=excluded.patient_id,encrypted=excluded.encrypted,
    revision=extension_records.revision+1 WHERE extension_records.feature='kim'`,
  [row.id,row.patientId,sealJson('extension/'+row.id,row)])
  if(!result.rowCount) throw conflict()
}

// Strict allowlist. No chart entries, drafts, session forms or uploaded files.
async function reports(db:PoolClient,req:Request,id:string) {
  const choices=[testReport]
  const mod='psychotherapy'
  if(!can(req.user,mod+'.report.read') ||
      !(await db.query('SELECT 1 FROM module_installations WHERE id=$1 AND active FOR SHARE',[mod])).rowCount) return choices
  const entries=await readEntries(db,mod,[id],true,['report'])
  const changes=await readModuleAmendments(db,id,mod,['report'])
  for(const entry of entries) {
    const updates=changes.filter(c=>c.entryId===entry.id)
    const last=updates.filter(c=>c.kind==='correction').at(-1)
    const text=last?.content ?? String(entry.values.notes)
    choices.push({id:entry.id,text,title:String(entry.values.kind)+' · '+String(entry.values.date),
      revision:[entry.id,...updates.map(c=>c.id)].join('/')})
  }
  return choices
}

async function patient(db:PoolClient,req:Request,id:string) {
  // Match the patient editor's lock order (record, then identity index).
  const {rows:[row]}=await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1 FOR SHARE',[id])
  if(!row) throw conflict()
  const {firstName,lastName,birthDate,revision}=decodePatient(row)
  const person={firstName,lastName,birthDate}
  await identityCheck(db,req,person,undefined,id)
  return {person,revision}
}

async function match(db:PoolClient,req:Request,row:KimItem,items:Stored[]) {
  const {person,parent}=row.letter
  if(row.conflict) return {blocked:'Abweichender Inhalt unter derselben Kennung. Mit der Gegenstelle klären.'}
  const {rows}=await db.query('SELECT id,protected_data FROM patients WHERE search_terms @> $1::text[]',[queryTerms(person.birthDate)])
  const matches=rows.map(decodePatient).filter(p=>p.birthDate===person.birthDate &&
    p.firstName===person.firstName && p.lastName===person.lastName)
  if(!matches.length) return {blocked:'Keine passende Testakte. Stammdaten prüfen.'}
  const patientId=matches[0].id
  try {await identityCheck(db,req,person,undefined,patientId)}
  catch(e) {
    if(!(e instanceof ApiError) || e.status!==409) throw e
    return {blocked:'Mehrere ähnliche Testakten. Vor der Ablage Stammdaten klären.'}
  }
  if(parent) {
    const sent=items.find(r=>r.direction==='out' && r.letter.id===parent.id && r.sent)
    if(!sent || sent.patientId!==patientId || sent.letter.parent || fingerprint(sent.letter)!==parent.digest ||
      sent.letter.from!==row.letter.to || sent.letter.to!==row.letter.from ||
      JSON.stringify(sent.letter.person)!==JSON.stringify(person)) return {blocked:'Keine eindeutige Bezugsnachricht in dieser Akte.'}
  }
  return {patientId}
}

async function prepare(db:PoolClient,req:Request,items:Stored[],input:KimDraft,{boxes,paired}:Adapter) {
  const inbox=input.kind==='reply'?items.find(i=>i.id===input.inbox && i.direction==='in'):undefined
  const patientId=input.kind==='letter'?input.patientId:inbox?.patientId
  if(!patientId) throw conflict()
  const {person,revision}=await patient(db,req,patientId)
  let from:Mailbox,to:Mailbox,body:string
  let attachment:KimLetter['attachment']=null
  let parent:KimLetter['parent']=null
  let versions:string[]=[]
  if(input.kind==='letter') {
    from=input.from
    to=input.to
    if(from===to || !boxes.includes(from) || input.report===input.attachment) throw conflict()
    // Re-read the released report and its corrections before approval and delivery.
    await db.query('LOCK TABLE amendments IN SHARE MODE')
    const choices=await reports(db,req,patientId)
    const report=choices.find(r=>r.id===input.report)
    const extra=input.attachment==='sample-sheet'
      ? {title:'Musteranlage',text:'Fiktives Beiblatt für den Abgleich beider Testpostfächer.',revision:'sample-sheet'}
      : choices.find(r=>r.id===input.attachment)
    if(!report || (input.attachment && !extra)) throw conflict()
    body=report.title+'\n'+report.text
    versions=[report.revision]
    if(extra) {
      attachment={name:'Anlage.txt',text:extra.title+'\n'+extra.text}
      versions.push(extra.revision)
    }
  } else {
    if(!inbox?.patientId || !inbox.entryId || inbox.letter.parent || inbox.conflict ||
      (await match(db,req,inbox,items)).patientId!==inbox.patientId) throw conflict()
    from=inbox.letter.to
    to=inbox.letter.from
    parent={id:inbox.letter.id,digest:fingerprint(inbox.letter)}
    body=input.text
  }
  const fields={from,to,person,body,attachment,parent}
  // Stable across retries, opaque outside the sender's installation.
  const key=indexKey('review')
  const bytes=createHmac('sha256',key).update(JSON.stringify(['kim-id',paired,patientId,revision,versions,fields])).digest()
  bytes[6]=(bytes[6]&15)|64
  bytes[8]=(bytes[8]&63)|128
  const id=[bytes.subarray(0,4),bytes.subarray(4,6),bytes.subarray(6,8),bytes.subarray(8,10),bytes.subarray(10,16)]
    .map(b=>b.toString('hex')).join('-')
  const message=letter.parse({...fields,id,subject:'eArztbrief · Testfall'})
  const token=createHmac('sha256',key).update(JSON.stringify(['kim-review',req.sessionId,input,message])).digest('hex')
  return {letter:message,token,patientId}
}

async function receive(db:PoolClient,req:Request,items:Stored[],message:KimLetter,paired:boolean,reportRequired=false) {
  const prior=items.find(i=>i.direction==='in' && i.letter.id===message.id)
  if(prior) {
    if(fingerprint(prior.letter)!==fingerprint(message)) {
      prior.conflict=stamp()
      await save(db,prior)
      await audit(db,req.user.id,'kim.conflict',prior.id,prior.patientId)
      return {conflict:true}
    }
    await audit(db,req.user.id,'kim.duplicate',prior.id,prior.patientId)
    return {duplicate:true}
  }
  const incoming:Stored={id:randomUUID(),direction:'in',created:stamp(),letter:message,paired,reportRequired}
  await save(db,incoming)
  await audit(db,req.user.id,'kim.received',incoming.id)
  return {duplicate:false}
}
async function reconcile(db:PoolClient,req:Request,row:Stored,receipt:ReturnType<typeof receiptFor>) {
  const target=receiptFor(row.letter)
  if(!row.sent || row.direction!=='out' || target.digest!==receipt.digest || target.id!==receipt.id ||
     target.to!==receipt.to || target.from!==receipt.from) throw conflict()
  if(row.receipt) return {duplicate:true}
  row.receipt=stamp()
  await save(db,row)
  await audit(db,req.user.id,'kim.reconciled',row.id,row.patientId)
  return {duplicate:false}
}

export function kimRouter(pool:Pool) {
  const router=Router()
  router.use('/kim',requireFeature('kim'),requirePermission(...rights),(req,res,next)=>{
    requireOwner(req.user)
    if(process.env.SEED_DEMO!=='true' || res.locals.pilot) throw new ApiError(403,'KIM ist ausschließlich im Testbetrieb verfügbar.')
    next()
  })
  router.get('/kim',async(req,res)=>{
    const adapter=kimTransport()
    const result=await transaction(pool,async db=>{
      const list=await load(db,req,adapter)
      const items:KimItem[]=[]
      for(const {source:_,paired:__,reportRequired:___,...row} of list) {
        const pending=row.direction==='in' && !row.entryId
        items.push(pending ? {...row,...await match(db,req,row,list)} : row)
      }
      await audit(db,req.user.id,'kim.viewed','kim')
      return {boxes:adapter.boxes,paired:adapter.paired,items}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.get('/kim/filed/:patient',async(req,res)=>{
    const id=identifier.parse(req.params.patient)
    const adapter=kimTransport()
    const result=await transaction(pool,async db=>{
      await requirePatient(db,id)
      const items=await load(db,req,adapter,id)
      const filed=items.filter(i=>i.direction==='in' && i.patientId===id && i.entryId)
      const {rows}=await db.query('SELECT id FROM chart_entries WHERE patient_id=$1 AND id=ANY($2::uuid[])',
        [id,filed.map(i=>i.entryId)])
      const linked=new Set(rows.map(r=>r.id))
      await audit(db,req.user.id,'kim.viewed','kim',id)
      return filed.filter(i=>linked.has(i.entryId)).map(({letter,conflict})=>({letter,conflict}))
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.get('/kim/reports/:patient',async(req,res)=>{
    const id=identifier.parse(req.params.patient)
    const options=await transaction(pool,async db=>{
      await patient(db,req,id)
      const list=await reports(db,req,id)
      await audit(db,req.user.id,'kim.sources','kim',id)
      return list.map(({id,title})=>({id,title}))
    })
    await checkReadSession(pool,req)
    res.json(options)
  })
  router.post('/kim/preview',async(req,res)=>{
    const input=draft.parse(req.body)
    const adapter=kimTransport()
    const result=await transaction(pool,async db=>{
      const {letter,token,patientId}=await prepare(db,req,await load(db,req,adapter),input,adapter)
      await audit(db,req.user.id,'kim.reviewed',letter.id,patientId)
      return {letter,token}
    })
    await checkReadSession(pool,req)
    res.json(result)
  })

  router.post('/kim',async(req,res)=>{
    // Delivery and duplicate checks use the message ID. Do not retain or
    // replay laboratory files from the general request ledger.
    if(req.get('Idempotency-Key')) throw new ApiError(400,'Bitte die Nachrichtenkennung verwenden.')
    const action=z.discriminatedUnion('action',[
      z.strictObject({action:z.literal('approve'),input:draft,token:digest,confirmed:z.literal(true)}),
      z.strictObject({action:z.literal('send'),id:identifier}),
      z.strictObject({action:z.literal('receipt'),id:identifier}),
      z.strictObject({action:z.literal('receive'),file:z.string().min(1).max(200000)}),
      z.strictObject({action:z.literal('file'),id:identifier,patientId:identifier,confirmed:z.literal(true)}),
    ]).parse(req.body)
    const adapter=kimTransport()
    const {paired}=adapter
    res.json(await writeOnce(req,pool,async db=>{
      requireOwner(await administrativeActor(db,req,'core.export.run'))
      await db.query('SELECT pg_advisory_xact_lock(1152,1)')
      const items=await load(db,req,adapter)
      if(action.action==='approve') {
        const prepared=await prepare(db,req,items,action.input,adapter)
        if(prepared.token!==action.token) throw conflict()
        const previous=items.find(i=>i.direction==='out' && i.letter.id===prepared.letter.id)
        if(previous) return {id:previous.id,duplicate:true}
        const source=action.input
        const reportRequired=source.kind==='letter' && (source.report!=='example' ||
          (source.attachment!==null && source.attachment!=='sample-sheet' && source.attachment!=='example'))
        const row:Stored={id:randomUUID(),direction:'out',created:stamp(),letter:prepared.letter,
          source,patientId:prepared.patientId,paired,reportRequired}
        await save(db,row)
        await audit(db,req.user.id,'kim.approved',row.id,row.patientId)
        return {id:row.id}
      }
      if(action.action==='receive') {
        const packet=adapter.unpack(action.file)
        if(packet.type==='letter') return receive(db,req,items,packet.letter,paired)
        const outbox=items.find(i=>i.direction==='out' && i.letter.id===packet.id)
        if(!outbox) throw conflict()
        return reconcile(db,req,outbox,packet)
      }
      const row=items.find(i=>i.id===action.id)
      if(!row || row.conflict) throw conflict()
      if(action.action==='send') {
        if(row.direction!=='out' || !row.source) throw conflict()
        const current=await prepare(db,req,items,row.source,adapter)
        if(fingerprint(current.letter)!==fingerprint(row.letter) || current.patientId!==row.patientId) throw conflict()
        if(!row.sent) {
          row.sent=stamp()
          await save(db,row)
          await audit(db,req.user.id,'kim.sent',row.id,row.patientId)
        } else if(paired) {
          await audit(db,req.user.id,'kim.duplicate',row.id,row.patientId)
        }
        if(paired) return {file:adapter.pack({type:'letter',letter:row.letter})}
        return receive(db,req,items,row.letter,paired,row.reportRequired)
      }
      if(action.action==='receipt') {
        if(paired) {
          if(row.direction!=='in') throw conflict()
          await audit(db,req.user.id,'kim.receipt',row.id,row.patientId)
          return {file:adapter.pack(receiptFor(row.letter))}
        }
        const target=items.find(i=>i.direction==='in' && !i.conflict && i.letter.id===row.letter.id)
        if(!target) throw conflict()
        return reconcile(db,req,row,receiptFor(target.letter))
      }
      if(row.direction!=='in') throw conflict()
      if(row.entryId && row.patientId===action.patientId) return {duplicate:true,entryId:row.entryId}
      await patient(db,req,action.patientId)
      if(row.entryId || (await match(db,req,row,items)).patientId!==action.patientId) throw conflict()
      const m=row.letter
      // Only provenance is written to the general chart. Restricted report
      // content stays within the permission-checked, encrypted inbox.
      const content=['Testpostfach · '+addresses[m.from]+' → '+addresses[m.to],'Nachricht '+m.id,
        m.parent?'Antwort auf '+m.parent.id:'eArztbrief',m.attachment?'Anlage geprüft':'Ohne Anlage',
        'Der vollständige Brief liegt im KIM-Testpostfach.'].join('\n')
      const entry=await insertEntry(db,{patientId:action.patientId,authorId:req.user.id,
        title:m.parent?'KIM · Antwort (Labor)':'KIM · eArztbrief (Labor)',content})
      row.entryId=entry.id
      row.patientId=action.patientId
      await save(db,row)
      await audit(db,req.user.id,'chart.entry.created',entry.id,row.patientId)
      await audit(db,req.user.id,'kim.filed',row.id,row.patientId)
      return {entryId:entry.id}
    }))
  })
  return router
}
