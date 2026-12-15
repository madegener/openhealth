// SPDX-License-Identifier: AGPL-3.0-only
import {createHash,createHmac,createPrivateKey,createPublicKey,sign} from 'node:crypto'
import {closeSync,constants,fstatSync,openSync,readFileSync} from 'node:fs'
import {isAbsolute} from 'node:path'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import {formPermission,moduleManifest} from '../shared/modules.js'
import {issuedSchema,type Issued,type SignedCopy} from '../shared/portfolio-format.js'
import type {PatientSummary} from '../shared/types.js'
import {administrativeActor} from './access.js'
import {readModuleAmendments} from './archive.js'
import {requireOwner} from './coverage-admin.js'
import {indexKey,readJson} from './data-protection.js'
import {currentExerciseCopy} from './exercises.js'
import {enabled,requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,transaction} from './helpers.js'
import {readEntries} from './modules/series.js'
import {livePilot,pilotLock} from './pilot-state.js'
import {readPractice} from './practice.js'
import {identityCheck} from './record-identity.js'

const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex')
const conflict=()=>new ApiError(409,'Quelle, Zuordnung oder Inhalt hat sich geändert. Bitte neu prüfen.')
const selection=z.strictObject({id:identifier})
const approved=selection.extend({
  token:z.string().regex(/^[0-9a-f]{64}$/),
  identityChecked:z.literal(true),thirdPartyChecked:z.literal(true),storageChecked:z.literal(true),
})
const rights=['core.patients.read','core.records.read','core.records.write','core.calendar.read','core.export.run'] as const

// Optional, explicitly provisioned signing key. Never reuse a data, login,
// backup or package key. An invalid configured key only disables this feature.
function loadKey() {
  const path=process.env.OPENHEALTH_PORTFOLIO_SIGNING_KEY_FILE
  if(!path) return
  try {
    if(!isAbsolute(path)) throw Error()
    const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
    try {
      const file=fstatSync(fd)
      if(!file.isFile() || file.size>16384 || ![0o400,0o600].includes(file.mode & 0o777)) throw Error()
      const pem=readFileSync(fd)
      try {
        if(!/^-{5}BEGIN PRIVATE KEY-{5}\r?\n[A-Za-z0-9+/=\r\n]+-{5}END PRIVATE KEY-{5}\s*$/.test(pem.toString())) throw Error()
        const privateKey=createPrivateKey(pem)
        const spec=privateKey.asymmetricKeyDetails
        if(privateKey.asymmetricKeyType!=='rsa' || ![3072,4096].includes(spec?.modulusLength ?? 0)
          || spec?.publicExponent!==65537n) throw Error()
        const der=createPublicKey(privateKey).export({format:'der',type:'spki'})
        return {privateKey,key:der.toString('base64'),fingerprint:hash(der)}
      } finally {pem.fill(0)}
    } finally {closeSync(fd)}
  } catch {
    return null
  }
}

// Input IDs are high-entropy private UUIDs. A stable issuer-specific alias
// survives rotation of the separate database encryption key.
function alias(...parts:(string|number)[]) {
  const id=hash(JSON.stringify(['openhealth-copy-v1',...parts]))
  return [id.slice(0,8),id.slice(8,12),'4'+id.slice(13,16),'a'+id.slice(17,20),id.slice(20,32)].join('-')
}

type Option={item:Issued,corrections:string[],blocked?:string}
type Fields=Omit<Issued,'format'|'synthetic'|'subject'|'source'>

