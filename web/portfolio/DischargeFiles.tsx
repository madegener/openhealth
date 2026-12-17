// SPDX-License-Identifier: AGPL-3.0-only
import {Button} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput} from '@/components/ui/input'
import {NativeSelect} from '@/components/ui/native-select'
import {DialogSurface} from '@/components/ui/dialog'
import {useId,useState,type ReactNode} from 'react'
import {ArrowRight,Download,FileLock2,Inbox,Mail,Send} from 'lucide-react'
import {act,already,delivered,describeCommand,evolve,eventLabel,incoming,overview,pending,
  recordChoices,type Command,type Desk} from '../../shared/discharge'
import {describe,names,readMessage,receipt,type Wire} from '../../shared/discharge-exchange'
import {sealDesk} from '../../shared/discharge-storage'
import {sealOverview} from '../../shared/discharge-personal'
import {Check,download,read,task} from './parts'
import {Report,local} from './DischargeBoards'

const sendFile=(m:Wire)=>download((m.body.kind==='receipt'?'Beleg-':'Uebergabe-')+m.id+'.json',JSON.stringify(m,null,2))
export function Sheet({title,children,close}:{title:string,children:ReactNode,close:()=>void}){
  const heading=useId()
  return <DialogSurface labelledBy={heading} onClose={close}>
    <h2 id={heading}>{title}</h2>
    {children}
    <Button variant="plain" className="oh-cancel" onPress={close}>Abbrechen</Button>
  </DialogSurface>
}

export function Transfer({m}:{m:Wire}){
  return <article className="note">
    <div className="row"><small>{names[m.from]}</small><ArrowRight/><b>{names[m.to]}</b></div>
    <p>{describe(m.body)}</p>
    {m.body.kind==='request'&&<small>Antwort bis {local(m.body.due)} · Rückgabe an die Klinik</small>}
    {m.body.kind==='evidence'&&<dl className="oh-fields">{Object.entries(m.body.data).filter(([k,v])=>k!=='kind'&&v!=null).map(([k,v])=>
      <div key={k}><dt>{({version:'Fassung',reference:'Bezug',date:'Datum',source:'Quelle',author:'Verfasst von',product:'Zeile',
        mark:'Zeichen',question:'Frage',reply:'Antwort',order:'Auftrag',field:'Feld',value:'Wert',unit:'Einheit',corrects:'Berichtigt'} as Record<string,string>)[k]}</dt>
        <dd>{String(v)}</dd></div>)}</dl>}
    {m.body.kind==='decision'&&m.body.at&&<p>Abgesprochen · {local(m.body.at)}</p>}
    {m.body.kind==='report'&&<Report version={m.body.version}/>}
    <Disclosure><DisclosureTrigger>Vollständiger Dateiinhalt</DisclosureTrigger><pre className="text">{JSON.stringify(m,null,2)}</pre></Disclosure>
  </article>
}

type ReviewProps={s:Desk,command:Command,close:()=>void,submit:(v:Desk)=>void,connected:boolean}
export function Review({s,command,close,submit,connected}:ReviewProps){
  const [preview]=useState(()=>{
    try{return {after:evolve(s,act(command))}}catch(e){return {error:e instanceof Error?e.message:'Eingabe prüfen.'}}
  })
  const {error,run,busy}=task()
  const next=preview.after
  const files=next?.outbound.slice(s.outbound.length)??[]
  return <Sheet title="Schritt prüfen" close={close}>
    <strong>{describeCommand(command)}</strong>
    {!next?<p role="alert">{preview.error}</p>:<Form onSubmit={e=>{e.preventDefault();run(()=>submit(next))}}>
      {files.length>0?<><p>{connected?'Nach Freigabe lokal an die angegebenen Stellen übergeben.':
        'Nur im Ausgang vormerken. Übergabe danach unter „Postfach“.'} Technische Belege enthalten keine Zusage.</p>
        {files.map(m=><Transfer key={m.id} m={m}/>)}</>:<p>Dieser Schritt bleibt im Bestand von {names[s.role]}.</p>}
      {command.type==='start'&&<p>Die Klinik bleibt für alle drei Punkte zuständig, bis die jeweilige Stelle ausdrücklich annimmt.</p>}
      {command.type==='accept'&&<p>Bei Annahme informiert das Team die Klinik über den Stand, die Fassung und die Schicht. Ein neuer Befundeingang meldet den Punkt automatisch als offen.</p>}
      {command.type==='confirmVisit'&&<p>Nur die Organisation abschließen. Die Durchführung bleibt offen.</p>}
      {command.type==='evidence'&&command.action.kind==='issueLab'&&<p>Nach Eingang meldet die Praxis den aktuellen Bearbeitungsstand an die Klinik.</p>}
      <Check>Schritt, Bezug und Empfänger geprüft.</Check>
      <Button variant="plain" type="submit" className="primary" isDisabled={busy}>Bestätigen</Button>
    </Form>}{error}
  </Sheet>
}

