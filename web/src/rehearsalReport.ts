import {devices,priorities,reviewed,steps,stepIds,type Observation} from '../../shared/workshop'
import {type RehearsalRun,type Build,type Checkpoint,type evaluate,
  type outcome,type reconciliation,type severities} from '../../shared/rehearsal'

export type Protocol=ReturnType<typeof evaluate> & {
  run:RehearsalRun,generatedAt:string,current:Build,days:string[],checkpoints:Checkpoint[],
  outcome:typeof outcome,severities:typeof severities,reconciliation:typeof reconciliation,
}
const escapeText=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const list=(values:string[])=>values.map(v=>'<p>'+escapeText(v)+'</p>').join('')
function section(name:string,rows:string[][]) {
  return '<h2>'+escapeText(name)+'</h2>'+rows.map(([title,...lines])=>
    '<article><b>'+escapeText(title)+'</b>'+list(lines)+'</article>').join('')
}

// No active content, external resources or user-controlled markup in the printable file.
export function printable(report:Protocol){
  const {run,current,days,checkpoints,outcome,severities,reconciliation}=report
  const p=run.profile
  const details=(o:Observation)=>[devices[o.device]+' · '+steps[o.step][0]+' · '+o.occurrences+' ×','Erwartet · '+o.expected]
  const build=(b:Build)=>b.version+' · Schema '+b.schema+' · '+(b.demo?'Demo':'Praxiskonfiguration')+' · '+(b.modules.join(', ')||'Keine aktiven Module')
  const rows=days.map((day,i)=>section('Tag '+(i+1)+' · '+day,checkpoints.filter(c=>c.day===i+1).map(c=>{
    const r=run.results.find(v=>v.id===c.id)
    return [c.role+' · '+c.title+' · '+(r?outcome[r.result]:'Offen'),c.expect,...(r?[r.date+' · '+r.owner+' · '+r.note]:[])]
  })))
  return '<!doctype html><html lang="de"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>OpenHealth · Generalprobe</title>'+
    '<style>body{margin:auto;padding:2em;max-width:780px;font:11pt/1.5 system-ui,sans-serif;color:#142942;overflow-wrap:anywhere}'+
    'h2{font-size:15pt;break-after:avoid;margin:1.6em 0 .4em}p{white-space:pre-wrap;margin:.2em 0}article{padding:.8em 0;border-top:1px solid #ccd4e0;break-inside:avoid}'+
    'h1{font-size:19pt}strong{color:#804000}@page{size:A4;margin:18mm}@media print{body{padding:0}}</style></head>'+
    '<body><strong>OpenHealth · Generalprobe · Nur Testbetrieb</strong><h1>'+escapeText(p.site)+'</h1>'+
    list(['Ausgabe '+report.generatedAt+' · Stand '+run.revision,'Durchlauf '+run.id+' · Beginn '+run.createdAt,
      'Leitung · '+p.lead,'Quelle · '+p.source,'Geräte · '+p.devices,'Bei Beginn · '+build(run.build),'Bei Ausgabe · '+build(current)])+
    section('Auswertung',[[report.decision,report.passed+' von '+checkpoints.length+' bestanden',...report.blockers],['Restrisiken',p.risks||'Bewertung offen']])+
    (run.cases?.length?section('Praxisablauf · Physiotherapie',run.cases.map(item=>[
      devices[item.device]+' · '+item.observer+' · '+(reviewed(item)?'Bestätigt':item.review?'Erneut prüfen':'Offen'),
      'Beginn '+item.startedAt,item.live?item.live.confirmed+' von 6 bestätigt':'Abgleich nicht verfügbar',
      ...stepIds.map(s=>steps[s][0]+' · '+(item.live?.checks[s]?'Erfüllt':'Offen')),
      ...(item.review?[...item.previous ?? [],item.review].map(r=>r.at+' · '+r.minutes+' Minuten · '+r.actions+' Aktionen · Bestätigung durch '+r.by):[])
    ])):'')+
    (priorities(run.findings).length?section('Häufigste Abweichungen für den Nachtest',
      priorities(run.findings).map(f=>[f.title,...details(f.observed),f.owner+' · '+f.plan,f.date?f.date+' · '+f.retest:'Nachtest offen'])):'')+
    section('Befunde und Nachtests',run.findings.length?run.findings.map(f=>[severities[f.severity]+' · '+f.title,f.owner+' · '+f.plan,
      ...(f.observed?details(f.observed):[]),f.date?f.date+' · '+f.retest:'Nachtest offen']):[['Keine Befunde erfasst']])+
    section('Papierabgleich',run.paper.length?run.paper.map(x=>[x.number+' · '+x.area+' · '+reconciliation[x.result],
      x.owner+' · '+(x.reviewer||'Zweitprüfung offen'),x.note]):[['Kein Blatt erfasst']])+
    rows.join('')+
    section('Frühere Einträge',run.history?.length?run.history.map(({previous,revision,changedAt,changedBy})=>{
      const heading='Stand '+revision+' · ersetzt am '+changedAt+' · Konto '+changedBy
      switch(previous.kind) {
        case 'result': {
          const v=previous.value
          return [heading,checkpoints.find(c=>c.id===v.id)?.title ?? v.id,outcome[v.result]+' · '+v.date+' · '+v.owner,v.note]
        }
        case 'finding': {
          const v=previous.value
          return [heading,severities[v.severity]+' · '+v.title+' · '+v.owner,v.plan,v.date?v.date+' · '+v.retest:'Nachtest offen']
        }
        case 'paper': {
          const v=previous.value
          return [heading,v.number+' · '+v.area+' · '+reconciliation[v.result],v.owner+' · '+(v.reviewer||'Zweitprüfung offen'),v.note]
        }
        case 'profile':return [heading,'Leitung · '+previous.value.lead,'Restrisiken · '+(previous.value.risks||'Bewertung offen')]
      }
    }):[['Keine früheren Einträge']])+
    section('Gemeinsame Auswertung',[['Nur für die Übung. Die Entscheidung über einen Pilotbetrieb erfolgt separat.',
      'Nächste Schritte und Termin ___________________________________','Ort, Datum und Praxisleitung __________________________________',
      'Fachprüfung _____________________   Technik ___________________']])+'</body></html>'
}
