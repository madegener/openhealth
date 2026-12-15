// SPDX-License-Identifier: AGPL-3.0-only
import {useEffect,useState} from 'react'
import {ArrowDown,ArrowUp,CalendarCheck,CheckCircle2,Download,LockKeyhole,Mail,MessageSquare,Paperclip,Printer} from 'lucide-react'
import {demand,parseFile} from '../../shared/portfolio'
import {accept,choose,destination,eligible,newQuestion,printable,response,sendQuestion,
  type Exchange,type Question,type Selection} from '../../shared/home-conversation'
import {offlineExample,type Envelope,type ResponseBody,type Ticket} from '../../shared/home-network'
import {date,download,original,read,task,type Props} from './parts'

const saveLetter=(file:Envelope)=>download('Terminfrage.json',JSON.stringify(file))
const when=(t:Ticket)=>t.practice+' · '+date(t.day)+' um '+t.time+' Uhr'
const stamp=(time:string)=>new Date(time).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'})+' Uhr'

function Reply({item}:{item:Exchange}) {
  const [body,show]=useState<ResponseBody>()
  const [error,warn]=useState(false)
  useEffect(()=>{
    let current=true
    if(item.receipt)void response(item,item.receipt).then(v=>{if(current)show(v)},()=>{if(current)warn(true)})
    return ()=>{current=false}
  },[item])
  return <div className="receipt">
    <strong>{when(item.ticket)}</strong>
    <small>Einladung {item.ticket.id}</small>
    <small>{item.attachment?'Mit Anlage · '+item.attachment:'Ohne Anlage'}</small>
    {error?<p role="alert">Beleg nicht lesbar.</p>:!body?<p className="pending">{item.receipt?'Beleg wird geprüft':'Datei erstellt · Eingang offen'}</p>:<>
      <p className="ok"><CheckCircle2/>Eingang am {stamp(body.receivedAt)}</p>
      {body.answer?<div className="reply">
        <h3><MessageSquare/>Antwort der Praxis</h3>
        <small>{stamp(body.answer.at)}</small>
        <div className="text">{body.answer.text}</div>
        {body.answer.nextStep&&<p className="text"><b>Nächster Schritt laut Praxis</b><br/>{body.answer.nextStep}</p>}
      </div>:<p>Antwort steht noch aus.</p>}
    </>}
    <button onClick={()=>saveLetter(item.file)}><Download/>Dieselbe Datei speichern</button>
    {offlineExample(item.ticket)?<small>Übungspaket · Übergabe in testpraxis.html wiederholen.</small>:
      <small>Bei Abbruch oder zum Abholen der Antwort bis {stamp(item.ticket.expires)} erneut im Portal vorlegen.</small>}
  </div>
}

function FollowUp({q,save}:{q:Question,save:(q:Question)=>void}) {
  return <form autoComplete="off" onSubmit={e=>{
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    save({...q,memo:String(fields.get('memo')),agreedStep:String(fields.get('step')),discussed:fields.has('done')})
  }}>
    <h3><LockKeyhole/>Nach dem Gespräch</h3>
    <label>Mein privater Merksatz<textarea name="memo" rows={2} maxLength={1500} spellCheck={false} defaultValue={q.memo}/></label>
    <label>Gemeinsam vereinbarter nächster Schritt<textarea name="step" rows={2} maxLength={500} spellCheck={false} defaultValue={q.agreedStep}/></label>
    <label className="check"><input name="done" type="checkbox" defaultChecked={q.discussed}/>Als besprochen markieren</label>
    <button className="primary">Privat speichern</button>
    <small>Bleibt in Ihrer Mappe. Plan und Praxisakte bleiben unverändert.</small>
  </form>
}

function History({folder,update}:Props) {
  const state=folder.conversation
  const [id,focus]=useState(state.exchanges[0]?.questionId||state.questions[0]?.id)
  const {run,busy,error}=task()
  const q=state.questions.find(v=>v.id===id)
  return <div className="split screen">
    <section className="sheet">
      <h2><Mail/>Meine Terminfragen</h2>
      <p>Den Eingangsbeleg oder die Antwort der Praxis hier öffnen. Sie können das Gespräch auch ohne Übermittlung festhalten.</p>
      <label>Verschlüsselter Beleg<input type="file" accept=".json" disabled={busy||!state.exchanges.length}
        onChange={e=>{
          const file=e.target.files?.[0]
          e.target.value=''
          if(file)run(async()=>{
            const data=await accept(state,parseFile(await read(file,220000)))
            const changed=data.exchanges.find((x,i)=>x!==state.exchanges[i])
            if(update({...folder,conversation:data},changed?'Beleg geprüft und zugeordnet.':'Beleg bereits erfasst.')&&changed)
              focus(changed.questionId)
          })
        }}/></label>{error}
      <div className="rail">{state.questions.map(v=>
        <button key={v.id} aria-current={v===q} onClick={()=>focus(v.id)}>
          <span>{v.text}<small>{v.discussed?'Besprochen':'Offen'} · {state.exchanges.filter(x=>x.questionId===v.id).length} Ausgaben</small></span>
        </button>)}</div>
    </section>
    {q&&<section className="sheet">
      <h2 className="text">{q.text}</h2>
      {state.exchanges.filter(x=>x.questionId===q.id).map(x=><Reply key={x.ticket.id} item={x}/>)}
      <FollowUp key={q.id} q={q} save={next=>update({...folder,conversation:{...state,
        questions:state.questions.map(v=>v===q?next:v)}},'Gespräch privat gespeichert.')}/>
    </section>}
  </div>
}

