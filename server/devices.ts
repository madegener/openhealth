import {randomUUID} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {measurement,type DeviceResult,type Measurement} from '../shared/devices.js'
import {readJson as parseFile} from '../shared/exchange-lab.js'
import {administrativeActor} from './access.js'
import {insertAmendment} from './archive.js'
import {requireOwner} from './coverage-admin.js'
import {readJson,sealJson} from './data-protection.js'
import {identityCheck} from './record-identity.js'
import {queryTerms} from './directory.js'
import {requireFeature} from './features.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,transaction} from './helpers.js'
import {writeOnce} from './operations.js'
import {decodePatient,insertEntry} from './patients.js'

type RecordData={versions:Measurement[],entryId?:string,approved?:number}
type Tray={id:string,patient_id:string|null,history:RecordData}
const latest=(row:Tray)=>row.history.versions.at(-1)!
async function load(db:PoolClient) {
  const {rows}=await db.query("SELECT id,patient_id,encrypted FROM extension_records WHERE feature='devices' ORDER BY created_at DESC")
  return rows.map(({id,patient_id,encrypted}):Tray=>({id,patient_id,history:readJson('extension/'+id,encrypted)}))
}
async function save(db:PoolClient,row:Tray) {
  await db.query(`INSERT INTO extension_records(id,patient_id,feature,encrypted) VALUES($1,$2,'devices',$3)
    ON CONFLICT(id) DO UPDATE SET patient_id=excluded.patient_id,encrypted=excluded.encrypted,revision=extension_records.revision+1`,
    [row.id,row.patient_id,sealJson('extension/'+row.id,row.history)])
}
async function view(db:PoolClient,row:Tray,req:Request):Promise<DeviceResult> {
  const data=latest(row)
  const {person}=data
  const {rows}=await db.query('SELECT id,protected_data FROM patients WHERE search_terms @> $1::text[]',[queryTerms(person.birthDate)])
  const matches=rows.map(decodePatient).filter(p=>p.firstName===person.firstName && p.lastName===person.lastName && p.birthDate===person.birthDate)
  let match:DeviceResult['match']=matches.length===0?'missing':matches.length>1?'multiple':row.patient_id && matches[0].id!==row.patient_id?'changed':'unique'
  if(match==='unique') {
    try {await identityCheck(db,req,person,undefined,matches[0].id)}
    catch(e) {if(!(e instanceof ApiError) || e.status!==409) throw e
      match='multiple'}
  }
  return {id:row.id,data,match,patientId:match==='unique'?matches[0].id:undefined,entryId:row.history.entryId,
    approved:row.history.approved,previous:row.history.versions.at(-2)?.count}
}
const conflict=()=>new ApiError(409,'Fassung oder Zuordnung abweichend. Bitte den Eingang erneut prüfen.')
export function devicesRouter(pool:Pool) {
  const router=Router()
  router.use('/devices',requireFeature('devices'),requirePermission('core.patients.read','core.records.read','core.records.write'),
    (req,_res,next)=>{requireOwner(req.user);next()})
  router.get('/devices',async(req,res)=>{
    const data=await transaction(pool,async db=>{
      const list=[]
      for(const row of await load(db)) list.push(await view(db,row,req))
      await audit(db,req.user.id,'devices.reviewed','devices')
      return list
    })
    await checkReadSession(pool,req)
    res.json(data)
  })
  router.post('/devices',async(req,res)=>{
    const {file}=z.strictObject({file:z.string().min(1).max(8192)}).parse(req.body)
    let data:Measurement
    try {data=measurement.parse(parseFile(file))}
    catch {throw new ApiError(400,'Datei, Testkennzeichen oder Geräteprofil ungültig.')}
    const result=await writeOnce(req,pool,async db=>{
      requireOwner(await administrativeActor(db,req,'core.records.write'))
      await db.query('SELECT pg_advisory_xact_lock(1140,1)')
      const existing=(await load(db)).find(row=>latest(row).serial===data.serial && latest(row).reference===data.reference)
      const row:Tray=existing ?? {id:randomUUID(),patient_id:null,history:{versions:[]}}
      const {versions}=row.history
      const old=versions[data.version-1]
      if(old) {
        if(JSON.stringify(old)!==JSON.stringify(data)) throw conflict()
        return {id:row.id,duplicate:true}
      }
      const original=versions[0]
      if(data.version!==versions.length+1 || (original && (JSON.stringify(original.person)!==JSON.stringify(data.person) ||
        original.date!==data.date))) throw conflict()
      versions.push(data)
      await save(db,row)
      await audit(db,req.user.id,'devices.received',row.id)
      return {id:row.id,duplicate:false}
    })
    res.status(result.duplicate?200:201).json(result)
  })
  router.post('/devices/:id/approve',async(req,res)=>{
    const id=identifier.parse(req.params.id)
    const {patientId,version}=z.strictObject({patientId:identifier,version:z.int().positive(),confirmed:z.literal(true)}).parse(req.body)
    res.json(await writeOnce(req,pool,async db=>{
      requireOwner(await administrativeActor(db,req,'core.records.write'))
      await db.query('SELECT pg_advisory_xact_lock(1140,1)')
      // Same lock as identityCheck. Repeat the match inside the approval transaction.
      await db.query('SELECT pg_advisory_xact_lock(1108,1)')
      const row=(await load(db)).find(r=>r.id===id)
      if(!row || latest(row).version!==version || (await view(db,row,req)).patientId!==patientId) throw conflict()
      const h=row.history
      if(h.approved===version) return {entryId:h.entryId,duplicate:true}
      const m=latest(row)
      const content=['Synthetische Messung · '+m.model+' · Adapter '+m.adapter,m.serial+' / '+m.reference+' · Fassung '+version,
        m.date+' · '+m.count+' Wiederholungen'].join('\n')
      if(h.entryId) {
        await insertAmendment(db,req.user,patientId,h.entryId,undefined,{kind:'correction',content,
          reason:'Gerätekorrektur zu Fassung '+h.approved})
      } else {
        const entry=await insertEntry(db,{patientId,authorId:req.user.id,title:'Geräteprobe · '+m.reference,content})
        h.entryId=entry.id
        await audit(db,req.user.id,'chart.entry.created',entry.id,patientId)
      }
      row.patient_id=patientId
      h.approved=version
      await save(db,row)
      await audit(db,req.user.id,'devices.approved',id,patientId)
      return {entryId:h.entryId,duplicate:false}
    }))
  })
  return router
}
