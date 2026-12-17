// SPDX-License-Identifier: AGPL-3.0-only
import {z} from 'zod'
import {plusDays} from './dates.js'
import {assertReview,hasReview,lockedBy,prerequisites,quarter,reviewCheck,reviewData,reviewExample,reviewPoints,reviewSchema,reviewScope,type ReviewPoint} from './germany-review.js'
export {quarter}
import {appendEvent,journal,replay,routes,type Action,type Route,type LabEvent} from './germany-flow.js'

type Values=Record<string,string>
type Field={label:string,options?:string[],type?:'date'|'number'|'datetime-local',example:string}
type Section={title:string,external:string,fields:Record<string,Field>,check?:(v:Values,day:string,build:string)=>string[],info?:(v:Values,day:string)=>string}
const input=(label:string,example=''):Field=>({label,example})
const date=(label:string,example='2026-12-31'):Field=>({label,type:'date',example})
const options=(label:string,...options:string[]):Field=>({label,options,example:options[0]})
const number=(label:string,example:string):Field=>({label,type:'number',example})
const proof=(label:string)=>input(label,'TEST-'+label)
const period=(from:string,until:string,day:string)=>from<=day&&day<=until
const scope={region:input('KV-Region','TEST-Nord'),fund:input('Kasse','TEST-A'),contract:input('Vertragsfassung','TEST-2026.4')}
const validity={from:date('Gültig ab','2026-10-01'),until:date('Gültig bis')}
const exampleBuild='TEST-10.0.0-alpha.1'
const bound=(v:Values,build:string)=>v.build===build?[]:['Nachweis und Zielbuild stimmen nicht überein.']
const version=input('Build im Beleg',exampleBuild)

export function sizeIndicators(employees:number,sales:number,balance:number) {
  return {
    medium:employees>=50||(sales>10000000&&balance>10000000),
    large:employees>=250||(sales>50000000&&balance>43000000),
  }
}

export function incidentWindows(utc:string){
  const instant=Date.parse(z.iso.datetime().parse(utc))
  return [24,72].map(hours=>new Date(instant+hours*3600000).toISOString())
}

