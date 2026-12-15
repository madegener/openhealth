import {z} from 'zod'
import {calendarDate,plusDays} from '../shared/dates.js'
import {incidentKinds,processes,type PilotPlan,type PilotChange} from '../shared/pilot.js'
import {checkIds,type Attestation} from '../shared/acceptance.js'
import {identifier} from './helpers.js'
import {registerEntry} from './pilot-register.js'

const text=(max=1000)=>z.string().trim().min(1).max(max).regex(/^[^\0]*$/)
const processKey=z.enum(Object.keys(processes) as [keyof typeof processes])
const unique=(values:string[])=>new Set(values).size===values.length
const plan=z.strictObject({
  site:text(120),purpose:text(),allowedData:text(),roles:text(),
  team:z.array(identifier).min(1).max(100).refine(unique,{error:'Ein Konto ist mehrfach ausgewählt.'}),
  capacity:z.int().min(1).max(10000),existingSystem:text(),
  assignments:z.array(z.strictObject({process:processKey,place:text(200),owner:text(120)}))
    .min(1).max(Object.keys(processes).length).refine(a=>unique(a.map(p=>p.process)),{error:'Je Ablauf ist genau eine Dokumentationsstelle erlaubt.'}),
  support:text(),fallback:text(),start:z.iso.date(),end:z.iso.date(),
  backupMinutes:z.int().min(1).max(1440),rehearsalId:z.union([identifier,z.literal('')])
}).refine(p=>p.start<=p.end && p.start>='2000-01-01' && p.end<='9998-12-31' && p.end<=plusDays(p.start,92),
  {error:'Zeitraum prüfen. Die Simulation umfasst höchstens 93 Kalendertage.'}) satisfies z.ZodType<PilotPlan>

export const pilotCreation=z.strictObject({synthetic:z.literal(true),plan})
export const pilotRevision=z.strictObject({revision:z.int().positive()})
const revision=pilotRevision.shape.revision
const backupAt=z.iso.datetime()
export const incident=z.strictObject({
  reason:z.enum(Object.keys(incidentKinds) as [keyof typeof incidentKinds]).refine(r=>r!=='recovery'),note:text()
})
const minutes=z.int().min(0).max(525600)
const attestation=z.strictObject({
  id:z.enum(checkIds),passed:z.boolean(),owner:text(120),reviewer:text(120),reference:text(240),note:text(),
  date:z.iso.date().refine(d=>d<=calendarDate()),lossMinutes:minutes.optional(),
  restartMinutes:minutes.optional(),until:z.iso.date().optional()
}).refine(a=>a.owner.normalize('NFKC').toLowerCase()!==a.reviewer.normalize('NFKC').toLowerCase(),
  {error:'Für die Gegenprüfung eine zweite Person eintragen.'})
  .refine(a=>a.id==='recovery'?a.lossMinutes!==undefined && a.restartMinutes!==undefined:
    a.lossMinutes===undefined && a.restartMinutes===undefined,{error:'Verlustfenster und Wiederanlauf in Minuten angeben.'})
  .refine(a=>a.id==='support'?!!a.until && a.until>=a.date:!a.until,{error:'Laufzeit der Wartung prüfen.'}) satisfies z.ZodType<Attestation>

export const pilotChange=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('plan'),revision,value:plan}),
  z.strictObject({kind:z.literal('attest'),revision,value:attestation}),
  z.strictObject({kind:z.literal('register'),revision,value:registerEntry}),
  z.strictObject({kind:z.literal('start'),revision,decision:text(),backupAt}),
  z.strictObject({kind:z.literal('backup'),revision,backupAt,evidence:text()}),
  z.strictObject({kind:z.literal('daily'),revision,value:z.strictObject({
    date:z.iso.date().refine(day=>day<=calendarDate(),{error:'Der Abgleich liegt in der Zukunft.'}),
    process:processKey,note:text(),ok:z.boolean()
  })}),
  incident.extend({kind:z.literal('stop'),revision}),
  z.strictObject({kind:z.literal('resume'),revision,cause:text(),reconciliation:text(),retest:text(),decision:text(),backupAt}),
  z.strictObject({kind:z.literal('close'),revision,decision:text(),handover:text()})
]) satisfies z.ZodType<PilotChange & {revision:number}>
