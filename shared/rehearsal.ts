import {devices,reviewed,type Observation,type PracticeCase} from './workshop.js'

export const days = [
  'Vorbereitung und Feldzuordnung','Übernahme und Abgleich','Ausstieg und Rückweg',
  'Stoßzeit am Empfang','Arbeitsplatzwechsel','Alltag der Pilotrollen',
  'Tastatur und Vergrößerung','Netz und Wiederanlauf','Unabhängige Prüfung','Entscheidung und offene Punkte',
]
export type Checkpoint = {id:string,day:number,title:string,expect:string,role:string}
const point = (day:number,id:string,role:string,title:string,expect:string):Checkpoint=>({day,id,role,title,expect})
const routines:Record<string,string[]> = {
  Empfang:['Ähnliche Namen nach Geburtsdatum trennen','Person aufnehmen und Dubletten prüfen','Termin mit Raum buchen','Termin verschieben und Konflikt prüfen','Absage und Ersatz erfassen'],
  Behandlung:['Zuständige Akte öffnen','Verordnung und Termine prüfen','Sitzung mit Nachweis dokumentieren','Nachtrag erfassen','Aufgaben an die Vertretung übergeben'],
  Vertretung:['Mit eigenem Konto anmelden','Freigegebene Akte finden','Grenze des Zugriffs prüfen','Sitzung dokumentieren','Arbeitsplatz sperren'],
  Praxisleitung:['Teamrechte prüfen','Vertretung befristen','Freigabe entziehen','Serienübersicht prüfen','Protokoll auf Integrität prüfen'],
  Technik:['Kontenstatus prüfen','Betriebsübersicht lesen','Alarm auslösen und quittieren','Letzte Sicherung prüfen','Wiederanlauf am Ersatzgerät prüfen'],
}
export const checkpoints:Checkpoint[]=[
  point(1,'setup','Leitung','Voraussetzungen bis 0.5','Standort, Verantwortliche, Geräte, Testdaten, Zugangswege, Zeitziele, Sicherung und früheren Rückweg bestätigen.'),
  point(1,'mapping','IT','Feldzuordnung und Verluste','Quellversion, Feldliste, Ziel und bekannte Verluste mit dem bisherigen System abgleichen. Nur synthetischen Export verwenden.'),
  point(2,'preview','Empfang','Treffer und Rückstellungen','Je Quellkennung Zuordnung oder begründete Rückstellung prüfen. Dubletten nicht automatisch verbinden.'),
  point(2,'transfer','IT','Vorher und nachher vergleichen','Bestände, Serienverweise und Originalprüfsummen abgleichen. Keine ungeklärte Differenz.'),
  point(2,'repeat','IT','Zweiten Import prüfen','Identische Quelle erneut übernehmen. Keine zusätzlichen Fälle oder Dateien.'),
  point(3,'exit','IT','Vollständigen Ausstieg prüfen','Paket mit unabhängigem Leser öffnen. Beleg, Referenzen, Historie, Dateien und Prüfsummen abgleichen.'),
  point(3,'return','Leitung','Rückkehr zum führenden Verfahren','Übernahme in das bisherige Testverfahren und vollständige Lesbarkeit nachweisen. Nur eine führende Stelle je Vorgang.'),
  point(4,'rush','Empfang','Zwei Arbeitsplätze, ähnliche Namen','Identität über Geburtsdatum prüfen. Gleichzeitige Änderungen, Doppelbuchung und spontanen Raumwechsel ohne Verwechslung bearbeiten.'),
  point(4,'load','IT','Spitzenlast messen','Vereinbarte Datenmenge, parallele Sitzungen, Wartezeiten und Fehlerrate auf der Zielhardware messen.'),
  ...['Sperren','Abmelden','Benutzer wechseln'].map((title,i)=>point(5,'lock'+i,'Team',title,'Bei offener Akte und Entwurf mit zweitem Tab, Browser-Zurück und Wiederaufruf prüfen. Keine Inhalte der vorigen Sitzung sichtbar.')),
  ...Object.entries(routines).flatMap(([role,steps],r)=>steps.map((title,i)=>point(6,'role'+r+'-'+i,role,title,'Eigenständig ohne Anleitung am vorgesehenen Arbeitsplatz abschließen. Dauer und Hindernisse dokumentieren.'))),
  point(7,'keys','Team','Bedienung ohne Maus','Alle Rollenaufgaben mit Tastatur wiederholen. Fokus, Reihenfolge, Dialoge und Rückkehr kontrollieren.'),
  point(7,'zoom','Team','Vergrößerung und Tablet','Auf den Zielgeräten bei 200 % und in beiden Tablet-Ausrichtungen prüfen. Keine unerreichbaren Aktionen.'),
  point(8,'offline','IT','Internet unterbrechen','Mit lokalem DNS und Keycloak neu anmelden. Aufnahme, Termin und Dokumentation im lokalen Netz durchführen.'),
  point(8,'outage','Team','Serverausfall und Wiederanlauf','Abschottung, Alarm, Papierverfahren und Wiederanlauf am Ersatzgerät üben. Messwerte und Abgleich durch zwei Personen festhalten.'),
  point(9,'technical','Externe Technik','Technische Prüfung','Unabhängigen Bericht mit Version und Geltungsbereich zuordnen. Alle Befunde und Nachtests erfassen.'),
  point(9,'clinical','Externe Fachprüfung','Fachliche Prüfung','Fallabläufe und Ausschlüsse extern prüfen. Unabhängigen Bericht, Befunde und Nachtests zuordnen.'),
  ...['Aufnahme, Behandlung und Suche','Support und Hosting','Dokumentation und Einsicht','Betrieb und Vorfälle','Kern, Fachmodule und KI','Bereitstellung und Wartung','Heilmittel, Abrechnung und TI'].map((title,i)=>
    point(10,'register'+i,'Prüfregister',title,'Kapitel 09 und Prüfregister abgleichen. Quelle mit Fassung, Zweck, Geltungsgrund oder Ausnahme, Nachweis und nächsten Prüfanlass vermerken.')),
  point(10,'review','Leitung','Abschluss mit der Praxisleitung','Umfang, Restrisiken, Verantwortlichkeiten und offene Punkte bewerten. Entscheidung zur weiteren Erprobung protokollieren.'),
]
export const severities = {critical:'Kritisch',high:'Hoch',medium:'Mittel',low:'Gering'}
export const outcome = {passed:'Bestanden',failed:'Nicht bestanden',pending:'Klärung offen'}
export const reconciliation = {pending:'Ungeklärt',present:'Bereits vorhanden',entered:'Nachgetragen'}
export type Profile = {site:string,devices:string,source:string,lead:string,risks:string}
export type Evidence = {id:string,result:keyof typeof outcome,owner:string,date:string,note:string}
export type Finding = {observed?:Observation,id:string,title:string,severity:keyof typeof severities,owner:string,plan:string,retest:string,date:string}
export type Paper = {id:string,number:string,area:string,owner:string,reviewer:string,result:keyof typeof reconciliation,note:string}
export type Build = {version:string,schema:number,demo:boolean,modules:string[]}
export type Superseded = {revision:number,changedAt:string,changedBy:string,previous:Change}
export type RecordData = {cases?:PracticeCase[],profile:Profile,build:Build,results:Evidence[],findings:Finding[],paper:Paper[],history?:Superseded[]}
export type RehearsalRun = RecordData & {id:string,revision:number,createdAt:string,updatedAt:string,ownerId:string}
export type RunSummary = Pick<RehearsalRun,'id'|'createdAt'|'revision'> & {site:string}
export type RunState = {current:Build,runs:RunSummary[],run:RehearsalRun|null}
export type Change = {kind:'result',value:Evidence}|{kind:'finding',value:Finding}|{kind:'paper',value:Paper}|{kind:'profile',value:Profile}

