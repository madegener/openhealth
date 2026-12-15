import {z} from 'zod'
export const groups={storage:'Datenträger',clock:'Systemzeit',services:'Dienste',network:'Netz und Zertifikate',backup:'Sicherung',other:'Weitere Prüfung'}
export const steps={
  inventory:'Geräte, Paketstände, Verträge und Wartung geprüft',
  keys:'Getrennte Verwahrung und Zugang zur zweiten Kopie geprüft',
  restore:'Wiederherstellung auf getrenntem Ziel geprüft',
  sources:'Jüngste unabhängige Sperrliste abgeglichen und Archiv gelesen',
  accounts:'Alte Konten und Sitzungen entzogen, neue Technik ohne Aktenzugriff geprüft',
  host:'Serverzugänge, Fernwartung und externe Konten separat geprüft',
  resume:'Serie, Ersatztermin und Abschluss abgeglichen',
  exit:'Erneute Rücksicherung und unabhängige Lesbarkeit des Exports geprüft',
}
export const fields={
  devices:'Geräte und Standorte',packages:'Paketstände und Ablage',sources:'Modulquellen und Sperrlisten',
  contracts:'Verträge und Pflegeende',custody:'Verantwortliche für die getrennte Verwahrung',
  outstanding:'Offene Wartung, fehlende Unterlagen und Hilfe',access:'Verbliebene Zugänge und Maßnahmen',
}
export const audience={internal:'Interne Technik',partner:'Beauftragter IT-Dienst',vendor:'Softwarebetreuung'}
const ids=<T extends Record<string,string>>(obj:T)=>Object.keys(obj) as [keyof T & string,...(keyof T & string)[]]
const groupList=z.array(z.enum(ids(groups))).max(6).refine(a=>a.length===new Set(a).size)
const stamp=z.iso.datetime({precision:0}).refine(value=>value>='2000' && Date.parse(value)<=Date.now())
const seconds=z.int().nonnegative().max(2147483647)
export const hostReport=z.strictObject({
  format:z.literal('openhealth-maintenance/1'),mode:z.enum(['test','practice']),project:z.string().regex(/^[0-9a-f]{64}$/),checkedAt:stamp,
  warnings:groupList,errors:groupList,lastRunOk:z.boolean(),replica:z.boolean(),backupAt:stamp.nullable(),
  restore:z.strictObject({snapshotAt:stamp,restoredAt:stamp,elapsedSeconds:seconds,ageAtStartSeconds:seconds})
    .refine(r=>r.snapshotAt<=r.restoredAt).nullable(),
}).refine(r=>!!r.backupAt || (!r.lastRunOk && !r.replica))
export const plan=z.strictObject({
  details:z.record(z.enum(ids(fields)),z.string().trim().max(800)),
  checked:z.array(z.enum(ids(steps))).max(8).refine(a=>new Set(a).size===a.length),
  outageMinutes:z.int().min(1).max(10080).nullable(),lossMinutes:z.int().min(0).max(10080).nullable(),
})
export type Plan=z.infer<typeof plan>
export type HostReport=z.infer<typeof hostReport>
export type Recipient=keyof typeof audience
export type Diagnostic={format:'openhealth-support/1',version:string,recipient:Recipient,mode:HostReport['mode'],
  warnings:HostReport['warnings'],errors:HostReport['errors'],lastRunOk:boolean,replica:boolean,restoreChecked:boolean}
export type Maintenance={revision:number,report:HostReport|null,plan:Plan}
export const initialPlan:Plan={details:{devices:'',packages:'',sources:'',contracts:'',custody:'',outstanding:'',access:''},
  checked:[],outageMinutes:null,lossMinutes:null}
