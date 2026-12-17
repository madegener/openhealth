// SPDX-License-Identifier: AGPL-3.0-only
// Only the reviewed patient projection can leave the discharge lab in this envelope.
import {z} from 'zod'
import {reviewedDetail} from './discharge-evidence.js'
import {decoded,encoded,parseFile} from './portfolio-copy.js'

export const contacts={hospital:'Klinik am Park',practice:'Praxis am Markt',careA:'Pflege Nord',careB:'Pflege Süd'} as const
const stamp=z.iso.datetime({precision:3}).refine(value=>Number.isFinite(Date.parse(value))&&value===new Date(value).toISOString())
const label=(max:number)=>z.string().min(1).max(max).refine(v=>v.trim()===v&&
  !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(v))
export const postboxes={
  hospital:'kontakt@klinik-park.invalid',practice:'team@praxis-markt.invalid',
  careA:'besuch@pflege-nord.invalid',careB:'besuch@pflege-sued.invalid',
}
const refs={visit:'BESUCH-H9',plan:'PLAN-H9',lab:'TEST-H9-41'}
const owner=z.enum(['hospital','careA','careB','practice'])
const person=z.strictObject({name:z.literal('Lea Testfall Hafen'),birthDate:z.literal('1992-06-18')})
const report=z.strictObject({id:z.literal('KLINIK-H9'),version:z.union([z.literal(1),z.literal(2)]),date:z.literal('2027-01-14')})
type Checked={version:number,value?:string,unit?:string,source?:string,checked?:string}
function matchesSource(topic:'plan'|'lab',item:Checked){
  if(topic==='plan'?![2,3].includes(item.version):![1,2].includes(item.version))return false
  return ['Team Morgen','Team Abend'].some(team=>{
    const row=reviewedDetail(topic,item.version,team)
    return row.value===item.value&&row.unit===item.unit&&row.source===item.source&&row.checked===item.checked
  })
}
const taskSchema=z.strictObject({
  topic:z.enum(['visit','plan','lab']),done:z.boolean(),
  owner,team:z.enum(['day','late']),
  due:stamp,ref:label(80),version:z.int().nonnegative(),
  value:label(120).optional(),unit:label(40).optional(),source:label(120).optional(),checked:z.iso.date().optional(),
}).refine(t=>{
  if(t.ref!==refs[t.topic])return false
  if(t.topic==='lab'&&(t.version>2||t.done&&t.version===0))return false
  if(t.topic!=='visit'&&t.done)return matchesSource(t.topic,t)
  return [t.value,t.unit,t.source,t.checked].every(v=>v===undefined)
})
export const overviewSchema=z.strictObject({
  format:z.literal('openhealth-overview-v1'),synthetic:z.literal(true),
  caseId:z.uuid().refine(v=>v===v.toLowerCase()),revision:z.int().positive(),issuedAt:stamp,
  person,report,
  tasks:z.array(taskSchema).length(3),visitAt:stamp.optional(),
}).refine(s=>new Set(s.tasks.map(t=>t.topic)).size===3&&
  s.tasks.find(t=>t.topic==='visit')?.done===!!s.visitAt)
export type Overview=z.infer<typeof overviewSchema>
export type OverviewTask=Overview['tasks'][number]

export const translationVersions={de:'de-1.0.0',en:'en-1.0.0'} as const
export const countryProfile='DE-Organisation 1.0.0'
export type Locale=keyof typeof translationVersions
const notes:Record<'refresh'|'reference',{de:string,en?:string}>={
  refresh:{de:'Die Übersicht zeigt den Stand der geladenen Datei. Fragen Sie bei Änderungen nach einer neuen Ausgabe.',
    en:'This overview shows a saved copy. Ask for an update if anything changes.'},
  reference:{de:'Bei Rückfragen bitte die Nummer der Berichtsfassung bereithalten.'},
}
export function localNote(id:keyof typeof notes,lang:Locale){
  const line=notes[id]
  const missing=line[lang]===undefined
  return {text:line[lang]??line.de,lang:missing?'de':lang,missing}
}

// The card contains no hidden copy of the full overview or cross-institution task list.
const fact=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('identity'),person}),
  z.strictObject({kind:z.literal('contact'),owner}),
  z.strictObject({kind:z.literal('visit'),at:stamp,ref:z.literal('BESUCH-H9'),version:z.int().nonnegative()}),
  z.strictObject({kind:z.literal('plan'),ref:z.literal('PLAN-H9'),version:z.int().positive(),
    value:label(120),unit:label(40).optional(),source:label(120),checked:z.iso.date()}),
  z.strictObject({kind:z.literal('lab'),ref:z.literal('TEST-H9-41'),version:z.int().positive().max(2),
    value:label(120),unit:label(40).optional(),source:label(120),checked:z.iso.date()}),
])
export type Fact=z.infer<typeof fact>
export const factId=(row:Fact)=>row.kind==='contact'?'contact-'+row.owner:row.kind
const cardSchema=z.strictObject({
  format:z.literal('openhealth-emergency-v1'),synthetic:z.literal(true),report,
  revision:z.int().positive(),issuedAt:stamp,reviewedAt:stamp,copyId:z.uuidv4(),
  planConflict:z.int().nonnegative().optional(),labCorrection:z.literal(2).optional(),
  rows:z.array(fact).min(1).max(8),
}).refine(c=>new Set(c.rows.map(factId)).size===c.rows.length&&
  !c.rows.some(f=>(f.kind==='plan'&&c.planConflict!==undefined)||(f.kind==='lab'&&c.labCorrection)||
    ((f.kind==='plan'||f.kind==='lab')&&!matchesSource(f.kind,f))))
