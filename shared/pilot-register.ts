export type RegisterItem = {id:string, title:string, group:'review'|'start', guide:string}

// These are questions for the team. No source, exception or finding is pre-approved.
export const registerItems:RegisterItem[] = [
  {id:'privacy', group:'review', title:'Aufnahme, Behandlung und Suche',
    guide:'Datenwege, Zwecke, Zugriffsmodell, Betroffenenrechte und Löschung prüfen. Die Entscheidung zur Datenschutz-Folgenabschätzung begründen.'},
  {id:'support', group:'review', title:'Support und Hosting',
    guide:'Wer erhält Zugriff, zu welchem Zweck und auf welcher Grundlage? Rollen der Dienstleister, Vertraulichkeit und Verträge prüfen.'},
  {id:'records', group:'review', title:'Dokumentation und Einsicht',
    guide:'Verfahren für Korrekturen, Fristen, Sperren, Auskunft und Kopien einschließlich Angaben Dritter prüfen.'},
  {id:'operations', group:'review', title:'Betrieb und Vorfälle',
    guide:'Geräteschutz, Zugänge, Meldewege, Sicherung und Wiederanlauf mit den Zielen für den Standort abgleichen.'},
  {id:'product', group:'review', title:'Kern, Fachmodule und KI',
    guide:'Zweckbestimmung und Kombination der Funktionen, Einstufung, Rollen und Schulungsbedarf prüfen. KI bleibt in der Probe ausgeschaltet.'},
  {id:'distribution', group:'review', title:'Bereitstellung und Wartung',
    guide:'Anwendbarkeit, Übergangsfristen, technische Folgen und Wartungszuständigkeiten für diese Bereitstellung klären.'},
  {id:'billing', group:'review', title:'Heilmittel, Abrechnung und TI',
    guide:'Eingesetzte Verfahren und ausgeschlossene Funktionen trennen. Vorhandene Nachweise und noch erforderliche Abnahmen benennen.'},
  {id:'review', group:'start', title:'Fachprüfung und Datenschutz',
    guide:'Abschluss beider Prüfungen und der nötigen Nachweise belegen. Hohe und kritische Risiken einzeln bis zum erfolgreichen Nachtest verfolgen.'},
  {id:'devices', group:'start', title:'Übung auf den vorgesehenen Geräten',
    guide:'Sperrung, Ausfall, Nachtrag, Sicherung und Wiederanlauf mit Team, Vertretung und IT auf den vorgesehenen Geräten dokumentieren.'},
  {id:'transfer', group:'start', title:'Rückweg und Zugriffsrechte',
    guide:'Vollständigen Export, geprüfte Übernahme und Rückkehr zum bisherigen Verfahren belegen. Für jedes ausgewählte Konto die benötigten Rechte abgleichen.'},
  {id:'isolation', group:'start', title:'Getrennte Installation und Ausschlüsse',
    guide:'Trennung vom Demosystem und Ausschluss von Demo-Zugängen und Testfällen für einen künftigen Echtbetrieb prüfen. KI, ungeprüfte Erweiterungen, TI-Versand und direkte Kassenabrechnung bleiben deaktiviert.'},
]

export const registerDecisions = {open:'Klärung offen', verified:'Nachgewiesen', exception:'Begründete Ausnahme'}
export const registerLimits = {feature:200, purpose:500, source:500, version:120, basis:1000, owner:100, reviewer:100, evidence:1000, next:350}
export type RegisterEntry = Record<keyof typeof registerLimits,string> & {
  id:string
  decision:keyof typeof registerDecisions
  date:string
  reviewBy:string
}

export function registerStatus(item:RegisterItem,entry:RegisterEntry|undefined,today:string) {
  if (!entry) return 'Nachweis fehlt'
  if (!Object.hasOwn(registerDecisions,entry.decision) ||
      Object.keys(registerLimits).some(k=>!entry[k as keyof typeof registerLimits]?.trim()))
    return 'Nachweis unvollständig'
  if (entry.decision==='exception' && item.group==='start') return 'Ausnahme ausgeschlossen'
  if (entry.decision==='open') return registerDecisions.open
  if (entry.date>today) return 'Prüfdatum liegt in der Zukunft'
  if (entry.reviewBy && entry.reviewBy<today) return 'Erneute Prüfung fällig'
  return null
}

export function registerBlockers(entries:RegisterEntry[],today:string):string[] {
  const issues:string[]=[]
  for (const item of registerItems) {
    const matches=entries.filter(e=>e.id===item.id)
    const reason=matches.length>1 ? 'Mehrdeutige Einträge' : registerStatus(item,matches[0],today)
    if (reason) issues.push(item.title+' · '+reason)
  }
  if (entries.some(e=>!registerItems.some(item=>item.id===e.id))) issues.push('Unbekannter Eintrag im Prüfregister')
  return issues
}

// Plain text only. Consumers must escape at the HTML boundary.
export function registerRows(entries:RegisterEntry[],today:string):string[][] {
  return registerItems.map(item=>{
    const e=entries.find(entry=>entry.id===item.id)
    const state=registerStatus(item,e,today)
    if (!e) return [item.title+' · '+state,item.guide]
    return [item.title+' · '+(state ?? registerDecisions[e.decision]),
      'Funktion · '+e.feature,'Zweck · '+e.purpose,'Quelle · '+e.source+' · Fassung '+e.version,
      registerDecisions[e.decision]+' · '+e.basis,'Verantwortlich · '+e.owner,
      'Prüfung · '+e.reviewer+' · '+e.date,'Nachweis · '+e.evidence,
      'Nächster Prüfanlass · '+e.next,...(e.reviewBy?['Gültig bis einschließlich '+e.reviewBy]:[])]
  })
}
