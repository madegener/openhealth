// SPDX-License-Identifier: AGPL-3.0-only
import {useEffect,useRef,useState} from 'react'
import {CalendarRange,CarFront,CheckCircle2,Download,LockKeyhole,Mail,Phone} from 'lucide-react'
import {applyReply,cancelRide,commonTimes,compare,currentRide,invitation,orderedIntervals,receiveReply,
  requestRide,rideSummary,sendInvitation,wishFor,type Comparison,type Interval,type Ride,type RideState,type Trip} from '../../shared/household-rides'
import type {WishFile} from '../../shared/household-office'
import {parseFile} from '../../shared/portfolio-copy'
import {Check,date,download,read,task,type Props} from './parts'
import {blankWindow,RideContent,WindowEditor,Windows} from './RideFields'

type Save=(next:RideState,message:string)=>boolean
type Data={state:RideState,save:Save,trips:Trip[]}
const at=(trip:Trip)=>date(trip.day)+' · '+trip.time+' Uhr'
const reminder='Datei und Code getrennt übergeben. Dann die Mappe sichern.'

function Code({value}:{value:string}) {
  const [visible,show]=useState(false)
  return <>
    <button onClick={()=>show(!visible)}><LockKeyhole/>{visible?'Code ausblenden':'Übergabecode anzeigen'}</button>
    {visible&&<>
      <code className="key">{value}</code>
      <small>Der Code gehört nur zu dieser Anfrage. Wer Datei und Code hat, kann lesen und antworten.</small>
    </>}
  </>
}

// Review the exact minimized message again when re-downloading or notifying a previous contact.
function Output({item}:{item:Ride|Comparison}) {
  const {run,busy,error}=task()
  const msg=invitation(item),withdrawn=msg.kind==='withdrawn'
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false}},[])
  return <div className="ride-stack">
    <details>
      <summary>{withdrawn?'Absage für diese Abholung vorbereiten':'Anfrage erneut ansehen und speichern'}</summary>
      <RideContent request={msg}/>
      <form onSubmit={e=>{
        e.preventDefault()
        e.currentTarget.reset()
        run(async()=>{
          const file=await sendInvitation(item)
          if(alive.current)download(withdrawn?'Absage.json':'Anfrage.json',JSON.stringify(file))
        })
      }}>
        <Check>Nur für {item.person} mit dem bisherigen Code ausgeben.</Check>
        <button disabled={busy}><Download/>{withdrawn?'Absage speichern':'Datei erneut speichern'}</button>
      </form>{error}
    </details>
    <Code value={item.code}/>
  </div>
}

function ReplyFile({state,save,trips,id}:{id:string}&Data) {
  const {run,busy,error}=task()
  return <div className="ride-stack">
    <label>Antwort der Begleitperson<input type="file" accept=".json" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0]
      e.target.value=''
      if(file)run(async()=>{
        const next=await receiveReply(state,trips,id,parseFile(await read(file,8192)))
        if(next===state)save(state,'Diese Antwort liegt bereits vor.')
        else save(next,'Antwort für diese Anfrage übernommen.')
      })
    }}/></label>{error}
  </div>
}

function ConfirmRequest({item,save,next,back}:{item:Ride|Comparison,save:Save,next:RideState,back:()=>void}) {
  const {run,busy,error}=task()
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false}},[])
  return <div className="ride-stack" inert={busy}>
    <h3>Vorschau für {item.person}</h3>
    <RideContent request={invitation(item)}/>
    <small>Nur diese Angaben und eine zufällige Kennung werden weitergegeben. Ihre Bezeichnung für die Person bleibt privat.</small>
    <form onSubmit={e=>{
      e.preventDefault()
      const spoken=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='spoken'
      run(async()=>{
        const file=spoken?undefined:await sendInvitation(item)
        if(alive.current&&save(next,spoken?'Anfrage zur persönlichen Absprache gespeichert.':reminder)){
          if(file)download('Anfrage.json',JSON.stringify(file))
          back()
        }
      })
    }}>
      <Check>Ich möchte {item.person} genau diese Angaben mitteilen.</Check>
      <div className="row">
        <button className="primary" value="file"><Download/>Anfrage speichern</button>
        <button value="spoken"><Phone/>Persönlich anfragen</button>
        <button type="button" onClick={back}>Ändern</button>
      </div>
    </form>
    <small>Bei persönlicher Absprache bleibt die Anfrage in Ihrer Mappe. Sie können die Antwort von Hand eintragen.</small>
    {error}
  </div>
}

