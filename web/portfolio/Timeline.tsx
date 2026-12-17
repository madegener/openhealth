// SPDX-License-Identifier: AGPL-3.0-only
import {Button} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {NativeSelect} from '@/components/ui/native-select'
import {Textarea} from '@/components/ui/textarea'
import {useState} from 'react'
import {ArrowDownToLine,CalendarDays,ClipboardList,FileText,LockKeyhole,Printer,RotateCcw} from 'lucide-react'
import {addNote,corrections,latest,type Folder,type Note,type Verified} from '../../shared/portfolio'
import {Check,date,download,kinds,original,person,task,type Props} from './parts'

const icons={report:FileText,plan:ClipboardList,appointment:CalendarDays,correction:RotateCcw}
function Personal({folder,copy,update}:Props&{copy:Verified}){
  const {item:d}=copy
  const [start,point]=useState(0),[quote,mark]=useState(''),[request,ask]=useState<Note>()
  const {run,error}=task()
  const notes=folder.notes.filter(n=>n.doc===d.id)
  const question=request?['Persönliche Bitte um Prüfung · Laborfall',d.source,person(d),d.title+' · Fassung '+d.version,
    'Kennung '+d.id,'Textstelle „'+request.quote+'“',request.text,'Diese persönliche Angabe ändert das Original nicht.'].join('\n'):''
  return <section className="personal">
    <h3><LockKeyhole/> Nur für mich</h3>
    <p>Meine Hinweise bleiben in der Mappe. Nur die Praxis kann eine Berichtigung ausstellen.</p>
    {notes.map(n=><div key={n.id} className="note">
      <b>{n.kind} · Zeile {d.body.slice(0,n.start).split('\n').length}</b><blockquote>{n.quote}</blockquote><div className="text">{n.text}</div>
      <Button variant="plain" onPress={()=>ask(n)}>Rückfrage vorbereiten</Button>
      <Button variant="plain" onPress={()=>{ask(undefined);update({...folder,notes:folder.notes.filter(v=>v!==n)},'Hinweis entfernt.')}}>Entfernen</Button>
    </div>)}
    {request&&<Form key={request.id} onSubmit={e=>{e.preventDefault();download('Rueckfrage.txt',question,'text/plain');ask(undefined)}}>
      <div className="text">{question}</div>
      <Check>Diese Rückfrage als unverschlüsselten Text für {d.source} ausgeben. Ich übergebe sie selbst.</Check>
      <div className="row"><Button variant="plain" type="submit" className="primary">Rückfrage speichern</Button>
      <Button variant="plain" type="button" onPress={()=>ask(undefined)}>Abbrechen</Button></div>
    </Form>}
    <Disclosure>
      <DisclosureTrigger>Frage oder Hinweis hinzufügen</DisclosureTrigger>
      <Form onSubmit={e=>{
        e.preventDefault()
        const form=e.currentTarget,fields=new FormData(form)
        run(()=>{
          if(!update(addNote(folder,{id:crypto.randomUUID(),doc:d.id,start,quote,
            kind:fields.get('kind') as Note['kind'],text:String(fields.get('text'))}),'Persönliche Angabe hinzugefügt.'))return
          form.reset(); mark('')
        })
      }}>
        <Label>Textstelle markieren<Textarea readOnly rows={4} value={d.body} onSelect={e=>{
          const el=e.currentTarget
          const offset=(n:number)=>d.body.includes('\r\n')?Array.from(d.body.matchAll(/\r?\n|[^\n]/g))[n]?.index??d.body.length:n
          if(el.selectionEnd>el.selectionStart){
            const pos=offset(el.selectionStart)
            point(pos);mark(d.body.slice(pos,offset(el.selectionEnd)))
          }
        }}/></Label>
        <Label>Oder eine Zeile auswählen<NativeSelect defaultValue="" onChange={e=>{
          if(!e.target.value)return
          const i=Number(e.target.value),lines=d.body.split('\n')
          point(lines.slice(0,i).reduce((n,s)=>n+s.length+1,0));mark(lines[i].slice(0,500))
        }}><option value="">Zeile wählen</option>{d.body.split('\n').map((line,i)=>line.trim()&&<option key={i} value={i}>{i+1} · {line.slice(0,60)}</option>)}</NativeSelect></Label>
        {quote&&<blockquote>{quote}</blockquote>}
        <Label>Art<NativeSelect name="kind"><option>Frage</option><option>Hinweis</option><option>Bitte um Prüfung</option></NativeSelect></Label>
        <Label>Meine Angabe<Textarea name="text" maxLength={1000} required rows={3}/></Label>
        <Button variant="plain" type="submit" isDisabled={!quote.trim()||quote.length>500}>Privat ablegen</Button>
        {quote.length>500&&<p>Höchstens 500 Zeichen markieren.</p>}
        {error}
      </Form>
    </Disclosure>
  </section>
}

