import {lazy,Suspense,useMemo,useState} from 'react'
import {Blocks,CheckCircle,Download,FileUp,Plus,Trash2} from 'lucide-react'
import {ZodError} from 'zod'
import type {ModuleInfo,ModuleManifest} from '../../shared/modules'
import type {ReservationUpdate} from '../../shared/reservations'
import {defaultProbe,runProbe} from '../../shared/academy'
import {checkStudio,studioFiles,studioProject,studioRevision,type StudioProject,type StudioSource} from '../../shared/studio'
import {api,err,ErrorBox,Modal,saveFile,useAction} from './common'
import {Academy} from './Academy'
import {PartnerLab} from './PartnerLab'
import {useFormDialog} from './components/use-form-dialog'
import './studio.css'

type Props={modules:ModuleInfo[],accept:(manifest:ModuleManifest)=>Promise<void>,done:(message:string)=>void}
type Checked=ReturnType<typeof checkStudio>
const DmpLab=lazy(()=>import('./DmpLab'))
const GermanyLab=lazy(()=>import('./GermanyLab'))
const pages=['Entwurf','Rollenvorschau','Academy','Connect & Research','DMP & eHKS','Deutschland','Prüfen & übergeben'] as const
const review='Prüfen & übergeben'

function diagnosis(e:unknown) {
  if(e instanceof SyntaxError) return 'Bitte eine gültige JSON-Datei wählen.'
  if(e instanceof ZodError) return 'Projekt prüfen · '+e.issues.slice(0,3).map(issue=>
    (issue.path.join('.') || 'Format')+' · '+(issue.code==='custom'?issue.message:'Eingabe ungültig')).join(' · ')
  return err(e)
}

