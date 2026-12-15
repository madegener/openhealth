import * as z from 'zod/mini'

// Prices travel in cents, multipliers in hundredths. The client previews
// the same calculation the server validates on every draft and issue.
export interface FeeInput {
  serviceId?: string
  scheme: 'GOÄ'|'GOP'|'Privat'
  code: string
  description: string
  date: string
  quantity: number
  amount?: number
  version: string
  section?: string
  points?: number
  factor?: number
  reason?: string
  analog?: string
  requested?: boolean
  minutes?: number
}
export type FeeLine = FeeInput & {amount: number, total: number}
export const privateVersion = 'Privatvereinbarung 1'
export const catalogVersion = 'OpenHealth · GOÄ/GOP 2026.12 · Auswahl 1'
export const feeSections = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P'] as const

// Section A lists exceptions by their original codes (some also in G).
// https://www.gesetze-im-internet.de/go__1982/anlage.html
const technical = new Set(['2','56','250','250a','402','403','602','650','651','653','654','725','726','1001','1002','1259','1260','1262','1263','1401'])
for (const [first,last] of [[605,617],[620,624],[635,647],[657,661],[665,666],[759,761],[855,857],
  [1255,1257],[1268,1270],[1403,1406],[1558,1560],[4850,4873]]) {
  for(let n=first; n<=last; n++) technical.add(String(n))
}

export function feeLimits(section:string,code:string) {
  if (section==='M' || code==='437') return {threshold:115, max:130}
  if (['A','E','O'].includes(section) || technical.has(code)) return {threshold:180, max:250}
  return {threshold:230, max:350}
}

export function factorText(factor:number) {
  return (factor/100).toFixed(2).replace('.',',')
}

// A deliberately small reviewable local selection. See docs/gebuehren.md.
// The version is an identifier for our data, not a legal effective date.
type Row = [section:string, code:string, description:string, points:number, minutes?:number]
const rows:Row[] = [
  ['B','1','Beratung, auch telefonisch',80],
  ['B','3','Eingehende Beratung über das übliche Maß hinaus, auch telefonisch, mindestens 10 Minuten',150,10],
  ['B','4','Fremdanamnese oder Beratung der Bezugspersonen im Zusammenhang mit der Behandlung',220],
  ['B','5','Untersuchung bezogen auf ein Symptom',80],
  ['B','8','Untersuchung des gesamten Körpers, ggf. mit Dokumentation',260],
  ['B','75','Ausführlicher schriftlicher Krankheits- und Befundbericht mit Anamnese, Befund, Beurteilung und ggf. Therapie',130],
  ['E','506','Krankengymnastische Ganzbehandlung einzeln, erforderliche Massagen eingeschlossen',120],
  ['G','845','Hypnose in Einzelbehandlung',150],
  ['G','846','Übendes Verfahren in Einzelsitzung, mindestens 20 Minuten',150,20],
  ['G','847','Übendes Verfahren in Gruppe bis zwölf Personen, je Person, mindestens 20 Minuten',45,20],
  ['G','849','Psychotherapie bei psychoreaktiven, psychosomatischen oder neurotischen Störungen, mindestens 20 Minuten',230,20],
  ['G','855','Projektive Testverfahren mit Auswertung und schriftlicher Dokumentation, insgesamt',722],
  ['G','856','Standardisierte Intelligenz- und Entwicklungstests mit Auswertung und schriftlicher Dokumentation, insgesamt',361],
  ['G','857','Orientierende Tests mit Auswertung, ausgenommen Lüscher-Test, insgesamt',116],
  ['G','860','Schriftlich dokumentierte biografische Anamnese zur Indikation und Einleitung einer tiefenpsychologisch fundierten oder analytischen Psychotherapie',920],
  ['G','861','Tiefenpsychologisch fundierte Einzelpsychotherapie, mindestens 50 Minuten',690,50],
  ['G','862','Tiefenpsychologisch fundierte Gruppenpsychotherapie bis acht Personen, je Person, mindestens 100 Minuten',345,100],
  ['G','863','Analytische Einzelpsychotherapie, mindestens 50 Minuten',690,50],
  ['G','864','Analytische Gruppenpsychotherapie bis acht Personen, je Person, mindestens 100 Minuten',345,100],
  ['G','870','Verhaltenstherapeutische Einzelsitzung, mindestens 50 Minuten',750,50],
  ['G','871','Verhaltenstherapeutische Gruppensitzung bis acht Personen, je Person, mindestens 50 Minuten',150,50],
  ['M','3501','Bestimmung der Blutsenkungsgeschwindigkeit',60],
]

