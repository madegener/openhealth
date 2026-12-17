import {useState} from 'react'
import {Download,Filter,FileText} from 'lucide-react'
import {manualSchema,type ManualCard,areas,money,frequencyText,costNote,physician,type Receipt,type Issue,type Order,type Approval,type Catalog} from '../../../shared/hmv/model'
import {columns,filters,select,totals,type Selection} from '../../../shared/hmv/statistics'
import {useQuery,Loading,padDate,downloadFile,saveFile,ErrorBox,useAction,Modal} from '../common'
import {personalRows,diagnosisLine} from '../../../shared/hmv/coverage'
import {plusMonths} from '../../../shared/dates'

export function Detail({item:i,prices=true}:{item:Receipt,prices?:boolean}) {
  const {order:o,person:p}=i
  const lines=[
    ['Versichert',p.card.Bedruckungsname||p.card.Name,p.card.SKT4124||p.card.Versicherten_ID,p.card.Kostentraegerkennung],
    ['Ausstellung',padDate(o.date),physician,p.lanr,p.bsnr],
    ['Bereich',areas[o.area],o.group],
    ['Diagnosen',diagnosisLine(o,0),diagnosisLine(o,1),o.diagnosis],
    ['Leitsymptomatik',o.symptoms.map(s=>s==='i'?'individuell':s).join(', '),o.description],
    ['Heilmittel',o.blank?'BLANKOVERORDNUNG':'',...i.lines.map(l=>[l.extra?'Ergänzung':'',l.qty||'–','×',l.title,prices?money(l.cents):''].filter(Boolean).join(' '))],
    ['Frequenz',frequencyText(o.frequency)],
    ['Angaben',o.visit===null?'Hausbesuch offen':o.visit?'Hausbesuch ja':'Hausbesuch nein',o.report?'Therapiebericht ja':'Therapiebericht nein',o.urgent?'Dringlich in 14 Tagen':''],
    ['Bedarf',i.bvb?'BVB':'',i.lhm?'LHM':'',...o.acute.filter(Boolean).map(padDate)],
    ['Genehmigung',i.approval?.carrier,i.approval?.codes.join(', '),i.approval?.group,i.approval?.remedies.join(', '),
      i.approval&&(i.approval.until?'bis '+padDate(i.approval.until):'unbefristet'),i.approval?.note],
    ['Ziele und Befunde',o.goal],
    ['Nur für die Akte',o.memo],
    ['Storniert am','canceled' in i&&typeof i.canceled==='string'?padDate(i.canceled):''],
    ['Prüfstand',i.profile,prices&&i.cents!==null?money(i.cents):'']
  ]
  return <div className="hm-detail"><h3>{p.first} {p.last} · {padDate(p.birth)}</h3>
    {lines.map(([label,...values])=><div key={label}><b>{label}</b><span>{values.filter(Boolean).join(' · ')||'–'}</span></div>)}
    <details><summary>Personalienfeld und Datenstand</summary><pre style={{overflow:'auto'}}>{personalRows(p,o).join('\n')}</pre>
      {Object.entries(i.versions).map(([k,v])=><p key={k}>{k} · {v}</p>)}</details>
    {i.warnings.map(w=><p className="hm-warn" key={w}>{w}</p>)}</div>
}
export function FileButton({item}:{item:Issue}) {
  const action=useAction()
  const path='/modules/hmv/patients/'+item.person.id+'/orders/'+item.id+'/pdf'
  const download=(overlay=false)=>action.run(async()=>{
    const blob=await downloadFile(path+(overlay?'?mode=overlay':''))
    saveFile(blob,(overlay?'Aufdruck-Test-':'Test-Muster13-')+item.id.slice(0,8)+'.pdf')
  })
  return <><button className="btn" disabled={action.busy} onClick={()=>download()}><FileText size={16}/>Test-PDF</button>
    <details><summary>Testaufdruck auf Vordruck</summary>
      <p>Unkalibrierter Test mit Kennzeichnung. Erst auf weißem A5-Papier in Originalgröße drucken und gegen einen Testvordruck legen.</p>
      <button className="btn" disabled={action.busy} onClick={()=>download(true)}>Nur Aufdruck laden</button>
    </details><ErrorBox message={action.error}/></>
}
export function Statistics({pid,allow}:{pid:string,allow:boolean}) {
  const {data,error}=useQuery<Issue[]>('/modules/hmv/statistics')
  const [f,filter]=useState<Selection>({})
  const [person,scope]=useState(false)
  const [item,open]=useState<Issue>()
  const action=useAction()
  if(!data) return <Loading error={error}/>
  const rows=select(person?data.filter(i=>i.person.id===pid):data,f)
  const sum=totals(rows)
  const active=Object.entries(f).filter(([,v])=>v)
  return <section className="hm-stats">
    <div className="hm-row"><h3>Eigene Verordnungen</h3>
      <button className="btn" aria-pressed={person} onClick={()=>scope(!person)}>Nur diese Akte</button>
      {allow&&<button className="btn" disabled={action.busy||!rows.length} onClick={()=>action.run(async()=>{
        saveFile(await downloadFile('/modules/hmv/statistics',{ids:rows.map(i=>i.id)}),'Verordnungen-Test.csv')
      })}><Download size={15}/>CSV</button>}
      {allow&&<button className="link" disabled={action.busy} onClick={()=>action.run(async()=>{
        saveFile(await downloadFile('/modules/hmv/statistics',{includeCanceled:true}),'Alle-eigenen-Verordnungen-mit-Storno.csv')
      })}>Alle eigenen Belege inkl. Storno exportieren</button>}</div>
    <ErrorBox message={action.error}/>
    <details><summary><Filter size={15}/> Filter wählen</summary><div className="hm-filters">
      {(['Von','Bis',...filters] as const).map(key=>{
        const update=(v:string)=>filter({...f,[key]:v})
        const choices=['Hausbesuch','Therapiebericht','Blanko','BVB','LHM','Genehmigung'].includes(key)?['Ja','Nein']:
          Array.from(new Set(data.map(i=>columns(i)[key as typeof filters[number]]).filter(Boolean))).sort()
        return <label key={key}>{key}
          {['Von','Bis','Geburtsdatum','Name','ICD','Vorrangig'].includes(key)?
            <input type={['Von','Bis','Geburtsdatum'].includes(key)?'date':'text'} value={f[key]??''}
              placeholder={['ICD','Vorrangig'].includes(key)?'Mehrere mit ; trennen':''} onChange={e=>update(e.target.value)}/>:
            <select value={f[key]??''} onChange={e=>update(e.target.value)}>
              <option value="">Alle</option>{choices.map(v=><option key={v}>{v}</option>)}</select>}</label>
      })}</div></details>
    {(person||active.length>0)&&<div className="hm-buttons">{active.map(([k,v])=><button key={k} onClick={()=>filter({...f,[k]:''})}>{k} · {v} ×</button>)}
      <button className="link" onClick={()=>{scope(false);filter({})}}>Alle Filter zurücksetzen</button></div>}
    <div className="hm-inset" role="status">{rows.length} {rows.length===1?'Verordnung':'Verordnungen'} · {sum.qty} Einheiten · {sum.cents===null?'Preise unvollständig':money(sum.cents)}</div>
    <div className="hm-scroll" tabIndex={0}><table><thead><tr>{['Datum','Person','Geboren','Versicherten-Nr.','Gruppe','Blanko','ICD','Bedarf','Menge','Preis'].map(k=><th key={k}>{k}</th>)}</tr></thead>
      <tbody>{rows.map(i=><tr key={i.id}><td><button className="link" onClick={()=>open(i)} aria-label={'Details '+i.order.group+' '+i.person.first}>{padDate(i.order.date)}</button></td>
        <td>{columns(i).Name}</td><td>{padDate(i.person.birth)}</td><td>{i.person.card.SKT4124||i.person.card.Versicherten_ID}</td>
        <td>{i.order.group}</td><td>{i.order.blank?'Ja':'Nein'}</td><td>{columns(i).ICD}</td>
        <td>{[i.bvb&&'BVB',i.lhm&&'LHM',i.approval&&'Genehmigt'].filter(Boolean).join(', ')||'–'}</td>
        <td>{i.order.blank?'–':i.qty}</td><td>{money(i.cents)}</td></tr>)}</tbody></table></div>
    <small>{costNote}</small>
    {item&&<Modal title="Verordnungsdetails" onClose={()=>open(undefined)}><Detail item={item}/><FileButton item={item}/></Modal>}
  </section>
}
export function ApprovalForm({data,o,carrier,item,save,busy}:{data:Catalog,o:Order,carrier:string,item?:Approval,
  save:(v:Approval)=>void,busy:boolean}) {
  const [v,set]=useState<Approval>(()=>item??{carrier,group:o.group,codes:o.codes.filter(Boolean),until:plusMonths(o.date,12),note:'',remedies:[]})
  const g=data.groups.find(g=>g.id===v.group)
  return <div className="hm-flow"><label>Kasse · IK<input maxLength={9} inputMode="numeric" value={v.carrier} onChange={e=>set({...v,carrier:e.target.value})}/></label>
    {v.carrier!==carrier&&<button className="link" onClick={()=>set({...v,carrier})}>Aktuelle Kasse übernehmen</button>}
    <div className="hm-grid">{[0,1].map(n=><label key={n}>ICD-Code {n+1}<input value={v.codes[n]??''} onChange={e=>{
      const codes=[...v.codes];codes[n]=e.target.value.toUpperCase();set({...v,codes})
    }}/></label>)}</div>
    <label>Diagnosegruppe<select value={v.group} onChange={e=>set({...v,group:e.target.value,remedies:[]})}>
      <option value="">Bitte wählen</option>{data.groups.map(g=><option key={g.id}>{g.id}</option>)}</select></label>
    <label>Gültig bis · leer für unbefristet<input type="date" value={v.until} onChange={e=>set({...v,until:e.target.value})}/></label>
    {g&&<details><summary>Auf bestimmte Mittel beschränken ({v.remedies.length})</summary>
      {[...g.primary,...g.extra,...g.combo].map(m=><label key={m.name} className="hm-check"><input type="checkbox" checked={v.remedies.includes(m.name)}
        onChange={e=>set({...v,remedies:e.target.checked?[...v.remedies,m.name]:v.remedies.filter(n=>n!==m.name)})}/>{m.name}</label>)}</details>}
    <label>Vermerk<textarea value={v.note} onChange={e=>set({...v,note:e.target.value})}/></label>
    <button className="btn primary" disabled={busy||!carrier||!v.carrier||!g||!v.codes.some(Boolean)} onClick={()=>save({carrier:v.carrier,group:v.group,until:v.until,note:v.note,remedies:v.remedies,codes:v.codes.filter(Boolean)})}>Genehmigung speichern</button>
  </div>
}
export function ManualForm({initial,save,busy}:{initial?:ManualCard,save:(v:ManualCard)=>void,busy:boolean}) {
  const [v,set]=useState<ManualCard>(()=>initial??{type:'KVK',Kostentraegerkennung:'',Versicherten_ID:'',SKT4124:'',
    WOP:'',Versichertenart:'1',Strasse:'',Hausnummer:'',Postleitzahl:'',Ort:'',Vorname:'',Nachname:''})
  const valid=manualSchema.safeParse(v)
  function field(key:keyof ManualCard,label:string,maxLength=80) {
    return <label>{label}<input maxLength={maxLength} value={v[key]} onChange={e=>set({...v,[key]:e.target.value})}/></label>
  }
  return <div className="hm-flow">
    <small>Nur synthetische Angaben. Für eine vorhandene Test-eGK sind Änderungen gesperrt.</small>
    <div className="hm-grid">
      <label>Nachweis<select value={v.type} onChange={e=>set({...v,type:e.target.value as ManualCard['type'],Versicherten_ID:'',SKT4124:''})}>
        <option value="KVK">Test-KVK</option><option value="SKT">Sonstiger Kostenträger</option></select></label>
      {field('Kostentraegerkennung','IK des Kostenträgers',9)}
      {v.type==='KVK'?field('Versicherten_ID','Versichertennummer',12):field('SKT4124','Zusatzangabe FK 4124')}
      <label>Versichertenart<select value={v.Versichertenart} onChange={e=>set({...v,Versichertenart:e.target.value as ManualCard['Versichertenart']})}>
        <option value="1">Mitglied</option><option value="3">Familienversichert</option><option value="5">Rente</option></select></label>
      {field('WOP','Wohnortprinzip (WOP)',2)}
    </div>
    <p>Aktuelle Druckanschrift und abweichender Name</p>
    <small>Leere Namensfelder übernehmen die Angaben der Akte. Die Adresse bleibt beim erneuten Einlesen erhalten.</small>
    <div className="hm-grid">
      {field('Vorname','Vorname')}{field('Nachname','Nachname')}
      {field('Strasse','Straße')}{field('Hausnummer','Hausnummer',10)}
      {field('Postleitzahl','Postleitzahl',10)}{field('Ort','Ort')}
    </div>
    {!valid.success&&<small>Eine bekannte neunstellige IK, WOP mit zwei Ziffern und Versichertennummer oder SKT-Zusatzangabe ergänzen.</small>}
    {v.type==='SKT'&&v.SKT4124.length>12&&<p>Der Druck berücksichtigt die ersten zwölf Zeichen.</p>}
    <button className="btn primary" disabled={busy||!valid.success} onClick={()=>valid.success&&save(valid.data)}>Testpersonalien speichern</button>
  </div>
}
