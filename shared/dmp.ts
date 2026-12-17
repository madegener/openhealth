import {z} from 'zod'
import {asDate,iso} from './dates.js'

// Only the byte-identical local build may supply XML headers, labels and choices.
// Change together with the reviewed archives and the round-trip tests.
export const profileHash='704567611e8524d439c39329905ea8679bf963e8899d8c05ac3c6ba423703542'
type Answer =
  | {tag:'Ergebnistext',example:string,options:string[]}
  | {tag:'Ergebniswert',example:string,unit:string}
  | {tag:'Zeitpunkt_dttm',example:string}
type Observation={name:string,fields:Answer[],children:Observation[]}
export type DmpProfile={
  code:string,id:string,name:string,date:string,version:string,schema:string,sample:string,header:string,
  groups:{name:string,observations:Observation[]}[]
}
export type DmpField=Answer & {name:string,index:number,group:number,fixed:boolean}

export async function readProfiles(bytes:ArrayBuffer):Promise<DmpProfile[]> {
  if(!globalThis.crypto?.subtle) throw Error('Die Profilprüfung benötigt HTTPS oder localhost.')
  const sha=await crypto.subtle.digest('SHA-256',bytes)
  if(Array.from(new Uint8Array(sha),n=>n.toString(16).padStart(2,'0')).join('')!==profileHash)
    throw Error('Die Datei stimmt nicht mit dem geprüften Profilstand überein. Bitte laborprofile.json neu erzeugen.')
  return JSON.parse(new TextDecoder().decode(bytes))
}

export function variant(code:string) {
  if(code.startsWith('EHKS_')) return (code.startsWith('EHKS_ND')?'Nicht-Dermatologie':'Dermatologie')+
    (code.endsWith('_EV')?' · Ergänzende Verträge':' · Standard')
  return code.endsWith('_EE')?'Erstdokumentation':'Folgedokumentation'
}

export function fieldsFor(profile:DmpProfile) {
  const fields:DmpField[]=[]
  function visit(items:Observation[],group:number,prefix='') {
    for(const obs of items) {
      const title=prefix+obs.name
      obs.fields.forEach((f,i)=>{
        const name=title+(obs.fields.length>1?' · '+(i+1):'')
        fields.push({...f,name,index:fields.length,group,fixed:f.tag==='Ergebnistext' && f.options.length===1})
      })
      visit(obs.children,group,title+' › ')
    }
  }
  profile.groups.forEach((group,i)=>visit(group.observations,i))
  return fields
}

export function initialValues(fields:DmpField[],example=false) {
  return fields.map(f=>example || f.fixed ? f.example : '')
}

// Only observation values from the listed exercises. Keep the synthetic
// interface example's fixed age and document header throughout the lab.
export function screeningExercises(profile:DmpProfile) {
  const Y='Ja',N='Nein'
  if(profile.code==='EHKS_ND') return [
    {no:'8001',values:[N,'','','','','',N,Y]},
    {no:'8002',values:[Y,Y,N,N,Y,Y,Y,Y]}
  ]
  if(!['EHKS_D','EHKS_D_EV'].includes(profile.code)) return []
  const age=fieldsFor(profile)[0].example
  const extra=profile.code==='EHKS_D_EV'
  const result=[{no:extra?'8007':'8004',values:[
    age,Y,extra?N:Y, Y,N,Y,Y,extra?N:Y, Y,extra?Y:N,Y,N,Y,N,
    Y,extra?'2':'3',Y,N, Y,'Melanoma in situ','> 4 mm', Y,'0,1','1', N,'','',extra?N:Y,N,N,N,extra?N:Y
  ]}]
  if(!extra) result.unshift({no:'8003',values:[age,N,N,N,'','','','',N,'','','','','',N,'',N,Y,...Array(14).fill('')]})
  return result
}

// Selected ranges in the KBV Plausibilitätsregeln. Units are fixed by the
// selected example. A range is not a physiological recommendation.
function range(f:DmpField & {tag:'Ergebniswert'}):[number,number] | undefined {
  switch(f.name) {
    case 'Körpergröße': return [0,2.5]
    case 'Körpergewicht': return [0,500]
    case 'Blutdruck systolisch': return [50,300]
    case 'Blutdruck diastolisch': return [30,180]
    case 'HbA1c': return [0,21]
    case 'eGFR': return [0,200]
    case 'LDL-Cholesterin': return [0,999]
    case 'BMI-SDS': return [-3,6]
  }
  if(f.name.startsWith('CPG Item')) return [0,10]
  if(f.name.includes('PHQ-9 Summenwert')) return [0,27]
  if(f.name.includes('DAS-28-Wert')) return [0,9.9]
  if(f.name.startsWith('Aktueller FEV1-Wert')) return [1,299.9]
  if(f.name.includes('Tumordurchmesser') && f.unit==='mm') return [0.1,999.9]
  if(f.unit.includes('Anzahl')) return [0,99]
}