// These checks exercise limited scenarios. They never decide eligibility or compliance.
export const sections={
  A1:{title:'KVDT-Zielkonfiguration',external:'Zuständige KV und Prüfstelle müssen den angebotenen Umfang bestätigen.',
    fields:{kv:input('Ziel-KV','TEST-Nord'),specialty:input('Fachgruppe','Hausarztpraxis'),site:input('Betriebsstätte','TEST-01'),
      cases:input('Fallarten','Originalschein und Überweisung'),quarter:input('Abrechnungsquartal','2026-Q4'),
      method:options('Teilbereich','ADT','KADT','SADT'),contact:options('Arzt-Patienten-Kontakt','Ja','Nein'),
      vsdm:options('VSDM','Testbeleg','Ausnahme'),audit:options('eTerminservice-Audit','Testbeleg','Ausnahme'),
      basis:proof('Nachweise oder Ausnahmegrund')},
    check:(v,d)=>[
      ...(v.quarter!==quarter(d)?['Erwartetes Quartal am Prüftag · '+quarter(d)]:[]),
      ...(v.contact==='Ja'&&[v.vsdm,v.audit].includes('Ausnahme')?['Bei Arzt-Patienten-Kontakt beide Belege einplanen.']:[]),
    ]},
  A3:{title:'KV-Abgabe und Berichtigung',external:'Eine Testannahme und echte Rückmeldungen der Ziel-KV stehen aus.',
    fields:{kv:input('Testempfänger','TEST-Nord'),quarter:input('Abrechnungsquartal','2026-Q4'),site:input('Betriebsstätte','TEST-01'),
      file:input('Prüflauf und Datei','TEST-KVDT-01'),transport:options('Geplanter Abgabeweg','1Click über KIM','KV-Portal')},
    check:v=>/^[0-9]{4}-Q[1-4]$/.test(v.quarter)?[]:['Quartal als JJJJ-Q1 bis JJJJ-Q4 angeben.']},
  F2:{title:'eAU und Storno',external:'FHIR-Validierung, echte Signatur, KIM, Fristen, Ersatzverfahren und weitere Muster gesondert prüfen.',
    fields:{kind:options('Bescheinigung','Erstbescheinigung','Folgebescheinigung'),start:date('AU ab','2026-12-16'),
      end:date('Voraussichtlich bis','2026-12-20'),asserted:date('Festgestellt am','2026-12-17'),
      fund:input('Testkasse','TEST-A'),diagnosis:input('Diagnose im Test','TEST-ICD')},
    check:(v,d)=>[...(v.end<v.start?['Das Ende liegt vor dem Beginn.']:[]),
      ...(v.asserted>d?['Die Feststellung liegt nach dem Prüftag.']:[])]},
  V3:{title:'DiGA auswählen und eVDGA erproben',external:'Aktuelles Verzeichnis, VDGA-Prüfung und Übertragung über die zugelassenen Dienste fehlen.',
    fields:{catalog:input('Verzeichnisstand','TEST-Q4'),...validity,pzn:input('PZN im Testverzeichnis','00000000'),
      selected:input('PZN der Auswahl','00000000'),indications:input('Indikationen, durch Komma getrennt','TEST-A, TEST-B'),
      diagnosis:input('Testdiagnose','TEST-A'),payer:options('Versicherung im Testszenario','GKV','PKV')},
    check:v=>[...(!/^[0-9]{8}$/.test(v.pzn)||v.pzn!==v.selected?['PZN der Auswahl im Testverzeichnis prüfen.']:[]),
      ...(!v.indications.split(',').map(s=>s.trim()).includes(v.diagnosis)?['Die Testdiagnose fehlt in der Auswahlliste.']:[]),
      ...(v.payer==='PKV'?['PKV-Negativfall im eVDGA-Test gesperrt.']:[])]},
  R1:{title:'HZV-Teilnahme und Wechsel',external:'Vertragsanlage und beide Teilnahmebestätigungen vom Partner einholen.',
    fields:{...scope,...validity,practice:input('Region der Praxis','TEST-Nord'),insurance:input('Aktuelle Kasse','TEST-A'),
      doctorStart:date('Arzt ab','2026-10-01'),doctorEnd:date('Arzt bis'),patientStart:date('Versicherte Person ab','2026-11-01'),
      patientEnd:date('Versicherte Person bis'),previous:date('Bisherige Teilnahme beendet am','2026-10-31')},
    check:(v,d)=>[...(v.region!==v.practice||v.fund!==v.insurance?['Region oder Kasse passen nicht zum Vertrag.']:[]),
      ...(!period(v.doctorStart,v.doctorEnd,d)?['Ärztliche Teilnahme fehlt am Prüftag.']:[]),
      ...(!period(v.patientStart,v.patientEnd,d)?['Versichertenteilnahme fehlt am Prüftag.']:[]),
      ...(v.previous>=v.patientStart?['Die Teilnahmen überschneiden sich beim Wechsel.']:[])]},
  R2:{title:'Vertragssoftware und Prüfmodul',external:'HPM-Integration, Partnertest und echte Herstellerfreigabe fehlen.',
    fields:{...scope,...validity,build:version,module:input('Vertragsmodul','TEST-1'),hpm:input('HPM-Version oder Ausnahme','TEST-2'),
      approved:input('Freigabe für Fassung / Modul / HPM','TEST-2026.4 / TEST-1 / TEST-2'),decision:proof('Partnerentscheidung')},
    check:(v,_,b)=>[...bound(v,b),...(v.approved!==[v.contract,v.module,v.hpm].join(' / ')?['Vertragsstand, Modul und HPM mit der Freigabe abgleichen.']:[])]},
  I2:{title:'KIG · ePA-Testläufe',external:'Verbindliche Zuordnung, Titus-Upload, gültige Suite und produktbezogener Bescheid stehen aus.',
    fields:{build:version,suite:input('Testsuite','2.0.6'),...validity,systemA:proof('Aktensystem A'),systemB:proof('Aktensystem B'),
      outcomeA:options('Ergebnis A','Bestanden','Fehler'),outcomeB:options('Ergebnis B','Bestanden','Fehler'),
      upload:proof('Eingangsbeleg'),notice:proof('Bescheid')},
    check:(v,_,b)=>[...bound(v,b),...(v.systemA===v.systemB||[v.outcomeA,v.outcomeB].includes('Fehler')?
      ['Zwei getrennte erfolgreiche Testläufe dokumentieren.']:[])]},
  I3:{title:'KIG · Änderungsanzeige und Wiedervorlage',external:'Wesentliche Änderungen über das KIG-Formular anzeigen und Neubewertung klären.',
    fields:{old:input('Bisheriger Build','TEST-9'),criteria:input('Betroffene Kriterien','TEST-ePA'),
      effect:options('Mögliche Auswirkung','Ja','Begründet ausgeschlossen'),reason:proof('Auswirkungsprüfung'),
      notice:date('Anzeige oder dokumentierter Ausschluss','2026-12-10'),rollout:date('Geplanter Einsatz','2026-12-21'),
      expires:date('Frühestes Ablaufdatum laut Bescheid','2027-01-31'),review:date('Folgeprüfung am','2027-01-05')},
    check:(v,d,b)=>[...(v.old===b?['Ausgangs- und Zielbuild sind identisch.']:[]),
      ...(v.notice>d||v.notice>=v.rollout?['Anzeige oder Ausschluss vor Einsatz nachweisen.']:[]),
      ...(v.expires<=v.rollout||v.expires<=d||v.review>=v.expires||v.review<d?['Ablauf, Einsatz und Folgeprüfung überprüfen.']:[])],
    info:(v,d)=>'Interne Erinnerung ab '+plusDays(v.expires,-60)+(d>=plusDays(v.expires,-60)?' · fällig':'')+
      (v.effect==='Ja'?' · Entscheidung zur Neubewertung anfordern.':' · Ausschluss begründen.')},
  S3:{title:'Therapie und ärztliches PVS abgrenzen',external:'Getrennte schriftliche Antworten zu HVS, PVS, ePA und Pflichtschnittstellen einholen.',
    fields:{therapy:input('Therapievariante','Physiotherapie 1.1.0 · vorhandene Verordnung erfassen'),
      medical:input('Ärztliche Variante','Heilmittel verordnen 1.0.0 · Muster 13 erstellen'),
      hvs:proof('Antwort für Therapie'),pvs:proof('Antwort für ärztliche Variante')},
    check:v=>v.therapy===v.medical||v.hvs===v.pvs?['Beide Leistungsumfänge und Antworten getrennt erfassen.']:[]},
  B2:{title:'§ 302 · Abrechnungsweg',external:'IK, Belegfluss, Auftrag, Zugang und Annahmetest mit dem gewählten Partner vereinbaren.',
    fields:{route:options('Einziger Abgabeweg','Direkt','Rechenzentrum'),ik:input('IK der Praxis','000000001'),
      sender:input('Absender-IK','000000001'),recipient:input('Empfänger-IK','000000002'),agreement:proof('Vereinbarung und Belegweg'),...validity},
    check:v=>[...([v.ik,v.sender,v.recipient].some(k=>!/^[0-9]{9}$/.test(k))?['IK mit neun Ziffern eingeben.']:[]),
      ...((v.route==='Direkt')!==(v.ik===v.sender)||[v.ik,v.sender].includes(v.recipient)?['Absender und Empfänger zum gewählten Laborweg prüfen.']:[])]},
  M2:{title:'Zweck und Klassifizierung je Funktion',external:'Regulatorische Einordnung und Klasse fachkundig begründen und freigeben lassen.',
    fields:{feature:options('Funktion','Muster 13','Laborimport','Physiotherapie'),purpose:input('Zweck und Nutzerkreis'),
      decision:input('Einfluss auf Diagnose oder Therapie'),sample:input('Bezug zu In-vitro-Proben'),
      impact:input('Folgen einer Fehlentscheidung'),regime:options('Zu prüfender Pfad','MDR','IVDR','Abgrenzung'),
      classification:input('Klasse und Regel oder Ausschlussgrund'),rule:input('Regel 11 oder begründete Abgrenzung'),reviewer:input('Unabhängige Prüfung')}},
  M3:{title:'Risiko und klinischer Nachweis',external:'Klinische Bewertung oder Leistungsbewertung, Qualitätsmanagement und externe Beteiligung klären.',
    fields:{build:version,scope:input('Verweis auf M2'),hazard:input('Gefährdung'),mitigation:input('Maßnahme'),
      test:input('Testbezug und Restrisiko'),evaluation:input('Bewertungsbericht'),qm:input('Qualitätsakte'),
      process:input('Verfahren und externe Stelle oder Begründung')},check:boundToBuild},
  M4:{title:'Übergabe und Marktüberwachung',external:'Hersteller muss Freigabe und Betreiberübergabe verantworten. Vigilanz und Marktbeobachtung einrichten.',
    fields:{build:version,manufacturer:input('Hersteller'),declaration:input('Erklärung und Kennzeichnung'),
      registry:input('Registrierung oder Begründung'),handover:input('Betreiberinformation und Schulung'),
      pms:input('Überwachung und Verantwortliche'),vigilance:input('Vigilanz und Eskalation'),next:date('Nächste Auswertung')},
    check:(v,d,b)=>[...bound(v,b),...(v.next<d?['Auswertung überfällig.']:[])]},
  M7:{title:'DiGA · vergleichende Studie',external:'Eigene Studie, Zertifikate, Antrag und laufende Nachweise beim BfArM stehen aus.',
    fields:{goal:input('Versorgungseffekt und Zielgruppe'),comparison:input('Vergleichsversorgung'),endpoint:input('Primärer Endpunkt'),
      method:input('Messinstrument und Zeitpunkt'),plan:input('Studienregister und Auswertungsplan'),
      privacy:input('Datenschutzbeleg'),security:input('Sicherheitsbeleg'),next:date('Folgepflicht prüfen am')},
    check:(v,d)=>v.next<d?['Wiedervorlage überfällig.']:[]},
  D1:{title:'BSIG · Größenprüfung und Meldeübung',external:'Tätigkeit, Konzern, Ausnahmen, Registrierung und Meldeweg je Rechtsträger verbindlich prüfen.',
    fields:{entity:input('Rechtsträger','TEST-Gesellschaft'),sector:input('Tätigkeit und mögliche Anlage','TEST-Dienstleister'),
      employees:number('Beschäftigte','50'),sales:number('Jahresumsatz in Euro','10000000'),balance:number('Bilanzsumme in Euro','10000000'),
      incident:{type:'datetime-local',label:'Kenntnis im Test (UTC)',example:'2026-12-31T23:30'} as Field,contact:proof('Meldeweg und Vertretung')},
    info:v=>{
      const size=sizeIndicators(+v.employees,+v.sales,+v.balance)
      const [early,notice]=incidentWindows(v.incident+':00Z')
      return 'Allgemeine Größenindikatoren · mittlere Schwelle '+(size.medium?'erreicht':'unterschritten')+
        ' · große Schwelle '+(size.large?'erreicht':'unterschritten')+'. Bei einschlägigem erheblichem Vorfall unverzüglich melden. '+
        'Übung in UTC · 24 h bis '+early+' · 72 h bis '+notice+'. Abschluss und Sonderfälle getrennt bewerten.'
    }},
  D3:{title:'EHDS · Komponente und Primärnutzung',external:'Rolle, Anwendbarkeit, Übergangsvorschriften und Sekundärnutzung pro Auslieferung klären.',
    fields:{category:options('Prioritäre Kategorie','Patientenkurzakte','E-Verordnung','E-Abgabe','Bildgebung','Labor','Entlassbericht'),
      role:options('Rolle zur Prüfung','Hersteller','Betreiber','Dateninhaber'),component:input('Komponente oder Lücke','Patientenakte'),
      exchange:input('Import, Export und Format','TEST-Austausch'),audit:input('Protokollierung und Prüfung','TEST-Protokoll')},
    info:v=>'EU-Zeitplan für den Austausch in der Primärnutzung · März '+
      (['Patientenkurzakte','E-Verordnung','E-Abgabe'].includes(v.category)?'2029':'2031')+'. Geltungsbereich gesondert prüfen.'},
} satisfies Record<string,Section>