function RequestForm({state,save,trip}:Data&{trip:Trip}) {
  const [preview,set]=useState<RideState>()
  const [who,person]=useState(''),[where,point]=useState('')
  const {run,error}=task()
  return <section className="sheet">
    {preview?<ConfirmRequest item={preview.rides[0]} next={preview} save={save} back={()=>set(undefined)}/>:<>
      <h2>{state.rides.some(r=>r.trip.id===trip.id)?'Neue Begleitung anfragen':'Begleitung anfragen'}</h2>
      <p>Nur für die Abholung am {at(trip)}. Jede Änderung braucht eine neue Zusage.</p>
      <form autoComplete="off" onSubmit={e=>{
        e.preventDefault()
        run(()=>set(requestRide(state,trip,who,where)))
      }}>
        <label>Begleitperson<input value={who} onChange={e=>person(e.target.value)} required maxLength={60}
          placeholder="z. B. Bruder" spellCheck={false}/><small>Nur als Merkhilfe in Ihrer Mappe</small></label>
        <label>Treffpunkt<input value={where} onChange={e=>point(e.target.value)} required maxLength={140}
          placeholder="z. B. Am Tor" spellCheck={false}/><small>Wird weitergegeben. Bitte keine Praxis- oder Gesundheitsangaben eintragen.</small></label>
        <button className="primary">Anfrage prüfen</button>
      </form>
      {error}
    </>}
  </section>
}

function Active({ride,save,state,trips}:Data&{ride:Ride}) {
  const accepted=ride.status==='accepted'
  return <section className="sheet">
    <h2>{accepted?<CheckCircle2/>:<Mail/>}{accepted?'Abholung zugesagt':'Warten auf Antwort'}</h2>
    <p>{ride.person} · {ride.point} · {at(ride.trip)}</p>
    {accepted?<small>Rückmeldung {ride.via==='file'?'aus Datei':'persönlich erfasst'}. Eine spätere Absage kann hier eingelesen werden.</small>:<>
      <p>Die Begleitperson öffnet Anfrage.json mit dem getrennten Code in begleitung.html und gibt Antwort.json zurück.</p>
      <Output item={ride}/>
    </>}
    <ReplyFile {...{state,save,trips}} id={ride.id}/>
    <details>
      <summary>Persönliche Absprache eintragen</summary>
      <form onSubmit={e=>{
        e.preventDefault()
        const answer=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='yes'?'accepted':'declined'
        save(applyReply(state,trips,ride.id,{kind:'decision',answer},'spoken'),'Rückmeldung persönlich erfasst.')
      }}>
        <Check>Ich habe diese Abholung mit {ride.person} besprochen.</Check>
        <div className="row">
          {!accepted&&<button value="yes" className="primary">Zusage eintragen</button>}
          <button value="no">Absage eintragen</button>
        </div>
      </form>
    </details>
    <details>
      <summary>Fahrt aufheben oder Ersatz anfragen</summary>
      <form onSubmit={e=>{
        e.preventDefault()
        save(cancelRide(state,ride.id),'Fahrt aufgehoben. Bitte die Begleitperson informieren. Der Termin bleibt bestehen.')
      }}>
        <Check>Nur diese Fahrt aufheben. Ich informiere {ride.person} selbst.</Check>
        <button>Fahrt aufheben</button>
      </form>
    </details>
  </section>
}

