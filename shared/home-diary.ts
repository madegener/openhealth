// SPDX-License-Identifier: AGPL-3.0-only
// Personal calendar dates are local dates. UTC arithmetic here only counts whole days.
import {z} from 'zod'

export function shiftDay(day:string,steps:number) {
  const d=new Date(day+'T00:00:00Z')
  d.setUTCDate(d.getUTCDate()+steps)
  return d.toISOString().slice(0,10)
}
export function weekOf(day:string) {
  const weekday=new Date(day+'T00:00:00Z').getUTCDay()
  return shiftDay(day,-((weekday+6)%7))
}
const pad=(n:number)=>String(n).padStart(2,'0')
export const localDay=(now:Date)=>[now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-')
export const localTime=(now:Date)=>pad(now.getHours())+':'+pad(now.getMinutes())

const day=z.iso.date().refine(value=>value>='0001-01-01' && value<='9999-12-26')
const oneLine=(length:number)=>z.string().min(1).max(length).refine(t=>
  t===t.trim() && !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(t))
const entry=z.strictObject({
  day,status:z.enum(['practised','pause','unknown']),
  note:z.string().max(800).refine(t=>!/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(t.replace(/\r?\n/g,''))),
  plan:z.uuid().optional(),
}).refine(e=>e.status!=='unknown'||!!e.note.trim(),'Bitte eine Notiz oder einen Tagesstatus eintragen.')
const goal=z.strictObject({week:day.refine(d=>day.safeParse(d).success && weekOf(d)===d),text:oneLine(180)})
const reminder=z.strictObject({time:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),paused:z.boolean()})

export const units=['Schritte','min','km'] as const
const stamp=z.string().regex(/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/)
  .refine(s=>day.safeParse(s.slice(0,10)).success && !s.endsWith('-00:00') && Number.isFinite(Date.parse(s)))
const fields={time:stamp,unit:z.enum(units),value:z.number().nonnegative().max(100_000_000)}
const stepCount=(s:{unit:string,value:number})=>s.unit!=='Schritte'||Number.isInteger(s.value)
const reading=z.strictObject({...fields,source:oneLine(80),origin:z.enum(['file','manual'])})
  .refine(stepCount).refine(m=>m.origin==='file'||m.source==='Von Hand')
const motion=z.strictObject({
  format:z.literal('openhealth-motion-v1'),synthetic:z.literal(true),source:oneLine(80),
  samples:z.array(z.strictObject(fields).refine(stepCount)).min(1).max(1500),
})
export type Measurement=z.infer<typeof reading>
export type DiaryEntry=z.infer<typeof entry>
export function readingKey(m:Measurement) {
  return JSON.stringify([m.origin,m.source.normalize('NFC'),Date.parse(m.time),m.unit])
}
function unique<T>(items:T[],key:(item:T)=>string) {
  return items.length===new Set(items.map(key)).size
}
export const diarySchema=z.strictObject({
  entries:z.array(entry).max(3660),
  goals:z.array(goal).max(530),
  reminder:reminder.optional(),
  measurements:z.array(reading).max(10000),
  deviceEnabled:z.boolean(),
  intelligenceEnabled:z.boolean(),
}).refine(d=>unique(d.entries,e=>e.day)&&unique(d.goals,g=>g.week)&&unique(d.measurements,readingKey),
  'Doppelte Einträge, Wochenziele oder Messungen.')
