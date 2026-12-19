// Offline fixture adapter. The caller supplies the complete synthetic input.
// No lookups, network clients, database handles or patient identifiers from OpenHealth.
import {createHash} from 'node:crypto'
import {strictJson as readJson} from './strict-json.js'
import {z} from 'zod'
import {type Finding,day,external,payload,printable,requireMatch,small} from './interfaces/finding.js'
import * as gdt from './interfaces/gdt.js'
import * as ldt from './interfaces/ldt.js'
import * as dicom from './interfaces/dicom.js'
import * as fhir from './interfaces/fhir.js'

export const profiles=[gdt.profile,ldt.profile,dicom.profile,fhir.profile] as const
const sha=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex')
const person=z.strictObject({
  key:small,firstName:printable(100),lastName:printable(100),birthDate:day,
  identifiers:z.array(z.strictObject({source:small,id:external})).min(1).max(20),
})
const delivery=z.strictObject({source:small,profile:printable(64),payload})
const batch=z.strictObject({
  format:z.literal('openhealth-exchange/1'),synthetic:z.literal(true),
  people:z.array(person).min(1).max(100),deliveries:z.array(delivery).min(1).max(100),
})
type Delivery=z.infer<typeof delivery>
type Person=z.infer<typeof person>
type PatientRow=Omit<Person,'identifiers'> & {kind:'patient'}
type EntryRow={kind:'entry',key:string,patient:string,title:string,content:string}
type Item={row:number,source:string,profile:string,sha256:string,status:'review'|'ready'|'duplicate',
  reason:string,key?:string,patient?:string}

export {readJson}

function decode(message:Delivery) {
  switch(message.profile) {
    case profiles[0]:return gdt.parseResult(message.payload)
    case profiles[1]:return ldt.parseResult(message.payload)
    case profiles[2]:return dicom.parseStudy(message.payload,message.source)
    case profiles[3]:return fhir.parseObservation(message.payload,'https://example.invalid/'+message.source+'/')
    default:throw new Error('Profil unbekannt.')
  }
}

export function prepareExchange(text:string) {
  requireMatch(Buffer.byteLength(text,'utf8')<=1024*1024)
  const data=batch.parse(readJson(text))
  const report:Item[]=[]
  const patients=new Map<string,PatientRow>()
  const entries:EntryRow[]=[]
  const groups=new Map<string,{item:Item,finding:Finding}[]>()
  for(const [index,message] of data.deliveries.entries()) {
    const {source,profile,payload}=message
    const item:Item={row:index+1,source,profile,sha256:sha(payload),status:'review',reason:'Teilprofil, Version oder Daten prüfen.'}
    report.push(item)
    try {
      const finding=decode(message)
      // Stable logical result ID. A changed value must conflict instead of
      // becoming a new entry. DICOM Study Instance UIDs are globally scoped.
      const identity=[profile,profile===profiles[2]?null:source,finding.reference]
      const key='E-'+sha(JSON.stringify(identity)).slice(0,48)
      const group=groups.get(key) ?? []
      group.push({item,finding})
      groups.set(key,group)
    } catch { /* never include source contents in error messages */ }
  }
  for(const [key,group] of groups) {
    const {item,finding}=group[0]
    const hold=(reason:string)=>group.forEach(row=>{row.item.reason=reason})
    if(group.some(row=>row.item.sha256!==item.sha256)) {
      hold('Abweichende Lieferungen zur selben Befundkennung.')
      continue
    }
    const matches=data.people.filter(p=>p.identifiers.some(link=>link.source===item.source && link.id===finding.external))
    const [person]=matches
    if(matches.length!==1 || data.people.filter(p=>p.key===person.key).length!==1 ||
       person.identifiers.filter(link=>link.source===item.source).length!==1) {
      hold('Quellkennung fehlt oder ist nicht eindeutig.')
      continue
    }
    const names=data.people.filter(p=>p.firstName===finding.firstName && p.lastName===finding.lastName && p.birthDate===finding.birthDate)
    if(names.length!==1 || names[0]!==person) {
      hold('Name oder Geburtsdatum weichen ab oder sind mehrdeutig.')
      continue
    }
    const patient='P-'+person.key
    patients.set(patient,{kind:'patient',key:patient,firstName:person.firstName,lastName:person.lastName,birthDate:person.birthDate})
    entries.push({kind:'entry',key,patient,title:finding.label,
      content:['Synthetische Austauschprobe',finding.date+' · '+finding.value,
        'Quelle '+item.source+' · '+item.profile,'Bezug '+finding.reference,'SHA-256 '+item.sha256].join('\n')})
    for(const [i,row] of group.entries()) {
      Object.assign(row.item,{key,patient,status:i?'duplicate':'ready',
        reason:i?'Identisch mit Lieferung '+item.row+'.':'Für die manuelle Importvorschau.'})
    }
  }
  const records=[...patients.values(),...entries]
  const candidate=records.length ? {format:'openhealth-lab/1',source:'OpenHealth-Austauschlabor-1',synthetic:true,records} : null
  // Leave room for the preview/commit envelope under the API's 256 KiB cap.
  requireMatch(Buffer.byteLength(JSON.stringify(candidate))<=240*1024)
  return {candidate,report:{format:'openhealth-review/1',synthetic:true,inputSha256:sha(text),
    records:records.length,items:report}}
}
