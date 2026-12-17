// SPDX-License-Identifier: AGPL-3.0-only
// Data-only Lab contract shared by the reader and the offline SDK. No chart,
// appointment, runtime hook or installation metadata crosses this boundary.
import {z} from 'zod'

export const responsibilities=[
  {topic:'Termin',owner:'Kern',scope:'Zeitpunkt, Ersatz und Anzahl der bestätigten Sitzungen'},
  {topic:'Leistungsbeleg',owner:'Fachmodul',scope:'Bestätigte Einheiten, Dauer und Aufbau des Physiotherapiebelegs'},
  {topic:'Regionale Kennung',owner:'Landesmodul',scope:'Kennung, Ortszeit, Anzeigeformate und gültiger Testcode'},
] as const

const text=z.string().min(1).max(96).regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .·()/-]*$/u)
  .refine(v=>v.trim()===v,'Beschriftung ohne zusätzliche Leerzeichen angeben.')
const version=z.string().regex(/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/)
const day=z.iso.date().refine(v=>v>='1970-01-01'&&v<='9998-12-31','Datum außerhalb der Übungszeit.')
const code=z.string().regex(/^[A-Z][A-Z0-9-]{1,19}$/)
const labels=z.strictObject({receipt:text,regionalId:text})
const rule=z.strictObject({
  id:z.string().regex(/^[a-z][a-z0-9-]{0,62}$/),version,source:text,from:day,until:day.nullable(),code,
})
const probe=z.strictObject({day,version,code})
const definition=z.strictObject({
  format:z.literal('openhealth-country-v1'),apiVersion:z.literal(1),synthetic:z.literal(true),
  license:z.literal('AGPL-3.0-only'),permissions:z.array(z.string()).max(0),dependencies:z.array(z.string()).max(0),
  id:z.string().regex(/^country-[a-z][a-z0-9-]{0,54}$/),country:z.enum(['DE','XZ']),name:text,version,
  labels:z.strictObject({de:labels,en:labels}),
  prefix:z.string().regex(/^[A-Z]{2,6}$/),
  timeZone:z.string().max(64).regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){1,2}$/)
    .refine(value=>{
      try{new Intl.DateTimeFormat('en',{timeZone:value});return true}catch{return false}
    },'Unbekannte Zeitzone.'),
  dateFormat:z.enum(['DD.MM.YYYY','YYYY-MM-DD']),decimal:z.enum([',','.']),
  addressFormat:z.enum(['street-first','house-first']),
  maintenance:z.strictObject({
    team:text,contact:z.string().max(100).regex(/^[a-z][a-z0-9.-]{0,39}@[a-z][a-z0-9-]{0,46}\.invalid$/),
    until:day,
  }),
  rules:z.array(rule).min(1).max(20),
  tests:z.array(probe).min(1).max(80),
})
export type CountryProfile=z.infer<typeof definition>
export type CountryRule=z.infer<typeof rule>
type Address={street:string,house:string,postalCode:string,city:string}

function newer(candidate:string,current:string){
  const next=candidate.split('.').map(Number),before=current.split('.').map(Number)
  const i=next.findIndex((v,index)=>v!==before[index])
  return i>=0&&next[i]>before[i]
}

function findRule(profile:CountryProfile,localDay:string){
  return profile.rules.find(r=>localDay>=r.from&&(r.until===null||localDay<r.until))
}

// JSON Schema describes the file shape. Chronology and executable assertions
// are checked here as well, including the last covered day before a boundary.
export const countrySchema=definition.superRefine((profile,ctx)=>{
  const reject=(path:(string|number)[],message:string)=>ctx.addIssue({code:'custom',path,message})
  const days=new Set<string>()
  for(const [index,test] of profile.tests.entries()){
    if(days.has(test.day))reject(['tests',index],'Prüftag doppelt vorhanden.')
    days.add(test.day)
    const actual=findRule(profile,test.day)
    if(!actual||actual.version!==test.version||actual.code!==test.code)
      reject(['tests',index],'Die tatsächliche Regel oder der Code weicht vom Prüffall ab.')
  }
  for(const [index,r] of profile.rules.entries()){
    const last=profile.rules[index-1]
    if(last&&(r.id!==last.id||!newer(r.version,last.version)))
      reject(['rules',index],'Dieselbe Regelkennung mit aufsteigenden Fassungen angeben.')
    if(last&&last.until!==r.from)
      reject(['rules',index],'Zeiträume müssen ohne Lücke und ohne Überschneidung aufeinander folgen.')
    if(!days.has(r.from))reject(['rules',index],'Ein Prüffall für den ersten Geltungstag fehlt.')
    if(r.until!==null&&day.safeParse(r.until).success){
      if(r.from>=r.until)reject(['rules',index],'Das Ende muss nach dem ersten Geltungstag liegen.')
      const previous=new Date(Date.parse(r.until+'T00:00:00Z')-86400000).toISOString().slice(0,10)
      if(!days.has(previous))reject(['rules',index],'Ein Prüffall für den letzten Geltungstag fehlt.')
    }
  }
})

