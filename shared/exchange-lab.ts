// Offline fixture adapter. The caller supplies the complete synthetic input.
// No lookups, network clients, database handles or patient identifiers from OpenHealth.
import {createHash} from 'node:crypto'
import {parseDocument} from 'yaml'
import {z} from 'zod'
import {calendarDate} from './dates.js'

export const profiles=['GDT-2.1-6310/1','LDT-3.2.18-fields/1','DICOM-JSON-2026d-study/1','FHIR-R4-observation/1'] as const
const sha=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex')
const printable=(max:number)=>z.string().min(1).max(max).regex(/^[^\p{Cc}\p{Cf}]+$/u).refine(v=>v.trim()===v)
const small=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.-]{0,31}$/)
const external=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.-]{0,59}$/)
const day=z.iso.date().refine(d=>d>='0001-01-01' && d<=calendarDate())
const person=z.strictObject({
  key:small,firstName:printable(100),lastName:printable(100),birthDate:day,
  identifiers:z.array(z.strictObject({source:small,id:external})).min(1).max(20),
})
const delivery=z.strictObject({source:small,profile:printable(64),payload:z.string().min(1).max(32768)})
const batch=z.strictObject({
  format:z.literal('openhealth-exchange/1'),synthetic:z.literal(true),
  people:z.array(person).min(1).max(100),deliveries:z.array(delivery).min(1).max(100),
})
type Delivery=z.infer<typeof delivery>
type Person=z.infer<typeof person>
type Finding=Pick<Person,'firstName'|'lastName'|'birthDate'> & {
  external:string, reference:string, date:string, label:string, value:string,
}
type PatientRow=Omit<Person,'identifiers'> & {kind:'patient'}
type EntryRow={kind:'entry',key:string,patient:string,title:string,content:string}
type Item={row:number,source:string,profile:string,sha256:string,status:'review'|'ready'|'duplicate',
  reason:string,key?:string,patient?:string}

function requireMatch(ok:unknown):asserts ok {
  if(!ok) throw new Error('Das Beispiel entspricht keinem unterstützten Teilprofil.')
}

export function readJson(text:string) {
  // JSON.parse alone silently accepts duplicate keys (including identity fields).
  const data:unknown=JSON.parse(text)
  const doc=parseDocument(text,{schema:'json',uniqueKeys:true})
  requireMatch(!doc.errors.length && !doc.warnings.length)
  return data
}

function date8(input:string,reverse=false) {
  requireMatch(/^\d{8}$/.test(input))
  return day.parse(reverse ? input.slice(4)+'-'+input.slice(2,4)+'-'+input.slice(0,2)
    : input.slice(0,4)+'-'+input.slice(4,6)+'-'+input.slice(6))
}

// Exactly one ASCII field per listed code. Length includes its own three
// digits, the four-character field code, all value bytes and CRLF.
function fields(payload:string,order:string[]) {
  requireMatch(/^[\x20-\x7e\r\n]+$/.test(payload) && payload.endsWith('\r\n'))
  const lines=payload.slice(0,-2).split('\r\n')
  requireMatch(lines.length===order.length)
  return Object.fromEntries(lines.map((line,i)=>{
    requireMatch(/^\d{7}[\x20-\x7e]+$/.test(line) && line.slice(3,7)===order[i] &&
      Number(line.slice(0,3))===line.length+2)
    return [order[i],printable(60).parse(line.slice(7))]
  }))
}

