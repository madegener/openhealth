import type {PoolClient} from 'pg'
import {can} from '../shared/access.js'
import type {Amendment} from '../shared/archive.js'
import {calendarDate} from '../shared/dates.js'
import type {ExerciseRelease} from '../shared/exercises.js'
import {handoverKinds,type DeliveryRecord} from '../shared/handover.js'
import {formPermission,type ModuleEntry,type ModuleManifest} from '../shared/modules.js'
import type {ReviewItem} from '../shared/records.js'
import type {Appointment,User} from '../shared/types.js'
import {readJson} from './data-protection.js'
import {enabled} from './features.js'
import {ApiError} from './helpers.js'
import {invitation} from './home-network-store.js'

type Release=Pick<ExerciseRelease,'id'|'planId'|'version'|'expires'|'feedback'> & {
  patientId:string,moduleId:string,seriesId:string,withdrawn?:string
}
type Inquiry={kind:string,status:string,channel:'phone'|'web',appointmentId:string,contact:{phone:string}}
type Row={id:string,feature:'handover'|'exercises'|'portal'|'visits'|'proxy',created:Date,encrypted:Buffer,patient_id:string,revision:number}
export type CopyAddition={
  kind:'handover'|'exercises'|'feedback'|'portal'|'network'
  label:string
  at:string
  fields:Record<string,string|number>
}
type Position={review:ReviewItem,value:CopyAddition}
const invalid=()=>new ApiError(409,'Eine Zuordnung in den Erweiterungen ist unklar. Kopie abgebrochen.')
const denied=()=>new ApiError(403,'Für die Aktenkopie fehlen Rechte auf verwendete Erweiterungen.')