export function Studio({modules,accept,done}:Props) {
  const [open,show]=useState(false)
  const [project,set]=useState(()=>studioProject())
  const [page,go]=useState<typeof pages[number]>('Entwurf')
  const [update,preview]=useState<ReservationUpdate>()
  const action=useAction()
  const [dirty,setDirty]=useState(false)
  const guard=useFormDialog(action,dirty,close)
  const check=useMemo(()=>{
    try {return {checked:checkStudio(project)}}
    catch(e) {return {error:diagnosis(e)}}
  },[project])
  const s=project.source
  const checked=check.checked
  const current=modules.find(m=>m.id===s.id && m.installed)
  function change(data:StudioProject) {
    set(data)
    preview(undefined)
    action.clear()
  }
  function edit(patch:Partial<StudioSource>) {
    const source={...s,...patch}
    const {capacity,waitlist}=source
    let probe=project.probe
    // Do not silently discard a team's custom regression case.
    if(('capacity' in patch || 'waitlist' in patch) && capacity>0 && capacity<=100 && Number.isInteger(capacity) &&
        JSON.stringify(probe)===JSON.stringify(defaultProbe(probe.capacity,probe.waitlist))) {
      probe=defaultProbe(capacity,waitlist)
    }
    change({...project,source,probe})
  }
  function close() {
    if(action.busy) return
    setDirty(false)
    guard.edited()
    show(false)
    preview(undefined)
    action.clear()
    go('Entwurf')
  }
  return <>
    <button className="btn" onClick={()=>show(true)}><Blocks/>OpenHealth Studio</button>
    {open && <Modal title="OpenHealth Studio" className="studio" onClose={guard.cancel}>
      {guard.warning&&<div className="studio-warning"><ErrorBox message={'Prüfmappe Deutschland · '+guard.warning}/></div>}
      <div className="studio-row studio-nav" role="group" aria-label="Studio">
        {pages.map(name=><button type="button" className="btn" key={name} disabled={action.busy} aria-pressed={name===page}
          onClick={()=>{go(name);preview(undefined);action.clear()}}>{name}</button>)}
      </div>
      <div hidden={page!=='DMP & eHKS'}>
        <Suspense fallback={<p>Lade Prüflabor …</p>}><DmpLab/></Suspense>
      </div>
      <div hidden={page!=='Deutschland'}>
        <Suspense fallback={<p>Lade Prüfmappe …</p>}><GermanyLab onDirty={setDirty} onEdit={guard.edited}/></Suspense>
      </div>
      {page!=='DMP & eHKS' && page!=='Deutschland' && <div className="studio-banner">
        <strong>{s.name} · {s.version}</strong>
        <small>Labor · Nur erfundene Angaben. Entwurf vor Verlassen des Modulkatalogs als studio.json sichern.</small>
      </div>}
      {page==='Entwurf' && <>
        <div className="studio-row">
          <h3 className="grow">Gruppenangebot</h3>
          <label className="btn file-button"><FileUp/>Projekt öffnen<input type="file" accept=".json" disabled={action.busy}
            onChange={event=>{
              const file=event.target.files?.[0]
              event.target.value=''
              if(file) void action.run(async()=>{
                if(file.size>768*1024) throw new Error('Das Projekt darf höchstens 768 KiB groß sein.')
                try {change(checkStudio(JSON.parse(await file.text())).data)}
                catch(e) {throw new Error(diagnosis(e))}
              })
            }}/></label>
          <button type="button" className="btn" disabled={!checked || action.busy}
            onClick={()=>edit(studioRevision(s))}>Folgeversion anlegen</button>
        </div>
        <fieldset className="studio-source" disabled={action.busy}>
          <Editor s={s} edit={edit}/>
          <details>
            <summary>Schulungsfall und eigene Modulprobe</summary>
            <div className="form-grid">
              <label className="wide">Lernziel<input maxLength={200} value={project.lesson.goal}
                onChange={e=>change({...project,lesson:{...project.lesson,goal:e.target.value}})}/></label>
              {(['guided','challenge'] as const).map(key=><label key={key}>
                Rückmeldung · {key==='guided'?'mit Hinweisen':'zweiter Durchlauf'}
                <input value={project.lesson[key].feedback} maxLength={200} onChange={e=>change({...project,
                  lesson:{...project.lesson,[key]:{...project.lesson[key],feedback:e.target.value}}})}/>
              </label>)}
              <small className="wide">Eigene Prüfschritte in studio.json unter probe hinterlegen und die Datei erneut öffnen.
                Die Standardprobe bleibt verpflichtend. Bei geänderten Regeln eigene Schritte anpassen oder zurücksetzen.</small>
              <button className="btn" type="button" disabled={!Number.isInteger(s.capacity) || s.capacity<1 || s.capacity>100}
                onClick={()=>change({...project,probe:defaultProbe(s.capacity,s.waitlist)})}>Standardprobe einsetzen</button>
            </div>
          </details>
        </fieldset>
        <button type="button" className="btn primary" disabled={!checked || action.busy} onClick={()=>go('Rollenvorschau')}>Vorschau öffnen</button>
      </>}
      <ErrorBox message={check.error || action.error}/>
      {checked && page==='Rollenvorschau' && <RolePreview project={checked}/>}
      {checked && page==='Academy' && <Academy capacity={s.capacity} waitlist={s.waitlist} lesson={project.lesson}/>}
      <div hidden={page!=='Connect & Research'}>
        <section className="partner-box" aria-label="Landesmodule">
          <h3>Eine Serie in zwei Landesprofilen</h3>
          <p>Sechs Sitzungen in Deutschland und auf der erfundenen Insel Auen planen. Regelwechsel,
            Belege und Übergabe an ein neues Team mit erfundenen Daten offline prüfen.</p>
          <a className="btn primary" download="landesmodule.html" href="/landesmodule.html">Landesmodule laden</a>
        </section>
        <section className="partner-box" aria-label="Entlassung">
          <h3>Nach der Entlassung</h3>
          <p>Sechs getrennte Teststellen koordinieren den ersten Pflegebesuch, zwei Planstände und einen offenen Befund.
            Beide Dateien lokal öffnen. Ihre Praxisdaten bleiben außerhalb der Übung.</p>
          <div className="studio-row">
            <a className="btn primary" download="entlassung.html" href="/entlassung.html">Entlassungsprobe laden</a>
            <a className="btn" download="uebersicht.html" href="/uebersicht.html">Persönliche Übersicht laden</a>
          </div>
        </section>
        <PartnerLab/>
      </div>
      {checked && page===review && <>
        <Handover project={checked}/>
        <div className="studio-row">
          <small className="grow">{current?'Installiert · '+current.name+' · '+current.version:
            'Die Praxisleitung prüft das Manifest und aktiviert die Installation separat.'}</small>
          <button type="button" className="btn primary" disabled={action.busy} onClick={()=>action.run(async()=>{
            if(current) {
              preview(undefined)
              const next=await api<ReservationUpdate>('/modules/'+s.id+'/reservations/preview','POST',{manifest:checked.manifest})
              // Only local rules survive the update. A passing project trace
              // for six places does not verify a practice with four places.
              if(!next.blocked) {
                const {capacity,waitlist}=next
                runProbe(defaultProbe(capacity,waitlist),{capacity,waitlist})
              }
              preview(next)
            } else {
              await accept(checked.manifest)
              show(false)
              go('Entwurf')
            }
          })}>{current?'Update prüfen':'Zur Manifestprüfung'}</button>
        </div>
        {current && update && <form key={update.sha256} className="form-grid studio-update" onSubmit={action.submit(async()=>{
          await api('/modules/'+s.id+'/reservations/upgrade','POST',{manifest:checked.manifest,sha256:update.sha256,confirmed:true})
          preview(undefined)
          show(false)
          go('Entwurf')
          done(s.name+' aktualisiert')
        })}>
          <h3 className="wide">Übernahme · {update.from} → {update.to}</h3>
          <p>Herausgeber · {current.author} → {s.author}</p>
          <p>Quelle · {current.publication?.source} → {s.origin}</p>
          <p>Projektvorgabe · {s.capacity} {s.capacity===1?'Platz':'Plätze'} · Warteliste {s.waitlist?'aktiv':'aus'}</p>
          <p>Lokale Regeln bleiben erhalten · {update.capacity} {update.capacity===1?'Platz':'Plätze'} · Warteliste {update.waitlist?'aktiv':'aus'}</p>
          {!update.blocked && <strong>Standardprobe mit den lokalen Regeln bestanden</strong>}
          <p>Optionale Felder · {update.addedFields.join(', ') || 'Keine Ergänzung'}</p>
          <p className="wide">Bisherige Einträge bleiben unverändert. Die Praxis prüft Änderungen am Rechteprofil separat.
            Für die Rückkehr zur vorherigen Version ist die passende Sicherung erforderlich.</p>
          <small className="wide">SHA-256 · {update.sha256}</small>
          {update.blocked?<ErrorBox message={update.blocked}/>:<>
            <label className="wide checkbox"><input type="checkbox" required disabled={action.busy}/>
              Herkunft, Änderungen, Rollen und Wiederherstellung der Sicherung geprüft</label>
            <button type="submit" className="btn primary" disabled={action.busy}>Update installieren</button>
          </>}
        </form>}
      </>}
    </Modal>}
  </>
}

