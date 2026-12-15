import {incidentKinds,phaseLabels,processes,type PilotChange,type PilotEvent,type PilotPlan,type PilotState} from '../../shared/pilot'
import {registerRows,registerItems} from '../../shared/pilot-register'
import {checks,type Attestation} from '../../shared/acceptance'
import type {Build} from '../../shared/rehearsal'
import {formatTimestamp,padDate} from './common'

export type PilotReport=PilotState & {testOnly:true,generatedAt:string,issuedBy:string,format:'openhealth-pilot-v1'}

const labels:Record<PilotChange['kind']|'create',string>={
  create:'Simulation angelegt',plan:'Umfang geändert',register:'Prüfregister aktualisiert',start:'Simulation gestartet',
  backup:'Sicherung dokumentiert',daily:'Tagesabgleich erfasst',stop:'Simulation angehalten',resume:'Simulation wiederaufgenommen',
  close:'Simulation beendet',attest:'Abschlussprüfung dokumentiert',
}
export const accountName=(s:PilotState,id:string)=>s.accounts.find(u=>u.id===id)?.name ?? id
export function buildName(b:Build){
  return b.version+' · Schema '+b.schema+' · '+(b.demo?'Demo':'Reguläre Anmeldung')+' · '+(b.modules.join(', ')||'Keine aktiven Module')
}
function planLines(p:PilotPlan) {
  return ['Standort · '+p.site,'Zweck · '+p.purpose,'Erlaubte Testdaten · '+p.allowedData,'Rollen · '+p.roles,
    'Konten · '+p.team.join(', '),'Bestandsgrenze · '+p.capacity+' Personen',
    'Zeitraum · '+padDate(p.start)+' bis '+padDate(p.end),'Support · '+p.support,
    'Maximales Alter der Sicherung · '+p.backupMinutes+' Minuten','Ersatzverfahren · '+p.fallback,
    'Generalprobe · '+(p.rehearsalId || 'Nicht zugeordnet'),
    ...p.assignments.map(a=>processes[a.process]+' · '+a.place+' · '+a.owner),
    'Weitere Prozesse · '+p.existingSystem]
}

// The history is append-only. Preserve earlier evidence even if it has been replaced in the current register.
export function attestationLines(a:Attestation) {
  return [checks[a.id][0],(a.passed?'Bestätigt':'Klärung offen')+' · '+padDate(a.date),a.owner+' · Gegenprüfung '+a.reviewer,
    'Beleg · '+a.reference,a.note,
    ...(a.id==='recovery'?['Verlustfenster '+a.lossMinutes+' min · Wiederanlauf '+a.restartMinutes+' min']:[]),
    ...(a.until?['Wartung bis '+padDate(a.until)]:[])]
}

export function eventLines(event:PilotEvent):string[] {
  const d=event.detail as PilotChange & {plan?:PilotPlan}
  if (!d) return []
  if(event.action==='create' && d.plan) return planLines(d.plan)
  if(event.action==='stop' && 'reason' in d) return [incidentKinds[d.reason],d.note]
  switch(d.kind){
    case 'attest': return attestationLines(d.value)
    case 'plan': return planLines(d.value)
    case 'register': {
      const row=registerItems.findIndex(item=>item.id===d.value.id)
      return registerRows([d.value],d.value.date)[row] ?? [JSON.stringify(d)]
    }
    case 'daily': return [padDate(d.value.date)+' · '+processes[d.value.process]+' · '+(d.value.ok?'Abgeglichen':'Abweichung'),d.value.note]
    case 'backup': return ['Sicherungsstand · '+formatTimestamp(d.backupAt),d.evidence]
    case 'stop': return [incidentKinds[d.reason],d.note]
    case 'start': return ['Sicherungsstand · '+formatTimestamp(d.backupAt),'Entscheidung · '+d.decision]
    case 'resume': return ['Ursache und Abhilfe · '+d.cause,'Abgleich · '+d.reconciliation,'Nachtest · '+d.retest,
      'Sicherungsstand · '+formatTimestamp(d.backupAt),'Entscheidung · '+d.decision]
    case 'close': return ['Entscheidung · '+d.decision,'Übergabe · '+d.handover]
    default: return [JSON.stringify(d)]
  }
}
export function eventTitle(e:PilotEvent) {
  return 'Stand '+e.revision+' · '+(Object.hasOwn(labels,e.action)?labels[e.action as keyof typeof labels]:e.action)
}

