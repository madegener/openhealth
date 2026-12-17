// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput,NativeCheckbox} from '@/components/ui/input'
import {NativeSelect} from '@/components/ui/native-select'
import {Textarea} from '@/components/ui/textarea'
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
    <Button variant="plain" onPress={()=>saveLetter(item.file)}><Download/>Dieselbe Datei speichern</Button>
    {offlineExample(item.ticket)?<small>Übungspaket · Übergabe in testpraxis.html wiederholen.</small>:
      <small>Bei Abbruch oder zum Abholen der Antwort bis {stamp(item.ticket.expires)} erneut im Portal vorlegen.</small>}
  </div>
}

function FollowUp({q,save}:{q:Question,save:(q:Question)=>void}) {
  return <Form autoComplete="off" onSubmit={e=>{
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    save({...q,memo:String(fields.get('memo')),agreedStep:String(fields.get('step')),discussed:fields.has('done')})
  }}>
    <h3><LockKeyhole/>Nach dem Gespräch</h3>
    <Label>Mein privater Merksatz<Textarea name="memo" rows={2} maxLength={1500} spellCheck={false} defaultValue={q.memo}/></Label>
    <Label>Gemeinsam vereinbarter nächster Schritt<Textarea name="step" rows={2} maxLength={500} spellCheck={false} defaultValue={q.agreedStep}/></Label>
    <Label className="check"><NativeCheckbox name="done" defaultChecked={q.discussed}/>Als besprochen markieren</Label>
    <Button variant="plain" type="submit" className="primary">Privat speichern</Button>
    <small>Bleibt in Ihrer Mappe. Plan und Praxisakte bleiben unverändert.</small>
  </Form>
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
      <Label>Verschlüsselter Beleg<FileInput accept=".json" disabled={busy||!state.exchanges.length}
        onChange={e=>{
          const file=e.target.files?.[0]
          e.target.value=''
          if(file)run(async()=>{
            const data=await accept(state,parseFile(await read(file,220000)))
            const changed=data.exchanges.find((x,i)=>x!==state.exchanges[i])
            if(update({...folder,conversation:data},changed?'Beleg geprüft und zugeordnet.':'Beleg bereits erfasst.')&&changed)
              focus(changed.questionId)
          })
        }}/></Label>{error}
      <div className="rail">{state.questions.map(v=>
        <Button variant="plain" key={v.id} aria-current={v===q} onPress={()=>focus(v.id)}>
          <span>{v.text}<small>{v.discussed?'Besprochen':'Offen'} · {state.exchanges.filter(x=>x.questionId===v.id).length} Ausgaben</small></span>
        </Button>)}</div>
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
      <Button variant="plain" isDisabled={busy} onPress={back}>Auswahl ändern</Button>
    </div>
    <article aria-label="Inhalt der Ausgabe">
      {target?<><h3>{when(target.ticket)}</h3>
        <small>Einladung {target.ticket.id}</small></>:<h3>Gesprächsliste</h3>}
      {items.map(({text,copy},i)=><div key={i}>
        <div className="text">{target?'':(i+1)+'. '}{text}</div>
        {copy&&<Disclosure open><DisclosureTrigger>Anlage mit Angaben zur Person und Signatur</DisclosureTrigger>
          <div className="text">{original(copy)}</div></Disclosure>}
      </div>)}
      <span className="pill"><Paperclip/>{attachments?attachments===1?'1 Anlage':attachments+' Anlagen':'Ohne Anlage'}</span>
    </article>
    <p>{target?'Diese Datei enthält die angezeigte Auswahl und technische Kennungen für Termin und Beleg. '+
      (offlineExample(target.ticket)?'Die verschlüsselte Datei in testpraxis.html öffnen.':'Die verschlüsselte Datei danach persönlich oder über die Patienten-App dieser Praxis abgeben.'):
      'Die Liste enthält nur die angezeigte Auswahl. Textdatei und Papier sind unverschlüsselt. Kopf- und Fußzeilen im Druckdialog ausschalten.'}</p>
    <small>Tagebuch, Messwerte, persönliche Vermerke und alle übrigen Fragen bleiben privat.</small>
    <Label className="check"><NativeCheckbox checked={checked} onChange={e=>agree(e.target.checked)}/>
      {target?'Praxis und Termin stimmen. Ich möchte genau diese Auswahl ausgeben.':'Ich habe die Druckfassung geprüft.'}</Label>
    {target?<Button variant="plain" className="primary" isDisabled={!checked||busy} onPress={confirm}><Download/>Terminfrage verschlüsselt speichern</Button>:
      <div className="row">
        <Button variant="plain" className="primary" isDisabled={!checked} onPress={()=>window.print()}><Printer/>Gesprächsliste drucken</Button>
        <Button variant="plain" isDisabled={!checked} onPress={()=>download('Gespraechsliste.txt',text,'text/plain')}><Download/>Liste als Text speichern</Button>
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
        <Toggle variant="plain" isSelected={mode==='choose'} onPress={()=>{reset();go('choose')}}>Fragen vorbereiten</Toggle>
        <Toggle variant="plain" isSelected={mode==='history'} isDisabled={!questions.length} onPress={()=>{reset();go('history')}}>Meine Terminfragen</Toggle>
      </div>
      {mode==='history'?<History {...{folder,update}}/>:
      <div className="split screen questions" inert={busy}>
        <section className="sheet">
          <div className="row"><h2>Meine Fragen</h2><span className="pill"><LockKeyhole/>{questions.filter(q=>!q.discussed).length} offen</span></div>
          <small>Wichtiges nach oben schieben. Nur angekreuzte Fragen kommen in die Vorschau.</small>
          {questions.map((q,i)=>{
            const sel=selection.find(v=>v.id===q.id)
            return <div key={q.id} className="question">
              <Label className="check"><NativeCheckbox checked={!!sel} onChange={e=>
                pick(e.target.checked?[...selection,{id:q.id}]:selection.filter(v=>v.id!==q.id))}/>
                <span className="text">{q.text}</span></Label>
              <div className="row">
                <Button variant="plain" aria-label={'Frage '+(i+1)+' nach oben'} isDisabled={!i} onPress={()=>change(q,-1)}><ArrowUp/></Button>
                <Button variant="plain" aria-label={'Frage '+(i+1)+' nach unten'} isDisabled={i===questions.length-1} onPress={()=>change(q,1)}><ArrowDown/></Button>
                {!hasHistory(q)&&!q.discussed&&!q.memo&&!q.agreedStep&&
                  <Button variant="plain" aria-label={'Frage '+(i+1)+' entfernen'} onPress={()=>change(q,0)}>Entfernen</Button>}
                {q.discussed&&<small>Besprochen</small>}
              </div>
              {sel&&copies.length>0&&<Label>Anlage für Frage {i+1}<NativeSelect value={sel.attachment??''} onChange={e=>
                pick(selection.map(v=>v===sel?{id:v.id,attachment:e.target.value||undefined}:v))}>
                <option value="">Ohne Anlage</option>
                {copies.map(({item:d})=><option key={d.id} value={d.id}>{d.title} · {d.source} · Fassung {d.version} · {date(d.createdAt)}</option>)}
              </NativeSelect><small>Vollständige Kopie mit Personendaten. Berichtigte Unterlagen bitte separat mit Nachträgen weitergeben.</small></Label>}
            </div>
          })}
          <Form onSubmit={e=>{
            e.preventDefault()
            const form=e.currentTarget
            run(()=>{
              const q=newQuestion(String(new FormData(form).get('question')))
              if(update({...folder,conversation:{...state,questions:[...questions,q]}},'Frage privat gespeichert.'))form.reset()
            })
          }}>
            <Label>Neue Frage<Textarea name="question" required rows={2} maxLength={500} spellCheck={false} autoComplete="off"/></Label>
            <Button variant="plain" type="submit" isDisabled={questions.length>=200}>Frage hinzufügen</Button>
          </Form>
        </section>
        <div>
          <section className="sheet">
            <h2><Printer/>Zum Mitnehmen</h2>
            <p>{selection.length} von {questions.length} ausgewählt</p>
            <Button variant="plain" isDisabled={!selection.length} onPress={()=>review({items:choose(state,folder.copies,selection)})}>Druckvorschau</Button>
          </section>
          <section className="sheet">
            <h2><CalendarCheck/>Für einen Termin</h2>
            {target?<><h3>{when(target.ticket)}</h3>
              {offlineExample(target.ticket)?<small>Öffentliche Beispieleinladung · nur in testpraxis.html verwenden</small>:
                <small>Gültig bis {stamp(target.ticket.expires)} deutscher Zeit</small>}
              <Button variant="plain" onPress={reset}>Zielpraxis wechseln</Button>
              <p>Genau eine Frage für diese Praxis auswählen.</p>
              <Button variant="plain" className="primary" isDisabled={selection.length!==1} onPress={()=>review({items:choose(state,folder.copies,selection),target})}>
                Terminfrage prüfen</Button></>:
              <Form key={version} autoComplete="off" onSubmit={e=>{
                e.preventDefault()
                const fields=new FormData(e.currentTarget)
                run(async()=>{
                  const code=String(fields.get('code')).trim()
                  const ticket=await destination(state,parseFile(await read(fields.get('ticket') as File,8192)),code)
                  set({ticket,code})
                })
              }}>
                <p>Für eine verschlüsselte Frage brauchen Sie eine persönliche Einladung der Praxis und einen getrennten Termincode.</p>
                <Label>Einladung der Praxis<FileInput name="ticket" required accept=".json"/></Label>
                <Label>Termincode<Input type="password" name="code" autoComplete="off" required maxLength={80}/></Label>
                <Button variant="plain" type="submit">Einladung prüfen</Button>
              </Form>}
          </section>
        </div>
      </div>}
    </>}
  </>
}
