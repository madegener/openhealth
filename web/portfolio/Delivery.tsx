// SPDX-License-Identifier: AGPL-3.0-only
import {Button} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput,NativeCheckbox} from '@/components/ui/input'
import {NativeSelect} from '@/components/ui/native-select'
import {useState} from 'react'
import {flushSync} from 'react-dom'
import {CheckCircle2,Clock3,Download,Printer,ShieldCheck} from 'lucide-react'
import type {Delivery,Receipt} from '../../shared/portfolio-format'
import {corrections,latest,loadReceipt,parseFile,prepareDelivery,prior,register,type Sent} from '../../shared/portfolio'
import {Check,date,download,original,read,task,type Props} from './parts'

const method=(c:Delivery['channel'])=>c==='paper'?'Papier':'Datei'
type Draft=ReturnType<typeof prepareDelivery>
function Paper({delivery,copies}:Draft) {
  return <section className="print handoff">
    <header><h1>Übergabe an {delivery.recipient}</h1><b>OpenHealth · Testfall</b></header>
    <p>{copies.length} Unterlagen einschließlich Berichtigungen · Papier</p>
    <p>Ausgabe {delivery.id}</p>
    {copies.map((c,i)=>{
      const {item:d}=c
      return <article key={d.id}>
        <h2>{i+1} · {d.title} · Fassung {d.version}</h2>
        <b>{d.subject.name} · geb. {date(d.subject.birthDate)}</b>
        <p>{d.source} · {d.author} · Ereignis {date(d.eventDate)}</p>
        {d.reason&&<p>Änderung · {d.reason}</p>}
        <div className="text">{d.body}</div>
        <small>Erstellt {d.createdAt} · Kennung {d.id}<br/>Reihe {d.series}
          {d.corrects&&<><br/>Berichtigt {d.corrects}</>}<br/>
          Praxisschlüssel SHA-256 · {c.fingerprint}</small>
      </article>
    })}
    <section>
      <h2>Papierempfang · {delivery.recipient}</h2>
      <p>Ausgabe {delivery.id}</p>
      {copies.map(({item:d})=><div key={d.id}>{d.id}　 □ erhalten　 □ übernommen</div>)}
      <p className="signature">Datum und Unterschrift ___________________________________________</p>
    </section>
  </section>
}
function readable({delivery:d,copies}:Draft) {
  return ['OpenHealth · Testübergabe · '+method(d.channel),'Für '+d.recipient,
    'Ausgabe '+d.id,copies.length+' Unterlagen einschließlich Berichtigungen',
    ...copies.map((c,i)=>'\n'+(i+1)+' · '+original(c)),
    d.channel==='paper'?'\nPapierempfang · Ausgabe '+d.id+'\nEingegangene Kennungen\n'+copies.map(c=>c.item.id+'   ☐ erhalten   ☐ übernommen').join('\n')+
      '\n\nDatum und Unterschrift ______________________________':''].filter(Boolean).join('\n')
}

export function Transfer({folder,update}:Props) {
  const [name,rename]=useState(''),[channel,via]=useState<Delivery['channel']>('file')
  const [ids,pick]=useState<string[]>([]),[preview,review]=useState<Draft>(),[done,finish]=useState<Draft>()
  const {run,error}=task()
  function reset(){review(undefined);finish(undefined)}
  const candidates=folder.copies.filter(c=>!c.item.corrects || (prior(folder,name,c.item.corrects)&&!ids.includes(c.item.corrects)))
  if(done)return <section className="sheet">
    <h2>Ausgabe erfasst</h2><p>Der Empfang ist unbestätigt. Bitte die Mappe jetzt sichern und den Beleg später unter „Empfang“ einlesen.</p>
    {done.delivery.channel==='file'?<div className="row">
      <Button variant="plain" onPress={()=>download('Uebergabe.json',JSON.stringify(done.delivery))}>Dieselbe Datei erneut laden</Button>
      <Button variant="plain" onPress={()=>download('Lesefassung.txt',readable(done),'text/plain')}>Lesefassung speichern</Button>
    </div>:<Button variant="plain" onPress={()=>window.print()}>Erneut drucken</Button>}
    <Button variant="plain" onPress={()=>{reset();pick([])}}>Neue Ausgabe</Button>
    {done.delivery.channel==='paper'&&<Paper {...done}/>}
  </section>
  return <section className="sheet">
    <h2>Gezielt weitergeben</h2>
    <p>Wählen Sie nur die gewünschten Originale. Zugehörige Berichtigungen gehören dazu. Private Angaben werden ausgelassen.</p>
    <div className="pair">
      <Label>Empfänger<Input value={name} onChange={e=>{rename(e.target.value);pick([]);reset()}} maxLength={200} placeholder="Name der neuen Praxis"/></Label>
      <Label>Ausgabeweg<NativeSelect value={channel} onChange={e=>{via(e.target.value as Delivery['channel']);reset()}}>
        <option value="file">Datei und Lesefassung</option><option value="paper">Papier mit Empfangsabschnitt</option></NativeSelect></Label>
    </div>
    {candidates.map(({item:d})=><Label key={d.id} className="choice">
      <NativeCheckbox checked={ids.includes(d.id)} onChange={e=>{
        pick(e.target.checked?[...ids.filter(id=>!corrections(folder,d.id).some(c=>c.item.id===id)),d.id]:ids.filter(id=>id!==d.id));reset()
      }}/>
      <span><b>{d.title}</b><small>{d.source} · {date(d.eventDate)} · Fassung {d.version}
        {d.corrects?' · Separat nachreichen':!latest(folder,d)?' · Frühere Fassung':''}
        {!!corrections(folder,d.id).length&&' · Inklusive Berichtigung'}</small></span></Label>)}
    <Button variant="plain" className="primary" isDisabled={!ids.length||!name.trim()} onPress={()=>run(()=>review(prepareDelivery(folder,name,channel,ids)))}>
      Vorschau prüfen</Button>
    {error}
    {preview&&<Form key={preview.delivery.id} className="preview" onSubmit={e=>{
      e.preventDefault()
      run(()=>{
        const next=register(folder,preview.delivery)
        const accepted=flushSync(()=>{
          if(!update(next,'Ausgabe erfasst.'))return false
          finish(preview)
          return true
        })
        if(!accepted)return
        if(channel==='paper') window.print()
        else download('Uebergabe.json',JSON.stringify(preview.delivery))
      })
    }}>
      <h3><ShieldCheck/> {preview.copies.length} Unterlagen für {name}</h3>
      <div className="text">{readable(preview)}</div>
      {channel==='file'&&<Disclosure><DisclosureTrigger>Strukturierte Datei im Wortlaut</DisclosureTrigger>
        <div className="text">{JSON.stringify(preview.delivery)}</div></Disclosure>}
      <p>Die Ausgabe ist unverschlüsselt. Sie enthält die angegebenen Daten, keine Zugriffsrechte auf die Mappe. Sie können bereits übergebene Kopien nicht zurückholen.</p>
      <Check>Empfänger, Person, Fassung und alle Texte geprüft. Die Angaben enthalten keine vertraulichen Daten anderer Personen.</Check>
      <Button variant="plain" type="submit" className="primary">{channel==='file'?<><Download/>Übergabe herunterladen</>:<><Printer/>Übergabe drucken</>}</Button>
    </Form>}
  </section>
}

