import { Button } from '@/components/ui/button'
import { FieldSet, FormActions, Label } from '@/components/ui/field'
import { Radio } from '@/components/ui/input'
import { useState } from 'react'
import type { Appointment, Patient, User } from '../../shared/types'
import { fullName, Modal, padDate, statusLabels } from './common'
import { useLookup } from './directory'

type Versioned = Patient | Appointment
export type Conflict<T> = { current:T, mine:T }
const labels:Record<string,string> = {
  firstName:'Vorname',lastName:'Nachname',birthDate:'Geburtsdatum',insurance:'Versicherung',
  email:'E-Mail-Adresse',address:'Anschrift',phone:'Telefon',patientId:'Patient',userId:'Behandlung durch',
  date:'Datum',start:'Von',end:'Bis',room:'Raum',type:'Terminart',status:'Status',notes:'Terminhinweis',
}

export function RevisionConflict<T extends Versioned>({versions:{current,mine}, base, users, finish}:{
  versions:Conflict<T>, base:T, users?:User[], finish:(values:T,accept:boolean)=>void
}) {
  const [choices,choose] = useState<Record<string,boolean>>({})
  const references = useLookup([current,mine].flatMap(v=>'patientId' in v?[v.patientId]:[]))
  const fields = Object.keys(mine).filter(k=>k in labels && mine[k as keyof T]!==current[k as keyof T])
  function show(field:string,value:string) {
    if (!value) return 'Keine Angabe'
    if (field==='birthDate'||field==='date') return padDate(value)
    if (field==='userId') return users?.find(u=>u.id===value)?.name || 'Unbekannt'
    if (field==='patientId') {
      const person=references.data?.find(p=>p.id===value)
      return person ? fullName(person)+' · '+padDate(person.birthDate) : 'Zuordnung prüfen'
    }
    if (field==='status') return statusLabels[value as keyof typeof statusLabels]
    return value
  }
  const reassigned = fields.includes('patientId')
  function preferMine(k:string) {
    const key=k as keyof T
    if (choices[k] !== undefined) return choices[k]
    if (reassigned && (k==='patientId' || k==='notes')) return undefined
    if (mine[key]!==base[key] && current[key]!==base[key]) return undefined
    return mine[key]!==base[key]
  }
  const unresolved = fields.some(k=>preferMine(k)===undefined) ||
    (reassigned && references.data?.length!==2)
  const keepDraft = () => finish(mine,false)
  const apply = () => {
    if (unresolved) return
    const next = {...current}
    for (const k of fields) if (preferMine(k)) next[k as keyof T] = mine[k as keyof T]
    finish(next,true)
  }
  return <Modal title="Änderungen vergleichen" onClose={keepDraft} className="compare-modal">
    <p role="alert">Dieser Datensatz wurde an einem anderen Arbeitsplatz geändert. Ihre Eingaben sind erhalten.
      Wählen Sie die Werte aus und prüfen Sie das Formular vor dem erneuten Speichern.</p>
    {reassigned && <p role="alert">Die Patientenzuordnung weicht ab. Bitte Person und Terminhinweis zusammen prüfen.</p>}
    {references.error && <p role="alert">{references.error}</p>}
    {!fields.length && <p>Der aktuelle Stand entspricht Ihren Eingaben.</p>}
    {fields.map(k=><FieldSet className="compare" key={k}>
      <legend>{labels[k]}</legend>
      {[false,true].map(local=><Label key={String(local)}>
        <Radio name={k} checked={preferMine(k)===local} onChange={()=>choose({...choices,[k]:local})}/>
        <span><small>{local?'Meine Eingabe':'Aktueller Stand'}</small>
          {show(k,String((local?mine:current)[k as keyof T] ?? ''))}</span>
      </Label>)}
    </FieldSet>)}
    <FormActions>
      <Button variant="outline" type="button" onPress={keepDraft}>Zurück zur Eingabe</Button>
      <Button type="button" isDisabled={unresolved} onPress={apply}>Auswahl übernehmen</Button>
    </FormActions>
  </Modal>
}
