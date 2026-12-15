import {invoiceText} from '../shared/billing.js'
import { createHash, createHmac } from 'node:crypto'
import { crc32 } from 'node:zlib'
import type { PoolClient } from 'pg'
import { can } from '../shared/access.js'
import type { Amendment } from '../shared/archive.js'
import { formPermission, moduleManifest, type ModuleEntry, type ModuleManifest } from '../shared/modules.js'
import type { Appointment, ChartEntry, Patient, User } from '../shared/types.js'
import {extensionCopy,type CopyAddition} from './extension-copy.js'
import {omittedItems,type CopyPreview,type ReviewItem} from '../shared/records.js'
import {archiveDocuments} from './documents.js'
import { indexKey, readJson } from './data-protection.js'
import { ApiError } from './helpers.js'
import { decodePatient } from './patients.js'
import {decode as decodeSlot,fields as slotFields,type StoredAppointment} from './appointments.js'
import {seriesSummary} from '../shared/series.js'
import {applicationSummary,quotaSummary} from '../shared/quota.js'

type File = {path:string,data:Buffer}
const json = (value:unknown) => Buffer.from(JSON.stringify(value,null,2)+'\n')
const sha256 = (data:Buffer) => createHash('sha256').update(data).digest('hex')
const maximum = 64 * 1024 * 1024
const tooLarge = () => new ApiError(413,'Die Akte ist zu groß für die lokale Kopie. Es wurde kein Teilarchiv erstellt.')

// ZIP32 with STORE, fixed ASCII names and a fixed DOS file date. Timestamps
// are included in the record itself. Never use user input as a path.
function zip(files:File[]) {
  const local:Buffer[] = []
  const directory:Buffer[] = []
  let offset = 0
  for (const file of files) {
    const name = Buffer.from(file.path)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50,0)
    header.writeUInt16LE(20,4)
    header.writeUInt16LE(33,12) // 1980-01-01
    header.writeUInt32LE(crc32(file.data),14)
    header.writeUInt32LE(file.data.length,18)
    header.writeUInt32LE(file.data.length,22)
    header.writeUInt16LE(name.length,26)
    local.push(header,name,file.data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50,0)
    central.writeUInt16LE(20,4)
    header.copy(central,6,4)
    central.writeUInt32LE(offset,42)
    directory.push(central,name)
    offset+=header.length+name.length+file.data.length
  }
  if (offset>maximum || files.length>=65535) throw tooLarge()
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50,0)
  end.writeUInt16LE(files.length,8)
  end.writeUInt16LE(files.length,10)
  end.writeUInt32LE(directory.reduce((n,x)=>n+x.length,0),12)
  end.writeUInt32LE(offset,16)
  return Buffer.concat([...local,...directory,end])
}

type Attachment = {
  id:string,filename:string,path:string,authorId:string,authorName:string,createdAt:string,
  mime:string,bytes:number,sha256:string,version:number,source:string,scope?:'confidential',
}
type RecordCopy = {
  partial:boolean,createdAt:string,patient:Patient,entries:ChartEntry[],amendments:Amendment[],
  appointments:(Appointment & {userName:string})[],moduleEntries:ModuleEntry[],
  manifests:ModuleManifest[],documents:Attachment[],extensions?:CopyAddition[],
}
type Sealed<T> = T & {protected_data:Buffer}
const stamp = (value:string)=>new Date(value).toISOString()
const author = (row: Pick<ChartEntry,'createdAt'|'authorName'>)=>stamp(row.createdAt)+' · '+row.authorName

