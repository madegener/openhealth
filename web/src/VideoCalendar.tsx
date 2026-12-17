// SPDX-License-Identifier: AGPL-3.0-only
import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {useState} from 'react'
import {Video} from 'lucide-react'
import {can} from '../../shared/access'
import type {Appointment,User} from '../../shared/types'
import {api,ErrorBox,fullName,Loading,Modal,useAction,useQuery} from './common'
import {useLookup} from './directory'
import {VideoRoom} from './VideoRoom'

type Props={me:User,date:string,refresh:()=>void,edit:(slot:Appointment)=>void}
export function VideoCalendar(props:Props) {
  const [open,show]=useState(false)
  if(!can(props.me,'core.records.write') || !can(props.me,'core.calendar.manage')) return null
  return <>
    <Button variant="outline" className="square" title="Videosprechstunde" aria-label="Videosprechstunde" onPress={()=>show(true)}><Video/></Button>
    {open && <Modal title="Videosprechstunde" className="video-modal" onClose={()=>show(false)}>
      <VideoDesk {...props} edit={slot=>{show(false);props.edit(slot)}}/>
    </Modal>}
  </>
}

function VideoDesk({me,date,refresh,edit}:Props) {
  const [revision,reload]=useState(0)
  const service=useQuery<{enabled:boolean}>('/video/service',revision)
  const [day,changeDay]=useState(date)
  const [selected,select]=useState('')
  const appointments=useQuery<Appointment[]>(service.data?.enabled && day?'/appointments?from='+day+'&to='+day:null)
  const own=appointments.data?.filter(a=>a.userId===me.id && a.status!=='completed' && !a.locked && !a.seriesId)
  const slot=own?.find(a=>a.id===selected)
  const names=useLookup(own?.map(a=>a.patientId)??[])
  const action=useAction()
  const enabled=service.data?.enabled
  const toggle=()=>action.run(async()=>{
    await api('/video/service','PUT',{enabled:!enabled})
    select('');reload(v=>v+1)
  })
  if(!service.data) return <Loading error={service.error}/>
  return <div className="video-stack">
    <p className="video-info">Lokaler WebRTC-Test · Nur Beispieldaten. Keine Aufzeichnung und kein externer Dienst.</p>
    {!enabled && <p>Die Praxisleitung kann den Testdienst aktivieren. Dann können Behandelnde Gäste zu eigenen Einzelterminen einladen.</p>}
    {enabled && <>
      <Label>Tag<Input type="date" value={day} onChange={event=>{changeDay(event.target.value);select('')}}/></Label>
      {day && (!own || !names.data ? <Loading error={appointments.error||names.error}/> :
        !own.length ? <p>Keine offenen eigenen Einzeltermine an diesem Tag. Bitte einen Termin im Kalender anlegen oder einen anderen Tag wählen.</p> :
        <Label>Eigener Termin<NativeSelect value={selected} onChange={e=>select(e.target.value)}>
          <option value="">Termin auswählen</option>
          {own.map(a=><option key={a.id} value={a.id}>{a.start}–{a.end} · {fullName(names.data?.find(p=>p.id===a.patientId))} · {a.type}</option>)}
        </NativeSelect></Label>)}
      {slot && <VideoRoom key={slot.id} slot={slot} refresh={refresh} reschedule={()=>edit(slot)}/>}
    </>}
    {can(me,'core.practice.manage') && (enabled ?
      <Disclosure className="video-disable"><DisclosureTrigger>Testdienst verwalten</DisclosureTrigger>
        <p>Das Abschalten sperrt alle Einladungen der Praxis und beendet die laufenden Verbindungen.</p>
        <Button variant="outline" className="danger" isDisabled={action.busy} onPress={toggle}>Testdienst abschalten</Button>
      </Disclosure> :
      <Button isDisabled={action.busy} onPress={toggle}>Testdienst aktivieren</Button>)}
    <ErrorBox message={action.error}/>
  </div>
}