export function Save({s,personal,close}:{s:Desk,personal:boolean,close:()=>void}){
  const {busy,run,error}=task()
  const view=personal?overview(s):undefined
  return <Sheet title={personal?'Für Lea ausgeben':'Bestand sichern'} close={close}>
    {view?<><p>Nur für die Testperson · Stand {view.revision}. Ausgabe nach dem letzten Abgleich mit den anderen Stellen prüfen.</p>
      <Disclosure open><DisclosureTrigger>Gesamter Inhalt der Übersicht</DisclosureTrigger><pre className="text">{JSON.stringify(view,null,2)}</pre></Disclosure>
      <small>Keine internen Rückfragen oder Übergaben. Die Datei enthält auch offene Punkte. Eine Notfallauswahl gibt Lea getrennt frei.</small>
    </>:<p>Nur den aktuellen Bestand von {names[s.role]} einschließlich Nachrichten und Verlauf verschlüsseln.
        Für weitere Stellen jeweils eine eigene Sicherung anlegen. Diese Datei bleibt bei dieser Stelle.</p>}
    <Form onSubmit={e=>{
      e.preventDefault()
      const fields=new FormData(e.currentTarget)
      run(async()=>{
        const pass=String(fields.get('password'))
        if(pass!==fields.get('repeat'))throw Error('Die Kennwörter stimmen nicht überein.')
        const file=view?await sealOverview(view,pass):await sealDesk(s,pass)
        download(view?'Lea.ohsicht':s.role+'.ohstelle',file,'application/octet-stream')
        close()
      })
    }}>
      <Label>Neues Kennwort<Input type="password" autoComplete="new-password" name="password" minLength={14} maxLength={256} required/></Label>
      <Label>Kennwort wiederholen<Input type="password" autoComplete="new-password" name="repeat" minLength={14} maxLength={256} required/></Label>
      <small>Mindestens 14 Zeichen. Getrennt von der Datei aufbewahren. Keine Wiederherstellung ohne Kennwort.</small>
      <Check>Inhalt und Empfänger geprüft. Die Datei enthält ausschließlich Übungsdaten.</Check>
      <Button variant="plain" type="submit" isDisabled={busy} className="primary"><FileLock2/>{personal?'Übersicht speichern':'Stellendatei speichern'}</Button>
    </Form>{error}
  </Sheet>
}

function InboxFile({s,submit}:{s:Desk,submit:(v:Desk)=>void}){
  const {error,run,busy}=task()
  const [m,show]=useState<Wire>()
  const [notice,set]=useState('')
  return <section className="sheet">
    <h2><Inbox/> Ersatzweg per Datei</h2>
    <p>Nur einzelne Testnachrichten und technische Belege einlesen. Quelle, Ziel und Fallkennung getrennt kontrollieren.
      Diese Dateien sind unverschlüsselt und unsigniert.</p>
    <Label>Übergabe oder Beleg<FileInput accept=".json" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0]
      e.target.value='';show(undefined);set('')
      if(file)run(async()=>{
        const msg=readMessage(await read(file,16384))
        if(msg.to!==s.role||msg.caseId!==s.caseId)throw Error('Falsche Stelle oder Fallkennung. Datei nicht übernommen.')
        show(msg)
      })
    }}/></Label>
    {m&&<Form key={m.id} onSubmit={e=>{
      e.preventDefault()
      const record=String(new FormData(e.currentTarget).get('record'))
      run(()=>{
        const next=evolve(s,incoming(m,'file',record))
        submit(next)
        set(next===s?'Bereits eingegangen. Keine Änderung.':'Eingang übernommen.')
        show(undefined)
        if(m.body.kind!=='receipt')sendFile(receipt(m))
      })
    }}>
      <Transfer m={m}/>
      {already(s,m)&&<p>Diese Kennung wurde bereits eingelesen. Beim Abgleich bleibt eine identische Lieferung einmalig.</p>}
      {s.role==='practice'||s.role==='hospital'?<Label>Ziel des Eingangs<NativeSelect name="record" required defaultValue="">
        <option value="">Kennung und Geburtsdatum vergleichen</option>
        {recordChoices.slice().reverse().map(v=><option key={v.id} value={v.id}>Lea Testfall Hafen · {v.birth} · {v.id}</option>)}
      </NativeSelect></Label>:<Input type="hidden" name="record" value={recordChoices[0].id}/>}
      <Check>Quelle und Zuordnung geprüft. Eine Zustellung ist keine Annahme.</Check>
      <Button variant="plain" type="submit" className="primary" isDisabled={busy}>Eingang übernehmen</Button>
    </Form>}{error}{notice&&<p role="status">{notice}</p>}
    <small>Den heruntergeladenen Beleg an die absendende Stelle zurückgeben. Die ursprüngliche Nachricht kann erneut zugestellt werden.</small>
  </section>
}

