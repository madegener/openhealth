// SPDX-License-Identifier: AGPL-3.0-only
// Internal scenarios only. A matching digest does not authenticate a document.
import {z} from 'zod'
import {plusDays,plusMonths} from './dates.js'
import type {Folder,Point} from './germany-lab.js'
import {replay} from './germany-flow.js'

export function quarter(day:string){
  z.iso.date().parse(day)
  return day.slice(0,4)+'-Q'+Math.ceil(Number(day.slice(5,7))/3)
}

export const reviewPoints=['R2','I2','S3','B2','M2','M3','M4','M7'] as const
export type ReviewPoint=typeof reviewPoints[number]
export function hasReview(id:Point):id is ReviewPoint{return reviewPoints.some(p=>p===id)}

const raw=z.string().max(240).regex(/^[^\u0000-\u001f\u007f]*$/)
export const riskSchema=z.strictObject({hazard:raw,control:raw,test:raw,result:z.enum(['','Bestanden','Fehler']),owner:raw,residual:raw})
export const reviewSchema=z.strictObject({
  fields:z.record(z.string(),raw),
  risks:z.array(riskSchema).max(25),
  proofs:z.array(z.strictObject({role:raw,sha256:z.string().regex(/^[a-f0-9]{64}$/)})).max(12),
  scope:z.string().max(120000).optional(),
})
export type Review=z.infer<typeof reviewSchema>
type Values=Record<string,string>
type Field={label:string,example:string,options?:string[],date?:boolean}
const text=(label:string,example:string):Field=>({label,example})
const date=(label:string,example:string):Field=>({label,example,date:true})
const select=(label:string,...options:string[]):Field=>({label,options,example:options[0]})

export const suites:Record<string,{from:string,until?:string}>={
  '2.0.3':{from:'2026-11-02',until:'2026-11-20'},
  '2.0.4':{from:'2026-11-10',until:'2026-11-30'},
  '2.0.5':{from:'2026-11-23'},
  '2.0.6':{from:'2026-12-07'},
}
export function formats302(day:string) {
  z.iso.date().parse(day)
  if(day<'2026-01-01')return []
  if(day<'2027-02-01')return ['21']
  return day<'2027-05-01'?['21','22']:['22']
}