function boundToBuild(v:Values,_day:string,build:string){return bound(v,build)}
export type Point=keyof typeof sections
export const points=Object.keys(sections) as Point[]
export function section(id:Point):Section{return sections[id]}
export function isRoute(id:Point):id is Route{return routes.some(r=>r===id)}

const raw=z.string().max(240).regex(/^[^\u0000-\u001f\u007f]*$/)
const values=z.record(z.string(),raw)
const entry=z.strictObject({values,events:journal,previous:z.array(values).max(100).optional(),hash:z.string().regex(/^[0-9a-f]{64}$/).optional(),review:reviewSchema.optional()})
export const folderSchema=z.strictObject({format:z.literal('openhealth-de-lab/1'),synthetic:z.literal(true),day:z.string().max(10),build:raw,
  entries:z.record(z.enum(points),entry)})
export type Folder=z.infer<typeof folderSchema>
export type Entry={values:Values,events:LabEvent[],previous?:Values[],hash?:string,review?:z.infer<typeof reviewSchema>}
export function blankFolder():Folder{
  return folderSchema.parse({format:'openhealth-de-lab/1',synthetic:true,day:'2026-12-17',build:exampleBuild,
    entries:Object.fromEntries(points.map(id=>[id,{values:{},events:[]}]))})
}
export function example(id:Point):Entry {
  return {values:Object.fromEntries(Object.entries(sections[id].fields).map(([k,f])=>[k,f.example||'TEST-'+k])),events:[]}
}
export function scenario(){
  const folder=blankFolder()
  folder.entries.R1=example('R1')
  for(const id of reviewPoints)folder.entries[id]={...example(id),review:reviewExample(id)}
  for(const step of ['send','receipt','reject','correct','send','receipt','accept'] as const){
    folder.entries.B2=advance(folder,'B2',step)
  }
  return folder
}
export function advance(folder:Folder,id:Route,action:Action):Entry {
  const row=folder.entries[id]
  const {issues,state}=inspect(folder,id)
  if(issues.length||row.hash||lockedBy(folder,id)) throw Error('Eingaben oder Belegbindung prüfen.')
  const events=appendEvent(id,row.events,action)
  if(action==='correct'&&state?.phase!=='cancelRejected'){
    return {...row,events,previous:[...(row.previous??[]),{...row.values}]}
  }
  return {...row,events}
}