type Target={ticket:Ticket,code:string}
type Preview={items:ReturnType<typeof choose>,target?:Target}
function Review({preview,back,confirm,busy}:{preview:Preview,back:()=>void,confirm:()=>void,busy:boolean}) {
  const {target,items}=preview
  const [checked,agree]=useState(false)
  const text=printable(items,original)
  const attachments=items.filter(x=>x.copy).length
  return <section className="sheet review">
    <div className="row">
      <h2>{target?<><CalendarCheck/>Vorschau der Terminfrage</>:<><Printer/>Vorschau der Gesprächsliste</>}</h2>
      <button disabled={busy} onClick={back}>Auswahl ändern</button>
    </div>
    <article aria-label="Inhalt der Ausgabe">
      {target?<><h3>{when(target.ticket)}</h3>
        <small>Einladung {target.ticket.id}</small></>:<h3>Gesprächsliste</h3>}
      {items.map(({text,copy},i)=><div key={i}>
        <div className="text">{target?'':(i+1)+'. '}{text}</div>
        {copy&&<details open><summary>Anlage mit Angaben zur Person und Signatur</summary>
          <div className="text">{original(copy)}</div></details>}
      </div>)}
      <span className="pill"><Paperclip/>{attachments?attachments===1?'1 Anlage':attachments+' Anlagen':'Ohne Anlage'}</span>
    </article>
    <p>{target?'Diese Datei enthält die angezeigte Auswahl und technische Kennungen für Termin und Beleg. '+
      (offlineExample(target.ticket)?'Die verschlüsselte Datei in testpraxis.html öffnen.':'Die verschlüsselte Datei danach persönlich oder über die Patienten-App dieser Praxis abgeben.'):
      'Die Liste enthält nur die angezeigte Auswahl. Textdatei und Papier sind unverschlüsselt. Kopf- und Fußzeilen im Druckdialog ausschalten.'}</p>
    <small>Tagebuch, Messwerte, persönliche Vermerke und alle übrigen Fragen bleiben privat.</small>
    <label className="check"><input type="checkbox" checked={checked} onChange={e=>agree(e.target.checked)}/>
      {target?'Praxis und Termin stimmen. Ich möchte genau diese Auswahl ausgeben.':'Ich habe die Druckfassung geprüft.'}</label>
    {target?<button className="primary" disabled={!checked||busy} onClick={confirm}><Download/>Terminfrage verschlüsselt speichern</button>:
      <div className="row">
        <button className="primary" disabled={!checked} onClick={()=>window.print()}><Printer/>Gesprächsliste drucken</button>
        <button disabled={!checked} onClick={()=>download('Gespraechsliste.txt',text,'text/plain')}><Download/>Liste als Text speichern</button>
      </div>}
    {!target&&checked&&<div className="print handoff question-paper">
      <header><h1>Gesprächsliste</h1><b>Für den Termin</b></header>
      {items.map(({text,copy},i)=><article key={i}><h2 className="text">{i+1}. {text}</h2>
        {copy&&<section><b>Anlage</b><div className="text">{original(copy)}</div></section>}</article>)}
    </div>}
  </section>
}