const consequences={
  'Übrige diagnostische oder therapeutische Entscheidung':'IIa',
  'Schwerwiegende Verschlechterung oder chirurgischer Eingriff':'IIb',
  'Tod oder irreversible Verschlechterung':'III',
  'Keine solche Entscheidung':'I',
}
const monitoring={
  'Keine physiologische Überwachung':'I',
  'Physiologische Prozesse':'IIa',
  'Vitale Parameter mit unmittelbarer Gefahr bei Änderung':'IIb',
}
const classes=['I','IIa','IIb','III']
export function rule11(effect:keyof typeof consequences,monitor:keyof typeof monitoring){
  return classes[Math.max(classes.indexOf(consequences[effect]),classes.indexOf(monitoring[monitor]))]
}
const times={
  'Schwerwiegende Gefahr für die öffentliche Gesundheit':2,
  'Tod oder unvorhergesehene schwerwiegende Verschlechterung':10,
  'Sonstiges meldepflichtiges schwerwiegendes Vorkommnis':15,
}
export const extraFields:Record<ReviewPoint,Record<string,Field>>={
  R2:{
    partner:text('Ansprechpartner beim Vertragspartner','TEST-Vertragspartner'),
    aka:text('Anforderungskatalog · Quartal','2026-Q4'),
    hpmQuarter:text('Geprüfter HPM-Stand · Quartal','2026-Q4'),
    tested:date('Partnertest am','2026-12-10'),
    outcome:select('Partnertest im Szenario','Bestanden','Fehler','Ausstehend'),
  },
  I2:{
    testedA:date('Lauf A · ePA 3.1.3','2026-12-08'),testedB:date('Lauf B · ePA 3.1.3','2026-12-09'),
    buildA:text('Build A','TEST-10.0.0-alpha.1'),buildB:text('Build B','TEST-10.0.0-alpha.1'),
    upload:date('Titus-Eingang am','2026-12-10'),
    checked:date('Suitengültigkeit abgeglichen am','2026-12-10'),
    issued:date('Zertifikat im Szenario vom','2026-12-15'),
  },
  S3:{
    therapyScope:select('Therapieprofil · Muster 13','Nur übernehmen','Auch ausstellen'),
    medicalScope:select('Ärztliches Profil · Muster 13','Ausstellen','Nur übernehmen'),
    therapyRelease:text('Auslieferungs-ID Therapie','TEST-HVS-01'),
    medicalRelease:text('Auslieferungs-ID ärztlich','TEST-PVS-01'),
    therapyRef:text('Vorgang Therapie','TEST-H-01'),medicalRef:text('Vorgang ärztlich','TEST-P-01'),
  },
  B2:{
    received:date('Datenannahme am','2026-12-17'),
    format:select('Technische Anlage 1','21','22'),keys:select('Technische Anlage 3','21','22'),
    payer:text('Test-Kostenträger-IK','000000004'),paper:text('Weg der Urbelege','TEST-Belegstelle'),
    mandate:select('Auftrag im Szenario','Eigene Abgabe','Abgabe durch Rechenzentrum'),
    receipt:text('Zuordnung der Rückmeldung','TEST-Annahmestelle 1'),
  },
  M2:{
    product:select('Vorab geprüfte Zweckbestimmung','Medizinprodukt nach MDR','In-vitro-Diagnostikum','Abgrenzung erforderlich'),
    effect:select('MDR · Entscheidungsfolgen',...Object.keys(consequences),'Nicht anwendbar'),
    monitor:select('MDR · Überwachung',...Object.keys(monitoring),'Nicht anwendbar'),
    grade:select('Klassenvorschlag','IIa','I','IIb','III','A','B','C','D','Offen'),
    other:select('Weitere einschlägige Regeln','Geprüft, kein höheres Ergebnis','Höhere Klasse begründet','Ungeklärt'),
  },
  M3:{
    feature:select('Funktion laut M2','Muster 13','Laborimport','Physiotherapie'),
    report:select('Bewertungsweg','Klinische Bewertung','Leistungsbewertung'),
    evidence:text('Datengrundlage zur Zweckbestimmung','TEST-Auswertung 01'),
    route:select('Beteiligung im Prüfplan','Benannte Stelle vorgesehen','Ausschluss begründet','Ungeklärt'),
    review:text('Prüfung des Gesamtrestrisikos','TEST-QM-01'),
  },
  M4:{
    previous:date('Letzter Sicherheitsbericht im MDR-Test','2026-01-01'),
    incident:select('Vigilanzübung nach MDR',...Object.keys(times)),
    known:date('Kenntnis am','2026-12-15'),sent:date('Testmeldung am','2026-12-15'),
    authority:text('Meldestelle und Vertretung','TEST-Vigilanzdienst'),
  },
  M7:{
    register:text('Öffentliche Register-ID','TEST-DR-001'),
    group:text('Interventionsgruppe','TEST-Anwendung'),
    control:text('Kontrollgruppe','TEST-Vergleich'),
    start:date('Studienbeginn','2025-01-01'),end:date('Studienabschluss','2025-12-31'),
    publication:select('Vollständige Ergebnisse','Geplant','Veröffentlicht','Schutzgründe prüfen'),
    published:date('Geplanter oder tatsächlicher Termin','2026-12-20'),
    privacyUntil:date('Datenschutzbeleg gültig bis','2027-06-30'),
    securityUntil:date('Sicherheitsbeleg gültig bis','2027-05-30'),
  },
}

export function reviewExample(id:ReviewPoint):Review {
  return {fields:Object.fromEntries(Object.entries(extraFields[id]).map(([k,f])=>[k,f.example])),
    risks:id==='M3'?[{hazard:'TEST-Verwechslung',control:'Abgleich der Test-ID',test:'TEST-01',
      result:'Bestanden',owner:'TEST-QM',residual:'TEST-Beurteilung 01'}]:[],proofs:[]}
}

