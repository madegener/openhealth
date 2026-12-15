import type {Observation,Assessment,Attestation} from './acceptance.js'
import type {RegisterEntry} from './pilot-register.js'
import type {Build,RunSummary} from './rehearsal.js'

export const processes={patients:'Stammdaten',calendar:'Termine',records:'Dokumentation',documents:'Dokumente',therapy:'Behandlungsserien',tasks:'Aufgaben'}
export type Process=keyof typeof processes
export type Assignment={process:Process,place:string,owner:string}
export type PilotPlan={
  site:string,purpose:string,allowedData:string,roles:string,team:string[],capacity:number,
  existingSystem:string,assignments:Assignment[],support:string,fallback:string,
  start:string,end:string,backupMinutes:number,rehearsalId:string
}
export type PilotPhase='draft'|'active'|'paused'|'closed'
export const phaseLabels={draft:'In Vorbereitung',active:'Simulation läuft',paused:'Angehalten',closed:'Beendet'}
export const incidentKinds={identity:'Falsche Zuordnung',access:'Fremdzugriff',loss:'Ungeklärter Verlust',records:'Unzuverlässige Dokumentation',backup:'Sicherungsgrenze überschritten',duplicate:'Ungeklärte Doppeldokumentation',recovery:'Wiederherstellung',other:'Sonstiger Vorfall'}
export type IncidentKind=keyof typeof incidentKinds
export type PilotIncident={id:string,kind:IncidentKind,note:string,at:string,actor:string}
export type Daily={date:string,process:Process,note:string,ok:boolean}
export type PilotEvent={at:string,actor:string,action:string,revision:number,detail:unknown}
export type PilotData={
  plan:PilotPlan,register:RegisterEntry[],days:Daily[],events:PilotEvent[],incidents:PilotIncident[],
  observation?:Observation,build?:Build,started?:string,deadline?:string,backupAt?:string,teamDigest?:string,rehearsalRevision?:number,closed?:string
}
export type PilotRun=PilotData & {id:string,revision:number,phase:PilotPhase,ownerId:string,createdAt:string,updatedAt:string}
export type PilotSummary={id:string,site:string,phase:PilotPhase,createdAt:string}
export type PilotState={
  run:PilotRun|null,runs:PilotSummary[],rehearsals:RunSummary[],
  assessment?:Assessment,current:Build,today:string,blockers:string[],due: {date:string,process:Process}[],
  patients:number,accounts:{id:string,name:string,roles:string[]}[]
}
export type PilotChange=
 | {kind:'attest',value:Attestation}
 | {kind:'plan',value:PilotPlan}
 | {kind:'register',value:RegisterEntry}
 | {kind:'start',decision:string,backupAt:string}
 | {kind:'backup',backupAt:string,evidence:string}
 | {kind:'daily',value:Daily}
 | {kind:'stop',reason:IncidentKind,note:string}
 | {kind:'resume',cause:string,reconciliation:string,retest:string,decision:string,backupAt:string}
 | {kind:'close',decision:string,handover:string}
export type PilotStatus={id:string,phase:'active'|'paused',revision:number,deadline?:string}|null

