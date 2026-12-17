import { Button, Toggle } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { NativeSelect } from '@/components/ui/native-select'
import {useEffect,useState} from 'react'
import {ArrowRight,CalendarCheck2,CircleStop,ClipboardCheck,Download,FileText,FolderCheck,OctagonPause,Pencil,Play,Plus,Printer,RotateCw,ShieldCheck} from 'lucide-react'
import {incidentKinds,phaseLabels,processes,type PilotRun,type PilotState} from '../../shared/pilot'
import {registerBlockers,registerItems} from '../../shared/pilot-register'
import type {User} from '../../shared/types'
import {api,ErrorBox,formatTimestamp,Loading,padDate,saveFile,useAction,useQuery} from './common'
import {PilotDialog,type Dialog,type PilotSubmission} from './PilotDialogs'
import {Acceptance} from './Acceptance'
import {PilotRegister} from './PilotRegister'
import {accountName,buildName,eventLines,eventTitle,printPilot,type PilotReport} from './PilotReport'
import './pilot.css'

const sections=['Übersicht','Prüfregister','Tagesabgleich','Vorfälle','Abschlussprüfung 1.0','Verlauf und Bericht'] as const
type Section=typeof sections[number]
type Props={me:User,refresh:number,changed:()=>void}
type Details={state:PilotState,run:PilotRun,open:(d:Dialog)=>void}
const savingPhase=(run:PilotRun)=>run.phase==='active' || run.phase==='paused'
const colors={draft:'',paused:'red',active:'green',closed:'gray'}