function xdt(payload:string,gdt:boolean):Finding {
  const values=fields(payload,gdt
    ? ['8000','8100','9206','9218','3000','3101','3102','3103','8402','6200','6201','8410','8420','8421']
    : ['3000','3101','3102','3103','8311','8302','8410','8411','8420','8421'])
  const id=external.parse(values['3000'])
  const test=small.parse(values['8410'])
  requireMatch(test.length<=20)
  if(gdt) {
    requireMatch(values['8000']==='6310' && values['8100']===String(payload.length).padStart(5,'0') &&
      values['9206']==='1' && values['9218']==='02.10' && /^[1-9]\d{0,9}$/.test(id) &&
      /^(?:[01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(values['6201']) &&
      /^[A-Z0-9]{5}$/.test(values['8402']) && /^-?\d+(?:\.\d+)?$/.test(values['8420']))
  }
  const date=date8(values[gdt?'6200':'8302'],gdt)
  const name=printable(gdt?28:45)
  return {
    external:id,firstName:name.parse(values['3102']),lastName:name.parse(values['3101']),
    birthDate:date8(values['3103'],gdt),date,
    reference:gdt?[id,date,values['6201'],values['8402'],test].join(':'):external.parse(values['8311'])+':'+test,
    label:gdt?'GDT · '+test:'LDT · '+values['8411'],
    value:values['8420']+' '+values['8421'],
  }
}

const attr=<T extends z.ZodType>(vr:string,value:T)=>z.strictObject({vr:z.literal(vr),Value:z.tuple([value])})
const study=z.tuple([z.strictObject({
  '00080020':attr('DA',z.string()),
  '00080061':attr('CS',z.string().regex(/^[A-Z0-9_]{1,16}$/)),
  '00100010':attr('PN',z.strictObject({Alphabetic:printable(64)})),
  '00100020':attr('LO',external),
  '00100021':attr('LO',small),
  '00100030':attr('DA',z.string()),
  '0020000D':attr('UI',z.string().max(64).regex(/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))+$/)),
})])

function dicom({payload,source}:Delivery):Finding {
  const [data]=study.parse(readJson(payload))
  const names=data['00100010'].Value[0].Alphabetic.split('^')
  requireMatch(names.length===2 && data['00100021'].Value[0]===source)
  return {
    external:data['00100020'].Value[0],lastName:printable(64).parse(names[0]),firstName:printable(64).parse(names[1]),
    birthDate:date8(data['00100030'].Value[0]),date:date8(data['00080020'].Value[0]),
    reference:data['0020000D'].Value[0],label:'DICOM · Studienverweis',
    value:'Modalität '+data['00080061'].Value[0]+' · Nur Metadaten',
  }
}

const bundle=z.strictObject({
  resourceType:z.literal('Bundle'),type:z.literal('collection'),entry:z.tuple([
    z.strictObject({fullUrl:z.string(),resource:z.strictObject({
      resourceType:z.literal('Patient'),id:external,birthDate:day,
      name:z.tuple([z.strictObject({family:printable(100),given:z.tuple([printable(100)])})]),
    })}),
    z.strictObject({fullUrl:z.string(),resource:z.strictObject({
      resourceType:z.literal('Observation'),id:external,status:z.literal('final'),
      subject:z.strictObject({reference:z.string()}),effectiveDateTime:day,
      code:z.strictObject({text:printable(100)}),valueString:printable(500),
    })}),
  ]),
})

function fhir({payload,source}:Delivery):Finding {
  const [patient,note]=bundle.parse(readJson(payload)).entry
  const p=patient.resource,o=note.resource
  const base='https://example.invalid/'+source+'/'
  requireMatch(patient.fullUrl===base+'Patient/'+p.id && note.fullUrl===base+'Observation/'+o.id &&
    o.subject.reference===patient.fullUrl)
  return {external:p.id,firstName:p.name[0].given[0],lastName:p.name[0].family,birthDate:p.birthDate,
    reference:o.id,date:o.effectiveDateTime,label:'FHIR · '+o.code.text,value:o.valueString}
}

function decode(message:Delivery) {
  switch(message.profile) {
    case profiles[0]:return xdt(message.payload,true)
    case profiles[1]:return xdt(message.payload,false)
    case profiles[2]:return dicom(message)
    case profiles[3]:return fhir(message)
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
      requireMatch(finding.date>=finding.birthDate)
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
