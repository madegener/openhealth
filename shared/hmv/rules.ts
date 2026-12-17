import {approvalStatus,carrierStatus,proofFor,proofValid,validOn} from './coverage.js'
import {plusMonths} from '../dates.js'
import {type Age,type Catalog,type Order,type Remedy,type Issue,type RecordState,type Receipt} from './model.js'

const strip=(s:string)=>s.replaceAll('-','')
export const fits=(code:string,pattern:string)=>strip(code).startsWith(strip(pattern))
const pair=([a,b]:string[],{first,second}:{first:string,second:string})=>
  fits(a,first)&&fits(b,second) || fits(b,first)&&fits(a,second)
export function ageFits(birth:string,date:string,{min,max}:Age,unknown=false) {
  if(min===null && max===null) return true
  if(!/^\d{4}-\d\d-\d\d$/.test(birth)||birth.startsWith('0000')) return unknown
  if(birth.includes('-00')) {
    const year=birth.slice(0,4)
    const month=birth.slice(5,7)
    const early=year+'-'+(month==='00'?'01':month)+'-01'
    const late=month==='00'?year+'-12-31':plusMonths(year+'-'+month+'-31',0)
    const oldest=+date.slice(0,4)- +year-Number(date.slice(5)<early.slice(5))
    const youngest=+date.slice(0,4)- +year-Number(date.slice(5)<late.slice(5))
    if(min!==null&&oldest<min||max!==null&&youngest>max) return false
    return min!==null&&youngest<min||max!==null&&oldest>max?unknown:true
  }
  const years=+date.slice(0,4)- +birth.slice(0,4)-Number(date.slice(5)<birth.slice(5))
  return (min===null||years>=min) && (max===null||years<=max)
}
export function diagnosisMatches(data:Catalog,value:string,other:string) {
  const q=value.trim().toUpperCase()
  const paired=other?data.needs.filter(n=>n.first&&n.second&&n.kind==='BVB')
    .flatMap(n=>[...(fits(other,n.first)?[n.second]:[]),...(fits(other,n.second)?[n.first]:[])]):[]
  const priority=new Set(paired.map(strip))
  const preferred=(c:string)=>{
    const s=strip(c)
    for(let i=3;i<=s.length;i++) if(priority.has(s.slice(0,i))) return true
    return false
  }
  if(!q&&!paired.length) return []
  const top:string[]=[],rest:string[]=[]
  for(const [code,label] of Object.entries(data.icd)) {
    if(code===q||q&&!code.startsWith(q)&&!(q.length>2&&label.toUpperCase().includes(q))) continue
    if(paired.length&&preferred(code)) top.push(code)
    else if(q&&rest.length<10) rest.push(code)
    if(top.length>=10||!paired.length&&rest.length>=10) break
  }
  return [...(Object.hasOwn(data.icd,q)?[q]:[]),...top,...rest].slice(0,10)
}
export function blankPossible(data:Catalog,o:Order,birth:string) {
  return data.blank.some(b=>(!b.group||b.group===o.group)&&pair(o.codes,b)&&ageFits(birth,o.date,b))
}
export const isolated=(m:string)=>['Elektrotherapie','Elektrostimulation','Wärmetherapie mittels Ultraschall'].includes(m)
export function findCases(o:Order,{person,history}:RecordState) {
  // A first order with two diagnoses can seed two independent follow-up chains
  // (P3-09, p. 24). A later secondary diagnosis never redefines the first order.
  const cases:{prefix:string,initial:Issue,last:string,items:Issue[]}[]=[]
  const prefixes=(current:Order)=>new Set(current.codes.filter(Boolean).map(c=>c.slice(0,3)))
  const match=(current:Order)=>cases.filter(c=>plusMonths(c.last,6)>=current.date &&
    prefixes(current).has(c.prefix))
  for(const entry of [...history].reverse().sort((a,b)=>a.order.date.localeCompare(b.order.date))) {
    if(entry.canceled || entry.person.id!==person.id || entry.person.lanr!==person.lanr ||
      entry.order.group!==o.group || entry.order.date>o.date) continue
    // A switch ends the matching case, even if a later order switches back.
    for(const c of match(entry.order)) if(!!c.initial.order.blank!==!!entry.order.blank)
      cases.splice(cases.indexOf(c),1)
    const hits=match(entry.order)
    if(!hits.length) for(const prefix of prefixes(entry.order)) cases.push({prefix,initial:entry,last:entry.order.date,items:[entry]})
    for(const c of hits) {c.last=entry.order.date;c.items.push(entry)}
  }
  const hits=match(o).filter(c=>!!c.initial.order.blank===!!o.blank)
  return hits.filter((c,n)=>!hits.slice(0,n).some(other=>other.items.length===c.items.length &&
    c.items.every((item,i)=>item===other.items[i])))
}