export const feeCatalog:FeeInput[] = []
for (const [section,code,description,points,minutes] of rows) {
  for (const scheme of ['GOÄ','GOP'] as const) {
    if (scheme==='GOP' && (section!=='G' && (section!=='B' || ['5','8'].includes(code)))) continue
    feeCatalog.push(Object.freeze({scheme,section,code,description,points,version:catalogVersion,
      date:'',quantity:1,factor:feeLimits(section,code).threshold,...(minutes ? {minutes} : {})}))
  }
}
Object.freeze(feeCatalog)

// These ranges are a plausibility check, not a complete register of codes.
const sections:Record<string,[number,number]> = {
  B:[1,109],C:[200,449],D:[450,498],E:[500,569],F:[600,793],G:[800,887],
  H:[1001,1168],I:[1200,1386],J:[1400,1639],K:[1700,1860],L:[2000,3321],
  M:[3500,4787],N:[4800,4873],O:[5000,5855],P:[6000,6018],
}

const text=(max:number)=>z.string().check(z.trim(),z.minLength(1),z.maxLength(max),
  z.regex(/^[^\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]+$/u))
const integer=(max:number)=>z.int().check(z.minimum(1),z.maximum(max))
const line=z.strictObject({
  serviceId:z.optional(z.uuid().check(z.toLowerCase())),
  scheme:z.enum(['GOÄ','GOP','Privat']), code:text(32), description:text(300),
  date:z.iso.date().check(z.refine(day=>day>='0001-01-01')), quantity:integer(999),
  version:text(100), section:z.optional(z.enum(feeSections)), points:z.optional(integer(100000)),
  factor:z.optional(integer(350)), amount:z.optional(integer(10000000)), reason:z.optional(text(500)),
  analog:z.optional(text(300)), requested:z.optional(z.boolean()), minutes:z.optional(integer(1440)),
})
const labels:Record<string,string> = {
  serviceId:'Leistungsbezug',scheme:'Verzeichnis',code:'Leistungsziffer',description:'Bezeichnung',
  date:'Leistungsdatum',quantity:'Anzahl (1 bis 999)',version:'Quelle und Version',section:'Abschnitt',
  points:'Punktzahl',factor:'Faktor',amount:'Einzelbetrag',reason:'Begründung',analog:'Analogleistung',
  requested:'Leistung auf Verlangen',minutes:'Dauer in Minuten',
}

