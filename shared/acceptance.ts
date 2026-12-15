import type {PilotRun} from './pilot.js'
import {sameBuild,type Build} from './rehearsal.js'
import {calendarDate,plusDays} from './dates.js'

export const targets={days:28,series:30,lossMinutes:60,restartMinutes:240}
export const scope10='Lokale Physiotherapie · Verordnung, Termine, Sitzungen, Nachweise, Bericht und Abschluss im vereinbarten Umfang'
export const exclusions10='Ausgeschlossen bleiben Echtbetrieb, vollständiger PVS-Ersatz, Abrechnung, TI, KI und ungeprüfte Erweiterungen.'
export const checks={
  team:['Ergebnis mit dem Team besprochen','Rückmeldung aller beteiligten Rollen und Konten im gemeinsamen Abschlussprotokoll belegen.'],
  differences:['Daten abgeglichen','Vorfälle, Nachträge und Differenzen zum führenden Verfahren nachprüfen. Offene Abweichungen ausdrücklich vermerken.'],
  recovery:['Wiederanlauf erneut gemessen','Am Ersatzgerät Sicherungsstand, Ausfallzeit und erste nutzbare Anmeldung festhalten. Auf volle Minuten aufrunden.'],
  handbook:['Handbuch an zweitem Standort geprüft','Eine zweite Person installiert und restauriert ausschließlich nach Handbuch. Standort, Handbuchstand und benötigte Hilfe festhalten.'],
  extension:['Unabhängiges Fachmodul erprobt','Eine externe Person erstellt ein weiteres Fachmodul mit dem SDK. Rechte, Import und Stilllegung ohne Kernänderung prüfen.'],
  support:['Wartung vereinbart','Verantwortung, Budget, Laufzeit, Vertretung, Reaktionszeiten und getestete vertrauliche Meldestelle belegen.'],
  return:['Umfang und Rückweg geprüft','Ausschlüsse, Paketprüfung, Export, Rücknahme und Übergabe an das bisherige Verfahren dokumentieren.'],
  review:['Externe Prüfungen abgeschlossen','Technischen und fachlichen Bericht, Datenschutzprüfung, Nachtests und Bewertung offener Risiken zuordnen.'],
} as const
export type Check=keyof typeof checks
export const checkIds=Object.keys(checks) as Check[]
export type Attestation={
  id:Check,passed:boolean,owner:string,reviewer:string,date:string,reference:string,note:string,
  lossMinutes?:number,restartMinutes?:number,until?:string
}
export type Observation={from:string|null,to:string,days:number,series:number,unresolved:boolean}
export type Assessment={
  testOnly:true,productionAllowed:false,scope:string,exclusions:string,
  observation:Observation|null,targets:typeof targets,lossLimit:number,
  evidence:{id:Check,value?:Attestation,issue:string}[],blockers:string[]
}

// A stop ends a continuous interval. A successful resumption starts a new one.
// Count only reconciled Berlin calendar dates, including weekends and DST changes.
export function observationPeriod(run:PilotRun,to:string) {
  const last=[...run.events].reverse().find(e=>['start','stop','resume'].includes(e.action))
  const unresolved=last?.action==='stop' || run.phase==='paused'
  const from=run.started && last && !unresolved ? last.action==='start'?run.started:last.at : null
  let days=0
  if(from && from<=to){
    const done=new Set(run.days.filter(d=>d.ok).map(d=>d.date+'/'+d.process))
    const end=[run.plan.end,calendarDate(new Date(to))].sort()[0]
    for(let d=calendarDate(new Date(from));d<=end;d=plusDays(d,1)){
      if(!run.plan.assignments.every(a=>done.has(d+'/'+a.process))) break
      days++
    }
  }
  return {from,to,days,unresolved}
}

export function assess(run:PilotRun,observation:Observation|null,current:Build,today:string,issues:string[],due:number):Assessment {
  const blockers=[...issues]
  const lossLimit=Math.min(targets.lossMinutes,run.plan.backupMinutes)
  if(run.phase!=='closed') blockers.push('Simulation abschließen und Übergabe dokumentieren.')
  if(!run.started || !run.build) blockers.push('Kein beobachteter Start.')
  else if(!sameBuild(run.build,current)) blockers.push('Auswertung gehört zu einem anderen Softwarestand.')
  if(!run.build?.modules.some(m=>m.startsWith('physiotherapy@')) ||
    !['therapy','calendar'].every(p=>run.plan.assignments.some(a=>a.process===p)))
    blockers.push('Physiotherapie mit Behandlungsserien und Terminen fehlt im beobachteten Umfang.')
  if(!observation && run.closed) blockers.push('Kein Abschlussbefund für diese Simulation vorhanden.')
  if(observation?.unresolved) blockers.push('Stopp ohne geprüfte Wiederaufnahme.')
  if(due || run.days.some(d=>!d.ok)) blockers.push('Tagesabgleiche oder Abweichungen sind offen.')
  if((observation?.days??0)<targets.days) blockers.push('Weniger als 28 aufeinanderfolgende abgeglichene Kalendertage.')
  if((observation?.series??0)<targets.series) blockers.push('Weniger als 30 bestätigte Serienabschlüsse im Beobachtungszeitraum.')
  const evidence=checkIds.map(id=>{
    const value=[...run.events].reverse().find(e=>e.action==='attest' && (e.detail as {value:Attestation}).value.id===id)?.detail as {value:Attestation}|undefined
    const a=value?.value
    let issue=''
    if(!a) issue='Beleg fehlt'
    else if(!a.passed) issue='Klärung offen'
    else if(id==='recovery' && !(a.lossMinutes!<=lossLimit && a.restartMinutes!<=targets.restartMinutes)) issue='Zeitziele verfehlt'
    else if(id==='support' && !(a.until && a.until>=today)) issue='Wartung abgelaufen'
    if(issue) blockers.push(checks[id][0]+' · '+issue)
    return {id,value:a,issue}
  })
  return {testOnly:true,productionAllowed:false,scope:scope10,exclusions:exclusions10,observation,targets,lossLimit,evidence,
    blockers:[...new Set(blockers)]}
}