function readable(copy: RecordCopy) {
  const {patient:p,createdAt,entries,amendments,appointments,moduleEntries,manifests,documents} = copy
  const lines = [
    copy.partial?'OpenHealth · Gekürzte Aktenkopie · Ausgewählte Inhalte ausgelassen':'OpenHealth · Aktenkopie','Erstellt am '+createdAt+' · Zeitstempel in UTC, Termine in Ortszeit der Praxis',
    'Inhalt · 1 Stammdaten · 2 Verlauf und Module · 3 Termine · 4 Originaldokumente · 5 Prüfbericht',
    '', '1   Stammdaten',p.firstName+' '+p.lastName,'Geboren am '+p.birthDate,'Aktenkennung '+p.id,
    'Anschrift  '+p.address,'Telefon  '+p.phone,'E-Mail  '+p.email,'Versicherung  '+p.insurance,
    '', '2   Verlauf und Modulformulare mit Berichtigungen',
  ]
  const grouped = new Map<string,Amendment[]>()
  for (const amendment of amendments) {
    const key = (amendment.moduleId ?? 'core')+'/'+amendment.entryId
    const group = grouped.get(key) ?? []
    group.push(amendment)
    grouped.set(key,group)
  }
  const history = [...entries, ...moduleEntries].sort((a,b)=>stamp(a.createdAt).localeCompare(stamp(b.createdAt)))
  for (const entry of history) {
    lines.push('',author(entry),'Eintrag '+entry.id)
    if ('moduleId' in entry) {
      const manifest = manifests.find(m=>m.id===entry.moduleId)!
      const form = manifest.forms.find(f=>f.id===entry.formId)!
      lines.push(manifest.name+' · '+form.name)
      if (manifest.quotaSeries && entry.formId==='applications') {
        const state=applicationSummary(entry,moduleEntries)
        lines.push('Letzter Antragsstand  '+state.stage+' · '+state.date)
      }
      if (manifest.quotaSeries && entry.formId==='quota') {
        const state=quotaSummary(entry,moduleEntries)
        lines.push('Kontingent nach Änderungen  '+state.approved+' · Genutzt  '+state.used+
          ' · Rest  '+state.remaining+' · Sitzungen  '+state.sessions+' · '+state.status)
        if (!entry.values.application) lines.push('Altbestand ohne Antragsbezug')
      }
      for (const field of form.fields) {
        const value = entry.values[field.id]
        if (value !== undefined) lines.push(field.label+'  '+(manifest.invoicing && field.id==='data' ? invoiceText(String(value)) : value))
      }
    } else lines.push(entry.treatedAt ? 'Behandlung am '+stamp(entry.treatedAt) : 'Ohne Behandlungszeit',
      'Freigegebener Eintrag',entry.title,entry.content)
    const key = ('moduleId' in entry ? entry.moduleId : 'core')+'/'+entry.id
    for (const note of grouped.get(key) ?? []) {
      lines.push('',(note.kind==='correction'?'Berichtigung':'Nachtrag')+' · '+author(note),
        'Bezug auf '+entry.id,'Grund  '+note.reason,note.content)
    }
  }
  lines.push('','3   Termine')
  for (const item of appointments) {
    const state = item.cancelledAt ? 'Abgesagt' : {planned:'Geplant',arrived:'Eingetroffen',completed:'Abgeschlossen'}[item.status]
    lines.push('',item.date+' · '+item.start+' bis '+item.end+' · '+item.type+' · '+state,
      'Terminkennung '+item.id,
      item.userName+' · '+item.room,item.notes)
    if(item.seriesId) lines.push('Verordnung '+item.seriesId)
    if(item.replacesId) lines.push('Ersatz für Termin '+item.replacesId)
    if(item.cancelledAt) lines.push('Absage '+stamp(item.cancelledAt)+' · '+item.cancelledBy+' · '+item.cancellationReason)
  }
  lines.push('','4   Originaldokumente')
  for (const doc of documents) lines.push('',author(doc),doc.filename+'  '+doc.path,
    (doc.scope?'Vertraulich · ':'')+'Version '+doc.version+' · Quelle '+doc.source+' · SHA-256 '+doc.sha256)
  if(copy.extensions?.length) {
    lines.push('','4a   Freigaben und Schriftwechsel')
    for(const entry of copy.extensions) {
      lines.push('',entry.label,entry.at)
      for(const [key,value] of Object.entries(entry.fields)) lines.push(key+'  '+value)
    }
  }
  lines.push('','5   Prüfbericht','Pruefbericht.json enthält Mengen, Dateigrößen und Prüfsummen.',
    'Interne Aufgaben, Entwürfe und Zugriffsprotokolle sind nicht Teil dieser Kopie.')
  return Buffer.from(lines.join('\n')+'\n')
}

