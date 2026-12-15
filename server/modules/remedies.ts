import {createHash,randomUUID} from 'node:crypto'
import {Router} from 'express'
import {z} from 'zod'
import type {Pool,PoolClient} from 'pg'
import type {User} from '../../shared/types.js'
import {can} from '../../shared/access.js'
import {formPermission,type ModuleEntry} from '../../shared/modules.js'
import {seriesSummary} from '../../shared/series.js'
import {schedule,coverageOptions,prescriptionOptions,priceSeries,type Review,type RemedyCase,
  type SamplePacket,type Stage,type ReviewInput} from '../../shared/remedies.js'
import {ApiError,audit,checkReadSession,identifier,requirePermission,snapshotTransaction} from '../helpers.js'
import {writeOnce} from '../operations.js'
import {decodePatient} from '../patients.js'
import {activeModule,insertModuleEntry} from './entries.js'
import {readEntries,readAppointments} from './series.js'
import {matchesCatalog,readCatalog} from './catalog.js'

const mod='remedies', source='physiotherapy'
const hash=z.string().regex(/^[0-9a-f]{64}$/)
const note=z.string().trim().min(1).max(500).regex(/^[^\0]+$/)
const input=z.strictObject({
  type:z.enum(prescriptionOptions),code:z.string().regex(/^X\d{4}$/),copay:z.enum(coverageOptions),
  visit:z.enum(['','X9950','X9951']),visitDays:z.array(z.iso.date()).max(30),
  interruption:note.optional(),evidence:note.optional(),correction:note.optional(),
})
const base={seriesId:identifier,confirmed:z.literal(true)}
const reply=z.strictObject({format:z.literal('openhealth-heilmittel-antwort/1'),synthetic:z.literal(true),
  ticket:identifier,checksum:hash,decision:z.enum(['Abgewiesen','Angenommen']),message:note})
export const remedyCommand=z.discriminatedUnion('action',[
  z.strictObject({...base,action:z.literal('release'),revision:hash,previous:identifier.optional(),input}),
  z.strictObject({...base,action:z.literal('download'),previous:identifier}),
  z.strictObject({...base,action:z.literal('withdraw'),previous:identifier,reason:note}),
  z.strictObject({...base,action:z.literal('feedback'),previous:identifier,response:reply}),
])
function digest(content:unknown) {
  return createHash('sha256').update(JSON.stringify(content)).digest('hex')
}
type Stored={input:ReviewInput,revision:string,body:SamplePacket,checksum:string}
function unpack(e:ModuleEntry):Stored {
  return JSON.parse(String(e.values.packet))
}
function summary(e:ModuleEntry):Review {
  const {input,body,checksum}=unpack(e)
  return {id:e.id,stage:e.values.stage as Stage,version:body.version,ticket:body.ticket,details:String(e.values.details),
    reason:e.values.reason as string|undefined,createdAt:e.createdAt,authorName:e.authorName,
    input,calculation:body.calculation,checksum}
}
async function load(db:PoolClient,pid:string,write:boolean) {
  const {rows:[row]}=await db.query('SELECT id,protected_data FROM patients WHERE id=$1'+(write?' FOR UPDATE':''),[pid])
  if(!row) throw new ApiError(404,'Akte nicht gefunden.')
  const {birthDate}=decodePatient(row)
  // Serialize against treatment edits, re-read only after the parent lock.
  if(write) await db.query("SELECT id FROM module_entries WHERE module_id=$1 AND patient_id=$2 AND form_id='series' ORDER BY id FOR UPDATE",[source,pid])
  const entries=await readEntries(db,source,[pid],true,['series','session','proof','report','close'])
  const series=entries.filter(e=>e.formId==='series')
  const slots=await readAppointments(db,series.map(s=>s.id))
  const records=await readEntries(db,mod,[pid],true)
  const {rows:changes}=await db.query<{id:string,module_entry_id:string}>('SELECT id,module_entry_id FROM amendments WHERE patient_id=$1 AND module_entry_id IS NOT NULL ORDER BY id',[pid])
  const cases:RemedyCase[]=series.map(s=>{
    const related=entries.filter(e=>e.values.series===s.id)
    const stats=seriesSummary(s,related,slots)
    const dates=related.filter(e=>e.formId==='session' && !e.values.review).map(e=>String(e.values.date)).sort()
    const ids=[s.id,...related.map(e=>e.id)].sort()
    const notes=changes.filter(c=>ids.includes(c.module_entry_id))
    const history=records.filter(e=>e.values.seriesId===s.id).map(summary)
    return {id:s.id,title:stats.title,prescribed:stats.prescribed,treatment:String(s.values.treatment),
      units:stats.units,dates,amendments:notes.length,history,
      complete:stats.status==='Abgeschlossen' && stats.confirmed===stats.units && !stats.missing && !stats.planned &&
        related.some(e=>e.formId==='report'),
      revision:digest([birthDate,ids,notes.map(n=>n.id),stats.confirmed,stats.planned,schedule])}
  })
  return {cases,records,birthDate}
}

