// SPDX-License-Identifier: AGPL-3.0-only
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Form, Label } from '@/components/ui/field'
import { FileInput, NativeCheckbox } from '@/components/ui/input'
import {useState} from 'react'
import {envelopeSchema,networkRoute,type Envelope} from '../../shared/home-network'
import {parseFile} from '../../shared/portfolio-copy'
import {ErrorBox,useAction} from './common'

function save(file:Envelope) {
  const link=document.createElement('a')
  link.download='Beleg.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),20000)
}

export function QuestionPortal({practice}:{practice:string}){
  const [file,select]=useState<Envelope>()
  const [receipt,hold]=useState<Envelope>()
  const action=useAction()
  return <Card as="section" className="exercise-form">
    <h1>Terminfrage übermitteln</h1>
    <p>Nur die verschlüsselte Datei aus Home auswählen. Ihren Termincode und Ihre persönliche Mappe behalten Sie bei sich.</p>
    <Label>Verschlüsselte Terminfrage<FileInput accept=".json" disabled={action.busy} onChange={e=>{
      const upload=e.currentTarget.files?.[0]
      select(undefined)
      hold(undefined)
      if(upload)action.run(async()=>{
        if(upload.size>220000)throw new Error('Die Datei ist zu groß.')
        const result=envelopeSchema.safeParse(parseFile(new TextDecoder('utf-8',{fatal:true}).decode(await upload.arrayBuffer())))
        if(!result.success||result.data.format!=='openhealth-question-v1')throw new Error('Bitte Terminfrage.json aus Home auswählen.')
        select(result.data)
      })
    }}/></Label>
    {file&&!receipt&&<Form className="exercise-form" onSubmit={action.submit(async()=>{
      const res=await fetch(networkRoute,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({file}),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        signal:AbortSignal.timeout(15000)}).catch(()=>{throw new Error('Eingang unklar. Dieselbe Datei erneut übermitteln.')})
      if(!res.ok)throw new Error('Kein Beleg. Bitte Praxis, Einladung und Frist prüfen.')
      const result=envelopeSchema.safeParse((await res.json())?.file)
      if(!result.success||result.data.format!=='openhealth-answer-v1'||result.data.ticketId!==file.ticketId)
        throw new Error('Ungültiger Beleg. Dieselbe Datei erneut übermitteln.')
      hold(result.data)
      save(result.data)
    })}>
      <small>Einladung {file.ticketId}</small>
      <Label className="checkbox"><NativeCheckbox required/>Ich habe die Kennung mit Home verglichen und möchte diese Frage an {practice} übermitteln.</Label>
      <Button type="submit" isDisabled={action.busy}>Frage übermitteln</Button>
    </Form>}
    {receipt&&<>
      <b role="status">Verschlüsselten Beleg in Home unter „Gespräch → Meine Terminfragen“ prüfen.</b>
      <Button variant="outline" onPress={()=>save(receipt)}>Beleg erneut speichern</Button>
    </>}
    <ErrorBox message={action.error}/>
    <small>Bei einem Abbruch oder um eine Antwort abzuholen, innerhalb der Frist dieselbe Terminfrage erneut übermitteln. Für eine andere Frage benötigen Sie eine neue Einladung.</small>
  </Card>
}