const status={pending:'Angefragt',accepted:'Zugesagt',declined:'Abgesagt',changed:'Alte Abholung entfällt',cancelled:'Fahrt aufgehoben'}
function Pickups(props:Data&{initialTrip?:string}) {
  const {trips,state}=props
  const [chosen,set]=useState(props.initialTrip??'')
  const trip=trips.find(t=>t.id===chosen)??trips[0]
  const current=trip&&currentRide(state,trip)
  const past=state.rides.filter(r=>!['pending','accepted'].includes(r.status))
  return <>
    <div className="pair">
      <section className="sheet">
        <h2><CarFront/>Meine Abholung</h2>
        {trip?<>{trips.length>1&&<label>Abfahrt<select value={trip.id} onChange={e=>set(e.target.value)}>
          {trips.map((t,i)=><option key={t.id} value={t.id}>{at(t)} · {i+1}</option>)}
        </select></label>}
          <div className="ride-paper">
            <h3>{at(trip)}</h3>
            <b>{rideSummary(state,trip)}</b>
          </div>
        </>:<p>Für eine Abholung zuerst einen bestätigten Termin eintragen. Zeitfenster können Sie vorab vergleichen.</p>}
        <p>Fahrt und Praxistermin sind getrennt. Auch wenn eine Fahrt ausfällt, bleibt der Termin bestehen.</p>
        <small>Niemand erhält automatisch eine Benachrichtigung. Bitte Änderungen direkt mitteilen.</small>
      </section>
      {current?<Active key={current.id+current.status} {...props} ride={current}/>:trip&&
        <RequestForm key={JSON.stringify(trip)} {...props} trip={trip}/>}
    </div>
    {past.length>0&&<section className="sheet">
      <h2>Frühere Abholungen</h2>
      <p>Bei einer Änderung gilt die bisherige Zusage nicht mehr. Die Begleitperson kann eine Absage mit dem ursprünglichen Code öffnen.</p>
      {past.map(item=><div className="ride-past ride-stack" key={item.id}>
        <div className="row"><b>{at(item.trip)} · {item.person}</b><span>{status[item.status]}</span></div>
        {item.status!=='declined'&&<Output item={item}/>}
      </div>)}
    </section>}
  </>
}

function Wish({comparison:c,windows}:{comparison:Comparison,windows:Interval[]}) {
  const [range,change]=useState(windows[0])
  const [wish,show]=useState<WishFile>()
  const {run,error}=task()
  return <section className="sheet">
    <h2>Gemeinsame Zeit</h2>
    <Windows items={windows}/>
    {wish?<form onSubmit={e=>{
      e.preventDefault()
      download('Terminwunsch.json',JSON.stringify(wish))
      show(undefined)
    }}>
      <h3>Vorschau für den Empfang</h3>
      <article className="ride-paper" aria-label="Inhalt des Terminwunsches">
        <b>{date(wish.day)} · {wish.start} – {wish.end} Uhr</b>
      </article>
      <small>Die unverschlüsselte Datei enthält nur Tag und Zeitraum. Eigene Zeiten, Begleitung und Treffpunkt bleiben privat.</small>
      <Check>Ich möchte diesen Zeitraum als Terminwunsch weitergeben.</Check>
      <div className="row">
        <button className="primary"><Download/>Terminwunsch speichern</button>
        <button type="button" onClick={()=>show(undefined)}>Zurück</button>
      </div>
    </form>:<form onSubmit={e=>{
      e.preventDefault()
      run(()=>show(wishFor(c,range)))
    }}>
      <p>Wählen Sie einen Zeitraum innerhalb der gemeinsamen Zeit. Die Praxis prüft später verfügbare Termine.</p>
      {windows.length>1&&<div className="row">
        {windows.map(w=><button type="button" key={w.start} onClick={()=>change(w)}>{w.start} – {w.end} wählen</button>)}
      </div>}
      <div className="ride-window">
        <label>Wunsch ab<input type="time" required value={range.start} onChange={e=>change({...range,start:e.target.value})}/></label>
        <label>Wunsch bis<input type="time" required value={range.end} onChange={e=>change({...range,end:e.target.value})}/></label>
      </div>
      <button className="primary">Terminwunsch prüfen</button>
    </form>}
    {error}
    <p>Terminwunsch.json anschließend in der Patienten-App der gewählten Praxis öffnen und dort die Anfrage bestätigen.</p>
    <small>Ein Zeitvergleich bucht keinen Termin und bestätigt keine Fahrt.</small>
  </section>
}