export function Conversation({folder,update}:Props) {
  const state=folder.conversation
  const {questions}=state
  const [mode,go]=useState<'choose'|'history'>('choose')
  const [selection,pick]=useState<Selection[]>([])
  const [target,set]=useState<Target>()
  const [preview,review]=useState<Preview>()
  const [version,clear]=useState(0)
  const {run,busy,error}=task()
  const copies=eligible(folder.copies)
  function reset(){
    review(undefined);pick([]);set(undefined);clear(n=>n+1)
  }
  function change(q:Question,delta:number) {
    const next=[...questions]
    const i=next.indexOf(q)
    next.splice(i,1)
    if(delta)next.splice(i+delta,0,q)
    if(update({...folder,conversation:{...state,questions:next}},delta?'Reihenfolge gespeichert.':'Frage entfernt.'))
      pick(selection.filter(v=>next.some(q=>q.id===v.id)))
  }
  const hasHistory=(q:Question)=>state.exchanges.some(x=>x.questionId===q.id)
  return <>
    {error}
    {preview?<Review {...{preview,busy}} back={reset} confirm={()=>run(async()=>{
      demand(target&&preview.target===target,'Ziel erneut prüfen.')
      const result=await sendQuestion(state,folder.copies,selection,target.ticket,target.code)
      if(update({...folder,conversation:result.state},'Jetzt die Mappe sichern. Nur mit diesem Stand können Sie den Beleg öffnen.')){
        saveLetter(result.file)
        reset();go('history')
      }
    })}/>:<>
      <div className="row screen question-modes">
        <button aria-pressed={mode==='choose'} onClick={()=>{reset();go('choose')}}>Fragen vorbereiten</button>
        <button aria-pressed={mode==='history'} disabled={!questions.length} onClick={()=>{reset();go('history')}}>Meine Terminfragen</button>
      </div>
      {mode==='history'?<History {...{folder,update}}/>:
      <div className="split screen questions" inert={busy}>
        <section className="sheet">
          <div className="row"><h2>Meine Fragen</h2><span className="pill"><LockKeyhole/>{questions.filter(q=>!q.discussed).length} offen</span></div>
          <small>Wichtiges nach oben schieben. Nur angekreuzte Fragen kommen in die Vorschau.</small>
          {questions.map((q,i)=>{
            const sel=selection.find(v=>v.id===q.id)
            return <div key={q.id} className="question">
              <label className="check"><input type="checkbox" checked={!!sel} onChange={e=>
                pick(e.target.checked?[...selection,{id:q.id}]:selection.filter(v=>v.id!==q.id))}/>
                <span className="text">{q.text}</span></label>
              <div className="row">
                <button aria-label={'Frage '+(i+1)+' nach oben'} disabled={!i} onClick={()=>change(q,-1)}><ArrowUp/></button>
                <button aria-label={'Frage '+(i+1)+' nach unten'} disabled={i===questions.length-1} onClick={()=>change(q,1)}><ArrowDown/></button>
                {!hasHistory(q)&&!q.discussed&&!q.memo&&!q.agreedStep&&
                  <button aria-label={'Frage '+(i+1)+' entfernen'} onClick={()=>change(q,0)}>Entfernen</button>}
                {q.discussed&&<small>Besprochen</small>}
              </div>
              {sel&&copies.length>0&&<label>Anlage für Frage {i+1}<select value={sel.attachment??''} onChange={e=>
                pick(selection.map(v=>v===sel?{id:v.id,attachment:e.target.value||undefined}:v))}>
                <option value="">Ohne Anlage</option>
                {copies.map(({item:d})=><option key={d.id} value={d.id}>{d.title} · {d.source} · Fassung {d.version} · {date(d.createdAt)}</option>)}
              </select><small>Vollständige Kopie mit Personendaten. Berichtigte Unterlagen bitte separat mit Nachträgen weitergeben.</small></label>}
            </div>
          })}
          <form onSubmit={e=>{
            e.preventDefault()
            const form=e.currentTarget
            run(()=>{
              const q=newQuestion(String(new FormData(form).get('question')))
              if(update({...folder,conversation:{...state,questions:[...questions,q]}},'Frage privat gespeichert.'))form.reset()
            })
          }}>
            <label>Neue Frage<textarea name="question" required rows={2} maxLength={500} spellCheck={false} autoComplete="off"/></label>
            <button disabled={questions.length>=200}>Frage hinzufügen</button>
          </form>
        </section>
        <div>
          <section className="sheet">
            <h2><Printer/>Zum Mitnehmen</h2>
            <p>{selection.length} von {questions.length} ausgewählt</p>
            <button disabled={!selection.length} onClick={()=>review({items:choose(state,folder.copies,selection)})}>Druckvorschau</button>
          </section>
          <section className="sheet">
            <h2><CalendarCheck/>Für einen Termin</h2>
            {target?<><h3>{when(target.ticket)}</h3>
              {offlineExample(target.ticket)?<small>Öffentliche Beispieleinladung · nur in testpraxis.html verwenden</small>:
                <small>Gültig bis {stamp(target.ticket.expires)} deutscher Zeit</small>}
              <button onClick={reset}>Zielpraxis wechseln</button>
              <p>Genau eine Frage für diese Praxis auswählen.</p>
              <button className="primary" disabled={selection.length!==1} onClick={()=>review({items:choose(state,folder.copies,selection),target})}>
                Terminfrage prüfen</button></>:
              <form key={version} autoComplete="off" onSubmit={e=>{
                e.preventDefault()
                const fields=new FormData(e.currentTarget)
                run(async()=>{
                  const code=String(fields.get('code')).trim()
                  const ticket=await destination(state,parseFile(await read(fields.get('ticket') as File,8192)),code)
                  set({ticket,code})
                })
              }}>
                <p>Für eine verschlüsselte Frage brauchen Sie eine persönliche Einladung der Praxis und einen getrennten Termincode.</p>
                <label>Einladung der Praxis<input type="file" name="ticket" required accept=".json"/></label>
                <label>Termincode<input type="password" name="code" autoComplete="off" required maxLength={80}/></label>
                <button>Einladung prüfen</button>
              </form>}
          </section>
        </div>
      </div>}
    </>}
  </>
}