// The patient copy has its own allowlist. Never serialize an extension's
// envelope, credentials, internal user IDs, message hashes or operation IDs.
export async function extensionCopy(db:PoolClient,patientId:string,user:User,appointments:Appointment[],
  modules:{moduleEntries:ModuleEntry[],manifests:ModuleManifest[]},amendments:Amendment[]){
  const {rows}=await db.query<Row>(`SELECT id,feature,created_at AS created,encrypted,patient_id,revision
    FROM extension_records WHERE patient_id=$1 AND feature IN ('handover','exercises','portal','visits','proxy')
    ORDER BY created_at,id`,[patientId])
  const contents:Position[]=[]
  const unrestricted=!user.coverageOnly && !user.teamOnly
  const active=(feature:Exclude<Row['feature'],'proxy'>|'patientApp')=>{
    if(!enabled(feature)) throw new ApiError(409,'Eine verwendete Erweiterung ist abgeschaltet. Kopie abgebrochen.')
  }
  const add=(value:CopyAddition,requires:string[]=[])=>{
    // A snapshot-relative position avoids exposing code-derived storage keys.
    const key='extension/'+contents.length
    const detail=[value.at,...Object.entries(value.fields).map(([field,text])=>field+' · '+text)].join('\n')
    contents.push({value,review:{key,label:value.label,detail,...(requires.length?{requires}:{})}})
    return key
  }
  const reports=new Map<string,DeliveryRecord>()
  const releases=new Map<string,Release>()
  const versions=new Map<string,number>()
  for(const row of rows) {
    const key='extension/'+row.id
    if(row.feature==='visits') {
      const visit=readJson<{patient:string,pending?:unknown}>(key,row.encrypted)
      if(visit.patient!==patientId) throw invalid()
      if(visit.pending) {
        if(!unrestricted || !can(user,'physiotherapy.session.read')) throw denied()
        throw new ApiError(409,'Offenen Hausbesuch zuerst durch die Behandlung abgleichen und übernehmen oder verwerfen lassen.')
      }
    } else if(row.feature==='handover') {
      if(!unrestricted || !user.roles?.includes('admin') || !can(user,'core.records.write')) throw denied()
      active('handover')
      reports.set(row.id,readJson<DeliveryRecord>(key,row.encrypted))
    } else if(row.feature==='exercises') {
      const release=readJson<Release>(key,row.encrypted)
      if(release.patientId!==patientId || release.id!==row.id) throw invalid()
      const module=modules.manifests.find(m=>m.id===release.moduleId)
      if(!module?.series || !module.forms.every(f=>can(user,formPermission(module.id,f.id,'read')))) throw denied()
      active('exercises')
      releases.set(row.id,release)
      versions.set(release.seriesId,Math.max(versions.get(release.seriesId)??0,release.version))
    } else if(row.feature==='portal') {
      if(!unrestricted || !can(user,'core.calendar.manage')) throw denied()
      active('portal')
    }
  }
  const outgoing=new Set([...reports.values()].filter(r=>r.reportId).map(r=>r.packet.thread))
  for(const row of rows) {
    const at=row.created.toISOString()
    if(row.feature==='handover') {
      const {packet:p,direction,reportId}=reports.get(row.id)!
      if(reportId && !modules.moduleEntries.some(e=>e.moduleId==='physiotherapy' && e.formId==='report' && e.id===reportId)) throw invalid()
      const label='Berichtsübergabe · '+(direction==='in'?'Eingang':'Ausgang')+' · '+handoverKinds[p.kind]+' · Fassung '+p.version
      add({kind:'handover',at,label,fields:{Absender:p.sender,Empfänger:p.recipient,Berichtsdatum:p.date,
        Zweck:p.purpose,Fassung:p.version,Text:p.text}},outgoing.has(p.thread)?['module/physiotherapy']:[])
    } else if(row.feature==='exercises') {
      const r=releases.get(row.id)!
      const plan=modules.moduleEntries.find(e=>e.id===r.planId && e.moduleId===r.moduleId && e.formId==='plan' && e.values.series===r.seriesId)
      if(!plan) throw invalid()
      const status=r.withdrawn?'Zurückgenommen am '+r.withdrawn:r.expires<calendarDate()?'Abgelaufen':
        amendments.some(a=>a.entryId===r.planId)?'Nachtrag vorhanden':versions.get(r.seriesId)===r.version?'Aktuell':'Ersetzt'
      const fields={Übungsplan:r.planId,Fassung:r.version}
      const parent=add({kind:'exercises',at,label:'Übungsfreigabe · Fassung '+r.version+' · '+plan.values.date,
        fields:{...fields,'Gültig bis':r.expires,Stand:status,Übungen:String(plan.values.exercises),
          ...(plan.values.frequency?{Häufigkeit:String(plan.values.frequency)}:{})}},['module/'+r.moduleId])
      for(const f of r.feedback) {
        add({kind:'feedback',at:f.at,label:(f.kind==='question'?'Rückfrage':'Rückmeldung')+' · Übungsplan '+r.version+' · '+f.at.slice(0,10),
          fields:{...fields,Kanal:f.origin==='portal'?'Portal':'Praxis',Text:f.text,
            ...(f.answer?{Antwort:f.answer,'Beantwortet am':f.answeredAt!}:{})}},[parent])
      }
    } else if(row.feature==='proxy') {
      const thread=invitation(row)
      if(!thread?.incoming) continue
      if(!unrestricted || !can(user,'core.records.write') || !can(user,'core.calendar.read')) throw denied()
      active('patientApp')
      const {letter,body}=thread.incoming
      const slot=appointments.find(a=>a.id===thread.appointmentId)
      const parent=add({kind:'network',at:body.receivedAt,label:'Terminfrage · Eingang',
        fields:{Termin:thread.ticket.day+' '+thread.ticket.time,Frage:letter.question,
          Anlage:letter.attachment?'Eine externe Kopie, separat prüfen':'Keine'}},slot?['appointment/'+slot.id]:[])
      if(body.answer) add({kind:'network',at:body.answer.at,label:'Terminfrage · Antwort',
        fields:{Antwort:body.answer.text,...(body.answer.nextStep?{'Vereinbarter Schritt':body.answer.nextStep}:{})}},[parent])
    } else if(row.feature==='portal') {
      const q=readJson<Inquiry>('extension/'+row.id,row.encrypted)
      if(q.kind!=='request' || q.status!=='booked') throw invalid()
      const slot=appointments.find(a=>a.id===q.appointmentId)
      // A deleted or subsequently reassigned appointment must never pull in
      // an appointment from a different chart.
      add({kind:'portal',at,label:'Bestätigte Terminanfrage · '+at.slice(0,10),
        fields:{Kanal:q.channel==='web'?'Portal':'Telefon',Rückrufnummer:q.contact.phone,...(slot?{Termin:slot.id}:{})}},
        ['contact',...(slot?['appointment/'+slot.id]:[])])
    }
  }
  return contents
}