function proofLabels(id:ReviewPoint,v:Values,x:Values):Values {
  switch(id){
    case 'R2':return {contract:'Vertragsanlage',catalog:'AKA und HPM-Stand',test:'Partnertest',partner:'Herstellerfreigabe'}
    case 'I2':return {suite:'Releasestand',systemA:'Testbericht A',systemB:'Testbericht B',titus:'Titus-Eingang',notice:'KIG-Bescheid'}
    case 'S3':return {therapy:'Lieferumfang Therapie',medical:'Lieferumfang ärztlich',hvs:'Auskunft Therapie',pvs:'Auskunft ärztlich'}
    case 'B2':return {agreement:v.route==='Direkt'?'Direktvereinbarung':'Abrechnungsauftrag',target:'Empfänger und IK',
      channel:'Zugang und Transport',paper:'Beleglauf',response:'Annahmetest und Rückmeldung'}
    case 'M2':return {purpose:'Zweckbestimmung',classification:'Einordnung und Regelbegründung',review:'Unabhängige Prüfung'}
    case 'M3':return {risks:'Risikoakte und Tests',report:x.report||'Bewertungsbericht',qm:'Qualitätsakte',
      route:'Verfahrenswahl und Beteiligung',file:'Technische Dokumentation'}
    case 'M4':return {declaration:'Erklärung und Kennzeichnung',registry:'Registrierung oder Begründung',
      handover:'Übergabeprotokoll',pms:'Überwachungsplan und Berichte',vigilance:'Meldeübung'}
    case 'M7':return {study:'Studienprotokoll und Register',result:'Auswertung und Veröffentlichung',
      privacy:'Datenschutz',security:'Sicherheit',application:'Antrag und Folgepflichten'}
  }
}

