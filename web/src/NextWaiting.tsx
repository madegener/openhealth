import { Button } from '@/components/ui/button'
import {useState} from 'react'
import type {PatientSummary} from '../../shared/types'
import {api,ErrorBox,Modal,padDate,useAction} from './common'

type Opening={slot:string,patient:PatientSummary}

export function NextWaiting({moduleId,open}:{moduleId:string,open:(id:string,moduleId:string)=>void}) {
  const [results,show]=useState<Opening[]>()
  const check=useAction()
  return <section>
    <Button variant="outline" isDisabled={check.busy} onPress={()=>check.run(async()=>{
      show(await api<Opening[]>('/modules/'+moduleId+'/reservations/openings'))
    })}>Nachrückende für freie Plätze anzeigen</Button>
    <ErrorBox message={check.error}/>
    {results && <Modal title="Nachrücken prüfen" onClose={()=>show(undefined)}>
      {results.length ? <p>Je Termin ist die erste wartende Person aufgeführt. Das Nachrücken nach Rücksprache in ihrer Anmeldung bestätigen.</p>
        : <p>Zurzeit gibt es keine freien Plätze mit Warteliste.</p>}
      {results.map(({slot,patient:p})=><p key={slot}>
        {padDate(slot.slice(0,10))} · {slot.slice(11)} Uhr · <Button variant="link" onPress={()=>{
          show(undefined)
          open(p.id,moduleId)
        }}>{p.firstName} {p.lastName} · {padDate(p.birthDate)}</Button>
      </p>)}
    </Modal>}
  </section>
}