function label(folder:Folder,c:Verified){
  const d=c.item
  return d.corrects?'Ergänzung':!latest(folder,d)?'Frühere Fassung':corrections(folder,d.id).length?'Mit Berichtigung':
    d.kind==='plan'?'Aktueller Plan':'Fassung '+d.version
}
export function Timeline({folder,update,selected,select}:Props&{selected?:string,select:(id:string)=>void}) {
  const list=folder.copies.slice().sort((a,b)=>(b.item.eventDate??'').localeCompare(a.item.eventDate??'')||
    b.item.createdAt.localeCompare(a.item.createdAt))
  const copy=list.find(c=>c.item.id===selected)??list[0],d=copy.item
  const more=list.filter(c=>c.item.series===d.series && c.item.id!==d.id)
  return <>
    <div className="split">
      <section className="sheet rail" aria-label="Alle Unterlagen">
        <div className="row"><h2>Meine Zeitleiste</h2><span className="pill">{list.length}</span></div>
        {list.map(c=>{
          const Icon=icons[c.item.kind]
          return <Button variant="plain" key={c.item.id} aria-current={d.id===c.item.id} onPress={()=>select(c.item.id)}>
            <Icon/><span><small>{date(c.item.eventDate)} · {label(folder,c)}</small>
            <b>{c.item.title}</b><small>{c.item.source}</small></span>
          </Button>
        })}
      </section>
      <article className="sheet reading" aria-label="Ausgewählte Unterlage">
        <div className="row"><span className="pill">{label(folder,copy)}</span><small>{kinds[d.kind]} · Fassung {d.version}</small></div>
        <h2>{d.title}</h2><p>{d.source} · {d.author}</p>
        <dl><div><dt>Ereignis</dt><dd>{date(d.eventDate)}</dd></div><div><dt>Erstellt</dt><dd>{date(d.createdAt)}</dd></div></dl>
        {d.reason&&<div className="reason"><b>Was hat sich geändert?</b><div>{d.reason}</div></div>}
        <h3>Originaltext</h3><div className="text">{d.body}</div>
        {more.length>0&&<div className="row">{more.map(c=><Button variant="plain" key={c.item.id} onPress={()=>select(c.item.id)}>
          {d.corrects===c.item.id?'Zum Original':label(folder,c)} · {date(c.item.createdAt)}</Button>)}</div>}
        <Disclosure><DisclosureTrigger>Herkunft und Originaldatei</DisclosureTrigger><p>{d.source} · {d.author} · {d.createdAt}</p>
          <small>Kennung {d.id}<br/>Geprüfter Praxisschlüssel</small><code>{copy.fingerprint}</code>
          <Button variant="plain" onPress={()=>download('Original-'+d.id+'.json',JSON.stringify(copy.signed))}><ArrowDownToLine/>Einzelkopie unverschlüsselt speichern</Button>
        </Disclosure>
        <Personal key={d.id} copy={copy} folder={folder} update={update}/>
      </article>
    </div>
    <Button variant="plain" onPress={()=>window.print()}><Printer/>Zeitleiste ohne private Angaben drucken</Button>
    <div className="print"><h1>Meine Zeitleiste · Persönliches Exemplar</h1>
      {list.map(c=><article key={c.item.id}><h2>{date(c.item.eventDate)} · {label(folder,c)}</h2>
      <div className="text">{original(c)}</div></article>)}</div>
  </>
}
