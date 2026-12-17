// SPDX-License-Identifier: AGPL-3.0-only
// Detached offline recipient. No storage, remote calls or access to the owner's folder.
import {useCallback,useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {CarFront,CheckCircle2,Download,Type} from 'lucide-react'
import {orderedIntervals,receiveInvitation,sendReply,type Reply} from '../../shared/household-rides'
import {demand,parseFile} from '../../shared/portfolio-copy'
import {Check,download,read,task} from './parts'
import {blankWindow,RideContent,WindowEditor,Windows} from './RideFields'

type Opened=Awaited<ReturnType<typeof receiveInvitation>>

function Invitation({open}:{open:(item:Opened)=>void}) {
  const {busy,run,error}=task()
  return <section className="sheet narrow">
    <span className="pill">Auf diesem Gerät</span>
    <h1>Begleitung</h1>
    <p>Öffnen Sie die verschlüsselte Anfrage oder Absage mit dem getrennt erhaltenen Code. Verwenden Sie nur erfundene Daten.</p>
    <form autoComplete="off" onSubmit={e=>{
      e.preventDefault()
      const fields=new FormData(e.currentTarget)
      run(async()=>{
        const body=parseFile(await read(fields.get('file') as File,8192))
        open(await receiveInvitation(body,String(fields.get('code')).trim()))
      })
    }}>
      <label>Datei für die Begleitung<input type="file" name="file" required accept=".json"/></label>
      <label>Übergabecode<input type="password" autoComplete="off" name="code" maxLength={70} required/></label>
      <button className="primary" disabled={busy}>Datei öffnen</button>
    </form>{error}
    <small>Kein Praxiszugang nötig. Bitte kein Kennwort der persönlichen Mappe eingeben. Die Ansicht schließt nach fünf Minuten ohne Eingabe.</small>
  </section>
}

function Respond({access,close}:{access:Opened,close:()=>void}) {
  const {request}=access
  const [reply,review]=useState<Reply>()
  const [slots,change]=useState([blankWindow()])
  const {run,busy,error}=task()
  const [saved,done]=useState(false)
  const open=useRef(true)
  useEffect(()=>{
    open.current=true
    function hide(){if(open.current){open.current=false;close()}}
    let timer:number
    function activity(){clearTimeout(timer);timer=window.setTimeout(hide,300000)}
    const events=['keydown','pointerdown','wheel','input']
    events.forEach(name=>window.addEventListener(name,activity))
    window.addEventListener('pagehide',hide)
    activity()
    return ()=>{
      open.current=false
      clearTimeout(timer)
      events.forEach(name=>window.removeEventListener(name,activity))
      window.removeEventListener('pagehide',hide)
    }
  },[close,open])
  return <section className="sheet narrow" inert={busy}>
    <div className="row"><h2>Begleitung</h2><button onClick={close}>Schließen</button></div>
    <RideContent request={request}/>
    {request.kind==='withdrawn'?<p>Die frühere Anfrage ist aufgehoben. Bitte eine neue Anfrage abwarten.</p>:
    saved?<div className="personal">
      <h3 className="ok"><CheckCircle2/>Antwort zum Speichern übergeben</h3>
      <p>Nur Antwort.json an die anfragende Person zurückgeben. Die Datei wird nicht automatisch versendet.</p>
      <button onClick={close}>Fertig</button>
    </div>:reply?<form onSubmit={e=>{
      e.preventDefault()
      run(async()=>{
        const file=await sendReply(access,reply)
        if(!open.current)return
        download('Antwort.json',JSON.stringify(file))
        done(true)
      })
    }}>
      <h3>Vorschau der Antwort</h3>
      {reply.kind==='decision'?<b>{reply.answer==='accepted'?'Ich sage die Abholung zu.':'Ich sage die Abholung ab.'}</b>:
        reply.times.length?<Windows items={reply.times}/>:<p>Keine gemeinsame Zeit angeboten.</p>}
      <p>Die Antwort enthält nur diese Angabe und die Kennung der Anfrage.</p>
      <Check>Ich möchte diese Antwort für die anfragende Person speichern.</Check>
      <div className="row">
        <button type="button" onClick={()=>review(undefined)}>Antwort ändern</button>
        <button className="primary"><Download/>Antwort speichern</button>
      </div>
    </form>:request.kind==='pickup'?<>
      <p>Ihre Entscheidung gilt für diese eine Abholung. Die Person muss Ihre Antwort noch einlesen.</p>
      <div className="row">
        <button className="primary" onClick={()=>review({kind:'decision',answer:'accepted'})}>Zusagen</button>
        <button onClick={()=>review({kind:'decision',answer:'declined'})}>Absagen</button>
      </div>
      <small>Falls eine zugesagte Abholung entfällt, die ursprüngliche Anfrage erneut öffnen, absagen und die Person direkt informieren.</small>
    </>:<form onSubmit={e=>{
      e.preventDefault()
      run(()=>review({kind:'times',times:orderedIntervals(slots)}))
    }}>
      <h3>Meine verfügbaren Zeiten</h3>
      <p>Wählen Sie nur Zeiten aus, die Sie für diese Fahrt mitteilen möchten. Eine Zusage erfolgt separat.</p>
      <WindowEditor items={slots} set={change}/>
      <div className="row">
        <button className="primary">Zeitfenster prüfen</button>
        <button type="button" onClick={()=>review({kind:'times',times:[]})}>Keine Zeit anbieten</button>
      </div>
    </form>}
    {error}<small>Bitte veraltete Anfragen und neue Zeiten persönlich abgleichen.</small>
  </section>
}

function Companion(){
  const [access,open]=useState<Opened>()
  const [large,zoom]=useState(false)
  const [closed]=useState(()=>new Set<string>())
  // The downloaded file remains readable independently. Within this session,
  // honor a withdrawal even when the previous invitation is opened again.
  const close=useCallback(()=>open(undefined),[])
  return <div className={large?'app large screen':'app screen'}>
    <header>
      <div className="brand"><CarFront/>OpenHealth <span>Offline</span></div>
      <button aria-pressed={large} onClick={()=>zoom(!large)}><Type/>Große Schrift</button>
    </header>
    <div className="wrap">
      {access?<Respond access={access} close={close}/>:<Invitation open={value=>{
        if(value.request.kind==='withdrawn')closed.add(value.id)
        else demand(!closed.has(value.id),'Diese Anfrage wurde aufgehoben.')
        open(value)
      }}/>}
    </div>
    <footer>Übung 8.0 · Zeiten in Deutschland · Keine Verbindung zur Praxis</footer>
  </div>
}
createRoot(document.getElementById('reader')!).render(<Companion/>)
