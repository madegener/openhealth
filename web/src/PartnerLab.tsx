import {useState} from 'react'
import {
  actionsFor,choices,classify,composeConnect,connectLabels,decodeConnect,decodePlan,
  encodeConnect,encodePlan,examplePlan,newInbox,partner,partnerFileLimit,receiveConnect,
  reviewedResult,runResearch,slots,
  type ConnectMessage,type Inbox,type ResearchPlan,type ResearchRun,type Slot,type Team,
} from '../../shared/partner-lab'
import {ErrorBox,err,padDate,saveFile,useAction} from './common'
import './partner-lab.css'

const save=(text:string,name:string)=>saveFile(new Blob([text],{type:'application/json'}),name+'.json')
const slotName=(slot:Slot)=>padDate(slot.slice(0,10))+' · '+slot.slice(11)+' Uhr'

function Teams({current,select}:{current:Team,select:(team:Team)=>void}) {
  return <div className="partner-row" role="group" aria-label="Lokale Testpraxis">
    {(['A','B'] as const).map(team=><button key={team} type="button" className={'btn'+(team===current?' chosen':'')}
      aria-pressed={team===current} onClick={()=>select(team)}>Praxis {team}</button>)}
  </div>
}

function InputFile({label,read,clear}:{label:string,read:(text:string)=>void,clear:()=>void}) {
  const action=useAction()
  return <>
    <label>{label}
      <input type="file" accept=".json,application/json" disabled={action.busy} onChange={event=>{
        const file=event.target.files?.[0]
        event.target.value=''
        if (file) void action.run(async()=>{
          clear()
          if (file.size>partnerFileLimit) throw new Error('Die Datei darf höchstens 32 KiB groß sein.')
          read(await file.text())
        })
      }}/>
    </label>
    <ErrorBox message={action.error}/>
  </>
}

const composeLabels={request:'Platz anfragen',question:'Bedarf erfragen',confirm:'Bedarf bestätigen',
  available:'Freien Platz melden',full:'Belegung melden',withdraw:'Anfrage zurückziehen'}
const receiptLabels={
  recorded:'Nachricht dem lokalen Vorgang zugeordnet.',
  duplicate:'Nachricht bereits vorhanden. Der Stand bleibt unverändert.',
  late:'Die Anfrage wurde zurückgenommen. Verspätete Nachricht ignoriert.',
}

function Desk({inbox,delivery,update}:{inbox:Inbox,delivery?:string,update:(value:Inbox)=>void}) {
  const [assignment,assign]=useState(inbox.assignment??'')
  const [slot,pick]=useState<Slot>(slots[0])
  const [preview,show]=useState<ConnectMessage>()
  const [notice,notify]=useState('')
  const [error,warn]=useState('')
  const {team,log}=inbox
  const last=log.at(-1)
  const outgoing=last?.from===team?last:undefined
  function run(action:()=>void) {
    notify('')
    warn('')
    try { action() } catch (e) { warn(err(e)) }
  }
  function inspect(text:string) {
    show(undefined)
    run(()=>{
      const message=decodeConnect(text)
      if (message.from===team) throw new Error('Die Nachricht stammt aus der eigenen Praxis.')
      show(message)
    })
  }
  return <>
    <div className="partner-box">
      {inbox.assignment && last
        ? <b>Vorgang {inbox.assignment} · {slotName(last.slot)}</b>
        : <label>Eigener Vorgang in Praxis {team}
          <select value={assignment} onChange={e=>assign(e.target.value)}>
            <option value="">Bitte zuordnen</option>
            {choices(team).map(item=><option key={item}>{item}</option>)}
          </select>
        </label>}
      {!last && !preview && <label>Übungsgruppe
        <select value={slot} onChange={e=>pick(e.target.value as Slot)}>
          {slots.map(s=><option value={s} key={s}>{slotName(s)}</option>)}
        </select>
      </label>}
      {last && <ol>{log.map(m=><li key={m.id}><b>Praxis {m.from}</b> · {connectLabels[m.kind]}</li>)}</ol>}
      {!preview && <div className="partner-row">
        {actionsFor(inbox,team).map(kind=><button key={kind} type="button" className="btn"
          disabled={!assignment} onClick={()=>run(()=>{
            const next=composeConnect(inbox,kind,assignment,slot)
            update(next)
            notify('Lokal erstellt. Für die Gegenprobe zu Praxis '+partner(team)+' wechseln.')
          })}>{composeLabels[kind]}</button>)}
        {outgoing && <button type="button" className="link"
          onClick={()=>save(encodeConnect(outgoing),'anfrage-'+outgoing.id)}>Nachricht herunterladen</button>}
      </div>}
    </div>
    <div className="partner-row">
      <button type="button" className="btn" disabled={!delivery}
        onClick={()=>delivery && inspect(delivery)}>Nachricht von Praxis {partner(team)} prüfen</button>
      <InputFile label="Nachricht aus Datei prüfen" read={inspect} clear={()=>run(()=>show(undefined))}/>
    </div>
    {preview && <div className="partner-box">
      <b>Eingang aus Praxis {preview.from} · {slotName(preview.slot)}</b>
      <span>{connectLabels[preview.kind]}</span>
      <small>Anfrage {preview.thread}</small>
      <div className="partner-row">
        <button type="button" className="btn primary" disabled={!assignment} onClick={()=>run(()=>{
          const result=receiveConnect(inbox,preview,assignment)
          update(result.inbox)
          notify(receiptLabels[result.status])
          show(undefined)
        })}>Eingang übernehmen</button>
        <button type="button" className="btn" onClick={()=>run(()=>show(undefined))}>Verwerfen</button>
      </div>
    </div>}
    <ErrorBox message={error}/>
    <span role="status">{notice}</span>
  </>
}