async function choices(db:PoolClient,req:Request,patient:string,fingerprint:string) {
  const actor=await administrativeActor(db,req,'core.export.run')
  requireOwner(actor)
  if(!rights.every(p=>can(actor,p))) throw new ApiError(403,'Rechte für die Ausgabe fehlen.')
  const {rows:[row]}=await db.query('SELECT revision,protected_data FROM patients WHERE id=$1 FOR SHARE',[patient])
  if(!row) throw new ApiError(404,'Akte nicht gefunden.')
  const {firstName,lastName,birthDate}=readJson<PatientSummary>('patient/'+patient,row.protected_data)
  await identityCheck(db,req,{firstName,lastName,birthDate},undefined,patient)
  await db.query('SELECT pg_advisory_xact_lock_shared(1103,1)')
  const source=(await readPractice(db)).name
  const subject={name:firstName+' '+lastName,birthDate}
  const ref=(...parts:(string|number)[])=>alias(fingerprint,patient,...parts)
  const list:Option[]=[]
  const issued=new Map<string,string>()
  const {rows:log}=await db.query("SELECT entity_id FROM audit_log WHERE patient_id=$1 AND action='portfolio.issued'",[patient])
  for(const entry of log) {
    const [id,digest]=String(entry.entity_id).split('.')
    issued.set(id,digest)
  }
  function include(fields:Fields,corrections:string[]=[]) {
    const item:Issued={format:'openhealth-copy-v1',synthetic:true,source,subject,...fields}
    let blocked:string|undefined
    if(!issuedSchema.safeParse(item).success) blocked='Inhalt passt nicht in das Ausgabeformat. Original prüfen.'
    else if(issued.has(item.id) && issued.get(item.id)!==hash(JSON.stringify(item)))
      blocked='Diese Kennung wurde bereits mit anderen Angaben ausgegeben. Quelle und Zuordnung prüfen.'
    else if(item.corrects && (!issued.has(item.corrects) || list.find(e=>e.item.id===item.corrects)?.blocked))
      blocked='Erst den zugehörigen Originalbericht mit dieser Kennung prüfen und ausgeben.'
    list.push({item,corrections,blocked})
  }

  // Only installed series modules can contribute. Respect their full
  // clinical access policy before reading any of the person's entries.
  const {rows:modules}=await db.query(`SELECT manifest FROM module_installations
    WHERE active AND manifest ? 'series' ORDER BY id FOR SHARE`)
  for(const row of modules) {
    const mod=moduleManifest.parse(row.manifest)
    if(!mod.series || !mod.permissions.includes('entries:read') ||
      !mod.forms.every(f=>can(actor,formPermission(mod.id,f.id,'read')))) continue
    const entries=await readEntries(db,mod.id,[patient],true,['series','plan','report','close'])
    if(enabled('exercises') && mod.permissions.includes('entries:write') && can(actor,formPermission(mod.id,'plan','write'))) {
      const series=[...new Set(entries.filter(e=>e.formId==='plan').map(e=>String(e.values.series)))].sort()
      for(const seriesId of series) {
        const plan=await currentExerciseCopy(db,actor,{moduleId:mod.id,patientId:patient,seriesId})
        if(!plan) continue
        include({kind:'plan',id:ref('plan',mod.id,seriesId,plan.version),series:ref('plans',mod.id,seriesId),
          title:'Übungsplan',author:plan.author,createdAt:new Date(plan.createdAt).toISOString(),
          eventDate:plan.date,version:plan.version,...(plan.reason?{reason:plan.reason}:{}),
          body:plan.exercises+(plan.frequency?'\nHäufigkeit und Dauer · '+plan.frequency:'')})
      }
    }
    if(!enabled('handover')) continue
    const reports=entries.filter(e=>e.formId==='report' && entries.some(c=>c.formId==='close' &&
      c.values.report===e.id && c.values.series===e.values.series && c.values.kind==='Abgeschlossen'))
    if(!reports.length) continue
    // The FK on amendments locks each report. A correction cannot be inserted
    // between this read and signing the reviewed set of related documents.
    await db.query('SELECT id FROM module_entries WHERE id=ANY($1) ORDER BY id FOR UPDATE',[reports.map(e=>e.id)])
    const amendments=await readModuleAmendments(db,patient,mod.id,['report'])
    for(const entry of reports) {
      const id=ref('report',mod.id,entry.id)
      const series=ref('reports',mod.id,entry.id)
      const changes=amendments.filter(a=>a.entryId===entry.id && a.kind==='correction')
      const corrections=changes.map(a=>ref('correction',mod.id,a.id))
      include({kind:'report',id,series,version:1,title:'Abschlussbericht',author:entry.authorName,
        createdAt:new Date(entry.createdAt).toISOString(),eventDate:String(entry.values.date),body:String(entry.values.notes)},corrections)
      for(const [index,note] of changes.entries()) {
        include({kind:'correction',id:corrections[index],corrects:id,series,version:1,
          title:'Berichtigung zum Abschlussbericht',author:note.authorName,
          createdAt:new Date(note.createdAt).toISOString(),eventDate:null,reason:note.reason,body:note.content},corrections)
      }
    }
  }

  // Never project notes, room, cancellation text or other participants.
  // No inferred timestamp or author for legacy appointments lacking history.
  // Take series locks first, just as the appointment documentation path
  // does. Then acquire appointment locks before reading their last events.
  await db.query('SELECT id FROM appointments WHERE patient_id=$1 ORDER BY id FOR SHARE',[patient])
  const {rows:slots}=await db.query(`SELECT t.id,t.revision,to_char(t.day,'YYYY-MM-DD') AS day,
    to_char(t.starts_at,'HH24:MI') AS start,to_char(t.ends_at,'HH24:MI') AS finish,
    t.cancelled_at IS NOT NULL AS cancelled,t.status,proof.created_at,u.name
    FROM appointments t JOIN LATERAL (
      SELECT user_id,created_at FROM audit_log
      WHERE patient_id=t.patient_id AND entity_id=t.id::text AND action IN
        ('appointment.created','appointment.updated','appointment.cancelled','appointment.documented')
      ORDER BY chain_position DESC LIMIT 1
    ) proof ON true JOIN users u ON u.id=proof.user_id
    WHERE t.patient_id=$1 ORDER BY t.id FOR SHARE OF t`,[patient])
  for(const slot of slots) {
    const state=slot.cancelled?'Abgesagt':slot.status==='completed'?'Abgeschlossen':slot.status==='arrived'?'Eingetroffen':'Geplant'
    include({kind:'appointment',id:ref('appointment',slot.id,slot.revision),series:ref('appointments',slot.id),
      title:'Termin',author:slot.name,version:slot.revision,createdAt:slot.created_at.toISOString(),eventDate:slot.day,
      body:slot.start+' bis '+slot.finish+' Uhr · '+state,
      ...(slot.revision>1?{reason:'Termin aktualisiert. Aktueller Stand · '+state+'.'}:{})})
  }

  list.sort((a,b)=>b.item.createdAt.localeCompare(a.item.createdAt))
  return {list,revision:row.revision}
}