export function sameBuild(a:Build,b:Build) {
  return a.version===b.version && a.schema===b.schema && a.demo===b.demo &&
    a.modules.length===b.modules.length && a.modules.every((m,i)=>m===b.modules[i])
}

export function evaluate(run:RecordData,current:Build) {
  const blockers:string[]=[]
  if(run.cases?.length) for(const [device,label] of Object.entries(devices)){
    const item=run.cases.find(c=>c.device===device)
    if(!item || !reviewed(item)) blockers.push('Praxisablauf · '+label+' noch offen oder seit Bestätigung verändert')
  }
  const passed=checkpoints.filter(p=>run.results.some(r=>r.id===p.id && r.result==='passed')).length
  const failed=run.results.filter(r=>r.result==='failed').length
  const pending=checkpoints.length-passed-failed
  if (current.demo || run.build.demo) blockers.push('Vereinfachte Demo-Anmeldung')
  if (!sameBuild(run.build,current)) blockers.push('Software oder aktive Module seit Beginn verändert')
  if (pending) blockers.push(pending+' Prüfpunkte offen')
  if (failed) blockers.push(failed+' Prüfungen nicht bestanden')
  if (!run.paper.length) blockers.push('Papierverfahren noch nicht geübt')
  const unclear=run.paper.filter(row=>row.result==='pending').length
  if (unclear) blockers.push(unclear+' ungeklärte Papierpositionen')
  const open=run.findings.filter(f=>!f.date || !f.retest)
  if (open.length) blockers.push(open.length+' Befunde ohne erfolgreichen Nachtest')
  if (!run.profile.risks) blockers.push('Bewertung der Restrisiken fehlt')
  return {passed,failed,pending,blockers,open:open.length,
    decision:blockers.length?'Testbetrieb fortsetzen':'Separate Pilotentscheidung erforderlich'}
}