export function inspect(folder:Folder,id:Point) {
  const {day,build}=folder
  const {values,events}=folder.entries[id]
  const spec=section(id)
  const issues:string[]=[]
  if(!z.iso.date().safeParse(day).success||day<'2000-01-01'||day>'2099-12-31') issues.push('Prüftag zwischen 2000 und 2099 wählen.')
  if(!build.trim()||!raw.safeParse(build).success) issues.push('Zielbuild prüfen.')
  for(const [key,f] of Object.entries(spec.fields)){
    const value=values[key]
    if(!value?.trim()||!raw.safeParse(value).success||value!==value.trim()||f.options&&!f.options.includes(value)||
      f.type==='date'&&(!z.iso.date().safeParse(value).success||value<'1900-01-01'||value>'2199-12-31')||
      f.type==='number'&&(!/^\d+$/.test(value)||!Number.isSafeInteger(+value))||
      f.type==='datetime-local'&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)||!z.iso.datetime().safeParse(value+':00Z').success))
      issues.push(f.label+' prüfen.')
  }
  if(!issues.length) {
    if('from' in spec.fields&&!period(values.from,values.until,day)) issues.push('Der Prüftag liegt außerhalb der Gültigkeit.')
    issues.push(...(spec.check?.(values,day,build)??[]))
  }
  const state=isRoute(id)?replay(id,events):null
  const correcting=state?.phase==='draft'&&events.length>0
  return {issues,state,correcting,info:issues.length?undefined:spec.info?.(values,day)}
}