export type DiaryState=z.infer<typeof diarySchema>
export function emptyDiary():DiaryState {
  return {entries:[],goals:[],measurements:[],deviceEnabled:false,intelligenceEnabled:false}
}
export function validateDiary(diary:DiaryState,plans:string[]) {
  if(!diarySchema.safeParse(diary).success) throw new Error('Das Tagebuch enthält unzulässige oder doppelte Einträge.')
  if(diary.entries.some(e=>e.plan&&!plans.includes(e.plan)))
    throw new Error('Die verknüpfte Planfassung fehlt in der Mappe.')
}
export function updateEntry(diary:DiaryState,input:DiaryEntry):DiaryState {
  const parsed=entry.safeParse(input)
  if(!parsed.success) throw new Error('Ein Datum und einen Status oder eine kurze Notiz eintragen.')
  const entries=[...diary.entries.filter(e=>e.day!==input.day),parsed.data]
  if(entries.length>3660) throw new Error('Die Mappe enthält bereits 3660 Einträge.')
  return {...diary,entries}
}
export function diaryWeek(diary:DiaryState,date:string){
  const first=weekOf(day.parse(date))
  const entries=new Map(diary.entries.map(e=>[e.day,e]))
  return Array.from({length:7},(_,i)=>{
    const date=shiftDay(first,i)
    return {day:date,entry:entries.get(date)}
  })
}
export function statusGroups(week:ReturnType<typeof diaryWeek>){
  const result:{practised:string[],pause:string[],missing:string[],unknown:string[]}={practised:[],pause:[],missing:[],unknown:[]}
  for(const d of week) result[d.entry?.status??'missing'].push(d.day)
  return result
}
export function dueReminder(diary:DiaryState,now:Date) {
  const r=diary.reminder
  if(!r||r.paused||localTime(now)<r.time)return false
  return !diary.entries.some(e=>e.day===localDay(now))
}