function checkAnswer(f:DmpField,value:string,date:string) {
  if(!value) return 'Angabe fehlt'
  if(f.tag==='Ergebnistext') return f.options.includes(value) ? '' : 'Unbekannte Auswahl'
  if(f.tag==='Zeitpunkt_dttm') {
    if(!/^(19|20)\d{2}-\d{2}-\d{2}$/.test(value) || isNaN(+asDate(value)) || iso(asDate(value))!==value)
      return 'Datum prüfen'
    return value>date ? 'Datum liegt nach der Dokumentation' : ''
  }
  const scale=f.example.split(/[.,]/)[1]?.length ?? 0
  const numeric=value.replace(',','.')
  const signed=f.name==='BMI-SDS'
  if(!/^-?\d{1,3}(\.\d{1,2})?$/.test(numeric) || (!signed && value.startsWith('-')) ||
    (numeric.split('.')[1]?.length ?? 0)>scale)
    return scale?'Zahl mit höchstens '+scale+' Nachkommastelle(n) eingeben':'Ganze Zahl von 0 bis 999 eingeben'
  const n=Number(numeric)
  const bounds=range(f)
  if(bounds && (n<bounds[0] || n>bounds[1]))
    return ('Wert von '+bounds[0]+' bis '+bounds[1]+' eingeben').replaceAll('.',',')
  return ''
}

export function omitted(fields:DmpField[],values:string[]) {
  const skip=new Set<number>()
  const biopsy=fields.find(f=>f.name.startsWith('Biopsie zu'))
  for(const field of fields) {
    const same=fields.filter(f=>f.group===field.group)
    const first=same[0]
    if(biopsy && values[biopsy.index]==='Nein' &&
       (field.group>biopsy.group || field.name.startsWith('Anzahl der entnommenen'))) skip.add(field.index)
    if(first!==field && first.name.startsWith('Verdachtsdiagnose') && values[first.index]==='Nein' &&
      !field.name.startsWith('Screening-')) skip.add(field.index)
    if(first!==field && first.name.startsWith('Angabe über die Verdachtsdiagnose') && values[first.index]==='Nein')
      skip.add(field.index)
    if(field.name.includes(' › ') && same.some(f=>f.name===field.name.split(' › ')[0] && values[f.index]==='Nein'))
      skip.add(field.index)
  }
  return skip
}

export function issues(fields:DmpField[],values:string[],date:string) {
  if(values.length!==fields.length) throw Error('Abweichende Feldanzahl')
  const skip=omitted(fields,values)
  const errors=fields.map(f=>skip.has(f.index)
    ? values[f.index]?'Diese Angabe entfällt bei der gewählten Antwort':''
    : checkAnswer(f,values[f.index],date))
  const sys=fields.findIndex(f=>f.name==='Blutdruck systolisch')
  const dia=fields.findIndex(f=>f.name==='Blutdruck diastolisch')
  if(sys>=0 && dia>=0 && !errors[sys] && !errors[dia] && Number(values[dia])>=Number(values[sys]))
    errors[dia]='Der diastolische Wert muss unter dem systolischen liegen'
  for(const field of fields) {
    if(field.name.startsWith('derzeit keine weitere') && values[field.index]==='Ja' &&
       fields.some(f=>f.name.startsWith('anderweitige Therapie') && values[f.index]==='Ja'))
      errors[field.index]='Die beiden Therapieangaben dürfen nicht beide Ja lauten'
    if(values[field.index]!=='Nein') continue
    const peers=fields.filter(f=>f.group===field.group && f.index>field.index)
    if((field.name.startsWith('Verdachtsdiagnose') || field.name.startsWith('Angabe über die Verdachtsdiagnose')) &&
       peers.some(peer=>/^(Malignes Melanom|Basalzellkarzinom|Spinozelluläres Karzinom|anderer Hautkrebs)$/.test(peer.name)
         && values[peer.index]==='Ja')) errors[field.index]='Die Einzelbefunde enthalten eine Verdachtsdiagnose'
    if(field.name.startsWith('Biopsie zu') && peers.some(peer=>peer.name.startsWith('Anzahl der entnommenen') && Number(values[peer.index])>0))
      errors[field.index]='Anzahl und Angabe zur Entnahme widersprechen sich'
  }
  return errors
}