function Connect() {
  const [team,select]=useState<Team>('A')
  const [cases,change]=useState(()=>({A:newInbox('A'),B:newInbox('B')}))
  const other=partner(team)
  const message=cases[other].log.at(-1)
  return <div className="partner-panel">
    <p>Wähle einen lokalen Vorgang und frage einen Platz an. Wechsle dann die Praxis und prüfe den Eingang. Jede Seite ordnet ihn selbst zu. Eine Auskunft bucht keinen Platz.</p>
    <Teams current={team} select={select}/>
    <Desk key={team} inbox={cases[team]} delivery={message?.from===other?encodeConnect(message):undefined}
      update={value=>change({...cases,[team]:value})}/>
  </div>
}

const outcomes={rebooked:'Neu besetzt',vacant:'Frei geblieben',unknown:'Ausgang offen'}
const groups={...outcomes,missingTime:'Zeit fehlt',outside:'Außerhalb'}

function Result({plan,run}:{plan:ResearchPlan,run:ResearchRun}) {
  const [checked,check]=useState(false)
  const {report:r}=run
  return <div className="partner-box">
    <div role="status">
      <strong>{r.rebooked} sicher neu besetzt · höchstens {r.maximum}</strong>
      <p>{r.eligible} von {r.total} Absagen im Zeitfenster, {r.vacant} frei geblieben, {r.outside} außerhalb.</p>
      <p>{r.missingTime} ohne Zeitangabe · {r.unknown} mit offenem Ausgang im Zeitfenster.</p>
    </div>
    {(r.missingTime+r.unknown)>0 && <small>Die Obergrenze zählt alle zusätzlich möglichen Neubesetzungen mit. Nachweislich freie Plätze bleiben ausgeschlossen.</small>}
    <label className="checkbox"><input type="checkbox" checked={checked} onChange={e=>check(e.target.checked)}/>
      Fallzahlen, Zeitfenster und Lücken geprüft</label>
    <div className="partner-row">
      <button type="button" className="btn" disabled={!checked}
        onClick={()=>save(reviewedResult(plan,run,checked),'auswertung-platzvergabe')}>Ergebnis herunterladen</button>
      <small>Nur Regeln und Summen</small>
    </div>
  </div>
}