export type Review={measurement:Measurement,status:'new'|'duplicate'|'conflict'}
// The archive names several metrics identically inside each JSON row.
// Verify the steps filename and require the user to confirm the unit and timezone.
export const exampleFitbit=[
  {dateTime:'11/26/26 17:10:00',value:'53'},
  {dateTime:'11/26/26 17:11:00',value:'12'},
  {dateTime:'11/27/26 08:04:00',value:'0'},
]
const fitbitSample=z.strictObject({
  dateTime:z.string().regex(/^\d\d\/\d\d\/\d\d (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/),
  value:z.string().regex(/^\d{1,8}$/),
})
export type StepArchive=Map<string,{time:string,value:number}[]>
export function readFitbitSteps(name:string,input:unknown):StepArchive {
  if(!/^steps-\d{4}-\d\d-\d\d\.json$/i.test(name)
    ||!day.safeParse(name.slice(6,16)).success||!Array.isArray(input)||!input.length||input.length>50000)
    throw new Error('Nur einzelne Schrittdateien mit Namen steps-JJJJ-MM-TT.json und bis zu 50.000 Messungen einlesen.')
  const result:StepArchive=new Map()
  for(const sample of input){
    const checked=fitbitSample.safeParse(sample)
    if(!checked.success)throw new Error('Schrittdatei prüfen. Nur die beiden Textfelder dateTime und value sind erlaubt.')
    const {dateTime:t,value}=checked.data
    const d='20'+t.slice(6,8)+'-'+t.slice(0,2)+'-'+t.slice(3,5)
    if(!day.safeParse(d).success)throw new Error('Das Messdatum ist ungültig.')
    const measurements=result.get(d)??[]
    if(measurements.length>=1500)throw new Error('Höchstens 1.500 Schrittwerte pro Tag einlesen.')
    measurements.push({time:d+'T'+t.slice(9),value:Number(value)})
    result.set(d,measurements)
  }
  return result
}
export function fitbitSelection(archive:StepArchive,day:string,offset:string,confirmed:boolean){
  const data=archive.get(day)
  if(!confirmed||!data?.length||! /^(?:Z|[+-]\d\d:\d\d)$/.test(offset)||!stamp.safeParse(data[0].time+offset).success)
    throw new Error('Tag, UTC-Abstand und Testdaten bestätigen.')
  return {format:'openhealth-motion-v1',synthetic:true,source:'Fitbit · Schrittarchiv',
    samples:data.map(m=>({time:m.time+offset,unit:'Schritte',value:m.value}))}
}
export function reviewMeasurements(diary:DiaryState,input:unknown):Review[]{
  if(!diary.deviceEnabled) throw new Error('Bitte zuerst den Dateiimport aktivieren.')
  const parsed=motion.safeParse(input)
  if(!parsed.success) throw new Error('Messdatei prüfen. Quelle, Zeit mit Zeitzone, Einheit und Wert sind erforderlich.')
  const samples:Measurement[]=parsed.data.samples.map(s=>({...s,origin:'file',source:parsed.data.source}))
  const existing=new Map(diary.measurements.map(m=>[readingKey(m),m.value]))
  const conflicts=new Set<string>()
  const values=new Map(existing)
  for(const sample of samples){
    const key=readingKey(sample)
    if(values.has(key)&&values.get(key)!==sample.value) conflicts.add(key)
    values.set(key,sample.value)
  }
  return samples.map(measurement=>{
    const key=readingKey(measurement)
    const status=conflicts.has(key)?'conflict':existing.has(key)?'duplicate':'new'
    existing.set(key,measurement.value)
    return {measurement,status}
  })
}
export function importReadings(diary:DiaryState,input:unknown,indices:number[]):DiaryState{
  const review=reviewMeasurements(diary,input)
  if(!indices.length || new Set(indices).size!==indices.length || indices.some(i=>!Number.isInteger(i)||review[i]?.status!=='new'))
    throw new Error('Neue Messungen einzeln auswählen und erneut prüfen.')
  if(indices.length+diary.measurements.length>10000) throw new Error('Die Mappe fasst höchstens 10.000 Messwerte.')
  return {...diary,measurements:[...diary.measurements,...indices.map(i=>review[i].measurement)]}
}
export function manualReading(diary:DiaryState,input:{time:string,unit:string,value:number}):DiaryState{
  const result=reading.safeParse({...input,origin:'manual',source:'Von Hand'})
  if(!result.success) throw new Error('Zeit, Zeitzone und Messwert prüfen. Für Schritte eine ganze Zahl eintragen.')
  if(diary.measurements.length>=10000) throw new Error('Die Mappe enthält bereits 10.000 Messwerte.')
  if(diary.measurements.some(m=>readingKey(m)===readingKey(result.data)))
    throw new Error('Zu dieser Zeit und Einheit ist bereits ein eigener Wert vorhanden.')
  return {...diary,measurements:[...diary.measurements,result.data]}
}

export const exampleMeasurements={format:'openhealth-motion-v1',synthetic:true,source:'Uhr Nord',samples:[
  {time:'2026-11-27T18:30:00+01:00',value:4215,unit:'Schritte'},
  {time:'2026-11-26T17:10:00+01:00',value:3238,unit:'Schritte'},
]}
export function exampleDiary(plans:{old:string,plan:string}):DiaryState{
  return diarySchema.parse({
    ...emptyDiary(),
    goals:[{week:'2026-11-23',text:'Die Übungen in meinen Arbeitstag einbauen'}],
    entries:[
      {day:'2026-11-23',status:'practised',plan:plans.old,note:'Die Mittagspause passte gut.'},
      {day:'2026-11-24',status:'practised',plan:plans.old,note:'Heute vor der Arbeit.'},
      {day:'2026-11-25',status:'pause',note:''},
      {day:'2026-11-26',status:'practised',plan:plans.plan,note:'Bei der Arbeit lag die neue Übungskarte am Schreibtisch.'},
      {day:'2026-11-28',status:'practised',plan:plans.plan,note:'Am Wochenende hatte ich mehr Zeit.'},
    ],
    measurements:[
      {...exampleMeasurements.samples[0],source:exampleMeasurements.source,origin:'file'},
      {time:'2026-11-23T12:15:00+01:00',value:8,unit:'min',source:'Von Hand',origin:'manual'},
    ],
  })
}