type PostProps={s:Desk,submit:(s:Desk)=>void,fallback?:(m:Wire)=>void}
export function Post({s,submit,fallback}:PostProps){
  const [chosen,pick]=useState<Wire>()
  const {run,error}=task()
  return <div className="oh-grid">
    <div className="sheet"><h2><Mail/> {names[s.role]} · Postfach</h2>
      <small>Fallkennung auf diesem Gerät</small><code>{s.caseId}</code>
      <p>{pending(s).length} ohne Beleg · {s.receipts.length} technisch zugestellt. Jeder Beleg bestätigt nur den Eingang.</p>
    </div>
    <InboxFile s={s} submit={submit}/>
    <div className="pair">
      <section className="sheet" aria-label="Ausgang"><h2><Send/> Ausgang</h2>
        {!s.outbound.length&&<p>Noch keine Ausgaben.</p>}
        {[...s.outbound].reverse().map(m=><article key={m.id} className="personal">
          <small>{names[m.to]} · {delivered(s,m)?'Beleg erhalten':'Beleg offen'}</small>
          <b>{describe(m.body)}</b>
          <Button variant="plain" onPress={()=>pick(m)}>Ausgabe prüfen</Button>
        </article>)}
      </section>
      <section className="sheet" aria-label="Eingang"><h2><Inbox/> Eingang</h2>
        {!s.inbound.length&&<p>Noch keine Eingänge.</p>}
        {[...s.inbound].reverse().map(m=><Disclosure key={m.id}>
          <DisclosureTrigger>{names[m.from]} · {describe(m.body)}</DisclosureTrigger><Transfer m={m}/>
          <Button variant="plain" onPress={()=>sendFile(receipt(m))}>Beleg speichern</Button>
        </Disclosure>)}
      </section>
    </div>
    {chosen&&<Sheet title="Ausgabe prüfen" close={()=>pick(undefined)}>
      <Transfer m={chosen}/>
      <p>Unverschlüsselte Testdatei. Nur an die angezeigte Gegenstelle geben.</p>
      <Form onSubmit={e=>e.preventDefault()}>
        <Check>Fall und Empfänger abgeglichen.</Check>
        <div className="row">
          <Button variant="plain" type="submit" className="primary" onPress={({target})=>{
            if(target instanceof HTMLButtonElement && target.form?.reportValidity()){sendFile(chosen);pick(undefined)}
          }}><Download/>Nachricht speichern</Button>
          {fallback&&<Button variant="plain" type="submit" onPress={({target})=>{
            if(target instanceof HTMLButtonElement && target.form?.reportValidity())run(()=>{fallback(chosen);pick(undefined)})
          }}>Ersatzweg simulieren</Button>}
        </div>
      </Form>{error}
    </Sheet>}
  </div>
}
export function History({s}:{s:Desk}){
  return <section className="sheet">
    <h2>Verlauf · {names[s.role]}</h2>
    <p>Nur dieser lokale Übungsbestand · neueste Schritte zuerst</p>
    {!s.events.length&&<p>Keine Schritte erfasst.</p>}
    {s.events.slice().reverse().map((e,i)=><div className="line" key={e.id}>
      <div><small>Stand {s.events.length-i} · {e.type==='local'?'Eigene Aktion':({local:'Lokaler Abgleich',file:'Datei',fallback:'Ersatzweg'})[e.via]}</small>
        <b>{eventLabel(e)}</b></div>
      {e.type==='in'&&<small>{e.message.id}</small>}
    </div>)}
  </section>
}