function ResearchDesk({plan,update,otherPlan,other}:{plan:ResearchPlan,update:(p:ResearchPlan)=>void,otherPlan:ResearchPlan,other:Team}) {
  const [pending,preview]=useState<ResearchPlan>()
  const [run,setRun]=useState<ResearchRun>()
  const [error,warn]=useState('')
  function revise(next:ResearchPlan) {
    setRun(undefined)
    update(next)
    warn('')
    preview(undefined)
  }
  function inspect(text:string) {
    preview(undefined)
    setRun(undefined)
    warn('')
    try { preview(decodePlan(text)) } catch (e) { warn(err(e)) }
  }
  function edit(index:number,patch:Partial<ResearchPlan['examples'][number]>) {
    revise({...plan,examples:plan.examples.map((row,i)=>i===index?{...row,...patch}:row)})
  }
  const validRows=(p:ResearchPlan)=>p.examples.every(row=>row.minutesBefore===null ||
    (Number.isInteger(row.minutesBefore) && row.minutesBefore>=0 && row.minutesBefore<=525600))
  const valid=validRows(plan)
  return <>
    <div className="partner-row">
      <button type="button" className="btn" disabled={!validRows(otherPlan)}
        onClick={()=>inspect(encodePlan(otherPlan))}>Plan von Praxis {other} prüfen</button>
      <InputFile label="Auswertungsplan aus Datei prüfen" read={inspect} clear={()=>{
        warn('')
        preview(undefined)
        setRun(undefined)
      }}/>
    </div>
    {!validRows(otherPlan) && <small>Zuerst die Eingaben in Praxis {other} korrigieren.</small>}
    <ErrorBox message={error}/>
    {pending && <div className="partner-box">
      <b>{pending.question}</b>
      <span>Der Plan ersetzt die lokalen Beispiele durch {pending.examples.length} Testfälle mit {pending.hours} Stunden Vorlauf.</span>
      <div className="partner-row">
        <button type="button" className="btn primary" onClick={()=>revise(pending)}>Plan übernehmen</button>
        <button type="button" className="btn" onClick={()=>preview(undefined)}>Verwerfen</button>
      </div>
    </div>}
    <b>{plan.question}</b>
    <label>Absagen bis einschließlich
      <select value={plan.hours} onChange={e=>revise({...plan,hours:Number(e.target.value)})}>
        {[...new Set([6,12,24,48,72,168,plan.hours])].sort((a,b)=>a-b)
          .map(h=><option key={h} value={h}>{h} Stunden vor Beginn</option>)}
      </select>
    </label>
    <p>{plan.method} Bei fehlender Zeitangabe bleibt die Zugehörigkeit offen.</p>
    <details>
      <summary>{plan.examples.length} Testfälle prüfen und ändern</summary>
      <small>Minuten vor Beginn zwischen 0 und 525600 eingeben. Ein leeres Feld bedeutet unbekannt.</small>
      {plan.examples.map((row,i)=><div className="partner-sample" key={row.seat}>
        <b>Platz {row.seat}</b>
        <label>Minuten vor Beginn
          <input type="number" min={0} max={525600} step={1} value={row.minutesBefore??''}
            onChange={e=>edit(i,{minutesBefore:e.target.value===''?null:Number(e.target.value)})}/>
        </label>
        <label>Bei Beginn
          <select value={row.outcome} onChange={e=>edit(i,{outcome:e.target.value as typeof row.outcome})}>
            {Object.entries(outcomes).map(([v,name])=><option key={v} value={v}>{name}</option>)}
          </select>
        </label>
        {run && <span className="chip">{groups[classify(row,plan.hours)]}</span>}
      </div>)}
    </details>
    {!valid && <ErrorBox message="Minuten müssen ganze Zahlen zwischen 0 und 525600 sein."/>}
    <div className="partner-row">
      <button type="button" className="btn primary" disabled={!valid || !!pending || !!run}
        onClick={()=>setRun(runResearch(plan))}>Lokal auswerten</button>
      <button type="button" className="btn" disabled={!valid || !!pending}
        onClick={()=>save(encodePlan(plan),'testplan-platzvergabe')}>Plan mit Testfällen herunterladen</button>
    </div>
    {run && <Result plan={plan} run={run}/>}
  </>
}

function Research() {
  const [team,select]=useState<Team>('A')
  const [plans,change]=useState(()=>({A:examplePlan(),B:examplePlan()}))
  const other=partner(team)
  return <div className="partner-panel">
    <p>Beide Teams beginnen mit denselben Beispielen. Jedes wertet seinen Plan separat aus. Vor der Weitergabe das Ergebnis einschließlich fehlender Angaben prüfen.</p>
    <Teams current={team} select={select}/>
    <ResearchDesk key={team} plan={plans[team]} update={p=>change({...plans,[team]:p})}
      other={other} otherPlan={plans[other]}/>
  </div>
}

export function PartnerLab() {
  const [revision,reset]=useState(0)
  return <section className="partner-lab" aria-label="Partnerprobe">
    <p>Zwei simulierte Praxen · Nur erfundene Daten. Keine Verbindung zu Akten, Buchungen oder anderen Praxen. Dateien bleiben unverschlüsselt.</p>
    <details>
      <summary>OpenHealth Connect · Platzanfrage</summary>
      <Connect key={revision}/>
    </details>
    <details>
      <summary>OpenHealth Research · Neubesetzung</summary>
      <Research key={revision}/>
    </details>
    <div className="partner-row">
      <button type="button" className="link" onClick={()=>reset(revision+1)}>Beide Übungen zurücksetzen</button>
      <small>Beim Schließen des Studios wird der Übungsstand verworfen.</small>
    </div>
  </section>
}