export function Pilot({me,refresh,changed}:Props) {
  const [selected,select]=useState('')
  const [revision,reload]=useState(0)
  const [section,visit]=useState<Section>('Übersicht')
  const [notice,tell]=useState('')
  const [editor,edit]=useState<{dialog:Dialog,state:PilotState}>()
  const {data,error}=useQuery<PilotState>('/pilots'+(selected?'?id='+selected:''),revision+'/'+refresh)
  const run=data?.run
  const update=()=>reload(r=>r+1)
  useEffect(()=>{
    if(!run || !savingPhase(run)) return
    const refresh=()=>{if(!document.hidden && !document.querySelector('dialog[open]')) update()}
    const timer=window.setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[run?.id,run?.phase])
  useEffect(()=>{
    if(!notice) return
    const hide=window.setTimeout(()=>tell(''),4500)
    return ()=>window.clearTimeout(hide)
  },[notice])
  if(!data) return <div className="page pilot"><Loading error={error}/>
    {error && <Button variant="outline" onPress={update}><RotateCw/>Erneut versuchen</Button>}</div>
  const go=(next:Section)=>{tell('');visit(next)}
  const open=(dialog:Dialog)=>edit({dialog,state:data})
  // Always pair form data with the run and revision visible when its dialog opened.
  async function save(original:PilotRun|null,submission:PilotSubmission) {
    let next:Pick<PilotRun,'id'|'revision'>
    if(submission.kind==='new') next=await api('/pilots','POST',{synthetic:true,plan:submission.value})
    else if(!original) throw new Error('Zuerst einen Pilotplan auswählen.')
    else if(submission.kind==='stop') {
      // A stale revision must never prevent an emergency stop.
      next=await api('/pilots/'+original.id+'/stop','POST',{reason:submission.reason,note:submission.note})
    } else next=await api('/pilots/'+original.id,'PATCH',{revision:original.revision,...submission})
    edit(undefined)
    select(next.id)
    if(submission.kind!=='register' && submission.kind!=='daily' && submission.kind!=='attest') visit('Übersicht')
    tell('Gespeichert · Stand '+next.revision)
    update()
    changed()
  }
  const props=run && {state:data,run,open}
  return <div className="page pilot"><div className="pilot-shell">
    <div className="pilot-top">
      <div>
        <div className="pilot-kicker">Pilotbetrieb · Nur synthetische Daten</div>
        <h2>{run?.plan.site ?? 'Eine begrenzte Simulation vorbereiten'}</h2>
      </div>
      <div className="pilot-tools">
        {run && <>{data.runs.length>1 && <NativeSelect aria-label="Simulation wählen" value={run.id} onChange={e=>{select(e.target.value);go('Übersicht')}}>
          {data.runs.map(r=><option value={r.id} key={r.id}>{r.site} · {phaseLabels[r.phase]} · {formatTimestamp(r.createdAt)}</option>)}
          {!data.runs.some(r=>r.id===run.id) && <option value={run.id}>{run.plan.site} · {formatTimestamp(run.createdAt)}</option>}
        </NativeSelect>}
        <Button variant="ghost" aria-label="Simulation aktualisieren" onPress={()=>{tell('');update()}}><RotateCw/></Button></>}
        <Button variant={!run ? 'default' : 'outline'} onPress={()=>open({kind:'new'})}><Plus/>Simulation planen</Button>
      </div>
    </div>
    {!run || !props ? <Introduction demo={data.current.demo}/> : <>
      <div className="pilot-tabs" role="group" aria-label="Bereiche des Pilotbetriebs">
        {sections.map(name=><Toggle variant="plain" key={name} onPress={()=>go(name)} isSelected={section===name}>{name}</Toggle>)}
      </div>
      <div className="pilot-notice" role="status">{notice}</div>
      {section!=='Übersicht' && <div className="pilot-top">
        <Status run={run}/>
        {run.phase==='active' && <Stop open={open}/>}
      </div>}
      {section==='Übersicht' && <Overview {...props} go={go}/>}
      {section==='Prüfregister' && <PilotRegister key={run.id} entries={run.register} today={data.today}
        readonly={run.phase==='active'||run.phase==='closed'} onSave={value=>save(run,{kind:'register',value})}/>}
      {section==='Tagesabgleich' && <DailyReview {...props}/>}
      {section==='Vorfälle' && <Incidents {...props}/>}
      {section==='Abschlussprüfung 1.0' && data.assessment && <Acceptance key={run.id} result={data.assessment}
        today={data.today} run={run} save={value=>save(run,{kind:'attest',value})} report={()=>go('Verlauf und Bericht')}/>}
      {section==='Verlauf und Bericht' && <History key={run.id} run={run} state={data}/>}
    </>}
    <div className="pilot-caption"><ShieldCheck size={16}/>Keine Freigabe für echte Daten. Keine Patientendetails in den Prüfvermerken speichern.</div>
    {editor && <PilotDialog state={editor.state} dialog={editor.dialog} me={me.id} close={()=>edit(undefined)}
      submit={input=>save(editor.state.run,input)}/>}
  </div></div>
}

function Introduction({demo}:{demo:boolean}) {
  return <Card as="section" variant="pilot" className="pilot-flow">
    <div><h3>Von der Generalprobe zum begleiteten Test</h3>
      <p>Mit der Praxisleitung den Umfang und einen sicheren Rückweg festlegen. Der Entwurf lässt sich vor der Entscheidung jederzeit anpassen.</p></div>
    <ol className="pilot-steps">
      <li><ClipboardCheck/><strong>Umfang begrenzen</strong><p>Team, Zeitraum und Aufgaben auswählen. Für jeden Prozess festlegen, wo dokumentiert wird.</p></li>
      <li><FolderCheck/><strong>Nachweise prüfen</strong><p>Generalprobe verknüpfen, das Prüfregister ausfüllen und die Startbedingungen gemeinsam prüfen.</p></li>
      <li><CalendarCheck2/><strong>Täglich abgleichen</strong><p>Sicherungsstand melden, Abweichungen prüfen und bei einem Vorfall sofort anhalten.</p></li>
    </ol>
    <p>In der Abschlussprüfung 1.0 sehen Sie, wie viele Tage und Physiotherapie-Serien belegt sind und welche Nachweise noch fehlen.</p>
    {demo && <div className="pilot-alert">In der Demo können Sie den Ablauf planen und Nachweise erfassen. Der Start erfordert eine getrennte Testinstallation mit regulärer Anmeldung.</div>}
  </Card>
}

function Stop({open}:Pick<Details,'open'>){
  return <Button variant="outline" className="danger" onPress={()=>open({kind:'stop'})}><OctagonPause/>Simulation anhalten</Button>
}

function Status({run}:{run:PilotRun}) {
  return <div className="pilot-tools">
    <span className={'pilot-pill '+colors[run.phase]}>{phaseLabels[run.phase]}</span>
    <span className="pilot-caption">{padDate(run.plan.start)} bis {padDate(run.plan.end)} · Stand {run.revision}</span>
  </div>
}

function Overview({state,run,open,go}:Details & {go:(s:Section)=>void}){
  const p=run.plan
  const {blockers}=state
  const {phase}=run
  const active=phase==='active',draft=phase==='draft',closed=phase==='closed'
  const rehearsal=state.rehearsals.find(r=>r.id===p.rehearsalId)
  const register=registerBlockers(run.register,state.today)
  const remaining=blockers.filter(b=>!register.includes(b))
  const issues=register.length?[...remaining,'Prüfregister · '+register.length+' offene Nachweise']:remaining
  return <div className="pilot-columns">
    <div className="pilot-flow">
      <Card as="section" variant="pilot" className="pilot-flow">
        <Status run={run}/>
        <div><h3>{closed?'Auswertung':draft?'Startprüfung':active?'Laufende Simulation':'Ersatzverfahren aktivieren'}</h3>
          <p>{phase==='paused'?p.fallback:p.purpose}</p></div>
        {issues.length>0 && <div className="pilot-alert">
          <strong>{closed?'Offene Punkte':active?'Handlungsbedarf':'Vor dem '+(draft?'Start':'Fortsetzen')+' klären'}</strong>
          <ul className="pilot-list">{issues.map((v,i)=><li key={i}>{v}</li>)}</ul>
        </div>}
        {phase==='paused' && <Button variant="link" onPress={()=>go('Vorfälle')}>Vorfälle und Maßnahmen prüfen<ArrowRight size={15}/></Button>}
        <div className="pilot-tools">
          {(draft||phase==='paused') && <Button isDisabled={!!blockers.length}
            onPress={()=>open({kind:draft?'start':'resume'})}><Play/>{draft?'Simulation starten':'Wiederaufnahme prüfen'}</Button>}
          {active && <><Stop open={open}/><Button variant="outline" onPress={()=>open({kind:'backup'})}>Sicherungsstand melden</Button></>}
          {closed && <Button onPress={()=>go('Abschlussprüfung 1.0')}><ClipboardCheck/>Zur Abschlussprüfung</Button>}
          {closed && <Button variant="outline" onPress={()=>go('Verlauf und Bericht')}><FileText/>Zum Bericht</Button>}
          {!closed && <Button variant="outline" onPress={()=>open({kind:'close'})}><CircleStop/>Beenden</Button>}
        </div>
      </Card>
      <Card as="section" variant="pilot" className="pilot-flow">
        <div className="pilot-top">
          <h3>Umfang und Team</h3>
          {draft && <Button variant="outline" onPress={()=>open({kind:'plan'})}><Pencil/>Umfang bearbeiten</Button>}
        </div>
        <dl className="pilot-data">
          <div><dt>Erlaubte Testdaten</dt><dd>{p.allowedData}</dd></div>
          <div><dt>Gesamter Testbestand</dt><dd>{state.patients} von {p.capacity} Personen</dd></div>
          <div><dt>Rollen und Zugriffsgrenzen</dt><dd>{p.roles}</dd></div>
          <div><dt>Beteiligte Konten</dt><dd>{p.team.map(id=>accountName(state,id)).join(', ')}</dd></div>
          <div><dt>Support</dt><dd>{p.support}</dd></div>
          <div><dt>Ersatzverfahren</dt><dd>{p.fallback}</dd></div>
        </dl>
        <div>{p.assignments.map(a=><div key={a.process} className="pilot-item">
          <strong>{processes[a.process]}</strong><span>Dokumentation · {a.place}</span><small>Abgleich · {a.owner}</small>
        </div>)}
        <div className="pilot-item"><strong>Alle weiteren Prozesse</strong><span>{p.existingSystem}</span></div></div>
      </Card>
    </div>
    <div className="pilot-flow">
      <Card as="section" variant="pilot" className="pilot-flow">
        <h3>Stand der Prüfung</h3>
        <div>
          <div className="pilot-item"><strong>Generalprobe</strong>
            <p>{rehearsal?rehearsal.site+' · '+formatTimestamp(rehearsal.createdAt):p.rehearsalId || 'Noch nicht verknüpft'}</p>
            {run.rehearsalRevision && <small>Stand beim Start · {run.rehearsalRevision}</small>}
          </div>
          <div className="pilot-item">
            <strong>Prüfregister</strong>
            <p>{Math.max(0,registerItems.length-register.length)} von {registerItems.length} Nachweisen geklärt</p>
            <Button variant="link" onPress={()=>go('Prüfregister')}>Prüfregister öffnen<ArrowRight size={15}/></Button>
          </div>
          <div className="pilot-item"><strong>Tagesabgleich</strong>
            <p>{state.due.length} offen · {run.days.filter(d=>d.ok).length} abgeglichen</p>
            <Button variant="link" onPress={()=>go('Tagesabgleich')}>Zum Abgleich<ArrowRight size={15}/></Button>
          </div>
        </div>
      </Card>
      <Card as="section" variant="pilot" className="pilot-flow">
        <h3>Sicherung und Umgebung</h3>
        <dl className="pilot-data">
          <div><dt>Zulässiges Sicherungsalter</dt><dd>{p.backupMinutes} Minuten</dd></div>
          {run.backupAt && <div><dt>Gemeldeter Stand</dt><dd>{formatTimestamp(run.backupAt)} Uhr</dd></div>}
          {run.deadline && <div><dt>Sicherungsgrenze</dt><dd>{formatTimestamp(run.deadline)} Uhr</dd></div>}
          <div><dt>Aktueller Softwarestand</dt><dd>{buildName(state.current)}</dd></div>
        </dl>
      </Card>
    </div>
  </div>
}

function DailyReview({run,state,open}:Details){
  return <Card as="section" variant="pilot" className="pilot-flow">
    <h3>Tagesabgleich · {state.due.length} offen</h3>
    <p>{run.phase==='draft'?'Ab dem Start wird jeder übernommene Prozess täglich abgeglichen.':
      'Vergleichen Sie jeden Vorgang mit der verbindlichen Dokumentationsstelle. Ungeklärte Doppeleinträge sofort melden.'}</p>
    <div>
      {state.due.map(i=><div key={i.date+i.process} className="pilot-item">
        <div className="pilot-top"><strong>{padDate(i.date)} · {processes[i.process]}</strong>
          {savingPhase(run) && <Button variant="outline" onPress={()=>open({kind:'daily',item:i})}>Abgleich erfassen</Button>}
        </div>
      </div>)}
      {[...run.days].reverse().map(d=><div key={d.date+d.process} className="pilot-item">
        <div className="pilot-top"><strong>{padDate(d.date)} · {processes[d.process]}</strong>
          <span className={'pilot-pill '+(d.ok?'green':'red')}>{d.ok?'Abgeglichen':'Abweichung'}</span>
        </div>
        <p>{d.note}</p>
        {savingPhase(run) && !state.due.some(i=>i.process===d.process && i.date===d.date) &&
          <Button variant="link" onPress={()=>open({kind:'daily',item:d})}>Erneut abgleichen</Button>}
      </div>)}
    </div>
  </Card>
}

function Incidents({run,state,open}:Details){
  return <Card as="section" variant="pilot" className="pilot-flow">
    <h3>Vorfälle und Unterbrechungen</h3>
    <p>Bei falscher Zuordnung, Fremdzugriff, Datenverlust, unzuverlässiger Dokumentation oder Überschreitung der Sicherungsgrenze sofort anhalten. Nachweise sichern und betroffene Vorgänge eingrenzen.</p>
    <div className="pilot-alert"><strong>Ersatzverfahren</strong><br/>{run.plan.fallback}</div>
    {!run.incidents.length && <p>Keine Vorfälle erfasst.</p>}
    {[...run.incidents].reverse().map(i=><div className="pilot-item" key={i.id}>
      <strong>{incidentKinds[i.kind]}</strong>
      <small>{formatTimestamp(i.at)} · {accountName(state,i.actor)}</small><p>{i.note}</p>
    </div>)}
    {run.phase==='paused' && <div className="pilot-tools">
      <Button isDisabled={!!state.blockers.length} onPress={()=>open({kind:'resume'})}>Wiederaufnahme prüfen</Button>
      <Button variant="outline" onPress={()=>open({kind:'stop'})}>Weiteren Vorfall erfassen</Button>
      {!!state.blockers.length && <small>Offene Punkte in der Übersicht prüfen.</small>}
    </div>}
  </Card>
}

function History({run,state}:{run:PilotRun,state:PilotState}) {
  const action=useAction()
  const report=async(html:boolean)=>{
    const data=await api<PilotReport>('/pilots/'+run.id+'/report','POST',{revision:run.revision})
    const content=html?printPilot(data):JSON.stringify(data,null,2)
    saveFile(new Blob([content],{type:html?'text/html;charset=utf-8':'application/json'}),'Pilotbetrieb-'+run.id+'-v'+run.revision+(html?'.html':'.json'))
  }
  return <div className="pilot-flow">
    <Card as="section" variant="pilot" className="pilot-flow">
      <h3>Bericht zur Simulation</h3>
      <p>Der Bericht enthält die Vereinbarung, Prüfungen, Vorfälle, Entscheidungen und frühere Fassungen. Die unverschlüsselten Dateien geschützt ablegen.</p>
      <div className="pilot-tools">
        <Button isDisabled={action.busy} onPress={()=>action.run(()=>report(true))}><Printer/>Druckfassung speichern</Button>
        <Button variant="outline" isDisabled={action.busy} onPress={()=>action.run(()=>report(false))}><Download/>Bericht als JSON</Button>
      </div>
      <ErrorBox message={action.error}/>
    </Card>
    <Card as="section" variant="pilot" className="pilot-flow">
      <h3>Entscheidungen und frühere Fassungen</h3>
      <div>{[...run.events].reverse().map(e=><Disclosure key={e.revision+'/'+e.action} className="pilot-item">
        <DisclosureTrigger>{eventTitle(e)}</DisclosureTrigger>
        <small>{formatTimestamp(e.at)} · {accountName(state,e.actor)}</small>
        {eventLines(e).map((line,i)=><p key={i}>{line}</p>)}
      </Disclosure>)}</div>
    </Card>
  </div>
}