async function includedModules(db:PoolClient,patientId:string,user:User) {
  const {rows} = await db.query(`
    SELECT m.active,m.manifest FROM module_installations m
    WHERE EXISTS(SELECT 1 FROM module_entries e WHERE e.module_id=m.id AND patient_id=$1)
    ORDER BY m.id FOR SHARE`,[patientId])
  const manifests = new Map<string,ModuleManifest>()
  for (const row of rows) {
    if (!row.active) throw new ApiError(409,'Eine vollständige Kopie erfordert die Aktivierung aller verwendeten Module.')
    const manifest = moduleManifest.parse(row.manifest)
    manifests.set(manifest.id,manifest)
  }
  const {rows:entries} = await db.query<Sealed<Omit<ModuleEntry,'values'>>>(`
    SELECT e.id,e.patient_id AS "patientId",e.module_id AS "moduleId",e.form_id AS "formId",
      e.created_at AS "createdAt",e.author_id AS "authorId",u.name AS "authorName",e.protected_data
    FROM module_entries e JOIN users u ON e.author_id=u.id WHERE e.patient_id=$1 ORDER BY e.created_at,e.id`, [patientId])
  const moduleEntries = entries.map(({protected_data,...entry})=>{
    const manifest = manifests.get(entry.moduleId)
    if (!manifest?.permissions.includes('entries:read') || !manifest.forms.some(f=>f.id===entry.formId) ||
        !can(user,formPermission(entry.moduleId,entry.formId,'read'))) {
      throw new ApiError(403,'Für die vollständige Kopie fehlen Leserechte auf mindestens ein Formular.')
    }
    const key = ['module',patientId,entry.authorId,entry.moduleId,entry.formId,entry.id].join('/')
    return {...entry,values:readJson<ModuleEntry['values']>(key,protected_data)}
  })
  const ids = new Set(moduleEntries.map(e=>[e.moduleId,e.formId,e.id].join('/')))
  for (const e of moduleEntries) {
    const form = manifests.get(e.moduleId)!.forms.find(f=>f.id===e.formId)!
    for (const field of form.fields) {
      if (field.type==='reference' && e.values[field.id] && !ids.has([e.moduleId,field.formId,e.values[field.id]].join('/'))) {
        throw new ApiError(409,'Ein Verweis im Modul ist unvollständig. Kopie abgebrochen.')
      }
    }
  }
  return {manifests:[...manifests.values()],moduleEntries}
}

