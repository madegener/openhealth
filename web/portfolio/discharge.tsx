// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput} from '@/components/ui/input'
import {NativeSelect} from '@/components/ui/native-select'
import {Navigation} from '@/components/ui/navigation'
import {createRoot} from 'react-dom/client'
import {useEffect,useState} from 'react'
import {ArrowRight,Building2,CheckCircle2,FlaskConical,HeartHandshake,Hospital,Inbox,NotebookTabs,ShieldCheck,WifiOff} from 'lucide-react'
import {createNetwork,deliver,emptyDesk,pending,synchronize,type Command,type Desk,type Network} from '../../shared/discharge'
import {names,stations,uuid,type Role,type Wire} from '../../shared/discharge-exchange'
import {openDesk} from '../../shared/discharge-storage'
import {Board} from './DischargeBoards'
import {EvidenceExamples} from './DischargeEvidence'
import {History,Post,Review,Save,Sheet} from './DischargeFiles'
import {read,task} from './parts'

const icons={hospital:Hospital,practice:Building2,careA:HeartHandshake,careB:HeartHandshake,lab:FlaskConical,pharmacy:ShieldCheck}
const pages=['Aufgaben','Postfach','Verlauf'] as const
const single=(s:Desk):Network=>({[s.role]:s})
type Start=(net:Network)=>void

function StartPage({start}:{start:Start}){
  const {run,error,busy}=task()
  return <div className="oh-grid">
    <section className="oh-intro">
      <small>OpenHealth · Entlassungsprobe 9.0</small>
      <h1>Wer kümmert sich nach der Entlassung?</h1>
      <p>Lea Testfall Hafen kehrt am 14. Januar 2027 nach Hause zurück. Der erste Pflegebesuch, zwei abweichende Planstände und ein Befund sind noch offen.</p>
      <div className="row"><Button variant="plain" className="primary" onPress={()=>start(createNetwork())}>Probe beginnen <ArrowRight/></Button>
        <small>Sechs getrennte Teststellen auf diesem Gerät</small></div>
    </section>
    <div className="pair">
      <section className="sheet"><h2><Building2/> Eine Stelle allein öffnen</h2>
        <p>Für getrennte Geräte die Fallkennung aus dem Postfach der Klinik übernehmen. Auf dem ersten Gerät mit der Klinik beginnen.</p>
        <Form onSubmit={e=>{
          e.preventDefault()
          const fields=new FormData(e.currentTarget)
          run(()=>{
            const role=String(fields.get('role')) as Role
            const id=String(fields.get('id')).trim()
            if(!uuid.safeParse(id).success&&!(role==='hospital'&&!id))throw Error('Fallkennung aus der Klinik eingeben.')
            start(single(emptyDesk(role,id||crypto.randomUUID())))
          })
        }}>
          <Label>Eigene Stelle<NativeSelect name="role">{stations.map(r=><option key={r} value={r}>{names[r]}</option>)}</NativeSelect></Label>
          <Label>Fallkennung<Input name="id" autoComplete="off" maxLength={36}/><small>Nur bei einem neuen Klinikfall leer lassen.</small></Label>
          <Button variant="plain" type="submit">Einzelplatz starten</Button>
        </Form></section>
      <section className="sheet"><h2><NotebookTabs/> Bestand wieder öffnen</h2>
        <p>Eine verschlüsselte Stellendatei enthält nur den gespeicherten Stand einer Einrichtung. Für die persönliche Datei von Lea bitte uebersicht.html verwenden.</p>
        <Form onSubmit={e=>{
          e.preventDefault()
          const fields=new FormData(e.currentTarget)
          run(async()=>start(single(await openDesk(await read(fields.get('file') as File,2100000),String(fields.get('pass'))))))
        }}>
          <Label>Stellendatei<FileInput name="file" accept=".ohstelle" required/></Label>
          <Label>Kennwort<Input name="pass" type="password" autoComplete="new-password" maxLength={256} required/></Label>
          <Button variant="plain" type="submit" isDisabled={busy}>Bestand öffnen</Button>
        </Form>
      </section>
    </div>{error}
    <Disclosure className="sheet"><DisclosureTrigger>Vorproben · Olga und Nelli</DisclosureTrigger><EvidenceExamples/></Disclosure>
  </div>
}