function Compare({save,state,trips}:Data) {
  const [day,pick]=useState(trips[0]?.day??'')
  const [person,who]=useState('')
  const [own,edit]=useState([blankWindow()])
  const [preview,set]=useState<Comparison>()
  const {run,error}=task()
  return <section className="sheet">
    <h2><CalendarRange/>Zeiten vergleichen</h2>
    {preview?<ConfirmRequest item={preview} next={{...state,comparison:preview}} save={save} back={()=>set(undefined)}/>:<>
      <p>Für eine geplante Fahrt nach freien Zeiten fragen. Die Begleitperson erfährt nur den Tag.</p>
      <form autoComplete="off" onSubmit={e=>{
        e.preventDefault()
        run(()=>set(compare(day,person,own)))
      }}>
        <label>Tag der Fahrt<input type="date" required min="1970-01-01" max="9998-12-31" value={day} onChange={e=>pick(e.target.value)}/></label>
        <label>Begleitperson<input required maxLength={60} value={person} onChange={e=>who(e.target.value)}
          spellCheck={false} placeholder="Nur in Ihrer Mappe"/></label>
        <h3>Meine verfügbaren Zeiten</h3>
        <WindowEditor items={own} set={edit}/>
        <button className="primary">Zeitvergleich prüfen</button>
      </form>
      {error}
    </>}
  </section>
}

function Timing(props:Data){
  const {state,save}=props,c=state.comparison
  const [other,edit]=useState([blankWindow()])
  const {run,error}=task()
  if(!c)return <div className="pair">
    <Compare {...props}/>
    <section className="sheet">
      <h2>Wie funktioniert das?</h2>
      <p>Wählen Sie freie Zeiten aus. Bitten Sie die andere Person, für diesen Tag eigene Zeitfenster zu nennen.</p>
      <p>Nur die Schnittmenge steht anschließend für einen Terminwunsch zur Auswahl.</p>
      <small>Es gibt keinen Zugriff auf Ihren Kalender oder den Kalender der anderen Person. Alle Zeiten gelten in Deutschland.</small>
    </section>
  </div>
  const common=c.other?commonTimes(c.own,c.other):[]
  return <div className="pair">
    <section className="sheet">
      <h2><CalendarRange/>{date(c.day)}</h2>
      <h3>Meine Zeiten</h3><Windows items={c.own}/>
      <h3>{c.person}</h3>
      {c.other?c.other.length?<Windows items={c.other}/>:<p>Keine Zeiten angeboten.</p>:<p>Warten auf Rückmeldung.</p>}
      <details>
        <summary>Vergleich beenden</summary>
        <form onSubmit={e=>{
          e.preventDefault()
          save({rides:state.rides},'Vergleich beendet. Spätere Antworten können nicht mehr übernommen werden.')
        }}>
          <Check>Diese Zeitfenster aus der Mappe entfernen. Bestehende Fahrten bleiben erhalten.</Check>
          <button>Vergleich entfernen</button>
        </form>
      </details>
    </section>
    {!c.other?<section className="sheet">
      <h2>Zeitfenster übernehmen</h2>
      <p>Die andere Person kann Anfrage.json mit dem Code in begleitung.html öffnen und ihre Zeiten freiwillig angeben.</p>
      <Output item={c}/>
      <ReplyFile {...props} id={c.id}/>
      <details>
        <summary>Persönlich genannte Zeiten eintragen</summary>
        <form onSubmit={e=>{
          e.preventDefault()
          run(()=>save(applyReply(state,props.trips,c.id,{kind:'times',times:orderedIntervals(other)},'spoken'),
            'Zeiten verglichen.'))
        }}>
          <WindowEditor items={other} set={edit}/>
          <Check>{c.person} hat diese Zeiten für die Fahrt mitgeteilt.</Check>
          <button>Zeiten vergleichen</button>
        </form>{error}
      </details>
    </section>:common.length?<Wish comparison={c} windows={common}/>:<section className="sheet">
      <h2>Keine gemeinsame Zeit</h2>
      <p>Beenden Sie diesen Vergleich und stimmen Sie einen anderen Zeitraum ab.</p>
    </section>}
  </div>
}

export function Rides({folder,update,trips,initialTrip}:Props&{trips:Trip[],initialTrip?:string}) {
  const [timing,choose]=useState(false)
  const data:Data={state:folder.rides,trips,save:(rides,message)=>update({...folder,rides},message)}
  return <div className="ride-actions screen">
    <div className="row" role="group" aria-label="Begleitung">
      <button aria-pressed={!timing} onClick={()=>choose(false)}><CarFront/>Abholung</button>
      <button aria-pressed={timing} onClick={()=>choose(true)}><CalendarRange/>Zeitfenster</button>
    </div>
    {timing?<Timing key={folder.rides.comparison?.id??'new'} {...data}/>:<Pickups {...data} initialTrip={initialTrip}/>}
  </div>
}