function Editor({s,edit}:{s:StudioSource,edit:(patch:Partial<StudioSource>)=>void}) {
  type TextKey={[K in keyof StudioSource]:StudioSource[K] extends string?K:never}[keyof StudioSource]
  const input=(key:TextKey,label:string,maxLength=100)=><label>{label}
    <input required value={s[key]} maxLength={maxLength} onChange={e=>edit({[key]:e.target.value})}/></label>
  const toggle=(key:'waitlist'|'receptionWrites'|'treatmentWrites',label:string)=><label className="checkbox">
    <input type="checkbox" checked={s[key]} onChange={e=>edit({[key]:e.target.checked})}/>{label}</label>
  function add() {
    let n=1
    while(s.extras.some(field=>field.id==='zusatz'+n)) n++
    edit({extras:[...s.extras,{id:'zusatz'+n,label:'Zusatz '+n}]})
  }
  return <>
    <div className="form-grid">
      {input('name','Modulname')}{input('id','Modulkennung',63)}
      {input('version','Version',32)}{input('author','Herausgeber')}
      <label>Plätze pro Termin<input type="number" step={1} min={1} max={100} value={s.capacity || ''} required
        onChange={e=>edit({capacity:Number(e.target.value)})}/></label>
      {toggle('waitlist','Warteliste mit bestätigtem Nachrücken')}
      {input('bookingName','Formular für Anmeldungen')}{input('feedbackName','Formular für Rückmeldungen')}
      {toggle('receptionWrites','Empfang darf Plätze vergeben und absagen')}
      {toggle('treatmentWrites','Behandlung darf Rückmeldungen verfassen')}
      <small className="wide">Rollen sind Vorschläge. Leserechte für die Behandlung umfassen Buchung und Rückmeldung.
        Der Empfang sieht nur die Belegung und die Anmeldung der ausgewählten Person.</small>
      {input('notesLabel','Pflichtfeld im Rückmeldebogen')}
      <button type="button" className="btn" disabled={s.extras.length>=48} onClick={add}><Plus/>Optionales Feld ergänzen</button>
      {s.extras.map(({id,label},i)=><div className="wide studio-row" key={i}>
        <label className="grow">Feldkennung {i+1}<input value={id} maxLength={63}
          onChange={e=>edit({extras:s.extras.map((x,j)=>i===j?{...x,id:e.target.value}:x)})}/></label>
        <label className="grow">Bezeichnung {i+1}<input value={label} maxLength={100}
          onChange={e=>edit({extras:s.extras.map((x,j)=>i===j?{...x,label:e.target.value}:x)})}/></label>
        <button type="button" className="icon danger" aria-label={'Feld '+(i+1)+' entfernen'}
          onClick={()=>edit({extras:s.extras.filter((_,j)=>i!==j)})}><Trash2/></button>
      </div>)}
    </div>
    <details>
      <summary>Quelle, Anleitung und Zuständigkeiten</summary>
      <div className="form-grid">
        {input('origin','Quelle')}{input('license','Lizenz')}
        {input('maintenance','Verantwortlich für die Pflege')}{input('deputy','Vertretung')}
        {input('summary','Änderung in dieser Version',500)}{input('description','Modulbeschreibung',500)}
        <label className="wide">Anleitung für die Praxis<textarea rows={3} value={s.instructions} maxLength={3000}
          onChange={e=>edit({instructions:e.target.value})}/></label>
        {s.history.map(h=><small key={h.version}>{h.version} · {h.summary}</small>)}
      </div>
    </details>
  </>
}