export async function prepareCopy(db:PoolClient,patientId:string,user:User,session:string,getAmendments:()=>Promise<Amendment[]>) {
  const {rows:[row]} = await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1',[patientId])
  if (!row) throw new ApiError(404,'Patient nicht gefunden.')
  // Bound memory use before bringing any large ciphertexts into the process.
  const {rows:[size]} = await db.query(`
    SELECT (SELECT coalesce(sum(octet_length(encrypted)),0) FROM chart_documents WHERE patient_id=$1 AND review_state='released')
         + (SELECT coalesce(sum(octet_length(protected_data)),0) FROM chart_entries WHERE patient_id=$1)
         + (SELECT coalesce(sum(octet_length(protected_data)),0) FROM module_entries WHERE patient_id=$1)
         + (SELECT coalesce(sum(octet_length(protected_data)),0) FROM amendments WHERE patient_id=$1)
         + (SELECT coalesce(sum(octet_length(encrypted)),0) FROM extension_records
              WHERE patient_id=$1 AND feature IN ('handover','exercises','portal','visits','proxy'))
         + (SELECT coalesce(sum(octet_length(protected_data)+coalesce(octet_length(cancellation_reason),0)),0) FROM appointments WHERE patient_id=$1) AS bytes`,[patientId])
  if (Number(size.bytes)>maximum) throw tooLarge()
  const modules = await includedModules(db,patientId,user)
  const {rows:notes} = await db.query<Sealed<Omit<ChartEntry,'title'|'content'>>>(`
    SELECT e.id,e.patient_id AS "patientId",e.author_id AS "authorId",u.name AS "authorName",
      e.created_at AS "createdAt",e.protected_data
    FROM chart_entries e JOIN users u ON e.author_id=u.id WHERE e.patient_id=$1 ORDER BY e.created_at,e.id`,[patientId])
  const entries = notes.map(({protected_data,...note})=>({
    ...note,...readJson<Pick<ChartEntry,'title'|'content'|'treatedAt'>>('chart/'+patientId+'/'+note.authorId+'/'+note.id,protected_data),
  }))
  const amendments = await getAmendments()
  const {rows:dates} = await db.query<StoredAppointment & {userName:string}>(`
    SELECT ${slotFields},(SELECT u.name FROM users u WHERE u.id=a.user_id) AS "userName"
    FROM appointments a WHERE a.patient_id=$1 ORDER BY a.day,a.starts_at,a.id`,[patientId])
  const appointments=dates.map(({userName,...item})=>({...decodeSlot(item),userName}))
  const files:File[] = []
  const docs = await archiveDocuments(db,patientId,undefined,user)
  const formats = new Map([['application/pdf','pdf'],['image/png','png'],['image/jpeg','jpg']])
  const documents = docs.map(({data,...doc})=>{
    const extension = formats.get(doc.mime)
    if (!extension || doc.bytes!==data.length) throw new ApiError(409,'Dokumentprüfung fehlgeschlagen. Kopie abgebrochen.')
    const path = 'Anlagen/'+doc.id+'.'+extension
    files.push({path,data})
    return {...doc,path}
  })
  const patient=decodePatient(row)
  const additions=await extensionCopy(db,patientId,user,appointments,modules,amendments)
  const snapshot={patient,entries,amendments,appointments,...modules,documents,additions}
  const items:ReviewItem[]=[]
  if (patient.phone || patient.email || patient.address || patient.insurance) {
    items.push({key:'contact',label:'Kontaktdaten und Versicherung',
      detail:[patient.phone,patient.email,patient.address,patient.insurance].filter(Boolean).join(' · ')})
  }
  for(const entry of entries) {
    const changes=amendments.filter(a=>!a.moduleId && a.entryId===entry.id)
    items.push({key:'entry/'+entry.id,label:entry.title,detail:[author(entry),entry.content,
      ...changes.map(a=>[author(a),a.reason,a.content].join(' · '))].join('\n')})
  }
  for(const manifest of modules.manifests) {
    const group=modules.moduleEntries.filter(e=>e.moduleId===manifest.id)
    const changes=amendments.filter(a=>a.moduleId===manifest.id)
    items.push({key:'module/'+manifest.id,label:manifest.name+' · '+group.length+' Einträge',
      detail:[...group.map(e=>author(e)+' · '+Object.entries(e.values).map(([field,value])=>
        manifest.invoicing && field==='data' ? invoiceText(String(value)) : value).join(' · ')),
        ...changes.map(a=>[author(a),a.reason,a.content].join(' · '))].join('\n')})
  }
  for(const a of appointments) items.push({key:'appointment/'+a.id,label:(a.cancelledAt?'Absage':a.replacesId?'Ersatztermin':'Termin')+' · '+a.date+' · '+a.start,
    detail:[a.userName,a.type,a.room,a.notes,a.cancellationReason].filter(Boolean).join(' · ')})
  for(const d of documents) items.push({key:'document/'+d.id,label:(d.scope?'Vertraulich · ':'')+d.filename+' · Version '+d.version,
    detail:d.source+' · '+author(d)+' · '+d.bytes+' Byte'})
  const keys=new Set(items.map(item=>item.key))
  for(const {review} of additions) {
    if(review.requires?.includes('contact') && !keys.has('contact')) {
      review.requires=review.requires.filter(id=>id!=='contact')
    }
    if(review.requires?.some(id=>!keys.has(id))) throw new ApiError(409,'Eine Zuordnung für die Kopie fehlt.')
    items.push(review)
    keys.add(review.key)
  }
  // Bind approval to the complete snapshot, including document checksums,
  // author names and module versions. The export timestamp is assigned later.
  const token=createHmac('sha256',indexKey('review')).update('copy/'+user.id+'/'+session+'/')
    .update(JSON.stringify(snapshot)).digest('hex')
  const {id,firstName,lastName,birthDate}=patient
  const preview:CopyPreview={token,items,patient:{id,firstName,lastName,birthDate}}
  return {preview,render(approval:string,exclude:string[]) {
    if (token!==approval) throw new ApiError(409,'Die Akte wurde geändert. Bitte den Umfang erneut prüfen.')
    const available=new Set(items.map(item=>item.key))
    const omit=new Set(omittedItems(items,exclude))
    if(new Set(exclude).size!==exclude.length || exclude.some(key=>!available.has(key))) {
      throw new ApiError(400,'Die Auswahl gehört nicht zur geprüften Akte.')
    }
    const record:RecordCopy={
      createdAt:new Date().toISOString(),partial:omit.size>0,
      patient:omit.has('contact') ? {...patient,address:'',phone:'',email:'',insurance:''} : patient,
      entries:entries.filter(e=>!omit.has('entry/'+e.id)),
      appointments:appointments.filter(a=>!omit.has('appointment/'+a.id)),
      manifests:modules.manifests.filter(m=>!omit.has('module/'+m.id)),
      moduleEntries:modules.moduleEntries.filter(e=>!omit.has('module/'+e.moduleId)),
      amendments:amendments.filter(a=>!omit.has(a.moduleId?'module/'+a.moduleId:'entry/'+a.entryId)),
      documents:documents.filter(d=>!omit.has('document/'+d.id)),
      ...(additions.length?{extensions:additions.filter(a=>!omit.has(a.review.key)).map(a=>a.value)}:{}),
    }
    const selected=new Set(record.documents.map(d=>d.path))
    // Omission also removes identifiers in cross-references. Never mutate
    // the underlying records used to prepare the review.
    if(record.partial) {
      const visible=new Set(record.moduleEntries.map(e=>e.id))
      record.appointments=record.appointments.map(item=>{
        const row={...item}
        if(row.seriesId && !visible.has(row.seriesId)) {delete row.seriesId; delete row.locked}
        if(row.replacesId && omit.has('appointment/'+row.replacesId)) delete row.replacesId
        return row
      })
      const serial=new Set(record.manifests.filter(m=>m.series).map(m=>m.id))
      record.moduleEntries=record.moduleEntries.map(item=>{
        if(!serial.has(item.moduleId) || !omit.has('appointment/'+item.values.appointment)) return item
        const values={...item.values}
        delete values.appointment
        delete values.appointmentRevision
        return {...item,values}
      })
    }
    return pack(record,files.filter(f=>selected.has(f.path)),omit.size)
  }}
}