function normalized(value:string){return value.trim().normalize('NFKC').toLowerCase()}
function check(id:ReviewPoint,folder:Folder,v:Values,x:Values,risks:Review['risks'],issues:string[],notes:string[]){
  const {day,build,entries}=folder
  const m2=entries.M2
  const grade=m2.review?.fields.grade
  const reject=(condition:boolean,message:string)=>{if(condition)issues.push(message)}
  switch(id){
    case 'R2':{
      const period=quarter(day)
      reject(['region','fund','contract','from','until'].some(k=>v[k]!==entries.R1.values[k]),'Vertrag, Kasse, Region und Laufzeit mit R1 abgleichen.')
      reject(x.aka!==period||x.hpmQuarter!==period,'Für die HPM-Übung beide Stände im Zielquartal '+period+' dokumentieren.')
      reject(x.tested<v.from||x.tested>day||x.outcome!=='Bestanden','Erfolgreichen Test innerhalb der Vertragslaufzeit bis zum Prüftag belegen.')
      notes.push('Partnerprofil für '+v.fund+' · '+v.region+' · '+period+'. Ausnahmen und Vorabtests einzeln mit dem Partner klären.')
      break
    }
    case 'I2':{
      const suite=Object.hasOwn(suites,v.suite)?suites[v.suite]:undefined
      if(!suite){issues.push('Unbekannter Suitenstand. Aktuelle KIG-Vorgaben prüfen.');break}
      reject(normalized(v.systemA)===normalized(v.systemB),'Aktensysteme eindeutig unterscheiden.')
      reject(x.buildA!==build||x.buildB!==build,'Beide Testläufe müssen zum Zielbuild passen.')
      reject([x.testedA,x.testedB,x.upload].some(d=>d<suite.from||!!suite.until&&d>suite.until),
        'Läufe und Eingang müssen im Releasefenster ab '+suite.from+(suite.until?' bis '+suite.until:'')+' liegen.')
      reject(x.upload<x.testedA||x.upload<x.testedB||x.issued<x.upload||x.issued>day,'Reihenfolge der Läufe, des Eingangs und des Zertifikats prüfen.')
      reject(x.checked<x.upload||x.checked>day,'Den Releasestand für den Eingang bis zum Prüftag abgleichen.')
      if(!suite.until)notes.push('Kein Enddatum im Quellenstand. Gültigkeit für beide Läufe und den Eingang beim KIG nachprüfen.')
      const renewal=plusMonths(x.issued,18)
      notes.push('Stufe 3 · 18 Monate ab Ausstellung am '+renewal+' erreicht. Maßgeblich ist der Bescheid.')
      reject(day>=renewal,'Erneuerung oder abweichende Frist im Bescheid prüfen.')
      break
    }
    case 'S3':{
      reject(x.therapyScope!=='Nur übernehmen'||x.medicalScope!=='Ausstellen','Mischprofile separat klären. Die beiden Musteranfragen setzen getrennte Umfänge voraus.')
      for(const [a,b] of [[x.therapyRelease,x.medicalRelease],[x.therapyRef,x.medicalRef],[v.hvs,v.pvs],[v.therapy,v.medical]])
        reject(normalized(a)===normalized(b),'Lieferungen, Vorgänge und Antworten getrennt führen.')
      break
    }
    case 'B2':{
      const formats=formats302(x.received)
      notes.push('Annahme am '+x.received+' · Anlagen 1 und 3 · '+(formats.join(' oder ')||'außerhalb des Modellzeitraums')+'.')
      reject(!formats.includes(x.format)||!formats.includes(x.keys)||x.keys!==x.format,'Für diesen Test ein gemeinsames gültiges Versionspaar wählen.')
      reject(x.received<v.from||x.received>v.until||x.received>day,'Datenannahme außerhalb der Vereinbarung oder nach dem Prüftag.')
      reject(!/^\d{9}$/.test(x.payer),'Neunstellige Kostenträger-IK prüfen.')
      reject((x.mandate==='Eigene Abgabe')!==(v.route==='Direkt'),'Auftrag und Abgabeweg widersprechen sich.')
      reject(replay('B2',entries.B2.events).phase!=='accepted','Annahmetest bis zur fachlichen Annahme simulieren.')
      break
    }
    case 'M2':{
      const path=x.product==='Medizinprodukt nach MDR'?'MDR':x.product==='In-vitro-Diagnostikum'?'IVDR':'Abgrenzung'
      reject(path!==v.regime,'Zweckbestimmung und gewählter Pfad widersprechen sich.')
      reject(x.other==='Ungeklärt','Weitere Regeln und Wechselwirkungen prüfen.')
      if(path==='MDR'){
        if(x.effect==='Nicht anwendbar'||x.monitor==='Nicht anwendbar'){issues.push('Beide Zweige von Regel 11 prüfen.');break}
        const suggested=rule11(x.effect as keyof typeof consequences,x.monitor as keyof typeof monitoring)
        notes.push('Nur bei vorab bestätigter MDR-Qualifikation · Regel 11 isoliert ergibt im Modell '+suggested+'. Andere Regeln separat prüfen.')
        reject(x.other==='Höhere Klasse begründet'?classes.indexOf(x.grade)<=classes.indexOf(suggested):x.grade!==suggested,
          'Klassenvorschlag und Begründung mit dem Ergebnis von Regel 11 abgleichen.')
      }else{
        reject(x.effect!=='Nicht anwendbar'||x.monitor!=='Nicht anwendbar','MDR-Regel 11 außerhalb des MDR-Pfads ausnehmen.')
        if(path==='IVDR')reject(!['A','B','C','D'].includes(x.grade),'IVDR-Klasse A bis D separat begründen.')
        else issues.push('Abgrenzung vor der Klassenwahl abschließen.')
      }
      break
    }
    case 'M3':{
      const ivd=m2.values.regime==='IVDR'
      reject(x.feature!==m2.values.feature||ivd!==(x.report==='Leistungsbewertung'),'Funktion und Bewertungsweg mit M2 abgleichen.')
      reject(x.route==='Ungeklärt'||x.route==='Ausschluss begründet'&&grade!==(ivd?'A':'I'),'Beteiligung einer Benannten Stelle gesondert klären.')
      reject(!risks.length,'Mindestens eine Risikokette erfassen.')
      const tests=new Set<string>()
      for(const [i,r] of risks.entries()){
        const test=normalized(r.test)
        reject(Object.values(r).some(s=>!s.trim())||r.result!=='Bestanden'||tests.has(test),
          'Risiko '+(i+1)+' · Maßnahme, eigenen bestandenen Test, Restrisiko und Verantwortliche prüfen.')
        tests.add(test)
      }
      notes.push(ivd?'Wissenschaftliche Validität, Analyseleistung und klinische Leistung belegen.':'Klinische Daten, Nutzen, Risiken und Nachbeobachtung bewerten.')
      break
    }
    case 'M4':{
      if(m2.values.regime!=='MDR'){issues.push('Diese Meldeübung gilt nur für MDR. Den IVDR-Pfad gesondert bewerten.');break}
      const days=times[x.incident as keyof typeof times]
      const limit=plusDays(x.known,days)
      notes.push('Unverzüglich eskalieren. Kalendertag der modellierten Obergrenze nach '+days+' Tagen · '+limit+'.')
      reject(x.sent<x.known||x.sent>day||x.sent>limit,'Testmeldung liegt vor Kenntnis, nach Prüftag oder außerhalb der Obergrenze.')
      reject(x.previous>day,'Letzten Bericht bis zum Prüftag datieren.')
      if(grade!=='I'){
        const due=plusMonths(x.previous,grade==='IIa'?24:12)
        notes.push('Sicherheitsbericht spätestens erneut prüfen am '+due+'.')
        reject(v.next>due,'Wiedervorlage liegt nach dem modellierten Berichtsintervall.')
      }else notes.push('Klasse I · Bericht bei Bedarf aktualisieren.')
      break
    }
    case 'M7':{
      const due=plusMonths(x.end,12)
      notes.push('Zwölf Monate nach Studienabschluss · '+due+'. Schutzgründe gesondert bewerten.')
      reject(normalized(x.group)===normalized(x.control),'Interventions- und Kontrollgruppe unterscheiden.')
      reject(x.end<x.start||x.end>day||x.published<x.end,'Studienzeitraum und Veröffentlichung prüfen.')
      reject(x.publication==='Schutzgründe prüfen','Schutzgründe und Veröffentlichungsumfang fachlich klären.')
      reject(x.published>due||(x.publication==='Veröffentlicht'?x.published>day:x.published<day||v.next>due),
        'Veröffentlichung und Wiedervorlage innerhalb der Frist planen oder Verspätung klären.')
      reject(v.privacy===v.security||x.privacyUntil<v.next||x.securityUntil<v.next,'Beide Nachweise getrennt bis zur Wiedervorlage sichern.')
      break
    }
  }
}