function Exercise({initial,end}:{initial:Network,end:()=>void}){
  const [net,set]=useState(initial)
  const multi=Object.keys(initial).length>1
  const [role,choose]=useState(stations.find(r=>initial[r])!)
  const [connected,toggle]=useState(multi)
  const [page,go]=useState<typeof pages[number]>('Aufgaben')
  const [command,plan]=useState<Command>()
  const [modal,open]=useState<'save'|'export'|'end'>()
  const [message,notify]=useState('')
  const [error,warn]=useState('')
  const s=net[role]!
  const started=role!=='hospital'||!!s.points.visit
  const waiting=pending(s).length
  function apply(next:Desk){
    if(next!==s){
      const changed={...net,[role]:next}
      set(connected?synchronize(changed):changed)
      notify(connected?'Abgeglichen. Technische Belege bestätigen nur die Zustellung.':'Lokal gespeichert. Ausgänge im Postfach prüfen.')
    }
    plan(undefined)
  }
  function change(r:Role){
    choose(r);go('Aufgaben');notify('');warn('')
  }
  function switchConnection(){
    warn('')
    try{
      if(!connected)set(synchronize(net))
      notify(connected?'Verbindung unterbrochen. Offene Ausgänge bleiben im Postfach.':'Wieder verbunden. Gleiche Lieferungen werden nur einmal gezählt.')
      toggle(!connected)
    }catch{warn('Ein Abgleich ist noch nicht möglich. Zuerst die zugehörigen Eingänge in der richtigen Reihenfolge abgleichen.')}
  }
  function fallback(m:Wire){
    set(deliver(net,m,'fallback',false))
    notify('Über Ersatzweg zugestellt. Beleg bis zum nächsten Abgleich offen.')
  }
  useEffect(()=>{
    const warnExit=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    if(Object.values(net).some(v=>v.events.length))window.addEventListener('beforeunload',warnExit)
    return ()=>window.removeEventListener('beforeunload',warnExit)
  },[net])
  return <>
    <div className="oh-toolbar">
      <div className="row">
        <span className="pill">{connected?<CheckCircle2/>:<WifiOff/>}{multi?connected?'Lokal verbunden':'Getrennt':'Einzelplatz'}</span>
        {multi&&<Button variant="plain" onPress={switchConnection}>{connected?'Verbindung unterbrechen':'Wieder verbinden'}</Button>}
      </div>
      <div className="row">
        <Button variant="plain" onPress={()=>open('save')}>Bestand sichern</Button>
        <Button variant="plain" onPress={()=>open('end')}>Probe beenden</Button>
      </div>
    </div>
    {multi&&<div className="oh-tabs" role="group" aria-label="Teststelle wechseln">
      {stations.map(r=>{
        const Icon=icons[r]
        return <Toggle variant="plain" key={r} isSelected={r===role} onPress={()=>change(r)}><Icon/>{names[r]}</Toggle>
      })}
    </div>}
    <div className="oh-bar">
      <Navigation aria-label="Bereiche">{pages.map(v=>
        <Button variant="plain" key={v} aria-current={page===v?'page':undefined} onPress={()=>{go(v);notify('')}}>{v}</Button>)}</Navigation>
      {started&&role==='hospital'&&<Button variant="plain" className="primary" onPress={()=>open('export')}>Für Lea ausgeben</Button>}
      {!multi&&<b>{names[role]}</b>}
    </div>
    <div className="oh-notice" role="status">{message}</div>
    {error&&<p role="alert">{error}</p>}
    {!!waiting&&<p className="reason"><Inbox/> {waiting} {waiting===1?'Ausgang':'Ausgänge'} ohne Empfangsbeleg. Im Postfach prüfen.</p>}
    {!connected&&role==='hospital'&&started&&<p className="pending">Letzter lokaler Stand. Vor einer Ausgabe mit den beteiligten Stellen abgleichen.</p>}
    <div key={role+page}>
      {page==='Postfach'?<Post s={s} submit={apply} fallback={multi&&!connected?fallback:undefined}/>:page==='Verlauf'?<History s={s}/>:
        !started?<section className="sheet oh-begin">
          <h1>Entlassung vorbereiten</h1>
          <p>Lea Testfall Hafen · 18.06.1992 · H9-41</p>
          <p>Die Klinik organisiert den ersten Besuch über Pflege Nord. Sie bittet die Praxis am Markt um Klärung der Planstände und um Nachverfolgung des Laborbefunds.</p>
          <Button variant="plain" className="primary" onPress={()=>plan({type:'start'})}>Drei Aufträge vorbereiten</Button>
        </section>:<Board s={s} act={plan}/>}
    </div>
    {command&&<Review {...{s,command,connected}} close={()=>plan(undefined)} submit={apply}/>}
    {modal==='end'?<Sheet title="Probe schließen" close={()=>open(undefined)}>
      <p>Alle offenen Bestände in diesem Fenster gehen verloren. Vorher jede benötigte Stelle separat sichern.</p>
      <Button variant="plain" onPress={end}>Bestände schließen</Button>
    </Sheet>:modal&&<Save s={s} personal={modal==='export'} close={()=>open(undefined)}/>}
  </>
}

function Discharge(){
  const [initial,start]=useState<Network>()
  return <div className="app screen oh-discharge">
    <header><span className="brand"><Hospital/>OpenHealth<span>Entlassung</span></span>
      <small>Lokale Probe · Nur erfundene Daten</small></header>
    <div className="wrap">
      {initial?<Exercise initial={initial} end={()=>start(undefined)}/>:<StartPage start={start}/>}
    </div>
    <footer>Übung 9.0 · Zeit in Deutschland · Kein Versand an reale Stellen. Vor dem Schließen je Stelle eine Datei sichern.</footer>
  </div>
}
createRoot(document.getElementById('reader')!).render(<Discharge/>)