export function parseProfile(input:unknown):CountryProfile{
  const result=countrySchema.safeParse(input)
  if(!result.success){
    const first=result.error.issues[0]
    const path=first.path.length?' · '+first.path.join('.'):''
    throw Error('Landesmodul'+path+' · '+(first.code==='custom'?first.message:'Format, Pflichtfelder und zulässige Angaben prüfen.'))
  }
  return result.data
}

// An update cannot reinterpret an earlier day. An open-ended rule already
// covers all future days. A planned change needs a finite end in the baseline.
export function checkUpgrade(before:CountryProfile,after:CountryProfile):void{
  const old=parseProfile(before),next=parseProfile(after)
  if(old.id!==next.id||old.country!==next.country)throw Error('Land und Modulkennung müssen übereinstimmen.')
  if(!newer(next.version,old.version))throw Error('Die Folgefassung muss neuer sein.')
  for(const key of ['name','prefix','timeZone','addressFormat','dateFormat','decimal'] as const)
    if(old[key]!==next[key])throw Error('Ein Wechsel darf das regionale Format nicht rückwirkend ändern.')
  if(next.maintenance.until<old.maintenance.until)throw Error('Die angekündigte Pflegefrist darf nicht verkürzt werden.')
  for(const [i,r] of old.rules.entries())
    if(JSON.stringify(r)!==JSON.stringify(next.rules[i]))throw Error('Eine bisherige Regel fehlt oder wurde rückwirkend geändert.')
  if(old.tests.some(t=>!next.tests.some(u=>u.day===t.day&&u.version===t.version&&u.code===t.code)))
    throw Error('Bisherige Prüffälle müssen erhalten bleiben.')
  if(old.version.split('.').slice(0,2).join('.')===next.version.split('.').slice(0,2).join('.')&&old.rules.length!==next.rules.length)
    throw Error('Eine reine Korrekturfassung darf keine neue Regel ergänzen.')
}

export function ruleFor(profile:CountryProfile,localDay:string):CountryRule{
  if(!day.safeParse(localDay).success)throw Error('Gültigen örtlichen Leistungstag angeben.')
  const r=findRule(profile,localDay)
  if(!r)throw Error('Für diesen Leistungstag liegt keine gültige Regel vor.')
  return r
}

export function regionAt(profile:CountryProfile,iso:string){
  if(!z.iso.datetime().safeParse(iso).success||!Number.isFinite(Date.parse(iso)))throw Error('Zeitpunkt in UTC angeben.')
  const dateTime=new Intl.DateTimeFormat('en-GB',{timeZone:profile.timeZone,calendar:'gregory',
    numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const values=Object.fromEntries(dateTime.formatToParts(new Date(iso)).map(p=>[p.type,p.value]))
  const localDay=[values.year,values.month,values.day].join('-')
  const date=profile.dateFormat==='DD.MM.YYYY'?[values.day,values.month,values.year].join('.'):localDay
  return {day:localDay,date,time:values.hour+':'+values.minute}
}

export function regionalId(profile:CountryProfile,digits:string){
  if(!/^[0-9]{1,12}$/.test(digits))throw Error('Für die regionale Testkennung eine bis zwölf Ziffern angeben.')
  return profile.prefix+'-'+digits
}
export function formatAddress(profile:CountryProfile,{street,house,postalCode,city}:Address){
  return profile.addressFormat==='street-first'
    ?street+' '+house+', '+postalCode+' '+city
    :house+' '+street+', '+city+' '+postalCode
}
export function formatNumber(profile:CountryProfile,value:number){
  if(!Number.isFinite(value)||Math.abs(value)>1e9||Number(value.toFixed(2))!==value)
    throw Error('Testwert mit höchstens zwei Nachkommastellen angeben.')
  return value.toFixed(2).replace('.',profile.decimal)
}
