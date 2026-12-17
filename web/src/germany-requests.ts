// SPDX-License-Identifier: AGPL-3.0-only
import hmv from '../../modules/hmv/manifest.json'
import practice from '../../modules/general-practice/manifest.json'
import physio from '../../modules/physiotherapy/manifest.json'
import {preflight,section,type Folder} from '../../shared/germany-lab'
import {extraFields,prerequisites,type ReviewPoint} from '../../shared/germany-review'

const texts:Record<Exclude<ReviewPoint,'S3'>,[string,string]>={
  R2:['HZV-Vertragspartner und Herstellerbetreuung',
    'Bitte bestätigen Sie den anwendbaren Vertrag einschließlich Region, Kasse und Quartal. Welche AKA-Fassung, HPM-Version und Schnittstellen gelten? Bitte benennen Sie Zugang, Prüffälle, Testumgebung, Abnahmekriterien, Fristen, Listung und die Schritte zur schriftlichen Freigabe je Build.'],
  I2:['KIG · Konformitätsbewertung',
    'Bitte bestätigen Sie Systemkategorie, ID, Stufe, maßgebliche ePA-Spezifikation und Suite für beide Aktensysteme. Welche Testprofile, Portalvorgänge, Uploadfristen, Erklärungen und Nachweise sind erforderlich? Bitte benennen Sie das Verfahren bei einem Releasewechsel.'],
  B2:['Abrechnungspartner und Datenannahmestelle',
    'Bitte bestätigen Sie für den ausgewählten Weg Absenderberechtigung, Kostenträgerdatei, Empfänger-IK, Transport, Schlüssel, Annahmeformat und Belegzuordnung. Welche Testdaten, Quittungen, Korrektur- und Ausfallwege sind vorgesehen? Bitte grenzen Sie die Zuständigkeit bei Ablehnungen und Doppelübermittlung ab.'],
  M2:['Regulatorische Prüfung',
    'Bitte prüfen Sie je Funktion Herstellerrolle, Zweck, Anwender, Wirkweise, Probenbezug und Abgrenzung. Begründen Sie die Qualifikation vor der Klassifizierung. Prüfen Sie alle anwendbaren Regeln, Auswirkungen, Wechselwirkungen und die strengste einschlägige Klasse.'],
  M3:['Qualitätsleitung und fachliche Bewertung',
    'Bitte ordnen Sie jeder Gefährdung die Kontrolle, den Wirksamkeitsnachweis und die Restrisikobewertung zu. Prüfen Sie Nutzen-Risiko-Verhältnis, Datenqualität und Lücken, technische Dokumentation, Qualitätsmanagement, Verfahrenswahl sowie Zuständigkeit und Einbindung einer Benannten Stelle.'],
  M4:['Hersteller und Betreiber',
    'Bitte dokumentieren Sie Erklärung, Kennzeichnung, Registrierung, Rückverfolgbarkeit, Gebrauchsinformation und Übergabe je Version. Wer prüft Rückmeldungen, Trendberichte, Sicherheitsmaßnahmen, Vigilanz, Nachverfolgung und Wirksamkeit? Bitte Eskalation einschließlich Stellvertretung und Erreichbarkeit erproben.'],
  M7:['Studienleitung und DiGA-Verantwortliche',
    'Bitte prüfen Sie DiGA-Eignung, vorgesehenen Antragsweg, Versorgungseffekt, Zielpopulation, Vergleich, Fallzahlbegründung, Endpunkt, Verzerrungsrisiken und Analyseplan. Bitte legen Sie Register, Bericht, Veröffentlichung, Zertifikate, Antragsunterlagen, Änderungen und Folgepflichten vor.'],
}

export function requests(folder:Folder,id:ReviewPoint){
  const row=folder.entries[id]
  const {issues,notes,roles,missing}=preflight(folder,id)
  const draft=row.review
  function letter(recipient:string,body:string,details:string[],suffix=''){
    const name=id+suffix
    return {name,text:[
      'OpenHealth · '+name+' · Interner Entwurf mit synthetischen Angaben',
      'Keine Einreichung oder Entscheidung. Vor Verwendung Daten, Zuständigkeit und Anlagen unabhängig prüfen.',
      '', 'An '+recipient, 'Betreff · '+section(id).title, 'Zielbuild · '+folder.build, 'Prüftag · '+folder.day,
      '',body,'',...details,'',
      'Bitte nennen Sie Geltungsbereich, Fassung, Auflagen, Termine, offene Fragen und die zuständige Stelle.',
      'Antwort / Aktenzeichen __________________________','Prüfperson / Datum / Unterschrift __________________________',
    ].join('\n')+'\n'}
  }
  if(id==='S3'){
    // Use an explicit allowlist to keep the opposite delivery and response out of each request.
    return (['therapy','medical'] as const).map(key=>{
      const therapy=key==='therapy'
      const modules=therapy?[physio]:[practice,hmv]
      return letter('das KIG · Systemzuordnung',
        'Bitte beurteilen Sie diese Variante schriftlich. Ist sie als HVS, PVS oder anders einzuordnen? Welche Anforderungs-IDs, ePA-Funktionen, Pflichtschnittstellen, Stufen und Termine gelten? Welche Änderungen würden eine Neubewertung auslösen?',
        ['Geplanter Leistungsumfang · '+(row.values[key]||'offen'),
          'Muster 13 · '+(draft?.fields[key+'Scope']||'offen'),
          'Lieferung · '+(draft?.fields[key+'Release']||'offen'),'Vorgang · '+(draft?.fields[key+'Ref']||'offen'),
          'Referenzmodule aus dem Quellstand. Tatsächliche Installation, Rollen und deaktivierte Funktionen separat beilegen.',
          ...modules.flatMap(m=>['- '+m.name+' '+m.version+' ('+m.id+') · '+m.description,
            '  Formulare · '+m.forms.map(f=>f.name).join(', '),'  Berechtigungen · '+m.permissions.join(', ')])],
        therapy?'-Therapie':'-Arzt')
    })
  }
  const lines=(p:ReviewPoint)=>[
    ...Object.entries(section(p).fields).map(([k,f])=>f.label+' · '+(folder.entries[p].values[k]||'offen')),
    ...Object.entries(extraFields[p]).map(([k,f])=>f.label+' · '+(folder.entries[p].review?.fields[k]||'offen')),
  ]
  const [recipient,body]=texts[id]
  return [letter(recipient,body,[
    ...lines(id),...(prerequisites[id]??[]).map(p=>'Bezugsakte · '+p+' · '+section(p).title),
    ...(id==='M3'||id==='M4'?['','Einordnung M2',...lines('M2')]:[]),
    ...(draft?.risks??[]).flatMap((risk,i)=>['','Risiko '+(i+1)+' · '+risk.hazard,'Maßnahme · '+risk.control,
      'Test · '+risk.test+' · '+risk.result,'Restrisiko · '+risk.residual+' · '+risk.owner]),
    '','Lokale Vorprüfung',...notes,...issues.map(s=>'Offen · '+s),
    ...missing.map(s=>'Fehlender Testbeleg · '+s),
    ...(draft?.proofs??[]).map(p=>roles[p.role]+' · SHA-256 '+p.sha256),
    'Extern offen · '+section(id).external,
  ])]
}
