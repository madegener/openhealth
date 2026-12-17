import { Button, Toggle } from '@/components/ui/button'
import { CommandItem, CommandList } from '@/components/ui/command'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useId,useState} from 'react'
import {Check,Plus,Trash2} from 'lucide-react'
import {diagnosisText,symptomText,basisNames,changeGroup,areas,emptyLine,frequencyText,money,units,type Order,type Line,type RecordState,type Catalog,type Remedy} from '../../../shared/hmv/model'
import {blankPossible,evaluate,diagnosisMatches,isolated,correct} from '../../../shared/hmv/rules'
import {padDate,api,useQuery,useAction,ErrorBox} from '../common'
import type {ChartEntry} from '../../../shared/types'

type Props={data:Catalog,state:RecordState,o:Order,update:(value:Order)=>void,prices:boolean,
  result:ReturnType<typeof evaluate>,approve?:()=>void,write:boolean}
export function jump(id:string) {
  const box=document.getElementById('hm-'+id)
  box?.scrollIntoView({block:'center'})
  box?.querySelector<HTMLElement>('input,select,button,textarea')?.focus({preventScroll:true})
}
function Diagnosis({value,label,data,other,change}:{value:string,label:string,data:Catalog,other:string,change:(v:string)=>void}) {
  const id=useId()
  const [open,show]=useState(false)
  const [index,focus]=useState(0)
  const found=open?diagnosisMatches(data,value,other):[]
  function select(code:string) {change(code);show(false);focus(0)}
  return <div className="hm-lookup"><Label>{label}
    <Input role="combobox" aria-controls={id} aria-expanded={!!found.length} aria-autocomplete="list"
      aria-activedescendant={found[index]?id+index:undefined} value={value} autoComplete="off" placeholder="Code oder Begriff"
      onChange={e=>{focus(0);show(true);change(e.target.value.toUpperCase())}}
      onFocus={()=>show(true)} onBlur={()=>show(false)} onKeyDown={e=>{
        if(e.key==='Escape') show(false)
        if(!found.length) return
        if(e.key==='Enter'||e.key==='Tab'&&found[0]===value) {
          if(e.key==='Enter') e.preventDefault()
          select(found[index]??found[0])
        }
        if(['ArrowUp','ArrowDown'].includes(e.key)) {
          e.preventDefault()
          const next=(index+(e.key==='ArrowDown'?1:-1)+found.length)%found.length
          focus(next);document.getElementById(id+next)?.scrollIntoView({block:'nearest'})
        }
      }}/></Label>
    {!!found.length&&<CommandList aria-label={label} id={id}>{found.map((code,n)=><CommandItem key={code} id={id+n} aria-selected={n===index} onClick={()=>select(code)}>
      <b>{code}</b> {data.icd[code]}</CommandItem>)}</CommandList>}
  </div>
}
const toggle=<T,>(a:T[],v:T)=>a.includes(v)?a.filter(t=>t!==v):[...a,v]
export function Editor({data,state,o,update,prices,result:r,approve,write}:Props) {
  const {group:g,receipt,primary,extra,combo}=r
  const [notice,setNotice]=useState('')
  const [showChart,openChart]=useState(false)
  const chart=useQuery<ChartEntry[]>(showChart?'/patients/'+state.person.id+'/entries':null)
  const action=useAction()
  const patch=(changes:Partial<Order>)=>update({...o,...changes})
  const context=o.context??{basis:'00' as const,team:'',specialty:''}
  const qualifiers:NonNullable<Order['qualifiers']>=o.qualifiers??[{certainty:'',side:''},{certainty:'',side:''}]
  function append(field:'diagnosis'|'description'|'goal',text:string,replace=false) {
    const next=[!replace&&o[field],text].filter(Boolean).join('; ')
    const max=field==='diagnosis'?800:500
    if(next.length>max) {setNotice('Die Auswahl überschreitet '+max+' Zeichen. Bitte zuerst die Eingabe kürzen.');return}
    patch({[field]:next})
  }
  const describe=(codes:string[])=>diagnosisText(codes,data)
  function reset(next:Order) {
    if(o.primary.length||o.extra||o.combo||o.symptoms.length) setNotice('Gruppe geändert. Leitsymptomatik, Mittel, Frequenz und Akutereignis bitte neu prüfen.')
    update(next)
  }
  function changeCodes(i:number,value:string) {
    const codes:[string,string]=[...o.codes]
    codes[i]=value
    const next={...o,codes}
    if(!o.diagnosis||o.diagnosis===describe(o.codes)) next.diagnosis=describe(codes)
    if(!blankPossible(data,next,state.person.birth)||o.codes[i]!==value) next.blank=null
    if(o.codes[i]!==value) {
      next.acute=['','']
      if(o.qualifiers) {
        next.qualifiers=[...o.qualifiers]
        next.qualifiers[i]={certainty:'',side:''}
      }
    }
    update(next)
  }
  function changeBlank(blank:boolean) {
    if(blank&&(o.primary.length||o.combo||o.extra)) setNotice('Blanko gewählt. Mittel, Mengen und Frequenz wurden entfernt.')
    patch(blank?{blank,frequency:null,primary:[],extra:null,combo:null,parts:[]}:
      {blank,frequency:o.frequency??g?.frequencies.find(f=>f.default)??null})
  }
  function line(l:Line,replace:(l:Line|null)=>void) {
    const cost=receipt.lines[l===o.extra?receipt.lines.length-1:l===o.combo?0:o.primary.indexOf(l)]
    return <div className="hm-line" key={l.name}><div className="hm-row">
      <strong>{l.name}</strong>
      {prices&&<small>{cost?.cents!=null&&l.qty>1&&money(cost.cents/l.qty)+' × '+l.qty+' = '}{cost?.cents==null?'Preis offen':money(cost.cents)}</small>}
      <Input type="number" aria-label={'Einheiten '+l.name} min="1" max="999" value={l.qty||''} placeholder="Anzahl"
        onChange={e=>replace({...l,qty:Number(e.target.value)})}/>
      <Button variant="ghost" className="danger" aria-label={l.name+' entfernen'} onPress={()=>replace(null)}><Trash2 size={16}/></Button>
    </div><Input className="hm-note" aria-label={'Zusatz '+l.name} maxLength={120} value={l.note}
      placeholder="+ Freitext, z. B. als Doppelbehandlung" onChange={e=>replace({...l,note:e.target.value})}/></div>
  }
  const options=(label:string,items:Remedy[],set:(v:string)=>void)=>
    <NativeSelect value="" aria-label={label} onChange={e=>set(e.target.value)}><option value="" disabled>{label}</option>
      {items.map(m=><option value={m.name} key={m.name}>{m.name}</option>)}</NativeSelect>
  const f=o.frequency
  const dates=(code:string)=>Array.from(new Set(state.history.filter(i=>!i.canceled)
    .flatMap(i=>i.order.acute.filter((day,n)=>i.order.codes[n]===code&&day&&day<=o.date))))
  return <div className="hm-flow">
    <section id="hm-group">
      <div className="hm-row"><h3>1 · Diagnose</h3>
        <Input aria-label="Ausstellungsdatum" type="date" value={o.date} onChange={e=>{
          if(e.target.value) patch({date:e.target.value,blank:null})
        }}/></div>
      <Label>Heilmittelbereich<NativeSelect aria-label="Heilmittelbereich" value={o.area} onChange={e=>reset(changeGroup({...o,area:+e.target.value}))}>
        <option value="-1">Aus der Gruppe bestimmen</option>{areas.map((a,i)=><option key={a} value={i}>{a}</option>)}</NativeSelect></Label>
      <div id="hm-codes" className="hm-grid">{o.codes.map((v,i)=><Diagnosis key={i} data={data} value={v} label={i?'Zweiter ICD-Code':'ICD-10-GM'}
        change={value=>changeCodes(i,value)} other={o.codes[1-i]}/>)}</div>
      {o.codes.some(Boolean)&&<Disclosure><DisclosureTrigger>Diagnosesicherheit und Seitenlokalisation</DisclosureTrigger>
        {o.codes.map((code,index)=>code&&<div className="hm-grid" key={index}>
          <Label>Sicherheit {code}<NativeSelect value={qualifiers[index].certainty} onChange={e=>{
            const next:typeof qualifiers=[...qualifiers]
            next[index]={...next[index],certainty:e.target.value as typeof next[number]['certainty']}
            patch({qualifiers:next})
          }}>{['','G','V','A','Z'].map((v,n)=><option value={v} key={v}>{['Offen','Gesichert','Verdacht','Ausschluss','Zustand nach'][n]}</option>)}</NativeSelect></Label>
          <Label>Seite {code}<NativeSelect value={qualifiers[index].side} onChange={e=>{
            const next:typeof qualifiers=[...qualifiers]
            next[index]={...next[index],side:e.target.value as typeof next[number]['side']}
            patch({qualifiers:next})
          }}>{['','L','R','B'].map((v,n)=><option value={v} key={v}>{['Offen','Links','Rechts','Beidseits'][n]}</option>)}</NativeSelect></Label>
        </div>)}</Disclosure>}
      <Label>Diagnosegruppe<NativeSelect aria-label="Diagnosegruppe" value={o.group} onChange={e=>reset(changeGroup(o,data.groups.find(g=>g.id===e.target.value)))}>
        <option value="">Gruppe wählen</option>{data.groups.filter(g=>o.area<0||o.area===g.area).sort((a,b)=>a.id.localeCompare(b.id,'de',{numeric:true}))
          .map(g=><option key={g.id} value={g.id}>{g.id} · {g.name}{[...new Set(r.indications.filter(n=>n.groups.includes(g.id)).map(n=>n.kind))].map(k=>' · '+k)}{r.approved.some(a=>a.group===g.id)?' · Genehmigung':''}</option>)}</NativeSelect></Label>
      <Label>Behandlungsrelevante Diagnosen<Textarea rows={2} maxLength={800} value={o.diagnosis} onChange={e=>patch({diagnosis:e.target.value})}/></Label>
      <div className="hm-buttons">
        {describe(o.codes)&&o.diagnosis!==describe(o.codes)&&<Button variant="link" onPress={()=>patch({diagnosis:describe(o.codes)})}>ICD-Text einsetzen</Button>}
        <Button variant="link" onPress={()=>openChart(!showChart)}>{showChart?'Akte schließen':'Aus Akte übernehmen'}</Button>
        {write&&o.diagnosis&&o.codes.some(Boolean)&&o.codes.every(c=>!c||Object.hasOwn(data.icd,c))&&<Button variant="link" isDisabled={action.busy} onPress={()=>action.run(async()=>{
          await api('/patients/'+state.person.id+'/entries','POST',{title:'Diagnose · '+o.codes.filter(Boolean).join(', '),content:o.diagnosis})
          setNotice('Diagnose in der Akte dokumentiert.')
        })}>Diagnose in Akte speichern</Button>}
      </div>
      <ErrorBox message={action.error||chart.error}/>
      {showChart&&<div className="hm-inset">{chart.data?.length===0?'Keine Einträge vorhanden.':chart.data?.map(e=><div key={e.id}>
        <b>{e.title}</b><p>{e.content.slice(0,120)}</p><div className="hm-buttons">
          <Button variant="link" onPress={()=>{
            if(e.content.length>800) {setNotice('Bitte einen Auszug bis 800 Zeichen übernehmen.');return}
            const codes=(e.title+' '+e.content).match(/[A-Z]\d\d(?:\.[\d-]+)?/g)?.filter(c=>data.icd[c])
            patch({diagnosis:e.content,qualifiers:undefined,...(codes?.length?{codes:[codes[0],codes[1]??''],blank:null,acute:['','']}: {})})
          }}>Als Diagnose</Button>
          <Button variant="link" onPress={()=>append('diagnosis',e.content)}>Diagnose ergänzen</Button>
          <Button variant="link" onPress={()=>append('description',e.content)}>Zur Leitsymptomatik</Button>
          <Button variant="link" onPress={()=>append('goal',e.content)}>Als Befund</Button></div></div>)}</div>}
      {g&&<Disclosure><DisclosureTrigger>Kataloghinweise zu {g.id}</DisclosureTrigger>{g.notes.map(n=><p key={n}>{n}</p>)}</Disclosure>}
      {notice&&<div role="status" className="hm-inset">{notice} <Button variant="link" onPress={()=>setNotice('')}>OK</Button></div>}
    </section>
    {g&&<section id="hm-symptoms"><h3>2 · Leitsymptomatik</h3>
      {([...Object.keys(g.symptoms),...(g.individual?['i']:[])] as Order['symptoms']).map(s=>
        <Label className="hm-check" key={s}><NativeCheckbox checked={o.symptoms.includes(s)} onChange={()=>{
          const symptoms:Order['symptoms']=s==='i'?(o.symptoms.includes('i')?[]:['i']):toggle(o.symptoms,s).filter(x=>x!=='i')
          const description=symptomText(o,g,symptoms)
          if(description.length>500) {setNotice('Bitte zuerst die Leitsymptomatik kürzen.');return}
          patch({symptoms,description})
        }}/><span>{s==='i'?'Patientenindividuell':s+') '+g.symptoms[s]}</span></Label>)}
      <Textarea aria-label="Leitsymptomatik als Text" maxLength={500} rows={2} placeholder="Klartext ergänzen" value={o.description}
        onChange={e=>patch({description:e.target.value})}/>
    </section>}
    {(r.blank||o.blank)&&<section className="hm-choice" id="hm-blank">
      {o.blank===null?<><h3>Blankoverordnung möglich</h3><p>Die Diagnose in Verbindung mit der Diagnosegruppe entspricht den Kriterien einer Blankoverordnung. Soll eine Blankoverordnung ausgestellt werden?</p>
        <Button variant="plain" onPress={()=>changeBlank(true)}><b>Ja,</b> Heilmittel, Behandlungseinheiten und Therapiefrequenz werden vom Therapeuten festlegt. Die Verordnung unterliegt nicht der Wirtschaftlichkeitsprüfung.</Button>
        <Button variant="plain" onPress={()=>changeBlank(false)}><b>Nein,</b> auf eine Blankoverordnung wird aus medizinischen Gründen verzichtet. Angaben zu Heilmittel(n), Behandlungseinheiten und Therapiefrequenz sind vom Arzt festzulegen.</Button></>:
        <div className="hm-row"><b>{o.blank?'BLANKOVERORDNUNG':'Ärztlich festgelegt'}</b>
          <Button variant="outline" onPress={()=>changeBlank(!o.blank)}>{o.blank?'Selbst festlegen':'Zu Blanko wechseln'}</Button></div>}
    </section>}
    {!!r.events.length&&<section id="hm-acute"><h3>Akutereignis</h3>
      {r.events.map(i=><Label key={i}>Datum für {o.codes[i]}<Input type="date" max={o.date} value={o.acute[i]} onChange={e=>{
        const acute:Order['acute']=[...o.acute];acute[i]=e.target.value;patch({acute})
      }}/>{dates(o.codes[i]).map(v=><Button variant="link" key={v} onPress={()=>{
        const acute:Order['acute']=[...o.acute];acute[i]=v;patch({acute})
      }}>{padDate(v)} übernehmen</Button>)}</Label>)}
      <small>{r.receipt.bvb?'Besonderer Verordnungsbedarf erfüllt.':'Kein passendes Ereignis im gültigen Zeitraum.'}</small>
    </section>}
    {g&&!o.blank&&(!r.blank||o.blank===false)&&<section id="hm-therapy"><div className="hm-row"><h3>3 · Heilmittel</h3>
      <span>{r.limit!==null?'Max. '+r.limit+' Einheiten':'Nach Bedarf'}</span></div>
      {approve&&<Button variant="link" onPress={approve}><Plus size={15}/> Genehmigung erfassen</Button>}
      {!!r.missingCodes.length&&<Disclosure><DisclosureTrigger>Weitere Mittel mit ICD-Voraussetzung</DisclosureTrigger>
        {r.missingCodes.map(m=><p key={m.name}><b>{m.name}</b> · {m.codes.join(', ')}</p>)}</Disclosure>}
      {!o.combo&&<>
        {o.primary.map((l,i)=>line(l,next=>patch({primary:o.primary.flatMap((m,n)=>n===i?next?[next]:[]:[m])})))}
        {(!o.extra||o.primary.length>0)&&o.primary.length<r.maxLines&&primary.length>0&&options('Vorrangiges Heilmittel hinzufügen',primary.filter(m=>!o.primary.some(l=>l.name===m.name)),
          name=>patch({primary:[...o.primary,emptyLine(name)]}))}
        {o.extra?line(o.extra,extra=>patch({extra})):!!extra.some(m=>o.primary.length||isolated(m.name))&&options(o.primary.length?'Ergänzung hinzufügen':'Isoliertes Heilmittel wählen',
          o.primary.length?extra:extra.filter(m=>isolated(m.name)),name=>patch({extra:emptyLine(name,r.receipt.qty)}))}
      </>}
      {!o.primary.length&&!o.extra&&combo.length>0&&<>{o.combo?<>
        {line(o.combo,l=>patch({combo:l,parts:l?o.parts:[]}))}
        <Disclosure open={!!o.parts.length}><DisclosureTrigger>Bestandteile angeben · {o.parts.length} gewählt</DisclosureTrigger>
          <small>Keine oder mindestens drei wählen</small>
          {[...primary,...extra].map(m=><Label key={m.name} className="hm-check"><NativeCheckbox checked={o.parts.includes(m.name)}
            onChange={()=>patch({parts:toggle(o.parts,m.name)})}/>{m.name}</Label>)}</Disclosure>
      </>:<Button variant="link" onPress={()=>patch({combo:emptyLine(combo[0].name)})}><Plus size={16}/>Standardisierte Heilmittelkombination</Button>}</>}
      {r.messages.some(m=>m.level==='correct')&&<Button variant="outline" onPress={()=>{
        const next=correct(o,r)
        setNotice('Mengen auf zulässige Werte korrigiert. Bitte erneut prüfen.');update(next)
      }}>Mengen korrigieren</Button>}
      <div id="hm-frequency"><b>Therapiefrequenz</b><div className="hm-buttons">
        {g.frequencies.map(freq=><Toggle variant="plain" key={frequencyText(freq)} isSelected={frequencyText(f)===frequencyText(freq)}
          onPress={()=>patch({frequency:freq})}>{frequencyText(freq)}{freq.default?' · Richtlinie':''}</Toggle>)}
        {!f&&<Button variant="plain" onPress={()=>patch({frequency:{unit:g.frequencies[0]?.unit??'einheiten_pro_woche',low:1,high:null}})}>Eigene Frequenz</Button>}
      </div>
      {f&&<div className="hm-row">
        <Input type="number" aria-label="Frequenz von" step="0.1" min="0.1" value={f.low||''} onChange={e=>patch({frequency:{...f,low:+e.target.value}})}/>
        bis <Input type="number" aria-label="Frequenz bis" step="0.1" min="0.1" value={f.high??''} onChange={e=>patch({frequency:{...f,high:+e.target.value||null}})}/>
        <NativeSelect aria-label="Frequenztyp" disabled={!!g.frequencies.length} value={f.unit} onChange={e=>patch({frequency:{...f,unit:e.target.value as typeof f.unit}})}>
          {Object.entries(units).map(([v,n])=><option value={v} key={v}>{n}</option>)}</NativeSelect>
        <Button variant="ghost" aria-label="Frequenz entfernen" onPress={()=>patch({frequency:null})}><Trash2 size={16}/></Button>
      </div>}</div>
    </section>}
    <section id="hm-visit"><h3>Weitere Angaben</h3>
      <div className="hm-buttons">Hausbesuch {([true,false] as const).map(v=><Toggle variant="plain" key={String(v)} isSelected={o.visit===v}
        onPress={()=>patch({visit:v})}>{v?'Ja':'Nein'}{o.visit===v&&<Check size={14}/>}</Toggle>)}</div>
      <Label className="hm-check"><NativeCheckbox checked={o.report} onChange={e=>patch({report:e.target.checked})}/>Therapiebericht anfordern</Label>
      <Label className="hm-check"><NativeCheckbox checked={o.urgent} onChange={e=>patch({urgent:e.target.checked})}/>Dringlicher Bedarf innerhalb von 14 Tagen</Label>
      <Label>Therapieziele, weitere Befunde und Hinweise<Textarea rows={2} value={o.goal} maxLength={500} onChange={e=>patch({goal:e.target.value})}/></Label>
      <Disclosure><DisclosureTrigger>Interne Notiz und besondere Druckangaben</DisclosureTrigger>
        <Label>Zusatzinformation für die Akte · kein Aufdruck<Textarea value={o.memo||''} maxLength={500}
          onChange={e=>patch({memo:e.target.value})}/></Label>
        <Label>Rechtsgrundlage<NativeSelect value={context.basis} onChange={e=>patch({context:{
          basis:e.target.value as typeof context.basis,team:'',specialty:''}})}>
          {Object.entries(basisNames).filter(([id])=>['00','01','10','11'].includes(id))
            .map(([id,name])=><option key={id} value={id}>{name}</option>)}</NativeSelect></Label>
        {['01','11'].includes(context.basis)&&<Label>ASV-Teamnummer<Input inputMode="numeric" maxLength={9}
          value={context.team} onChange={e=>patch({context:{...context,team:e.target.value.replace(/\D/g,'')}})}/></Label>}
      </Disclosure>
    </section>
  </div>
}