function RolePreview({project}:{project:Checked}) {
  const [role,pick]=useState<'Empfang'|'Behandlung'>('Empfang')
  const {source:s,lesson}=project.data
  const reception=role==='Empfang'
  return <section className="studio-preview">
    <div className="studio-row">
      {(['Empfang','Behandlung'] as const).map(r=><button className="btn" type="button" key={r}
        aria-pressed={role===r} onClick={()=>pick(r)}>{r}</button>)}
    </div>
    <div className="studio-example">
      <small>Beispiel · Testperson 01 · 16.12.2026 · 14 Uhr</small>
      <h3>{s.bookingName} · Gebucht</h3>
      <div className="studio-meter"><strong>{s.capacity} von {s.capacity} belegt</strong>
        <progress value={s.capacity} max={s.capacity} aria-label="Belegte Plätze"/>
        {s.waitlist && <span className="chip">1 wartet</span>}</div>
      {reception?<small>{s.receptionWrites?'Anmelden, absagen und Plätze vergeben':'Nur lesen'} · Persönliche Rückmeldungen bleiben verborgen.</small>:<>
        <h3>{s.feedbackName} · {s.treatmentWrites?'Lesen und schreiben':'Nur lesen'}</h3>
        <dl><dt>{s.notesLabel}</dt><dd>{lesson.guided.feedback}</dd>
          {s.extras.map(f=><div key={f.id}><dt>{f.label} (optional)</dt><dd>Keine Angabe</dd></div>)}</dl>
      </>}
    </div>
    <strong>Vorgeschlagene Rolle · {role}</strong>
    <div className="studio-row">{project.rights[role].map(p=><code className="chip" key={p}>{p}</code>)}</div>
    <small>Die Vorschau verwendet nur Beispieldaten. Die Praxisleitung richtet Rechte unter Einstellungen → Rollen &amp; Rechte ein.</small>
  </section>
}

function Handover({project}:{project:Checked}) {
  const files=studioFiles(project)
  const {data:{source:s},report}=project
  return <section className="studio-preview">
    <div className="studio-result">
      <CheckCircle size={20}/><span>Modulprobe mit den Projektvorgaben bestanden · Beide Reihenfolgen der letzten Buchung geprüft · {report.steps.length} Projektschritte</span>
    </div>
    <div className="studio-row">
      {report.baseline.map(step=><span className="chip" key={step.minute}>+{step.minute} Min · {step.booked} belegt · {step.waiting} {step.waiting===1?'wartet':'warten'}</span>)}
    </div>
    <div>
      <h3>Projekt übergeben · API v1</h3>
      <p>{s.description}</p>
      <p>Pflege · {s.maintenance} · Vertretung · {s.deputy}</p>
      <p>{s.capacity} {s.capacity===1?'Platz':'Plätze'} · Warteliste {s.waitlist?'aktiv':'aus'} · {s.license} · {s.origin}</p>
      <small>studio.json enthält Entwurf, Anleitung, Übung und Prüfaufgaben. Alle übrigen Dateien lassen sich daraus neu erstellen.</small>
    </div>
    <div className="studio-row">
      {Object.entries(files).map(([name,value])=><button type="button" key={name} className={name==='studio.json'?'btn filtered':'btn'}
        onClick={()=>saveFile(new Blob([value],{type:name.endsWith('.json')?'application/json':'text/plain;charset=utf-8'}),name)}>
        <Download/>{name}</button>)}
    </div>
    <details><summary>Manifest und vorgeschlagene Rechte anzeigen</summary>
      <pre>{files['manifest.json']+'\n'+files['rechte.json']}</pre></details>
    <small>Die Dateien sind unverschlüsselt und unsigniert. Herkunft getrennt prüfen. Die Modulprobe simuliert die Rollen und ersetzt keine unabhängige Abnahme.</small>
  </section>
}
