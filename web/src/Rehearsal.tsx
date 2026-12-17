import { Button, LinkButton, Toggle } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Progress } from '@/components/ui/feedback'
import { Form, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {ArrowDownToLine, ArrowRight, Check, ChevronRight, Circle, ClipboardCheck, FileText, Plus, Printer, RotateCw, ShieldAlert} from 'lucide-react'
import {calendarDate} from '../../shared/dates'
import {checkpoints,days,evaluate,outcome,reconciliation,severities,type Change,type Checkpoint,type Finding,
  type Paper,type RehearsalRun,type RunState,type Profile,type Evidence} from '../../shared/rehearsal'
import type {User} from '../../shared/types'
import {Actions,api,ErrorBox,formatTimestamp,Loading,Modal,padDate,saveFile,useAction,useQuery} from './common'
import {devices,steps,stepIds,type Device,type Step} from '../../shared/workshop'
import {Workshop} from './Workshop'
import {Transfer,ExitCheck} from './RehearsalMove'
import {printable,type Protocol} from './rehearsalReport'
import './rehearsal.css'

const tabs=['Prüfplan','Praxisablauf','Datenumzug','Ausstieg','Papierabgleich','Befunde','Protokoll'] as const
type Section=typeof tabs[number]
type Edit={kind:'new'|'profile'}|{kind:'result',point:Checkpoint}|{kind:'finding',finding?:Finding,device?:Device}|{kind:'paper',row?:Paper}
const field=(f:FormData,key:string)=>String(f.get(key) ?? '').trim()

export function Rehearsal({me,changed,openCase}:{me:User,changed:()=>void,openCase:(id:string,seriesId?:string)=>void}){
  const [selected,select]=useState('')
  const [resume,resumeAt]=useState<Section>('Prüfplan')
  const [refresh,reload]=useState(0)
  const [section,visit]=useState<Section>('Prüfplan')
  const [day,pick]=useState(1)
  const [editor,edit]=useState<{form:Edit,original:RehearsalRun|null}>()
  const [local,set]=useState<RehearsalRun>()
  const [message,tell]=useState('')
  const action=useAction()
  const {data,error}=useQuery<RunState>('/rehearsals'+(selected?'?id='+selected:''),refresh)
  if(!data) return <div className="page"><Loading error={error}/></div>
  const run=local ?? data.run
  const current=data.current
  const state=run && evaluate(run,current)
  const open=(editState:Edit)=>{action.clear();edit({form:editState,original:run})}
  const go=(next:Section)=>{action.clear();tell('');visit(next)}
  function reset(id=''){
    set(undefined);select(id);reload(n=>n+1);pick(1);go('Prüfplan')
  }
  async function save(change:Change|{kind:'new',value:Profile}){
    if (change.kind==='new') {
      const created=await api<RehearsalRun>('/rehearsals','POST',{synthetic:true,profile:change.value})
      reset(created.id)
      go(resume)
    } else if (editor?.original) {
      const {id,revision}=editor.original
      const updated=await api<RehearsalRun>('/rehearsals/'+id,'PATCH',{...change,revision})
      set(updated)
      tell('Gespeichert · Stand '+updated.revision)
    }
    edit(undefined)
  }
  async function report(html=false){
    if(!run) return
    const protocol=await api<Protocol>('/rehearsals/'+run.id+'/report','POST',{revision:run.revision})
    const name='Generalprobe-'+run.id+'-v'+run.revision
    if(html) saveFile(new Blob([printable(protocol)],{type:'text/html;charset=utf-8'}),name+'.html')
    else saveFile(new Blob([JSON.stringify(protocol,null,2)],{type:'application/json'}),name+'.json')
  }
  const today=checkpoints.filter(p=>p.day===day)
  const summary=state?.decision ?? 'Nur synthetische Daten'
  return <div className="page rehearsal"><div className="rh-wrap">
    <div className="rh-bar">
      <div><div className="rh-kicker">OpenHealth {current.version} · Schema {current.schema}</div>
        <h2>{run?.profile.site ?? 'Praxisbetrieb erproben'}</h2></div>
      <div className="rh-tools">
        {run && <><NativeSelect aria-label="Durchlauf wählen" value={run.id} onChange={e=>reset(e.target.value)}>
          {data.runs.map(r=><option key={r.id} value={r.id}>{r.id===run.id ? run.profile.site : r.site} · {formatTimestamp(r.createdAt)}</option>)}
        </NativeSelect><Button variant="ghost" aria-label="Durchlauf neu laden" onPress={()=>reset(run.id)}><RotateCw/></Button>
          <Button variant="outline" onPress={()=>open({kind:'profile'})}>Rahmendaten</Button></>}
        <Button variant={!run ? 'default' : 'outline'} onPress={()=>{resumeAt(section==='Praxisablauf'?section:'Prüfplan');open({kind:'new'})}}><Plus/>Neuer Durchlauf</Button>
      </div>
    </div>
    <div className="rh-tabs" role="group" aria-label="Bereiche der Generalprobe">{tabs.map(t=>
      <Toggle variant="plain" key={t} isSelected={section===t} onPress={()=>go(t)}>{t}</Toggle>)}</div>
    <div role="status" className="rh-caption">{message}</div>
    {error && <ErrorBox message={error}/>}
    {section==='Datenumzug' && <Transfer changed={changed}/>}
    {section==='Ausstieg' && <ExitCheck owner={me.id} demo={current.demo}/>}
    {section==='Praxisablauf' && <Workshop key={run?.id} run={run} current={current} openCase={openCase}
      create={()=>{resumeAt('Praxisablauf');open({kind:'new'})}}
      update={value=>{set(value);tell('Abgeglichen · Stand '+value.revision);changed()}}
      record={device=>open({kind:'finding',device})} follow={finding=>open({kind:'finding',finding})}/>}
    {!['Datenumzug','Ausstieg','Praxisablauf'].includes(section) && <>
      <div className="rh-summary">
        <div><span className="rh-badge"><ShieldAlert size={16}/>{summary}</span>
          <p>{run ? run.profile.source+' · '+run.profile.lead : 'Zehn Arbeitstage vom synthetischen Testexport bis zur gemeinsamen Auswertung. Zum Dokumentieren einen Durchlauf anlegen.'}</p>
        </div>
        <div className="rh-progress"><strong>{state?.passed ?? 0} von {checkpoints.length} bestanden</strong>
          <Progress aria-label="Bestandene Prüfpunkte" value={state?.passed ?? 0} max={checkpoints.length}/></div>
      </div>
      {section==='Prüfplan' && <div className="rh-plan">
        <div className="rh-days" role="group" aria-label="Prüftage">
          {days.map((title,i)=>{
            const points=checkpoints.filter(p=>p.day===i+1)
            const done=points.filter(p=>run?.results.some(r=>r.id===p.id && r.result==='passed')).length
            return <Toggle variant="plain" isSelected={day===i+1} key={title} onPress={()=>{pick(i+1);tell('')}}><span>{String(i+1).padStart(2,'0')}</span>
              {title}<small>{done}/{points.length}</small></Toggle>
          })}
        </div>
        <section className="rh-detail" aria-live="polite">
          <div className="rh-kicker">Tag {day} von 10</div><h2>{days[day-1]}</h2>
          {today.map(p=>{
            const result=run?.results.find(r=>r.id===p.id)
            return <article className="rh-point" key={p.id}>
              <span className={'rh-symbol '+(result?.result ?? '')}>{result?.result==='passed'?<Check/>:<Circle/>}</span>
              <div><small>{p.role}</small><h3>{p.title}</h3><p>{p.expect}</p>
                {result && <p className="rh-note">{result.owner} · {padDate(result.date)} · {result.note}</p>}
                {run && <Button variant="link" onPress={()=>open({kind:'result',point:p})}>{result?outcome[result.result]+' · Bearbeiten':'Ergebnis erfassen'}<ChevronRight size={14}/></Button>}
              </div></article>
          })}
          <div className="rh-tools">
            {(day<=2 || day===3 || day===8 || day===9 || day===10) && <Button variant="outline" onPress={()=>go(day<=2?'Datenumzug':day===3?'Ausstieg':day===8?'Papierabgleich':day===9?'Befunde':'Protokoll')}>
              {day<=2?'Zur Übernahme':day===3?'Ausstieg prüfen':day===8?'Papierabgleich':day===9?'Befunde':'Protokoll'}</Button>}
            {day===6 && <Button variant="outline" onPress={()=>go('Praxisablauf')}>Praxisablauf erproben</Button>}
            {day<10 && <Button variant="outline" onPress={()=>{pick(day+1);tell('')}}>Tag {day+1}<ArrowRight/></Button>}
          </div>
        </section>
      </div>}
      {section==='Papierabgleich' && <section className="rh-detail">
        <div className="rh-bar"><h2>Nachträge abgleichen</h2><LinkButton variant="outline" target="_blank" rel="noopener noreferrer" href="/ersatzformular.html"><Printer/>Ersatzformular</LinkButton></div>
        <p>Blätter vor einem Ausfall drucken und durchgehend nummerieren. Hier nur Kennungen und Abgleichstatus eintragen. Fachliche Inhalte in der zugehörigen Akte nachtragen.</p>
        {run && <>
          <div className="rh-tools"><Button onPress={()=>open({kind:'paper'})}><Plus/>Blatt erfassen</Button>
          <small>{run.paper.length} erfasst · {run.paper.filter(row=>row.result==='pending').length} ungeklärt</small></div>
          {run.paper.map(row=><Button variant="plain" key={row.id} className="rh-row" onPress={()=>open({kind:'paper',row})}>
            <span>{row.number} · {row.area}<small>{row.owner} · {row.note}</small></span><b>{reconciliation[row.result]}</b><ChevronRight/></Button>)}
        </>}
      </section>}
      {section==='Befunde' && <section className="rh-detail">
        <div className="rh-bar"><h2>Befunde und Nachtests</h2>
          {run && <Button onPress={()=>open({kind:'finding'})}><Plus/>Befund anlegen</Button>}</div>
        <p>Jeder Befund braucht eine Einstufung, eine verantwortliche Person und einen erfolgreichen Nachtest. Keine Patientendetails eintragen.</p>
        {run?.findings.map(finding=><Button variant="plain" key={finding.id} className="rh-row" onPress={()=>open({kind:'finding',finding})}>
          <span>{severities[finding.severity]} · {finding.title}<small>{finding.owner} · {finding.plan}</small></span>
          <b>{finding.date?'Nachtest am '+padDate(finding.date):'Nachtest offen'}</b><ChevronRight/></Button>)}
        {run && !run.findings.length && <p>Noch keine Befunde dokumentiert.</p>}
      </section>}
      {section==='Protokoll' && run && state && <section className="rh-detail">
        <div className="rh-bar"><h2>Prüfprotokoll · Stand {run.revision}</h2>
          <div className="rh-tools"><Button isDisabled={action.busy} onPress={()=>action.run(()=>report(true))}><Printer/>Druckfassung speichern</Button>
            <Button variant="outline" isDisabled={action.busy} onPress={()=>action.run(()=>report())}><ArrowDownToLine/>Protokoll als JSON</Button></div></div>
        <p>Der Bericht enthält alle Ergebnisse, offenen Punkte, Nachtests und Nachträge. Geschützt ablegen. Die Entscheidung über einen Pilotbetrieb trifft die Praxis separat.</p>
        <ErrorBox message={action.error}/>
        <div className="rh-blockers">{state.blockers.map(b=><div key={b}>{b}</div>)}</div>
        <p>Beginn am {formatTimestamp(run.createdAt)} · {run.build.version} · Schema {run.build.schema}<br/>
        Aktive Module bei Beginn · {run.build.modules.join(', ') || 'Keine'}<br/>
        Geräte · {run.profile.devices}<br/>Restrisiken · {run.profile.risks || 'Noch nicht bewertet'}</p>
        <h3>Ergebnisse je Prüftag</h3>
        {days.map((title,i)=><Disclosure key={title}><DisclosureTrigger>{i+1}. {title}</DisclosureTrigger>{checkpoints.filter(p=>p.day===i+1).map(p=>{
          const r=run.results.find(item=>item.id===p.id)
          return <p key={p.id}><strong>{p.title}</strong> · {r?outcome[r.result]+' · '+r.owner+' · '+padDate(r.date)+' · '+r.note:'Offen'}</p>
        })}</Disclosure>)}
      </section>}
      {section==='Protokoll' && !run && <p className="hint"><FileText size={15}/> Der erste Bericht steht nach dem Anlegen eines Durchlaufs bereit.</p>}
    </>}
    <div className="rh-foot"><ClipboardCheck size={16}/>Nur Testbetrieb. Keine Patientenangaben, Kennwörter oder Schlüssel in das Prüfprotokoll eintragen.</div>
    {editor && <EditResult editor={editor.form} run={editor.original} action={action} save={save} close={()=>edit(undefined)}/>}
  </div></div>
}

function EditResult({editor,run,action,save,close}:{editor:Edit,run:RehearsalRun|null,action:ReturnType<typeof useAction>,
  save:(v:Change|{kind:'new',value:Profile})=>Promise<void>,close:()=>void}) {
  const profile=editor.kind==='profile'?run?.profile:undefined
  const result=editor.kind==='result'?run?.results.find(r=>r.id===editor.point.id):undefined
  const finding=editor.kind==='finding'?editor.finding:undefined
  const device=editor.kind==='finding'?editor.device:undefined
  const paper=editor.kind==='paper'?editor.row:undefined
  const [id]=useState(()=>crypto.randomUUID())
  const [paperState,choose]=useState<Paper['result']>(paper?.result ?? 'pending')
  const title={new:'Neuer Durchlauf',profile:'Rahmendaten',result:'Prüfergebnis',finding:finding?'Befund und Nachtest':device?'Abweichung erfassen':'Befund anlegen',paper:'Papierabgleich'}[editor.kind]
  return <Modal title={title} onClose={()=>{if(!action.busy)close()}} className="rh-modal">
    <Form autoComplete="off" onSubmit={action.submit(async f=>{
      const read=(name:string)=>field(f,name)
      const owner=read('owner'),date=read('date'),note=read('note')
      if(editor.kind==='result') await save({kind:'result',value:{id:editor.point.id,owner,date,note,result:read('result') as Evidence['result']}})
      else if(editor.kind==='finding') await save({kind:'finding',value:{id:finding?.id ?? id,owner,date,title:read('title'),severity:finding?.severity ?? read('severity') as Finding['severity'],plan:read('plan'),retest:read('retest'),
        observed:finding?.observed ?? (device?{device,step:read('step') as Step,occurrences:Number(read('occurrences')),expected:read('expected')}:undefined)}})
      else if(editor.kind==='paper') await save({kind:'paper',value:{id:paper?.id ?? id,number:read('number'),owner,reviewer:read('reviewer'),result:paperState,area:read('area'),note}})
      else await save({kind:editor.kind,value:{site:read('site'),source:read('source'),lead:read('lead'),devices:read('devices'),risks:read('risks')}})
    })}>
      {(editor.kind==='new'||editor.kind==='profile') && <>
        {profile && <p>Für andere Geräte, Standorte oder Quellsysteme einen neuen Durchlauf beginnen.</p>}
        <Label>Standort oder Testumgebung<Input data-focus name="site" readOnly={!!profile} required maxLength={120} defaultValue={profile?.site}/></Label>
        <Label>Verantwortliche Leitung<Input name="lead" required maxLength={100} defaultValue={profile?.lead}/></Label>
        <Label>Führendes System und Version<Input name="source" readOnly={!!profile} placeholder="z. B. Lernpraxis-Nord · openhealth-lab/1" required maxLength={260} defaultValue={profile?.source}/></Label>
        <Label>Geräte, Betriebssystem und Browser<Textarea name="devices" readOnly={!!profile} required maxLength={2000} defaultValue={profile?.devices}/></Label>
        <Label>Restrisiken und offene Punkte<Textarea name="risks" maxLength={2000} defaultValue={profile?.risks}/></Label>
        {editor.kind==='new' && <Label className="checkbox"><NativeCheckbox required/>Wir verwenden ausschließlich synthetische Daten.</Label>}
      </>}
      {editor.kind==='result' && <>
        <h3>{editor.point.title}</h3><p>{editor.point.expect}</p>
        <Label>Ergebnis<NativeSelect name="result" defaultValue={result?.result ?? 'pending'}>{Object.entries(outcome).map(([v,n])=><option key={v} value={v}>{n}</option>)}</NativeSelect></Label>
        <Label>Prüfdatum<Input type="date" name="date" max={calendarDate()} required defaultValue={result?.date ?? calendarDate()}/></Label>
        <Label>Nachweis oder Klärungsbedarf<Textarea name="note" maxLength={1500} required defaultValue={result?.note}/></Label>
      </>}
      {editor.kind==='finding' && <>
        {device && <>
          <Label>Schritt auf dem Gerät {devices[device]}<NativeSelect name="step">{stepIds.map(s=><option key={s} value={s}>{steps[s][0]}</option>)}</NativeSelect></Label>
          <Label>Häufigkeit im beobachteten Ablauf<Input name="occurrences" type="number" min={1} max={999} required defaultValue="1"/></Label>
          <Label>Erwartetes Ergebnis im Nachtest<Textarea name="expected" required maxLength={1000}/></Label>
        </>}
        {finding?.observed && <p>{devices[finding.observed.device]} · {steps[finding.observed.step][0]} · {finding.observed.occurrences} Beobachtungen<br/>{finding.observed.expected}</p>}
        <Label>Befund<Input data-focus name="title" required readOnly={!!finding} maxLength={350} defaultValue={finding?.title}/></Label>
        <Label>Einstufung<NativeSelect name="severity" disabled={!!finding} defaultValue={finding?.severity ?? 'high'}>{Object.entries(severities).map(([v,n])=><option key={v} value={v}>{n}</option>)}</NativeSelect></Label>
        <Label>Maßnahme und geplanter Nachtest<Textarea name="plan" required maxLength={1000} defaultValue={finding?.plan}/></Label>
        {finding && <><Label>Erfolgreicher Nachtest am<Input type="date" name="date" max={calendarDate()} defaultValue={finding.date}/></Label>
          <Label>Prüfperson und Nachweis des Erfolgs<Textarea name="retest" maxLength={1000} defaultValue={finding.retest}/></Label></>}
      </>}
      {editor.kind==='paper' && <>
        <Label>Blattnummer<Input data-focus name="number" readOnly={!!paper} required maxLength={60} defaultValue={paper?.number}/></Label>
        <Label>Bereich<Input name="area" required maxLength={100} defaultValue={paper?.area}/></Label>
        <Label>Abgleich<NativeSelect name="result" value={paperState} onChange={e=>choose(e.target.value as Paper['result'])}>
          {Object.entries(reconciliation).map(([v,n])=><option key={v} value={v}>{n}</option>)}</NativeSelect></Label>
        <Label>Vorgangskennung oder Klärungsbedarf<Textarea name="note" required maxLength={600} defaultValue={paper?.note}/></Label>
        <Label>Zweite Prüfperson<Input name="reviewer" required={paperState!=='pending'} maxLength={100} defaultValue={paper?.reviewer}/></Label>
      </>}
      {['result','finding','paper'].includes(editor.kind) && <Label>Verantwortliche Person<Input name="owner" required maxLength={100} defaultValue={paper?.owner ?? finding?.owner ?? result?.owner}/></Label>}
      <Actions action={action} onClose={()=>{if(!action.busy)close()}} label={editor.kind==='new'?'Durchlauf beginnen':'Speichern'}/>
    </Form>
  </Modal>
}