function serviceList(record:RecordCopy) {
  const lines=['Leistungsübersicht · Dokumentationsabgleich','Keine Abrechnung',record.patient.id]
  for (const manifest of record.manifests.filter(m=>m.series)) {
    const entries=record.moduleEntries.filter(e=>e.moduleId===manifest.id)
    for (const series of entries.filter(e=>e.formId==='series')) {
      const stats=seriesSummary(series,entries,record.appointments)
      const related=entries.filter(e=>e.values.series===series.id)
      const proofs=new Map(related.filter(e=>e.formId==='proof').map(e=>[e.values.session,e]))
      lines.push('',manifest.name+' · '+stats.title+' · '+series.id,
        stats.status+' · '+stats.confirmed+' von '+stats.units+' bestätigt · '+stats.missing+' ohne Nachweis · '+stats.extra+' zusätzlich',
        'Leistung · '+series.values.treatment)
      for (const e of related.filter(e=>e.formId==='session')) {
        const proof=proofs.get(e.id)
        const slot=record.appointments.find(a=>a.seriesId===series.id && !a.cancelledAt && a.id===(e.values.appointment ?? proof?.values.appointment))
        const status=e.values.review ? 'Zusätzlicher Kontakt, ungezählt'
          : slot && (proof || e.values.evidence==='Bestätigt') ? 'Bestätigt' : 'Nachweis offen'
        lines.push([e.values.date,slot?.start,slot?.userName,status,'Eintrag '+e.id].filter(Boolean).join(' · '))
      }
      for(const a of record.appointments.filter(a=>a.seriesId===series.id && a.cancelledAt)) {
        lines.push(a.date+' · '+a.start+' · Abgesagt, ungezählt · '+a.id)
      }
      for(const e of related.filter(e=>e.formId==='report')) lines.push('Bericht '+e.id+' · '+e.values.date)
    }
  }
  return lines.length>3 ? Buffer.from(lines.join('\n')+'\n') : undefined
}

function pack(record:RecordCopy,files:File[],omitted:number) {
  const {createdAt,entries,amendments,appointments,moduleEntries,documents}=record
  files.unshift({path:'Akte.txt',data:readable(record)},{path:'Akte.json',data:json(record)})
  const list=!record.partial && serviceList(record)
  if(list) files.push({path:'Leistungsliste.txt',data:list})
  const report = {
    format:'OpenHealth/2',patientId:record.patient.id,createdAt,partial:record.partial,omitted,
    counts:{entries:entries.length,amendments:amendments.length,appointments:appointments.length,
      moduleEntries:moduleEntries.length,documents:documents.length,
      ...(record.extensions?{extensions:record.extensions.length}:{})},
    files:files.map(({path,data})=>({path,bytes:data.length,sha256:sha256(data)})),
  }
  files.push({path:'Pruefbericht.json',data:json(report)})
  const sums = files.map(({path,data})=>sha256(data)+'  '+path+'\n').join('')
  files.push({path:'SHA256SUMS',data:Buffer.from(sums)})
  return zip(files)
}