export function preflight(folder:Folder,id:ReviewPoint){
  const base=inspect(folder,id)
  const result=reviewCheck(folder,id,!base.issues.length)
  if(base.issues.length)result.issues.unshift('Grunddaten prüfen · '+base.issues[0])
  for(const p of prerequisites[id]??[]){
    if(inspect(folder,p).issues.length||hasReview(p)&&preflight(folder,p).issues.length)
      result.issues.unshift('Zuerst '+p+' vollständig vorprüfen.')
  }
  return result
}

export function assignProof(folder:Folder,id:ReviewPoint,role:string,sha256?:string){
  const draft=reviewData(id,folder.entries[id].review)
  const proofs=draft.proofs.filter(p=>p.role!==role)
  if(sha256){
    if(preflight(folder,id).issues.length)throw Error('Vorprüfung abschließen.')
    if(proofs.length!==draft.proofs.length)throw Error('Zuerst den bisherigen Beleg lösen.')
    if(proofs.some(p=>p.sha256===sha256))throw Error('Datei ist bereits einer anderen Rolle zugeordnet.')
    proofs.push({role,sha256})
  }
  const review=reviewSchema.parse({...draft,proofs,scope:proofs.length?reviewScope(folder,id,proofs):undefined})
  const entry={...folder.entries[id],review}
  assertReview({...folder,entries:{...folder.entries,[id]:entry}},id)
  return entry
}