export function needsFor(data:Catalog,o:Order,person:RecordState['person']) {
  return data.needs.filter(n=>pair(o.codes,n)&&ageFits(person.birth,o.date,n)&&(!n.region||n.region===person.region))
}
export type Message={rule:string,field:string,text:string,level:'block'|'warn'|'info'|'correct'}
export function evaluate(o:Order,data:Catalog,state:RecordState) {
  const {approvals}=state
  const person=proofFor(state.person,state.proofs,o.date)
  const group=data.groups.find(g=>g.id===o.group)
  const messages:Message[]=[]
  const say=(rule:string,field:string,text:string,level:Message['level']='block')=>messages.push({rule,field,text,level})
  const missing=(field:string,label:string)=>say('P3-05',field,label+' fehlt.','warn')
  const codesOk=(patterns:string[])=>!patterns.length||patterns.some(p=>o.codes.some(c=>fits(c,p)))
  if(!validOn(data,o.date)) say('P2-01','group','Kein freigegebener Datenstand für dieses Datum.')
  if(o.date<person.birth) say('P3-05','group','Ausstellungsdatum vor der Geburt.')
  const card=person.card
  const carrier=carrierStatus(data.carriers,card.Kostentraegerkennung,o.date,person.region,card.KTAB)
  if(!proofValid(person,o.date)) say('P3-38','identity','Kein gültiger Versicherungsnachweis für dieses Quartal. Regressforderungen sind möglich.','warn')
  if(!(card.Versicherten_ID||card.SKT4124)||!card.Kostentraegerkennung||!card.Versichertenart||!card.WOP||!person.lanr||!person.bsnr)
    missing('identity','Vollständiges Personalienfeld')
  if(!card.Strasse&&!card.Postfach||!(card.Ort||card.PostfachOrt)||!(card.Postleitzahl||card.PostfachPostleitzahl))
    missing('identity','Anschrift im Personalienfeld')
  if(data.carriers&&card.Kostentraegerkennung&&carrier.reason) say('P3-38','identity',carrier.reason,carrier.fatal?'block':'warn')
  if(o.context&&(!['00','01','10','11'].includes(o.context.basis)||o.context.specialty)) say('P3-38','visit','Krankenhauskennzeichen sind für diese Testpraxis gesperrt.')
  if(o.context&&['01','11'].includes(o.context.basis)&&o.context.team.length!==9) say('P3-38','visit','ASV-Teamnummer ergänzen.')
  if(o.qualifiers?.some((q,n)=>(q.certainty||q.side)&&!o.codes[n])) say('P3-38','codes','Zusatzkennzeichen ohne zugehörigen ICD-Code.')
  if(o.codes[1]) say('P3-06','codes','Die Angabe eines zweiten ICD-10-GM-Codes ist nur zur Geltendmachung bestimmter besonderer Verordnungsbedarfe erforderlich.','info')
  if(o.area<0) missing('group','Heilmittelbereich')
  if(!o.group) missing('group','Diagnosegruppe')
  if(o.group && (!group || o.area!==group.area)) say('P3-10','group','Bereich und Gruppe stimmen nicht überein.')
  if(o.codes.some(c=>c&&!Object.hasOwn(data.icd,c))) say('P3-06','codes','ICD-Code im Prüfbestand nicht gefunden.')
  if(!o.codes.some(Boolean)) missing('codes','ICD-10-GM-Code')
  if(['UI1','UI2'].includes(o.group)) say('P3-07','group','Sofern mehrere Zehennägel behandelt werden müssen ist pro Zehennagel eine Verordnung auszustellen.','info')
  if(!o.diagnosis.trim()) missing('codes','Diagnosetext')
  if(group&&!codesOk(group.codes)) say('P3-07','codes','Erforderlicher ICD-Code fehlt. '+group.codes.join(', '))
  if(!o.symptoms.length) missing('symptoms','Leitsymptomatik')
  if(o.symptoms.some(s=>s==='i'?!group?.individual:!group?.symptoms[s]) || new Set(o.symptoms).size!==o.symptoms.length)
    say('P3-08','symptoms','Leitsymptomatik passt nicht zur Gruppe.')
  if(o.symptoms.includes('i')&&o.symptoms.length>1) say('P3-08','symptoms','Katalog oder individuelle Leitsymptomatik auswählen.')
  if(o.symptoms.includes('i')&&!o.description.trim()) say('P3-08','symptoms','Individuelle Leitsymptomatik als Text eintragen.')
  if(o.visit===null) missing('visit','Angabe zum Hausbesuch')
  const blank=blankPossible(data,o,person.birth)
  if(blank&&o.blank===null) say('P3-16','blank','Bitte über die Blankoverordnung entscheiden.')
  if(o.blank&&!blank) say('P3-16','blank','Die Voraussetzungen für Blanko sind nicht erfüllt.')
  const eligible=(m:Remedy)=>ageFits(person.birth,o.date,m,true)&&codesOk(m.codes)&&(!m.symptom||o.symptoms.includes(m.symptom as 'a'|'b'|'c'))
  const missingCodes=group?.primary.filter(m=>!codesOk(m.codes))??[]
  const primary=group?.primary.filter(eligible)??[]
  const extra=group?.extra.filter(eligible)??[]
  const combo=group?.combo.filter(eligible)??[]
  const maxLines=[1,4].includes(o.area)?1:3
  const all=[...o.primary,...(o.combo?[o.combo]:[]),...(o.extra?[o.extra]:[])]
  const names=all.map(l=>l.name)
  const indications=needsFor(data,o,person)
  const needs=indications.filter(n=>n.groups.includes(o.group))
  const acuteIndex=(n:typeof needs[number])=>fits(o.codes[0],n.first)?0:1
  const events=[...new Set(needs.filter(n=>n.months).map(acuteIndex))]
  o.acute.forEach((v,i)=>{if(v&&(!events.includes(i as 0|1)||v>o.date)) say('P3-18','acute','Akutereignis und Zuordnung prüfen.')})
  for(const note of new Set(needs.map(n=>n.note).filter(Boolean))) say('P3-18','acute',note,'info')
  const bvb=needs.some(n=>{
    const d=o.acute[acuteIndex(n)]
    return n.kind==='BVB'&&(!n.months||!!d&&d<=o.date&&plusMonths(d,n.months)>=o.date)
  })
  const lhm=needs.some(n=>n.kind==='LHM')
  const approved=approvals.filter(a=>!approvalStatus(a,person,o.date,data)&&a.codes.every(c=>o.codes.includes(c)))
  const approval=approved.find(a=>a.group===o.group&&
    (!a.remedies.length||names.length&&names.every(n=>a.remedies.includes(n))))
  const extended=!!approval||needs.some(n=>!n.region)
  const weekly=o.frequency?.unit==='einheiten_pro_woche' && !['ST3','DF','NF','QF'].includes(o.group)
  const limit=extended?(weekly&&o.frequency?Math.floor(12*(o.frequency.high??o.frequency.low)):null):group?.limit??null
  const cases=findCases(o,state)
  const orient=group&&!extended&&!o.blank&&!['DF','NF','QF','SAS','CF'].includes(group.id)?
    group.special&&codesOk(group.exceptions)?group.special:
    group.young&&ageFits(person.birth,o.date,{min:null,max:group.age},group.young<(group.orient??Infinity))?group.young:group.orient:null
  const qty=o.primary.length?o.primary.reduce((sum,l)=>sum+l.qty,0):o.combo?.qty??o.extra?.qty??0
  const massage=all.reduce((sum,l)=>sum+([...primary,...extra].find(m=>m.name===l.name)?.massage?l.qty:0),0)
  const used=cases.map(c=>({id:cases.some(x=>x!==c&&x.initial===c.initial)?c.initial.id+'/'+c.prefix:c.initial.id,total:c.items.reduce((s,i)=>s+i.qty,0),
    massage:c.items.reduce((s,i)=>s+i.massage,0),standard:c.items.reduce((s,i)=>s+(i.order.combo?.qty??0),0)}))
  if(o.blank) {
    if(all.length||o.frequency||o.parts.length) say('P3-16','blank','Bei Blanko müssen Heilmittel, Einheiten und Frequenz leer bleiben.')
  } else {
    if(!all.length) missing('therapy','Heilmittel')
    if(!o.frequency&&!['SAS','CF','UI1','UI2'].includes(o.group)) missing('frequency','Therapiefrequenz')
    if(o.frequency&&group?.frequencies.length&&o.frequency.unit!==group.frequencies[0].unit)
      say('P3-13','frequency','Frequenztyp der Diagnosegruppe verwenden.')
    if(o.frequency?.high && o.frequency.high<o.frequency.low) say('P3-13','frequency','Obergrenze der Frequenz prüfen.')
    for(const m of group?.primary??[]) if(names.includes(m.name)&&!codesOk(m.codes))
      say('P3-21','codes','Nur bei Diagnosen mit folgenden ICD-10-Codes ist die Verordnung des ausgewählten Heilmittels möglich. '+m.codes.join(', '))
    if(o.primary.length>maxLines || new Set(names).size!==names.length || o.primary.some(l=>!primary.some(m=>m.name===l.name)))
      say('P3-21','therapy','Vorrangige Heilmittel anhand von Alter, Diagnose und Symptomatik prüfen.')
    if(o.extra&&(![0,3].includes(o.area)||!extra.some(m=>m.name===o.extra?.name)))
      say('P3-22','therapy','Diese Ergänzung ist nicht zulässig.')
    if(o.extra&&!o.primary.length&&(!isolated(o.extra.name)||o.area!==0))
      say('P3-23','therapy','Nur Elektrotherapie, Elektrostimulation oder Ultraschall sind isoliert möglich.')
    if(o.combo&&(o.area!==0||o.primary.length||o.extra||!combo.some(m=>m.name===o.combo?.name))||
      o.parts.length&&(!o.combo||new Set(o.parts).size!==o.parts.length||o.parts.some(p=>![...primary,...extra].some(m=>m.name===p))))
      say('P3-19','therapy','Die Kombination ist für diese Auswahl nicht zulässig.')
    if(o.parts.length&&o.parts.length<3) say('P3-24','therapy','Mindestens drei Bestandteile wählen oder die Kombination ohne Einzelangaben verordnen.')
    for(const l of all) if(!l.qty) missing('therapy','Menge für '+l.name)
    if(extended) say('P3-11','therapy','Die Kriterien, um von der Höchstmenge je Verordnung abzuweichen, sind erfüllt. Die Anzahl der Behandlungseinheiten kann in Abhängigkeit der Therapiefrequenz für eine Behandlungsdauer von bis zu 12 Wochen bemessen werden.','info')
    if(limit!==null&&qty>limit) {
      if(extended) say('P3-11','therapy','Die Verordnungsmenge ist in Abhängigkeit von der Therapiefrequenz so zu bemessen, dass die Behandlungsdauer höchstens 12 Wochen umfasst.')
      else say('P3-11','therapy',qty+' Einheiten überschreiten die Höchstmenge von '+limit+'.',o.primary.length>1?'block':'correct')
    }
    if(o.primary.length&&o.extra&&o.extra.qty>qty) say('P3-11','therapy','Ergänzung auf '+qty+' Einheiten begrenzen.','correct')
    if(group && [...used,{massage:0,standard:0}].some(c=>
      group.massage&&massage&&c.massage+massage>group.massage || group.standard&&o.combo&&c.standard+o.combo.qty>group.standard))
      say('P3-11','therapy','Die Verordnungsmenge für Massagetechniken/Standardisierte Heilmittelkombination ist für die gewählte Diagnosegruppe auf max. 12 Einheiten je Verordnungsfall begrenzt.')
    if(orient&&Math.max(0,...used.map(c=>c.total))+qty>orient)
      say('P3-11','therapy',['UI1','UI2'].includes(o.group)
        ?'Die orientierende Behandlungsmenge des Verordnungsfalls ist überschritten, welche sich auf einen Zehennagel bezieht. Es sind weitere Verordnungen möglich, sofern das angestrebte Therapieziel nicht erreicht wurde oder mehrere Zehennägel therapiert werden. In diesem Fall sind die individuellen medizinischen Gründe in die Patientendokumentation zu übernehmen.'
        :'Die orientierende Behandlungsmenge des Verordnungsfalls ist überschritten. Es sind weitere Verordnungen möglich, sofern das angestrebte Therapieziel nicht erreicht wurde. In diesem Fall sind die individuellen medizinischen Gründe in die Patientendokumentation zu übernehmen.','info')
  }
  const lines=all.map(l=>{
    const positions=[...primary,...extra,...combo].find(m=>m.name===l.name)?.positions??[]
    const prices=positions.map(p=>o.prices[p]??data.prices[p])
    const cents=prices.length&&prices.every(Number.isInteger)?prices.reduce((s,p)=>s+p,0)*l.qty:null
    const title=l.name+(l===o.combo&&o.parts.length?' ('+o.parts.join('; ')+')':'')+(l.note?' '+l.note:'')
    return {title,qty:l.qty,positions,cents,extra:l===o.extra}
  })
  const cents=lines.length&&lines.every(l=>l.cents!==null)?lines.reduce((s,l)=>s+l.cents!,0):null
  const receipt:Receipt={person:{...person,card:{...card,Bedruckungsname:carrier.name??''}},order:o,version:data.version??state.version,profile:data.profile,versions:data.versions,qty,massage,
    cases:used.map(c=>c.id),bvb,lhm,approval,lines,cents,warnings:messages.filter(m=>m.level==='warn').map(m=>m.text)}
  return {receipt,indications,approved,missingCodes,primary,extra,combo,group,maxLines,blank,events,used,orient,limit,extended,messages,
    blocked:messages.some(m=>m.level==='block'||m.level==='correct')}
}
export function correct(o:Order,result:ReturnType<typeof evaluate>) {
  const max=result.extended?null:result.limit
  const cap=max!==null&&o.primary.length<=1?max:Infinity
  const limit=Math.min(result.receipt.qty,cap)
  return {...o,primary:o.primary.map(l=>({...l,qty:Math.min(cap,l.qty)})),
    extra:o.extra&&{...o.extra,qty:Math.min(limit,o.extra.qty)},combo:o.combo&&{...o.combo,qty:Math.min(cap,o.combo.qty)}}
}