function receiptLabel(r:Receipt){
  return r.documents.length+' eingegangen · '+r.documents.filter(d=>d.status==='accepted').length+
    ' übernommen · '+r.documents.filter(d=>d.status==='pending').length+' offen'
}
export function Receipts({folder,update}:Props) {
  const [candidate,show]=useState<{next:typeof folder,sent:Sent}>()
  const {run,busy,error}=task()
  const file=async (file:File)=>{
    const data=parseFile(await read(file))
    const next=loadReceipt(folder,data)
    if(next===folder) {update(folder,'Der Beleg ist bereits erfasst oder älter. Keine Änderung.');return}
    const sent=next.history.find((s,i)=>s!==folder.history[i])!
    show({next,sent})
  }
  return <section className="sheet">
    <h2>Empfang abgleichen</h2>
    <p>Erst ein Beleg bestätigt den Eingang. Vergleichen Sie die Angaben mit der neuen Praxis. Auch eine Papierausgabe hat eine eigene Kennung.</p>
    <Label>Beleg einlesen<FileInput accept=".json" disabled={busy} onChange={e=>{
      show(undefined)
      const f=e.target.files?.[0];e.target.value=''
      if(f)run(()=>file(f))
    }}/></Label>
    {error}
    {candidate&&<Form key={candidate.sent.id} className="reason" onSubmit={e=>{
      e.preventDefault();if(update(candidate.next,'Bestätigung in die Mappe aufgenommen.'))show(undefined)
    }}>
      <h3>{candidate.sent.recipient} · {method(candidate.sent.channel)}</h3>
      <code>{candidate.sent.id}</code>
      <p>{receiptLabel(candidate.sent.receipt!)}</p>
      {candidate.sent.receipt!.documents.map(d=>{
        const doc=folder.copies.find(c=>c.item.id===d.id)!.item
        return <div key={d.id}>{doc.title} · {doc.source} · Fassung {doc.version} · {d.status==='accepted'?'Übernommen':'Offen'} · {d.note}
          <small>{doc.id}</small></div>
      })}
      <Check>Den unsignierten Beleg mit der Empfangspraxis abgeglichen.</Check>
      <Button variant="plain" type="submit" className="primary">Beleg bestätigen</Button>
    </Form>}
    {!folder.history.length&&<p>Noch keine Ausgabe in dieser Mappe.</p>}
    {folder.history.map(s=><article className="receipt" key={s.id}>
      <div className="row"><h3>{s.recipient}</h3><span className="pill">{method(s.channel)} · {date(s.createdAt)}</span></div>
      <b>{s.receipt?receiptLabel(s.receipt):'Empfang unbestätigt'}</b>
      {s.ids.map(id=>{
        const d=folder.copies.find(c=>c.item.id===id)!.item
        const part=s.receipt?.documents.find(p=>p.id===id)
        const ok=part?.status==='accepted'
        return <div key={id} className="line"><span>{d.title} · Fassung {d.version}
          <small>{d.source} · {id}</small>
          {d.corrects&&<small>Zu {folder.copies.find(c=>c.item.id===d.corrects)?.item.title}</small>}
          {part?.note&&<small>{part.note}</small>}</span>
          <b className={ok?'ok':'pending'}>{ok?<CheckCircle2/>:<Clock3/>}{ok?'Übernommen':part?'Offen':'Unbestätigt'}</b></div>
      })}
      <small>Ausgabe {s.id}{s.receipt&&' · Beleg '+s.receipt.revision+' vom '+date(s.receipt.issuedAt)}</small>
    </article>)}
  </section>
}
