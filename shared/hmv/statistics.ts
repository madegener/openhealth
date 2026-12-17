import {diagnosisLine,personalRows} from './coverage.js'
import {areas,frequencyText,type Issue} from './model.js'

const yes=(v:boolean|null)=>v===null?'':v?'Ja':'Nein'
export function columns(i:Issue) {
  const {order:o,person:p}=i
  return {Datum:o.date,Name:p.last+', '+p.first,Geburtsdatum:p.birth,Versichertennummer:p.card.SKT4124||p.card.Versicherten_ID||'',
    Bereich:areas[o.area]||'',Hausbesuch:yes(o.visit),Therapiebericht:yes(o.report),ICD:o.codes.filter(Boolean).join('; '),
    Gruppe:o.group,BVB:yes(i.bvb),LHM:yes(i.lhm),Genehmigung:yes(!!i.approval),Blanko:yes(!!o.blank),
    Vorrangig:o.primary.map(l=>l.name).join('; '),Ergänzend:o.extra?.name??'',Kombination:o.combo?.name??''}
}
export const filters=['Name','Geburtsdatum','Versichertennummer','Bereich','Hausbesuch','Therapiebericht','ICD','Gruppe',
  'BVB','LHM','Genehmigung','Blanko','Vorrangig','Ergänzend','Kombination'] as const
export type Selection=Partial<Record<typeof filters[number]|'Von'|'Bis',string>>
export function select(items:Issue[],f:Selection) {
  return items.filter(i=>{
    const row=columns(i)
    return !i.canceled&&(!f.Von||row.Datum>=f.Von)&&(!f.Bis||row.Datum<=f.Bis)&&filters.every(key=>{
      const v=f[key]
      if(!v) return true
      if(key==='ICD'||key==='Vorrangig') return v.split(';').every(term=>row[key].split('; ').includes(term.trim()))
      return key==='Name'?row.Name.toLowerCase().includes(v.toLowerCase()):row[key]===v
    })
  })
}
export function totals(items:Issue[]) {
  return {qty:items.reduce((s,i)=>s+i.qty,0),cents:items.some(i=>i.cents===null&&!i.order.blank)?null:
    items.reduce((s,i)=>s+(i.cents??0),0)}
}
function values(i:Issue) {
  const {order:o,person:p}=i
  return {...columns(i),Menge:o.blank?'':i.qty,Euro:i.cents===null?'':(i.cents/100).toFixed(2).replace('.',','),
    Zusatzinformation:o.memo,Diagnose:o.diagnosis,Diagnose1:diagnosisLine(o,0),Diagnose2:diagnosisLine(o,1),
    VerordnendePerson:i.author,Kontaktart:o.context?.basis||'00',ASVTeam:o.context?.team,Fachgruppe:o.context?.specialty,
    Nachweis:p.proof,Kartentyp:p.card.type,SKT4124:p.card.SKT4124,Druckvorname:p.card.Vorname,Drucknachname:p.card.Nachname,
    Personalienfeld:personalRows(i.person,o).join(' | '),Druckname:i.person.card.Bedruckungsname,
    Postfach:i.person.card.Postfach,Land:i.person.card.Wohnsitzlaendercode,Versicherungsende:i.person.card.Ende,
    Personengruppe:i.person.card.BesonderePersonengruppe,Titel:i.person.card.Titel,Namenszusatz:i.person.card.Namenszusatz,
    Vorsatzwort:i.person.card.Vorsatzwort,Anschriftenzusatz:i.person.card.Anschriftenzusatz,
    Symptome:o.symptoms.join(', '),Leitsymptomatik:o.description,
    Heilmittel:i.lines.map(l=>l.qty+' × '+l.title).join('; '),Frequenz:frequencyText(o.frequency),
    Dringlich:yes(o.urgent),Ziel:o.goal,Akutereignis:o.acute.join('; '),Kasse:i.person.card.Name,
    IK:i.person.card.Kostentraegerkennung,LANR:i.person.lanr,BSNR:i.person.bsnr,
    Genehmigungsende:i.approval?.until,Vermerk:i.approval?.note,GenehmigteMittel:i.approval?.remedies.join('; '),
    GenehmigteCodes:i.approval?.codes.join('; '),GenehmigteGruppe:i.approval?.group,GenehmigendeKasse:i.approval?.carrier,
    Positionen:i.lines.map(l=>l.positions.join('+')).join('; '),Stornodatum:i.canceled,
    Anschrift:[i.person.card.Strasse,i.person.card.Hausnummer,i.person.card.Postleitzahl,i.person.card.Ort].filter(Boolean).join(' '),
    Versichertenart:i.person.card.Versichertenart,WOP:i.person.card.WOP,DMP:i.person.card.DMP_Kennzeichnung,
    Akutereignis1:o.acute[0],Akutereignis2:o.acute[1],Mengen:i.lines.map(l=>l.qty).join('; '),
    Bestandteile:o.parts.join('; '),Datenstand:i.profile,Version:i.version,ID:i.id}
}
const cell=(v:unknown)=>{
  const raw=String(v??'')
  return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(raw)?"'":'')+raw.replaceAll('"','""')+'"'
}
export function csv(items:Issue[]) {
  if(!items.length) return ''
  return '\uFEFF'+[Object.keys(values(items[0])),...items.map(i=>Object.values(values(i)))]
    .map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n'
}