export function portfolioIssuerRouter(pool:Pool) {
  const signer=loadKey()
  const router=Router()
  const path='/patients/:patientId/portfolio'
  router.use(path,requireFeature('patientApp'),requirePermission(...rights),(req,_res,next)=>{
    requireOwner(req.user)
    next()
  })
  router.get(path,async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    if(!signer) {
      res.json({state:signer===null?'invalid':'disabled'})
      return
    }
    const items=await transaction(pool,async db=>{
      await pilotLock(db,false)
      if(await livePilot(db)) throw new ApiError(423,'Keine Mappenausgabe während der Pilotsimulation.')
      const {list}=await choices(db,req,patient,signer.fingerprint)
      await audit(db,req.user.id,'portfolio.viewed',patient,patient)
      return list.map(({item:{id,kind,title,version,eventDate,createdAt},blocked,corrections})=>({
        id,kind,title,version,eventDate,createdAt,blocked,corrections:corrections.length,
      }))
    })
    await checkReadSession(pool,req)
    res.json({state:'ready',items,fingerprint:signer.fingerprint})
  })
  router.post([path+'/preview',path+'/issue'],async(req,res)=>{
    const patient=identifier.parse(req.params.patientId)
    if(!signer) throw new ApiError(409,'Kein gültiger Ausgabeschlüssel eingerichtet.')
    const issue=req.path.toLowerCase().replace(/\/$/,'').endsWith('/issue')
    const confirmation=issue?approved.parse(req.body):undefined
    const {id}=confirmation ?? selection.parse(req.body)
    const result=await transaction(pool,async db=>{
      await req.pilotCheck?.(db)
      const {list,revision}=await choices(db,req,patient,signer.fingerprint)
      const option=list.find(c=>c.item.id===id)
      if(!option || option.blocked) throw conflict()
      const token=createHmac('sha256',indexKey('review')).update(JSON.stringify([
        'portfolio',req.sessionId,patient,revision,signer.fingerprint,option,
      ])).digest('hex')
      const item=option.item
      if(!confirmation) {
        await audit(db,req.user.id,'portfolio.reviewed',id,patient)
        return {item,fingerprint:signer.fingerprint,corrections:option.corrections.length,token}
      }
      if(token!==confirmation.token) throw conflict()
      const bytes=Buffer.from(JSON.stringify(item))
      const signed:SignedCopy={key:signer.key,data:bytes.toString('base64'),
        signature:sign('sha256',bytes,signer.privateKey).toString('base64')}
      await audit(db,req.user.id,'portfolio.issued',item.id+'.'+hash(bytes),patient)
      return signed
    })
    await checkReadSession(pool,req)
    if(issue) res.set({'Content-Disposition':'attachment; filename="OpenHealth-Kopie.json"',
      'Content-Security-Policy':"sandbox; default-src 'none'"})
    res.json(result)
  })
  return router
}