const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function section(title:string,rows:string[][]) {
  return '<h2>'+escape(title)+'</h2>'+rows.map(([heading,...lines])=>
    '<article><b>'+escape(heading)+'</b>'+lines.map(l=>'<p>'+escape(l)+'</p>').join('')+'</article>').join('')
}

// Insert plain text into elements only. The saved file has no scripts or external resources.
export function printPilot(report:PilotReport) {
  const {run,current,blockers,due,today,assessment:a}=report
  const obs=a?.observation
  if(!run || report.format!=='openhealth-pilot-v1' || !report.testOnly) throw new Error('Das Protokoll ist unvollständig.')
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>OpenHealth · Pilotbetrieb</title>
    <style>body{margin:auto;padding:2em;max-width:780px;font:11pt/1.5 system-ui,sans-serif;color:#142942;overflow-wrap:anywhere}
    h2{font-size:15pt;break-after:avoid;margin:1.6em 0 .4em}p{white-space:pre-wrap;margin:.2em 0}
    article{padding:.8em 0;border-top:1px solid #ccd4e0;break-inside:avoid}
    h1{font-size:19pt}strong{color:#804000}@page{size:A4;margin:18mm}@media print{body{padding:0}}</style></head>
    <body><strong>OpenHealth · Simulation mit Testdaten · Keine Freigabe für echte Daten</strong><h1>`+
    escape(run.plan.site)+'</h1>'+
    section('Pilotbetrieb',[[phaseLabels[run.phase]+' · Stand '+run.revision,
      'Durchlauf · '+run.id,'Angelegt · '+run.createdAt+' · '+run.ownerId,'Geändert · '+run.updatedAt,
      'Ausgabe · '+report.generatedAt+' · '+report.issuedBy,'Software bei Ausgabe · '+buildName(current),
      ...(run.build?['Software bei Start · '+buildName(run.build)]:[]),
      ...(run.rehearsalRevision?['Stand der Generalprobe beim Start · '+run.rehearsalRevision]:[]),
      ...(run.teamDigest?['Prüfsumme der Teamkonfiguration · '+run.teamDigest]:[]),
      ...(run.closed?['Beendet · '+run.closed]:[]),
      ...(run.started?['Gestartet · '+run.started]:[]),...(run.backupAt?['Sicherungsstand · '+run.backupAt]:[]),
      ...(run.deadline?['Sicherungsgrenze · '+run.deadline]:[])],
      ['Prüfung am '+padDate(today),'Aktueller Bestand · '+report.patients+' Personen',
       ...(blockers.length?blockers:['Keine offenen Sperrgründe gemeldet'])]])+
    section('Umfang und Zuständigkeit',[['Vereinbarung',...planLines(run.plan)],
      ['Aktuelle Kontenzuordnung',...run.plan.team.map(id=>accountName(report,id)+' · '+id)]])+
    (a?section('Abschlussprüfung 1.0',[[a.scope,a.exclusions,'Nur Simulation · keine Freigabe für echte Daten',
      'Beobachtung · '+(obs?.from?obs.from+' bis '+obs.to:'Keine zusammenhängende Beobachtung'),
      (obs?.days??0)+' / '+a.targets.days+' Tage · '+(obs?.series??0)+' / '+a.targets.series+' Serien',
      'Zeitziele · Verlustfenster '+a.lossLimit+' min · Wiederanlauf '+a.targets.restartMinutes+' min'],
      ['Offene Punkte · '+a.blockers.length,...a.blockers],
      ...a.evidence.map(e=>e.value?attestationLines(e.value):[checks[e.id][0],e.issue])]):'')+
    section('Prüfregister',registerRows(run.register,today))+
    section('Tagesabgleich',[
      ...run.days.map(d=>[padDate(d.date)+' · '+processes[d.process]+' · '+(d.ok?'Abgeglichen':'Abweichung'),d.note]),
      [due.length?'Noch zu prüfen':'Kein Abgleich fällig',...due.map(d=>padDate(d.date)+' · '+processes[d.process])]])+
    section('Vorfälle',run.incidents.length?run.incidents.map(i=>[incidentKinds[i.kind],i.at+' · '+i.actor,i.note]):[['Kein Vorfall erfasst']])+
    section('Entscheidungen und frühere Fassungen',run.events.map(e=>[eventTitle(e),e.at+' · '+e.actor,...eventLines(e)]))+
    '</body></html>'
}