export function restore(text:string){
  if(text.length>1000000) throw Error('Datei zu groß.')
  const folder=folderSchema.parse(JSON.parse(text))
  for(const id of points){
    const row=folder.entries[id]
    if(Object.keys(row.values).some(k=>!Object.hasOwn(sections[id].fields,k))) throw Error('Unbekanntes Feld.')
    for(const [k,v] of Object.entries(row.values)){
      const field=section(id).fields[k]
      if(v&&field.options&&!field.options.includes(v)) throw Error('Unbekannte Auswahl.')
    }
    const {state,issues,correcting}=inspect(folder,id)
    if((row.previous?.length??0)!==(state?.corrections??0)) throw Error('Unpassende Korrekturhistorie.')
    for(const prior of row.previous??[]){
      if(Object.keys(prior).some(k=>!Object.hasOwn(sections[id].fields,k))||
        inspect({...folder,entries:{...folder.entries,[id]:{values:prior,events:[]}}},id).issues.length)
        throw Error('Ungültige Vorgängerversion.')
    }
    if(row.events.length){
      if(!isRoute(id)||(!correcting&&issues.length)) throw Error('Unpassender Ablauf.')
    }
    if(row.hash&&issues.length) throw Error('Unvollständiger Belegbezug.')
    assertReview(folder,id)
    if(row.review?.proofs.length&&hasReview(id)&&preflight(folder,id).issues.length)throw Error('Ungültiger Prüffall.')
  }
  return folder
}
