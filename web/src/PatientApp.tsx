import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,CalendarDays,ChevronRight,ClipboardList,Download,Share2,UsersRound} from 'lucide-react'
import {proxyMinutes,type PatientPractice,type ProxyStatus,type ProxyView} from '../../shared/patient-app'
import {Brand,ErrorBox,Loading,formatTimestamp,padDate,useAction} from './common'
import {PersonalPlan} from './ExercisesPortal'
import {PublicBooking} from './Portal'
import {QuestionPortal} from './QuestionPortal'
import './patient-app.css'

const root='/patienten-app/'
const endpoint='/api/v1/patient-app'
async function request<T>(body?:object):Promise<T> {
  const response=await fetch(endpoint+(body?'/proxy':''),{method:body?'POST':'GET',cache:'no-store',redirect:'error',
    headers:body?{'Content-Type':'application/json'}:undefined,body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
    .catch(()=>{throw new Error('Verbindung zur Praxis fehlt. Bitte nach dem Verbinden den Stand erneut prüfen.')})
  const result=await response.json()
  if (!response.ok) throw new Error(result.error||'Bitte in der Praxis nachfragen.')
  return result
}

type InstallPrompt=Event & {prompt:()=>Promise<unknown>}
function Installation() {
  const [prompt,offer]=useState<InstallPrompt>()
  const [ready,setReady]=useState(false)
  const [installed,done]=useState(matchMedia('(display-mode: standalone)').matches)
  useEffect(()=>{
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return
    const capture=(ev:Event)=>{ev.preventDefault();offer(ev as InstallPrompt)}
    const installed=()=>done(true)
    window.addEventListener('beforeinstallprompt',capture)
    window.addEventListener('appinstalled',installed)
    navigator.serviceWorker.register(root+'worker.js',{scope:root,updateViaCache:'none'})
      .then(()=>setReady(true)).catch(()=>setReady(false))
    return ()=>{
      window.removeEventListener('beforeinstallprompt',capture)
      window.removeEventListener('appinstalled',installed)
    }
  },[])
  if (installed) return null
  return <div className="portal-info">
    <b>Auf diesem Gerät einrichten</b>
    {prompt?<button className="btn" onClick={()=>{offer(undefined);void prompt.prompt()}}><Download/>App installieren</button>:
      <small>{ready?'Im Browsermenü „App installieren“ oder „Zum Home-Bildschirm“ wählen.':
        'Für die Installation ist ein geeigneter Browser mit HTTPS oder lokalem Testzugang erforderlich.'}</small>}
  </div>
}

function Sharing({code}:{code:string}) {
  const [status,set]=useState<ProxyStatus>()
  const action=useAction()
  const check=()=>action.run(async()=>set(await request({action:'status',code})))
  const active=status?.active
  useEffect(()=>{
    if (!active) return
    const timer=setTimeout(()=>set(undefined),Math.max(0,Date.parse(active.expires)-Date.now()))
    return ()=>clearTimeout(timer)
  },[active])
  return <div className="portal-info" inert={action.busy}>
    {!status?<button className="btn" onClick={check}><Share2/>Freigabe verwalten</button>:active?<>
      <b>Für eine Bezugsperson bis {formatTimestamp(active.expires)} Uhr</b>
      <small>Nach der Rücknahme endet der Online-Zugriff. Ausgehändigte Kopien und Ausdrucke bleiben bei der anderen Person.</small>
      {status.code?<div className="portal-secret">
        <label>Einmal angezeigter Freigabecode<input readOnly autoComplete="off" spellCheck={false} value={status.code}
          onFocus={e=>e.target.select()}/></label>
        <small>Der Bezugsperson die Adresse {location.origin+root} und den Freigabecode persönlich mitteilen.
          Dort „Als Bezugsperson öffnen“ wählen. Den persönlichen Zugangscode geheim halten.</small>
        <button className="btn" onClick={()=>set({active})}>Code ausblenden</button>
      </div>:<small>Der Code wird nur bei der Erstellung angezeigt. Bei Verlust diese Freigabe zurücknehmen.</small>}
      <button className="btn" onClick={()=>action.run(async()=>{
        set(undefined)
        set(await request({action:'withdraw',id:active.id,code,confirmed:true}))
      })}>Freigabe zurücknehmen</button>
    </>:<form className="exercise-form" autoComplete="off" onSubmit={action.submit(async form=>{
      set(undefined)
      set(await request({action:'share',code,minutes:Number(form.get('minutes')),confirmed:true}))
    })}>
      <b>Keine aktive Freigabe für diese Fassung</b>
      <label>Zugang für eine Bezugsperson<select name="minutes">
        {proxyMinutes.map(n=><option key={n} value={n}>{n<60?n+' Minuten':n===60?'Eine Stunde':'24 Stunden'}</option>)}
      </select></label>
      <small>Endet spätestens mit der Freigabe der Praxis. Bereits gelesene Inhalte oder Kopien lassen sich nicht zurückholen.</small>
      <label className="checkbox"><input type="checkbox" required/>Wer den Freigabecode hat, darf bis dahin genau diesen Plan mit Übungen und Häufigkeit lesen.</label>
      <button className="btn primary">Nur diese Fassung freigeben</button>
    </form>}
    <ErrorBox message={action.error}/>
  </div>
}

function RelativePlan({close}:{close:()=>void}) {
  const [view,set]=useState<ProxyView>()
  const action=useAction()
  const token=useRef('')
  async function read(code:string) {
    set(undefined)
    token.current=''
    const started=performance.now()
    const result=await request<ProxyView>({action:'read',code})
    const remainingMs=result.remainingMs-(performance.now()-started)
    if (remainingMs<=0) throw new Error('Der Zugang ist abgelaufen.')
    token.current=code
    set({...result,remainingMs})
  }
  useEffect(()=>{
    if (!view) return
    const timer=setTimeout(close,Math.min(300000,view.remainingMs))
    return ()=>clearTimeout(timer)
  },[view,close])
  return <div className="card exercise-form">
    <h1>Als Bezugsperson öffnen</h1>
    <ErrorBox message={action.error}/>
    {!view?<form className="exercise-form" autoComplete="off" onSubmit={action.submit(form=>read(String(form.get('code')).trim()))}>
      <label>Freigabecode mit BP-<input required name="code" autoComplete="off" autoCapitalize="none" spellCheck={false}
        maxLength={35} pattern={'BP-[A-Za-z0-9_\\-]{32}'} disabled={action.busy}/></label>
      <button className="btn primary" disabled={action.busy}>Freigegebenen Plan lesen</button>
      <small>Der Code gilt nur für die oben genannte Praxis und eine Fassung.</small>
    </form>:<>
      <div className="exercise-paper">
        <strong>Fassung {view.sheet.version} vom {padDate(view.sheet.date)}</strong>
        <div className="pre">{view.sheet.exercises}</div>
        {view.sheet.frequency && <span>{view.sheet.frequency}</span>}
      </div>
      <small>Nur lesbar · Freigabe bis höchstens {formatTimestamp(view.expires)} Uhr.
        Die Ansicht schließt spätestens nach fünf Minuten.</small>
      <button className="btn" onClick={()=>action.run(()=>read(token.current))}>Erneut prüfen</button>
      <button className="btn primary" onClick={close}>Plan schließen</button>
    </>}
  </div>
}

const sections=[
  {id:'appointments',title:'Meine Termine',detail:'Termin anfragen oder Vorschlag beantworten',icon:CalendarDays},
  {id:'plan',title:'Mein Übungsplan',detail:'Plan lesen, Fragen stellen und Freigabe verwalten',icon:ClipboardList},
  {id:'network',title:'Terminfrage übermitteln',detail:'Verschlüsselte Frage aus OpenHealth Home und Beleg',icon:Share2},
  {id:'relative',title:'Als Bezugsperson öffnen',detail:'Eine freigegebene Fassung lesen',icon:UsersRound},
] as const
type Section=(typeof sections)[number]['id']

export function PatientApp() {
  const [practice,show]=useState<PatientPractice>()
  const [section,open]=useState<Section>()
  const [error,warn]=useState('')
  const [revision,retry]=useState(0)
  const close=()=>open(undefined)
  useEffect(()=>{
    let current=true
    warn('')
    request<PatientPractice>().then(p=>{if(current)show(p)}).catch(e=>{if(current)warn(e.message)})
    window.addEventListener('pagehide',close)
    return ()=>{current=false;window.removeEventListener('pagehide',close)}
  },[revision])
  return <main className="portal-public patient-app">
    <title>OpenHealth · Patienten-App</title>
    <link rel="manifest" href={root+'openhealth.webmanifest'}/>
    <link rel="apple-touch-icon" href={root+'icon-192.png'}/>
    <header>
      <Brand/>
      <div className="patient-app-practice"><b>{practice?.name}</b><span>{location.origin}</span></div>
    </header>
    {section && <nav><button className="btn" onClick={close}><ArrowLeft/>Zur Übersicht</button></nav>}
    {section==='appointments'?<PublicBooking clear={close}/>:<div className="portal-public-body">
      {error?<><ErrorBox message={error}/><button className="btn" onClick={()=>retry(n=>n+1)}>Erneut verbinden</button></>:
        !practice?<Loading/>:section==='plan'?<PersonalPlan sharing={code=><Sharing code={code}/>}/>:
        section==='network'?<QuestionPortal practice={practice.name}/>:section==='relative'?<RelativePlan close={close}/>:<>
          <h1>Meine Praxis</h1>
          <div className="patient-app-actions">
            {sections.filter(s=>s.id==='appointments'?practice.appointments:s.id==='network'?practice.network:practice.exercises).map(({id,icon:Icon,title,detail})=>
              <button key={id} onClick={()=>open(id)}>
                <Icon/><span><b>{title}</b><small>{detail}</small></span><ChevronRight size={18}/>
              </button>)}
            {!practice.exercises && !practice.appointments && !practice.network && <p>Derzeit sind keine Online-Angebote verfügbar.</p>}
          </div>
          <Installation/>
          <section aria-label="Persönliche Unterlagenmappe" className="patient-app-folder">
            <h2>Meine Unterlagen</h2>
            <p>Signierte Kopien von der Praxis erhalten und auf dem eigenen Gerät verwahren.
              Die heruntergeladene Datei im Browser öffnen. Sie funktioniert auch ohne Portalzugang.</p>
            <details>
              <summary>Nach der Entlassung · Deutsch / English</summary>
              <p>Öffnen Sie die persönliche Testdatei der Klinik mit dem getrennten Kennwort im heruntergeladenen Leser.
                Kontrollieren Sie den Stand vor der Weitergabe einer Notfallübersicht.</p>
              <a className="btn" href="/uebersicht.html" download="uebersicht.html">Entlassungsübersicht herunterladen</a>
            </details>
            <a className="btn" href="/unterlagen.html" download="unterlagen.html">Offline-Leser herunterladen</a>
            <details>
              <summary>Abholung und Testgeräte</summary>
              <p>Für eine Fahrt im Offline-Leser unter „Haushalt“ eine Anfrage erstellen.
                Der Begleitperson nur ihre Anfrage, den getrennten Code und den folgenden Leser geben.</p>
              <a className="btn" href="/begleitung.html" download="begleitung.html">Leser für die Begleitung</a>
              <p>Die Testanzeige öffnet nur neutrale Signalpläne. Keine Mappe oder Praxisdaten übergeben.</p>
              <a className="btn" href="/anzeige.html" download="anzeige.html">Testanzeige herunterladen</a>
            </details>
          </section>
          <p>Weitere Praxis? Öffnen Sie deren eigene Adresse separat. Prüfen Sie vor jeder Eingabe den Praxisnamen und die Adresse.
            Hier werden keine Codes gespeichert.</p>
        </>}
    </div>}
    <footer>Lokale Erprobung · Nur erfundene Angaben · Zeit in Deutschland<br/>
      Termine lassen sich auch telefonisch abstimmen. Einen Ausdruck erhalten Sie in der Praxis.</footer>
  </main>
}