export type Emergency=z.infer<typeof cardSchema>
export type PersonalFile=Overview|Emergency
export function availableFacts(s:Overview):Fact[]{
  const rows:Fact[]=[{kind:'identity',person:s.person}]
  for(const name of new Set(s.tasks.map(t=>t.owner)))rows.push({kind:'contact',owner:name})
  for(const t of s.tasks){
    if(!t.done)continue
    if(t.topic==='visit')rows.push({kind:'visit',at:s.visitAt!,version:t.version,ref:'BESUCH-H9'})
    else rows.push(fact.parse({kind:t.topic,ref:t.ref,version:t.version,value:t.value,
      ...(t.unit?{unit:t.unit}:{}),source:t.source,checked:t.checked}))
  }
  return rows
}
export function prepareEmergency(snapshot:Overview,selected:string[],reviewedAt=new Date().toISOString()):Emergency{
  const s=overviewSchema.parse(snapshot)
  const rows=availableFacts(s).filter(f=>selected.includes(factId(f)))
  if(!rows.length||rows.length!==selected.length)throw Error('Auswahl erneut prüfen.')
  const conflict=s.tasks.find(t=>t.topic==='plan'&&!t.done)
  const correction=s.tasks.find(t=>t.topic==='lab'&&t.version===2&&!t.done)
  return cardSchema.parse({format:'openhealth-emergency-v1',synthetic:true,report:s.report,revision:s.revision,
    copyId:crypto.randomUUID(),issuedAt:s.issuedAt,reviewedAt,rows,
    ...(conflict?{planConflict:conflict.version}:{}),...(correction?{labCorrection:2}:{})})
}
export function canReplace(current:Overview,next:Overview){
  return next.caseId===current.caseId&&next.revision>current.revision&&next.report.version>=current.report.version&&
    next.tasks.every(t=>current.tasks.some(c=>t.topic===c.topic&&t.ref===c.ref&&t.version>=c.version))
}

const envelope=z.strictObject({
  format:z.literal('openhealth-overview-lock-v1'),synthetic:z.literal(true),
  salt:z.base64().length(24),iv:z.base64().length(16),data:z.base64().min(24).max(28_000),
})
const utf=new TextEncoder()
const random=(size:number)=>crypto.getRandomValues(new Uint8Array(size))
export const overviewLimit=32_768
async function derive(password:string,salt:Uint8Array<ArrayBuffer>){
  const pass=password.trim()
  if(pass.length<14||pass.length>256||salt.length!==16)throw Error('Zugang prüfen.')
  const base=await crypto.subtle.importKey('raw',utf.encode(pass),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},
    base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
const params=(iv:Uint8Array<ArrayBuffer>,salt:string)=>({
  name:'AES-GCM',iv,additionalData:utf.encode('openhealth-overview-lock-v1/synthetic/'+salt),
})
export async function sealOverview(snapshot:Overview,password:string):Promise<string>{
  return encrypt(overviewSchema.parse(snapshot),password)
}
export async function sealEmergency(card:Emergency,password:string):Promise<string>{
  return encrypt(cardSchema.parse(card),password)
}
async function encrypt(content:PersonalFile,password:string):Promise<string>{
  const salt=random(16),iv=random(12)
  const key=await derive(password,salt)
  const clear=utf.encode(JSON.stringify(content))
  try{
    const cipher=await crypto.subtle.encrypt(params(iv,encoded(salt)),key,clear)
    return JSON.stringify(envelope.parse({format:'openhealth-overview-lock-v1',synthetic:true,
      salt:encoded(salt),iv:encoded(iv),data:encoded(new Uint8Array(cipher))}))
  }finally{clear.fill(0)}
}
export async function openOverview(raw:string,password:string):Promise<Overview>{
  const value=await openPersonalFile(raw,password)
  if(value.format!=='openhealth-overview-v1')throw Error('Vollständige Übersicht auswählen.')
  return value
}
export async function openPersonalFile(raw:string,password:string):Promise<PersonalFile>{
  try{
    if(raw.length>overviewLimit)throw Error()
    const {salt,iv,data}=envelope.parse(parseFile(raw))
    const key=await derive(password,decoded(salt))
    const clear=new Uint8Array(await crypto.subtle.decrypt(params(decoded(iv),salt),key,decoded(data)))
    try{
      return z.discriminatedUnion('format',[overviewSchema,cardSchema]).parse(parseFile(new TextDecoder('utf-8',{fatal:true}).decode(clear)))
    }finally{clear.fill(0)}
  }catch{throw Error('Datei oder Kennwort prüfen.')}
}