export function saveDraft(profile:DmpProfile,values:string[]) {
  return JSON.stringify({format:'openhealth-dmp-labor-1',profileHash,code:profile.code,values},null,2)
}

export function readDraft(profiles:DmpProfile[],text:string) {
  const parsed=z.strictObject({
    format:z.literal('openhealth-dmp-labor-1'),profileHash:z.literal(profileHash),
    code:z.string(),values:z.array(z.string().max(512)).max(100)
  }).safeParse(JSON.parse(text))
  if(!parsed.success) throw Error('Format oder Profilstand des Entwurfs stimmt nicht.')
  const {code,values}=parsed.data
  const profile=profiles.find(p=>p.code===code)
  if(!profile) throw Error('Unbekannte Dokumentart.')
  const fields=fieldsFor(profile)
  if(values.length!==fields.length || fields.some(f=>{
    const v=values[f.index]
    if(f.fixed) return v!==f.example
    if(!v) return false
    if(f.tag==='Ergebnistext') return !f.options.includes(v)
    return f.tag==='Zeitpunkt_dttm' ? !/^\d{4}-\d{2}-\d{2}$/.test(v) : !/^[0-9.,-]{1,12}$/.test(v)
  })) throw Error('Felder oder Auswahlwerte des Entwurfs stimmen nicht mit der Dokumentart überein.')
  return {code,values}
}

function attr(s:string) {
  return s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}

function result(field:Answer,value:string) {
  let unit=''
  if(field.tag==='Ergebniswert') {
    unit=' U="'+attr(field.unit)+'"'
    const scale=field.example.split(/[.,]/)[1]?.length ?? 0
    const [digits,fraction='']=value.replace(',','.').split('.')
    const width=field.unit==='Prozent des Soll-Wertes' || field.unit==='kg' ? 3 : 1
    value=String(Number(digits.replace('-',''))).padStart(width,'0')
    if(Number(digits+'.'+fraction)<0) value='-'+value
    if(scale) value+=(field.example.includes(',')?',':'.')+fraction.padEnd(scale,'0')
  }
  return '<sciphox:'+field.tag+' V="'+attr(value)+'"'+unit+'/>'
}

// Header and software identifiers belong to the synthetic KBV reference, never to the practice.
// Generate the full observation tree anew, including nested findings and repeated answers.
export function schemaExample(profile:DmpProfile,values:string[]) {
  const fields=fieldsFor(profile)
  if(issues(fields,values,profile.date).some(Boolean)) throw Error('Offene Angaben prüfen.')
  const skip=omitted(fields,values)
  let index=0
  function render(items:Observation[]):string {
    const content=items.map(o=>{
      const answers=o.fields.map(f=>{
        const i=index++
        return skip.has(i)?'':result(f,values[i])
      }).join('')+render(o.children)
      return answers?'<sciphox:Beobachtung><sciphox:Parameter DN="'+attr(o.name)+'"/>'+answers+'</sciphox:Beobachtung>':''
    }).join('')
    return content?'<sciphox:Beobachtungen>'+content+'</sciphox:Beobachtungen>':''
  }
  const paragraphs=profile.groups.map(group=>{
    const body=render(group.observations)
    if(!body) return ''
    return '<paragraph><caption><caption_cd DN="'+attr(group.name)+'"/></caption><content>'+
    '<local_markup ignore="all" descriptor="sciphox"><sciphox:sciphox-ssu type="observation" country="de" version="v1">'+
    body+'</sciphox:sciphox-ssu></local_markup></content></paragraph>'
  }).filter(Boolean).join('\n')
  const xml='<?xml version="1.0" encoding="ISO-8859-15"?>\n'+
    '<!-- OpenHealth SCHEMATEST. Nur synthetische Daten. Kennungen und Software aus KBV-Beispiel. Kein XPM-Lauf. Kein Versand. -->\n'+
    '<levelone xmlns="urn::hl7-org/cda" xmlns:sciphox="urn::sciphox-org/sciphox" '+
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="urn::hl7-org/cda ../Schema/'+
    attr(profile.schema)+'">\n'+profile.header+'\n<body><section>\n'+paragraphs+'\n</section></body></levelone>\n'
  // Only characters common to ISO-8859-1 and -15 occur in the pinned profiles.
  if(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]|[\xa4\xa6\xa8\xb4\xb8\xbc-\xbe]/.test(xml))
    throw Error('Zeichen außerhalb des unterstützten Zeichensatzes.')
  return Uint8Array.from(xml,c=>c.charCodeAt(0))
}