export function calculateFee(input:unknown):FeeLine {
  if (!input || typeof input!=='object' || Array.isArray(input)) throw new Error('Bitte die Leistungsposition prüfen.')
  const normalized=Object.fromEntries(Object.entries(input).filter(([key,v])=>
    !Object.hasOwn(labels,key) || (v!==undefined && !(typeof v==='string' && !v.trim()))))
  const parsed=line.safeParse(normalized)
  if (!parsed.success) {
    const label=labels[String(parsed.error.issues[0]?.path[0])]
    throw new Error(label ? 'Bitte das Feld „'+label+'“ prüfen.' : 'Unbekannte Angaben zur Leistungsposition.')
  }
  const data=parsed.data
  const {scheme,section,code,description,quantity,minutes,points,factor,version}=data
  if (scheme==='Privat') {
    if (!data.amount) throw new Error('Bitte den vereinbarten Einzelbetrag angeben.')
    if (section || points || factor || data.analog || version===catalogVersion) {
      throw new Error('Für private Preisvereinbarungen bitte nur die vereinbarte Preisgrundlage angeben.')
    }
    return {...data,amount:data.amount,total:data.amount*quantity}
  }
  if (!section || !points || !factor || data.amount!==undefined) {
    throw new Error('Für GOÄ und GOP bitte Abschnitt, Punkte und Faktor ohne manuellen Einzelbetrag angeben.')
  }
  if (scheme==='GOP' && section!=='B' && section!=='G') throw new Error('Für GOP sind nur die Abschnitte B und G vorgesehen.')
  if (!/^[1-9]\d{0,3}[a-z]?$/.test(code)) throw new Error('Bitte eine gültige Leistungsziffer eingeben.')
  const n=Number.parseInt(code,10)
  const match=section==='A' ? technical.has(code) : n>=sections[section][0] && n<=sections[section][1]
  if (!match) throw new Error('Die Leistungsziffer passt nicht zum angegebenen Abschnitt.')
  const known=feeCatalog.find(f=>f.scheme===scheme && f.code===code)
  if (known) {
    if (known.section!==section || known.points!==points || known.description!==description || known.version!==version) {
      throw new Error('Diese Ziffer ist hinterlegt. Bitte die unveränderte Katalogposition auswählen.')
    }
    if (known.minutes && (!minutes || minutes<known.minutes)) {
      throw new Error('Die Position erfordert eine Dauer von mindestens '+known.minutes+' Minuten.')
    }
  } else if (version===catalogVersion || version===privateVersion) {
    throw new Error('Für diese manuelle Position eine eigene Quelle mit Versionsstand angeben.')
  }
  const {threshold,max}=feeLimits(section,code)
  if (factor<100 || factor>max) throw new Error('Den Faktor zwischen 1,00 und '+factorText(max)+' wählen.')
  if (factor>threshold && !data.reason) throw new Error('Faktor über '+factorText(threshold)+' für diese Leistung begründen.')
  // 5.82873 cents per point, multiplier in hundredths. Round exactly once
  // per service, never before multiplication by the fee multiplier.
  const amount=Number((BigInt(points)*582873n*BigInt(factor)+5000000n)/10000000n)
  return {...data,amount,total:amount*quantity}
}

// Anlage GOÄ, B, Allgemeine Bestimmungen and no. 3. A day can contain
// several independent visits. These prompts never decide eligibility.
const consultationCodes=['1','3','22','30','34']
const excludedWithConsultation=['804','805','806','807','808','809','810','811','812','817','835','849',
  '861','862','863','864','870','871','886','887']

export function feeAdvisories(lines:readonly FeeInput[]):string[] {
  const days=new Map<string,Map<string,number>>()
  for (const {scheme,date,code,quantity,analog} of lines) {
    if (scheme==='Privat' || analog?.trim() || !date || !code) continue
    const key=scheme+' am '+date.split('-').reverse().join('.')
    const counts=days.get(key) ?? new Map<string,number>()
    counts.set(code,(counts.get(code) ?? 0)+quantity)
    days.set(key,counts)
  }
  const alerts:string[]=[]
  for (const [day,counts] of days) {
    const repeated=['1','3','5','6','7','8'].filter(code=>(counts.get(code) ?? 0)>1)
    if (repeated.length) {
      alerts.push(day+' · Nr. '+repeated.join(', ')+' mehrfach. Erforderlichkeit prüfen und jede Uhrzeit auf der Rechnung angeben.'+
        (repeated.includes('3') ? ' Wiederholung der Nr. 3 begründen.' : ' Begründung auf Verlangen vorlegen.'))
    }
    const consultations=consultationCodes.filter(code=>counts.has(code))
    const excluded=excludedWithConsultation.filter(code=>counts.has(code))
    if (consultations.length && excluded.length) {
      alerts.push(day+' · Nr. '+consultations.join(', ')+' und Nr. '+excluded.join(', ')+
        ' in derselben Sitzung nicht nebeneinander berechnen. Getrennte Leistungen prüfen.')
    }
    if (counts.has('3') && [...counts.keys()].some(code=>
      !['3','5','6','7','8','800','801'].includes(code) && !excludedWithConsultation.includes(code))) {
      alerts.push(day+' · Nr. 3 nur allein oder zusammen mit Untersuchung Nr. 5, 6, 7, 8, 800 oder 801. Sitzungen prüfen.')
    }
  }
  return alerts
}
