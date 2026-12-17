import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Progress } from '@/components/ui/feedback'
import { FormActions, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Navigation } from '@/components/ui/navigation'
import { Textarea } from '@/components/ui/textarea'
import {useEffect,useRef,useState} from 'react'
import {BarChart3,ClipboardPlus,History,Settings2,Copy,ShieldCheck,ArrowRight} from 'lucide-react'
import {can} from '../../../shared/access'
import type {Patient,User} from '../../../shared/types'
import {calendarDate} from '../../../shared/dates'
import {areas,fresh,repeat,money,orderSchema,type Catalog,type UpdateStatus,type RecordState,type Issue,type Order,type Approval} from '../../../shared/hmv/model'
import {evaluate,blankPossible} from '../../../shared/hmv/rules'
import {Loading,api,Modal,padDate,ErrorBox,useAction,useQuery,downloadFile,saveFile} from '../common'
import {approvalStatus,proofValid,validOn} from '../../../shared/hmv/coverage'
import {preferences,fromDefaults,type Defaults} from '../../../shared/hmv/preferences'
import {Editor,jump} from './Editor'
import {ManualForm,ApprovalForm,Detail,FileButton,Statistics} from './Review'
import './hmv.css'

type Tab='Neu'|'Verlauf'|'Statistik'|'Vorgaben'
const tabs=[['Neu',ClipboardPlus],['Verlauf',History],['Statistik',BarChart3],['Vorgaben',Settings2]] as const
export default function Hmv({me,patient}:{me:User,patient:Patient}) {
  const path='/modules/hmv/patients/'+patient.id+'/orders'
  const record=useQuery<RecordState>(path,patient.revision)
  const automatic=record.data?.automatic
  const catalog=useQuery<Catalog>(record.data&&!automatic?'/modules/hmv/catalog':null)
  if(!record.data||!automatic&&!catalog.data) return <Loading error={catalog.error||record.error}/>
  return <Workspace key={me.id+'/'+patient.id+'/'+patient.revision} me={me} initial={record.data} fixed={catalog.data} path={path}/>
}
const unavailable:Catalog={profile:'KBV und GKV · Automatisch',versions:{},groups:[],needs:[],icd:{},prices:{},blank:[]}
function useUpdates(automatic:boolean,date:string) {
  const [check,tick]=useState(0)
  const [reload,refresh]=useState(0)
  const retry=()=>{tick(n=>n+1);refresh(n=>n+1)}
  useEffect(()=>{
    if(!automatic) return
    const poll=()=>tick(n=>n+1)
    const id=setInterval(poll,60_000)
    window.addEventListener('focus',poll)
    return ()=>{clearInterval(id);window.removeEventListener('focus',poll)}
  },[automatic])
  const status=useQuery<UpdateStatus>(automatic?'/modules/hmv/updates':null,check)
  const selected=status.data?.releases.find(r=>r.from<=date&&date<=r.until)
  const query=useQuery<Catalog>(selected?'/modules/hmv/catalog?date='+selected.from:null,selected?.hash+'-'+reload)
  const data=selected&&query.data?.version===selected.hash?query.data:undefined
  const message=status.error||query.error||(!status.data||selected&&!query.data?'Stammdaten werden geladen …':
    selected?'Stammdaten werden übernommen …':!status.data.releases.length&&!status.data.lastAttempt?
    'Erste Aktualisierung steht aus. Die verfügbaren Zeiträume erscheinen hier automatisch.':'Für dieses Datum fehlen gültige KBV- oder GKV-Stammdaten. Eingaben bleiben erhalten.')
  return {status:status.data,data,message,retry}
}
function Comparison({state}:{state:RecordState}) {
  const {data,error}=useQuery<Catalog>('/modules/hmv/comparison')
  const [o,update]=useState<Order>(()=>fresh('2027-01-01'))
  if(!data) return <Loading error={error}/>
  const isolated={...state,history:[],approvals:[],draft:undefined}
  const result=evaluate(o,data,isolated)
  return <div className="hm-flow">
    <strong>Stichtagsvergleich · Nur Vorschau ohne Historie und Ausstellung</strong>
    {Object.entries(data.versions).map(([k,v])=><small key={k}>{k} · {v}</small>)}
    {o.date.slice(0,7)!=='2027-01'?<div className="hm-inset">
      Kein freigegebener Vergleichsbestand für {padDate(o.date)}.
      <Button variant="outline" onPress={()=>update({...o,date:'2027-01-01'})}>Zum 01.01.2027</Button></div>:
      <><Editor data={data} o={o} update={update} result={result} state={isolated} write={false} prices/>
      <b>{[result.receipt.bvb&&'BVB',result.receipt.lhm&&'LHM',money(result.receipt.cents)].filter(Boolean).join(' · ')}</b>
      {result.messages.map((m,n)=><p key={n}>{m.rule} · {m.text}</p>)}</>}
  </div>
}
function Workspace({me,initial,fixed,path}:{me:User,initial:RecordState,fixed?:Catalog,path:string}) {
  const automatic=!!initial.automatic
  const key='hmv-settings-v1/'+me.id
  const [initialSettings]=useState(()=>{
    try{return preferences(localStorage.getItem(key),fixed??unavailable)}catch{return preferences(null,fixed??unavailable)}
  })
  const [prefs,setPrefs]=useState<Defaults>(initialSettings.prefs)
  const [askPrices,ask]=useState(initialSettings.ask)
  const [legacy,archive]=useState({content:'',source:'',date:''})
  const today=()=>!fixed||validOn(fixed,calendarDate())?calendarDate():fixed.validFrom||calendarDate()
  const newOrder=()=>fromDefaults(today(),prefs)
  const [state,setState]=useState(initial)
  const [o,set]=useState<Order>(()=>initial.draft?{...initial.draft,prices:prefs.rates}:newOrder())
  const {status,data:currentData,message:missing,retry}=useUpdates(automatic,o.date)
  const data=fixed??currentData??unavailable
  const [applied,apply]=useState<string>()
  const ready=!!fixed||!!data.version&&data.version===applied
  const [tab,go]=useState<Tab>('Neu')
  const [notice,notify]=useState(initial.draft?'Gespeicherten Entwurf geöffnet.':'')
  const [dirty,mark]=useState(false)
  const [dialog,show]=useState<'confirm'|'manual'|'approval'|'cancel'|'detail'|'reset'>()
  const [approval,edit]=useState<(Approval & {id:string})>()
  const [current,view]=useState<Issue>()
  const [next,plan]=useState<Order>()
  const [comparison,compare]=useState(false)
  const [position,choose]=useState(Object.keys(data.prices)[0])
  const localPrefs=useRef<string|null>(null)
  useEffect(()=>{
    if(!automatic) return
    show(previous=>previous==='confirm'||previous==='manual'||previous==='approval'?undefined:previous)
    if(!data.version||data.version===applied) return
    let raw=localPrefs.current
    try {raw??=localStorage.getItem(key)} catch { /* use in-memory preferences */ }
    const next=preferences(raw,data)
    setPrefs(next.prefs)
    ask(next.ask)
    choose(Object.keys(data.prices)[0])
    set(previous=>({...previous,prices:next.prefs.rates,
      blank:previous.blank&&!blankPossible(data,previous,initial.person.birth)?null:previous.blank}))
    if(applied) notify('Stammdaten gewechselt. Eingaben und Preise bitte erneut prüfen.')
    apply(data.version)
  },[data.version])
  const action=useAction()
  const top=useRef<HTMLDivElement>(null)
  const canDo=(right:string)=>can(me,'hmv.'+right)
  const price=prefs.rates[position]??data.prices[position]
  const r=evaluate(o,data,state)
  const {receipt:i}=r
  const issues=r.messages.filter(m=>m.level!=='warn'||m.rule==='P3-38'||dirty||o.group||state.draft)
  const p=i.person
  const last=state.history.find(i=>!i.canceled)
  const close=()=>{show(undefined);action.clear()}
  useEffect(()=>{
    if(!dirty) return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function settings(changes:Partial<Defaults>) {
    const v={...prefs,...changes}
    setPrefs(v)
    localPrefs.current=JSON.stringify(v)
    try {localStorage.setItem(key,localPrefs.current)} catch {notify('Lokaler Speicher gesperrt. Änderungen gelten nur bis zum Schließen.')}
    if(changes.rates) set({...o,prices:v.rates})
  }
  function change(v:Order) {set(v);mark(true);notify('')}
  function open(v:Order,replace=false) {
    if(dirty&&!replace) {plan(v);show('reset');return}
    const blank=v.blank&&ready&&validOn(data,v.date)&&!blankPossible(data,v,p.birth)?null:v.blank
    set({...v,blank,prices:prefs.rates});mark(false);notify('');go('Neu');close()
    top.current?.scrollIntoView({block:'start'})
  }
  const reuse=(i:Issue)=>open(repeat(i.order,today(),prefs.rates))
  function approvalDialog(a?:Approval&{id:string}) {edit(a);show('approval')}
  function save(command:{action:string,[key:string]:unknown},message:string) {
    void action.run(async()=>{
      const dated=automatic&&!['cancel','legacy'].includes(command.action)&&command.order!==null
      const binding=dated?{catalogVersion:data.version,catalogDate:o.date}:{}
      try {
        await api(path,'POST',{...command,...binding,revision:state.revision})
      } catch(error) {
        if(automatic) retry()
        throw error
      }
      const s=await api<RecordState>(path)
      setState(s);close();notify(message)
      if(command.action==='legacy') archive({date:'',content:'',source:''})
      if(command.action==='issue') {go('Verlauf');set(newOrder());mark(false)}
      if(command.action==='prepare') {mark(false);if(!command.order)set(newOrder())}
      if(command.action!=='approval') top.current?.scrollIntoView({block:'start'})
    })
  }
  if(askPrices&&ready) return <div className="hm"><section>
    <h3>Neue Preise · {data.priceSource}</h3>
    <p>Es gibt eigene Preise. Sollen die neuen Preise die bisherigen Änderungen ersetzen?</p>
    <div className="hm-buttons">
      <Button variant="outline" onPress={()=>{settings({rates:prefs.rates});ask(false)}}>Eigene Preise behalten</Button>
      <Button variant="outline" onPress={()=>{settings({rates:{}});ask(false)}}>Mit neuen Preisen überschreiben</Button>
    </div></section></div>
  const issue=()=>save({action:'issue',order:o,confirmed:true,acceptWarnings:true},'Testverordnung ausgestellt. Der Beleg ist jetzt abrufbar.')
  return <div className="hm" ref={top}>
    <div className="hm-header"><div><h2>Heilmittel verordnen</h2><small>Muster 13 · {data.profile} {automatic&&ready&&<>· {padDate(data.validFrom!)} bis {padDate(data.validUntil!)}</>} · Nur Testdaten</small></div>
      <Navigation aria-label="Heilmittel verordnen">{tabs.map(([name,Icon])=>name==='Statistik'&&!canDo('statistics.read')?null:
        <Button variant="plain" key={name} aria-label={name} aria-current={tab===name?'page':undefined} onPress={()=>{go(name);notify('')}}><Icon size={16}/>{name}{name==='Neu'&&dirty?' •':''}</Button>)}</Navigation>
    </div>
    {status?.ok===false&&<p role="alert" className="hm-inset">
      Die letzte Aktualisierung ist fehlgeschlagen. Nur bereits geprüfte Zeiträume sind verfügbar.
    </p>}
    {status?.ok&&status.checkedAt&&Date.now()-Date.parse(status.checkedAt)>26*3600000&&
      <p role="alert" className="hm-inset">Letzte Aktualisierung vor mehr als 26 Stunden. Bitte den Aktualisierungsdienst prüfen.</p>}
    {notice&&<p className="hm-inset" role="status">{notice}</p>}
    {!dialog&&<ErrorBox message={action.error}/>}
    {tab==='Neu'&&<>
      <div className="hm-buttons hm-tools">
        {last&&<Button variant="outline" onPress={()=>reuse(last)}><Copy size={16}/> Letzte übernehmen · {last.order.group}</Button>}
        {state.draft&&<Button variant="link" onPress={()=>open(state.draft!)}>Entwurf öffnen</Button>}
        <Button variant="link" onPress={()=>open(newOrder())}>Neu beginnen</Button>
        {ready&&(!p.card.Versicherten_ID||state.manual)&&canDo('prepare.write')&&
          <Button variant="link" onPress={()=>show('manual')}>Testpersonalien bearbeiten</Button>}
        {state.draft&&canDo('prepare.write')&&<Button variant="link" className="danger" onPress={()=>{plan(undefined);show('reset')}}>Entwurf löschen</Button>}
      </div>
      {!ready?<section className="hm-flow">
        <Label>Ausstellungsdatum<Input type="date" value={o.date} onChange={e=>{
          if(e.target.value) change({...o,date:e.target.value,blank:null})
        }}/></Label>
        <div role="status">{missing}</div>
        <div className="hm-buttons">
          {status?.releases.map(r=><Button variant="outline" key={r.hash}
            onPress={()=>change({...o,date:r.from,blank:null})}>{padDate(r.from)} bis {padDate(r.until)}</Button>)}
          <Button variant="link" onPress={retry}>Stände neu laden</Button>
        </div>
      </section>:<div className="hm-layout">
        <Editor data={data} state={state} o={o} update={change} prices={prefs.prices} result={r} write={can(me,'core.records.write')}
          approve={canDo('approval.write')?()=>approvalDialog():undefined}/>
        <div className="hm-panel" role="complementary" id="hm-identity">
          <div className="hm-person"><div className="hm-row"><ShieldCheck size={18}/><b>Prüfung</b><span>{o.group||'Muster 13'}</span></div>
            <strong>{p.first} {p.last}</strong><small>{padDate(p.birth)} · {i.person.card.Bedruckungsname||p.card.Name||'Keine VSD'} · {p.card.SKT4124||p.card.Versicherten_ID}</small>
            {proofValid(p,o.date)?<small>Testnachweis vom {padDate(p.proof!)}</small>:(p.card.Versicherten_ID||p.card.SKT4124)&&canDo('prepare.write')&&
              <Button variant="link" isDisabled={action.busy||!validOn(data,o.date)} onPress={()=>
                {if(state.manual?.type!=='KVK'||!['Vorname','Nachname','Strasse','Ort'].some(k=>p.card[k])||
                window.confirm('Eigene Namens- oder Adressangaben bleiben beim erneuten Einlesen erhalten. Nachweis erfassen?'))
                save({action:'proof',date:o.date},'Testnachweis in der Akte erfasst.')}}>Test-VSD für dieses Quartal einlesen</Button>}
          </div>
          <div className="hm-totals" aria-live="polite">
            <div className="hm-row"><strong>{o.blank?'Blankoverordnung':i.qty+' Einheiten'}</strong>
              {!o.blank&&prefs.prices&&<b>{money(i.cents)}</b>}</div>
            {!o.blank&&r.orient&&<>{(r.used.length?r.used:[{id:'',total:0}]).map((c,n)=><div key={c.id}>
              <small>Fall {n+1} · {c.total+i.qty} von {r.orient} zur Orientierung</small>
              <Progress aria-label={'Fall '+(n+1)+' · Orientierungsmenge'} max={r.orient!} value={c.total+i.qty}/></div>)}</>}
            {(i.bvb||i.lhm||i.approval)&&<div className="hm-tags">{i.bvb&&<b>BVB</b>}{i.lhm&&<b>LHM</b>}{i.approval&&<b>Individuell genehmigt</b>}</div>}
          </div>
          <div className="hm-messages" aria-live="polite">
            {issues.map((m,n)=><Button variant="plain" key={n} className={'hm-'+m.level} onPress={()=>jump(m.field)}>
              <b>{{warn:'Hinweis',block:'Gesperrt',correct:'Korrigieren',info:'Info'}[m.level]} · {m.rule}</b>{m.text}</Button>)}
            {!issues.length&&<p className="hm-ok">{!dirty&&!o.group?'Mit einem ICD-Code oder der Diagnosegruppe beginnen.':'Keine offenen Hinweise'}</p>}
          </div>
          <div className="hm-foot">
            {canDo('prescription.write')&&<Button isDisabled={r.blocked||action.busy} onPress={()=>show('confirm')}>Vorschau prüfen <ArrowRight size={16}/></Button>}
            {canDo('prepare.write')&&<Button variant="outline" isDisabled={action.busy||!orderSchema.safeParse(o).success} onPress={()=>
              save({action:'prepare',order:o},'Entwurf in dieser Akte gespeichert.')}>Entwurf speichern</Button>}
            {dirty&&<small>Ungespeichert · vor Aktenwechsel sichern</small>}
          </div>
        </div>
      </div>}
    </>}
    {tab==='Verlauf'&&<div className="hm-flow">
      <section><div className="hm-row"><h3>Verordnungen · {state.history.length}</h3>
        <Button variant="outline" onPress={()=>open(newOrder())}>Neue Verordnung</Button></div>
        {!state.history.length&&<p>Noch keine Testverordnungen.</p>}
        {state.history.map(item=><div key={item.id} className="hm-history">
          <b>{padDate(item.order.date)} · {item.order.group} · {item.order.codes.filter(Boolean).join(' / ')}</b>
          <p>{item.order.blank?'BLANKOVERORDNUNG':item.lines.map(l=>l.qty+' × '+l.title).join(' · ')}</p>
          <small>{item.author} {prefs.prices&&money(item.cents)} {item.canceled&&' · Storniert am '+padDate(item.canceled)}</small>
          <div className="hm-buttons"><Button variant="link" onPress={()=>{view(item);show('detail')}}>Details</Button>
            <Button variant="outline" onPress={()=>reuse(item)}><Copy size={15}/> Übernehmen</Button>
            {!item.canceled&&<>
              <FileButton item={item}/>
              {canDo('cancel.write')&&<Button variant="link" className="danger" onPress={()=>{view(item);show('cancel')}}>Stornieren</Button>}</>}
          </div></div>)}
      </section>
      <section><h3>Altverordnungen vor Oktober 2020</h3>
        {state.legacy?.map((a,n)=><Disclosure key={n}><DisclosureTrigger>{padDate(a.date)} · {a.source}</DisclosureTrigger>
          <p style={{whiteSpace:'pre-wrap'}}>{a.content}</p></Disclosure>)}
        {canDo('prescription.write')&&<Disclosure><DisclosureTrigger>Altbeleg dokumentieren</DisclosureTrigger>
          <Label>Datum des Altbelegs<Input type="date" value={legacy.date} min={p.birth} max="2020-09-30"
            onChange={e=>archive({...legacy,date:e.target.value})}/></Label>
          <Label>Quelle<Input maxLength={120} value={legacy.source} onChange={e=>archive({...legacy,source:e.target.value})}/></Label>
          <Label>Dokumentation des Altbelegs<Textarea maxLength={7000} value={legacy.content} onChange={e=>archive({...legacy,content:e.target.value})}/></Label>
          <Button variant="outline" isDisabled={action.busy||!legacy.source.trim()||!legacy.content.trim()||!legacy.date||legacy.date>= '2020-10-01'||legacy.date<p.birth}
            onPress={()=>save({action:'legacy',legacy},'Altbeleg archiviert.')}>Als Altbeleg archivieren</Button>
        </Disclosure>}</section>
      <section><h3>Genehmigungen</h3>{state.approvals.map(a=><div key={a.id} className="hm-row">
        {a.group} · {a.codes.join(', ')} · {a.until?'bis '+padDate(a.until):'unbefristet'}
         · {a.carrier} · {ready?approvalStatus(a,p,o.date,data)||'gültig':'Stand fehlt'}
        {ready&&canDo('approval.write')&&<Button variant="link" onPress={()=>approvalDialog(a)}>Bearbeiten</Button>}</div>)}
        {ready&&canDo('approval.write')&&<Button variant="link" onPress={()=>approvalDialog()}>Genehmigung erfassen</Button>}</section>
    </div>}
    {tab==='Statistik'&&<Statistics pid={p.id} allow={canDo('export.read')}/>}
    {tab==='Vorgaben'&&<div className="hm-flow">{ready&&<section><h3>Persönliche Vorgaben für neue Verordnungen</h3>
      <Label>Bereich<NativeSelect value={prefs.area} onChange={e=>settings({area:+e.target.value})}><option value="-1">Offen</option>
        {areas.map((a,n)=><option value={n} key={a}>{a}</option>)}</NativeSelect></Label>
      <Label>Hausbesuch<NativeSelect value={String(prefs.visit)} onChange={e=>settings({visit:e.target.value==='null'?null:e.target.value==='true'})}>
        <option value="null">Offen</option><option value="true">Ja</option><option value="false">Nein</option></NativeSelect></Label>
      <Label className="hm-check"><NativeCheckbox checked={prefs.report} onChange={e=>settings({report:e.target.checked})}/>Therapiebericht anfordern</Label>
      <small>Gilt für dieses Konto in diesem Browser.</small></section>}
      {ready&&<section><h3>Preise · {data.priceSource}</h3>
        <Label className="hm-check"><NativeCheckbox checked={prefs.prices} onChange={e=>settings({prices:e.target.checked})}/>Preise bei der Verordnung anzeigen</Label>
        <div className="hm-grid"><Label>Position<NativeSelect value={position} onChange={e=>choose(e.target.value)}>
          {Object.keys(data.prices).map(k=><option key={k}>{k}</option>)}</NativeSelect></Label>
          <Label>Eigener Preis in Cent<Input type="number" min={0} max={999999} value={price} onChange={e=>settings({rates:{...prefs.rates,[position]:+e.target.value}})}/></Label></div>
        <Button variant="link" onPress={()=>{if(window.confirm('Alle eigenen Preise durch die Preise des Katalogs ersetzen?'))settings({rates:{}})}}>Prüfpreise wiederherstellen</Button>
      </section>}
      {automatic&&<section><h3>Automatische Aktualisierung</h3>
        <p>{status?.checkedAt?'Zuletzt erfolgreich geprüft am '+new Date(status.checkedAt).toLocaleString('de-DE',{timeZone:'Europe/Berlin'}):'Noch keine erfolgreiche Prüfung.'}</p>
        {status?.releases.map(r=><div key={r.hash}>{padDate(r.from)} bis {padDate(r.until)}</div>)}
        <Button variant="link" onPress={retry}>Stände neu laden</Button>
      </section>}
      <section><h3>Lokale Unterlagen</h3>
        <small>{automatic?'KBV- und GKV-Stammdaten zum Ausstellungsdatum. Die PDF-Unterlagen sind feste Referenzen.':data.validFrom?'Stichtagsprofil · Januar 2027 · nur Testausstellungen':'Prüfdateien mit historischen Gültigkeitszeiträumen. Nur zur Erprobung.'}</small>
        {Object.entries(data.versions).map(([k,v])=><div key={k}><b>{k}</b> {v}</div>)}
        {['heilmittel-2025.pdf','heilmittel-2027.pdf','diagnosen.pdf','rahmen.pdf'].map((file,n)=>{
          const title=['Heilmittel-Richtlinie ab 05.08.2025','Heilmittel-Richtlinie ab 01.01.2027','Diagnoseliste BVB und LHM','Besondere Verordnungsbedarfe · Anhang 1 ab Seite 16'][n]
          const load=()=>downloadFile('/modules/hmv/references/'+file)
          return <div key={file} className="hm-row">
            <Button variant="link" onPress={()=>action.run(async()=>saveFile(await load(),file))}>{title} · PDF</Button>
            <Button variant="outline" aria-label={title+' anzeigen'} onPress={()=>{
              const viewer=window.open('about:blank','_blank')
              if(viewer) viewer.opener=null
              void action.run(async()=>{
                try {
                  const blob=await load()
                  if(!viewer||viewer.closed) {saveFile(blob,file);return}
                  const href=URL.createObjectURL(blob)
                  viewer.location.replace(href+(file==='rahmen.pdf'?'#page=16':''))
                  setTimeout(()=>URL.revokeObjectURL(href),60000)
                } catch(e) {viewer?.close();throw e}
              })
            }}>Anzeigen</Button>
          </div>
        })}
      </section>
      <section><Button variant="outline" aria-expanded={comparison} onPress={()=>compare(!comparison)}>Regulären Katalog für Januar 2027 vergleichen</Button>
        {comparison&&<Comparison state={state}/>}</section></div>}
    {dialog&&(ready||!['confirm','manual','approval'].includes(dialog))&&<Modal className="hm-modal" title={{manual:'Testpersonalien ohne eGK',confirm:'Vorschau · Muster 13',approval:'Individuelle Genehmigung',cancel:'Ganze Verordnung stornieren?',detail:'Verordnungsdetails',reset:'Eingaben verwerfen?'}[dialog]} onClose={close}>
      {dialog==='manual'&&<ManualForm initial={state.manual} busy={action.busy}
        save={card=>save({action:'manual',card},'Testpersonalien gespeichert. Versicherungsnachweis prüfen.')}/>}
      {dialog==='approval'&&<ApprovalForm data={data} o={o} carrier={p.card.Kostentraegerkennung} item={approval} busy={action.busy}
        save={v=>save({action:'approval',approval:v,target:approval?.id},'Genehmigung gespeichert.')}/>}
      {dialog==='confirm'&&<><Detail item={i} prices={prefs.prices}/>
        {!orderSchema.safeParse(o).success&&<ErrorBox message="Eingaben prüfen. Nur ganze Einheiten und positive Frequenzen mit höchstens einer Nachkommastelle."/>}
        <FormActions><Button variant="outline" onPress={close}>Ändern</Button>
          <Button isDisabled={action.busy||!orderSchema.safeParse(o).success||r.blocked} onPress={issue}>
            {i.warnings.length?'Trotz Hinweisen ausstellen':'Testverordnung ausstellen'}</Button></FormActions></>}
      {current&&(dialog==='detail'||dialog==='cancel')&&<><Detail item={current}/>
        {dialog==='cancel'&&<Button variant="outline" className="danger" isDisabled={action.busy} onPress={()=>
          save({action:'cancel',target:current.id},'Storniert. Der Beleg bleibt im Verlauf.')}>Storno bestätigen</Button>}</>}
      {dialog==='reset'&&<div className="hm-buttons"><Button variant="outline" onPress={close}>Zurück</Button>
        <Button variant="outline" className="danger" onPress={()=>next?open(next,true):save({action:'prepare',order:null},'Entwurf gelöscht.')}>Verwerfen</Button></div>}
      <ErrorBox message={action.error}/>
    </Modal>}
  </div>
}