function prepare(current:RemedyCase,birthDate:string,data:ReviewInput) {
  const previous=current.history[0]
  if(previous && !['Abgewiesen','Zurückgezogen'].includes(previous.stage)) {
    throw new ApiError(409,'Für diese Serie liegt bereits ein Prüflauf vor.')
  }
  if(previous && !data.correction) throw new ApiError(400,'Den Korrekturgrund angeben.')
  const {issues,calculation,deadline}=priceSeries(current,birthDate,data)
  if(issues.length) throw new ApiError(400,issues.join(' '))
  const version=(previous?.version ?? 0)+1
  const body:SamplePacket={format:'openhealth-heilmittel-test/1',synthetic:true,version,ticket:randomUUID(),
    schedule:schedule.id,rules:schedule.rules,type:data.type,prescribed:current.prescribed,coverage:data.copay,calculation}
  const packet:Stored={input:data,revision:current.revision,body,checksum:digest(body)}
  const details=[schedule.id,schedule.rules,data.type+' · '+current.prescribed+' · Beginn bis '+deadline,
    'Zuzahlung '+data.copay,data.evidence && 'Befreiung '+data.evidence,
    data.interruption && 'Unterbrechung '+data.interruption,data.correction && 'Korrektur '+data.correction,
    ...calculation.lines.map(l=>l.day+' · '+l.code+' · '+l.amount+' Cent · Anteil '+l.share+' Cent'),
    'Pauschale '+calculation.fixed+' Cent'].filter(Boolean).join('\n')
  return {ticket:body.ticket,revision:version,packet:JSON.stringify(packet),seriesId:current.id,stage:'Freigegeben',
    details,subtotal:calculation.subtotal,copay:calculation.copay,payer:calculation.payer}
}

export function requireRemedySources(user:User) {
  if(!can(user,'core.calendar.read') ||
    !['series','session','proof','report','close'].every(f=>can(user,formPermission(source,f,'read')))) {
    throw new ApiError(403,'Leserechte für Kalender, Verordnung, Sitzungen, Nachweise, Berichte und Abschlüsse erforderlich.')
  }
}

export function remediesRouter(pool:Pool) {
  const catalog=readCatalog()
  const router=Router()
  const path='/remedies/patients/:patientId/review'
  const read=requirePermission('core.records.read','core.patients.read','core.calendar.read','remedies.review.read')
  async function access(db:PoolClient,user:User,write:boolean) {
    requireRemedySources(user)
    for(const id of [mod,source]) {
      const m=await activeModule(db,id,write && id===mod?'entries:write':'entries:read')
      if(!matchesCatalog(m,catalog.get(id))) throw new ApiError(409,'Die installierte Modulversion passt nicht zum Prüflauf.')
    }
  }
  router.get(path,read,async(req,res)=>{
    const pid=identifier.parse(req.params.patientId)
    const result=await snapshotTransaction(pool,async db=>{
      await access(db,req.user,false)
      const {cases}=await load(db,pid,false)
      await audit(db,req.user.id,'remedies.viewed',mod,pid)
      return cases
    })
    await checkReadSession(pool,req)
    res.json(result)
  })
  router.post(path,read,requirePermission('core.records.write','remedies.review.write'),async(req,res)=>{
    const pid=identifier.parse(req.params.patientId)
    const cmd=remedyCommand.parse(req.body)
    if(cmd.action==='download' && !can(req.user,'core.export.run')) throw new ApiError(403,'Exportrecht erforderlich.')
    const result=await writeOnce(req,pool,async db=>{
      await access(db,req.user,true)
      const {cases,records,birthDate}=await load(db,pid,true)
      const current=cases.find(c=>c.id===cmd.seriesId)
      if(!current) throw new ApiError(404,'Verordnung in dieser Akte nicht gefunden.')
      const previous=current.history[0]
      if(previous?.id!==cmd.previous) throw new ApiError(409,'Stand geändert. Bitte neu laden.')
      let fields:ModuleEntry['values']
      let file:{body:SamplePacket,checksum:string}|undefined
      if(cmd.action==='release') {
        if(current.revision!==cmd.revision) throw new ApiError(409,'Die Akte wurde geändert. Bitte erneut prüfen.')
        fields=prepare(current,birthDate,cmd.input)
      } else {
        const last=records.find(r=>r.id===cmd.previous)!
        const packet=unpack(last)
        fields={...last.values}
        if(cmd.action==='download') {
          if(!['Freigegeben','Ausgegeben'].includes(previous.stage) || current.revision!==packet.revision || !current.complete) {
            throw new ApiError(409,'Ausgabe nicht möglich. Prüffassung und Akte abgleichen.')
          }
          file={body:packet.body,checksum:packet.checksum}
          fields.stage='Ausgegeben'
          if(previous.stage==='Ausgegeben') {
            await audit(db,req.user.id,'remedies.download',mod+'.'+previous.id,pid)
            return {id:previous.id,file}
          }
        } else if(cmd.action==='withdraw') {
          if(!['Freigegeben','Ausgegeben'].includes(previous.stage)) throw new ApiError(409,'Rücknahme nicht möglich.')
          fields.stage='Zurückgezogen'
          fields.reason=cmd.reason
        } else {
          const r=cmd.response
          if(previous.stage!=='Ausgegeben' || r.ticket!==packet.body.ticket || r.checksum!==packet.checksum) {
            throw new ApiError(409,'Die Rückmeldung passt nicht zur aktuellen Ausgabe.')
          }
          fields.stage=r.decision
          fields.reason=r.message
        }
      }
      const saved=await insertModuleEntry(db,req.user,mod,pid,'review',fields)
      await audit(db,req.user.id,'remedies.'+cmd.action,mod+'.'+saved.id,pid)
      return {id:saved.id,file}
    },db=>access(db,req.user,true))
    await checkReadSession(pool,req)
    res.status(201).json(result)
  })
  return router
}