export const prerequisites:Partial<Record<ReviewPoint,Point[]>>={R2:['R1'],M3:['M2'],M4:['M2','M3']}
export function reviewData(id:ReviewPoint,row:Review|undefined) {
  const draft=row??{fields:{},risks:[],proofs:[]}
  const fields:Values={}
  for(const key of Object.keys(extraFields[id])) fields[key]=draft.fields[key]??''
  return {...draft,fields}
}

export function reviewCheck(folder:Folder,id:ReviewPoint,baseValid:boolean){
  const row=folder.entries[id]
  const {fields,risks,proofs}=reviewData(id,row.review)
  const issues:string[]=[],notes:string[]=[]
  const invalid:Values={}
  for(const [k,f] of Object.entries(extraFields[id])){
    const s=fields[k]
    if(!s.trim()||s!==s.trim()||!raw.safeParse(s).success||f.options&&!f.options.includes(s)||
      f.date&&(!z.iso.date().safeParse(s).success||s<'1900-01-01'||s>'2199-12-31')){
      issues.push(f.label+' prüfen.')
      invalid[k]='Bitte prüfen.'
    }
  }
  if(baseValid&&!issues.length)check(id,folder,row.values,fields,risks,issues,notes)
  const roles=proofLabels(id,row.values,fields)
  const missing=Object.entries(roles).filter(([role])=>!proofs.some(p=>p.role===role)).map(([,label])=>label)
  return {issues,notes,roles,missing,invalid}
}

// Deliberately readable snapshot, not an electronic seal. No file names or bytes.
// Sort input keys so a JSON formatter cannot change the comparison.
export function reviewScope(folder:Folder,id:ReviewPoint,proofs:Review['proofs']){
  const records=[...(prerequisites[id]??[]),id].map(p=>{
    const {values,events,previous,review}=folder.entries[p]
    return {p,values,events,previous,fields:review?.fields,risks:review?.risks}
  })
  return JSON.stringify({day:folder.day,build:folder.build,records,proofs},(_,v)=>
    v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}

export function lockedBy(folder:Folder,id:Point) {
  return reviewPoints.find(p=>folder.entries[p].review?.proofs.length&&(p===id||prerequisites[p]?.includes(id)))
}

export function assertReview(folder:Folder,id:Point) {
  const draft=folder.entries[id].review
  if(!draft)return
  if(!hasReview(id)||id!=='M3'&&draft.risks.length)throw Error('Falscher Prüfpunkt.')
  for(const [k,v] of Object.entries(draft.fields)){
    if(!Object.hasOwn(extraFields[id],k))throw Error('Unbekanntes Prüffeld.')
    const options=extraFields[id][k].options
    if(v&&options&&!options.includes(v))throw Error('Unbekannte Prüfauswahl.')
  }
  if(draft.proofs.length?draft.scope!==reviewScope(folder,id,draft.proofs):draft.scope!==undefined)throw Error('Belegbezug geändert.')
  const labels=proofLabels(id,folder.entries[id].values,draft.fields)
  const roles=new Set(),hashes=new Set()
  for(const proof of draft.proofs){
    if(!Object.hasOwn(labels,proof.role)||roles.has(proof.role)||hashes.has(proof.sha256))
      throw Error('Unbekannte oder doppelte Belegzuordnung.')
    roles.add(proof.role)
    hashes.add(proof.sha256)
  }
}
