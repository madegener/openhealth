// SPDX-License-Identifier: AGPL-3.0-only
// Standalone counterpart for the distribution kit. No installation, no connection, no real invitations.
import {Button,Toggle} from '@/components/ui/button'
import {Label} from '@/components/ui/field'
import {FileInput} from '@/components/ui/input'
import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import {demand,parseFile,verifyCopy} from '../../shared/portfolio-copy'
import {envelopeSchema,readLetter,sealAnswer,type Envelope,type Letter} from '../../shared/home-network'
import {examples,invite,sampleReply,type Office} from '../home-lab'
import {download,original,read,task} from './parts'

type Incoming={wire:string,letter:Letter,attachment?:string,receipt:Envelope,answer?:Envelope}
function Demo(){
  const [office,change]=useState<Office>('West')
  const [log,set]=useState<Partial<Record<Office,Incoming>>>({})
  const [notice,show]=useState('')
  const {busy,run,error}=task()
  const current=log[office]
  const code=examples[office].code
  return <div className="app screen"><header><b>OpenHealth · Testpraxis</b><span>Lokale Übung 7.0</span></header>
    <div className="wrap">
      <section className="sheet narrow" inert={busy}>
        <h1>Welcher Inhalt kommt an?</h1>
        <p>Nur für die zwei öffentlichen Beispiele im Paket. Beim Neuladen beginnt die Übung von vorn.</p>
        <div className="row">{(['West','Nord'] as const).map(n=>
          <Toggle variant="plain" key={n} isSelected={office===n} onPress={()=>{change(n);show('');run(()=>{})}}>
            {examples[n].practice} · {log[n]?1:0}</Toggle>)}</div>
        <Label>Verschlüsselte Terminfrage<FileInput accept=".json" onChange={e=>{
          const file=e.target.files?.[0]
          e.target.value=''
          show('')
          if(file)run(async()=>{
            const parsed=envelopeSchema.safeParse(parseFile(await read(file,220000)))
            const ticket=await invite(office)
            demand(parsed.success&&parsed.data.ticketId===ticket.id,'Keine passende Einladung dieser Praxis.')
            const wire=JSON.stringify(parsed.data)
            if(current){
              demand(current.wire===wire,'Diese Einladung wurde bereits für eine andere Nachricht verwendet.')
              show('Schon eingegangen. Es bleibt bei einer Nachricht.')
              return
            }
            const letter=await readLetter(ticket,code,parsed.data)
            const c=letter.attachment?await verifyCopy(letter.attachment):undefined
            demand(!c||c.item.subject.name==='Maja Testfall'&&c.item.subject.birthDate==='1996-06-05','Die Person stimmt nicht überein.')
            const receipt=await sealAnswer(ticket,code,{letterId:letter.id,receivedAt:'2026-12-17T14:00:00Z'})
            set({...log,[office]:{wire,letter,attachment:c?original(c):undefined,receipt}})
            show('Eingang bestätigt.')
          })
        }}/></Label>{error}
        {notice&&<p role="status">{notice}</p>}
        {current?<article className="personal">
          <h2>Termin am 18.12.2026 um {examples[office].time} Uhr</h2>
          <p>Zuordnung über die vorhandene Einladung in {examples[office].practice}.</p>
          <blockquote className="text">{current.letter.question}</blockquote>
          {current.attachment?<div className="text">{current.attachment}</div>:<b>Ohne Anlage</b>}
          <small>Nachricht {current.letter.id}</small>
          <Button variant="plain" onPress={()=>download('Beleg.json',JSON.stringify(current.receipt))}>Eingangsbeleg speichern</Button>
          <h3>Beispielantwort</h3>
          <p>{sampleReply.text} {sampleReply.nextStep}</p>
          <Button variant="plain" className="primary" onPress={()=>run(async()=>{
            const answer=current.answer??await sealAnswer(await invite(office),code,{
              letterId:current.letter.id,receivedAt:'2026-12-17T14:00:00Z',answer:sampleReply})
            set({...log,[office]:{...current,answer}})
            download('Antwort.json',JSON.stringify(answer))
          })}>Antwort speichern</Button>
        </article>:<p>Bisher keine Nachricht.</p>}
      </section>
      <footer>Die beiden Praxen sind simuliert. Keine Akte und keine Übertragung ins Netz.</footer>
    </div>
  </div>
}
createRoot(document.getElementById('reader')!).render(<Demo/>)
