import { Button } from '@/components/ui/button'
import { Form, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {useState} from 'react'
import {CalendarSearch} from 'lucide-react'
import type {Patient,User} from '../../shared/types'
import {callbackOutcomes,type Opening,type OpeningDetail} from '../../shared/calendar'
import {calendarDate,minutes,plusDays} from '../../shared/dates'
import {api,Empty,ErrorBox,formatTimestamp,fullName,Loading,Modal,padDate,useAction,useQuery} from './common'
import {useLookup} from './directory'

const path='/appointments/waitlist/openings'

function Phone({patientId}:{patientId:string}) {
  const [open,show]=useState(false)
  const {data,error}=useQuery<Patient>(open?'/patients/'+patientId:null)
  if(!open) return <Button variant="link" onPress={()=>show(true)}>Telefonnummer anzeigen</Button>
  return data?<span>{data.phone||'Keine Nummer hinterlegt'}</span>:<Loading error={error}/>
}

export function CalendarOpenings({date,users,close,back,refresh}:{
  date:string,users:User[],close:()=>void,back:()=>void,refresh:()=>void,
}) {
  const [from,setFrom]=useState(date>=calendarDate()?date:calendarDate())
  const [id,select]=useState('')
  const [notice,setNotice]=useState('')
  const [pending,change]=useState<Record<string,boolean>>({})
  const [revision,reload]=useState(0)
  const action=useAction()
  const valid=from>=calendarDate() && from<='9999-12-31'
  const to=valid && from<'9999-12-01'?plusDays(from,30):'9999-12-31'
  const list=useQuery<Opening[]>(valid?path+'?from='+from+'&to='+to:null,revision)
  const route=path+'/'+id
  const details=useQuery<OpeningDetail>(id?route:null,revision)
  const names=useLookup(details.data?.suggestions.map(s=>s.wish.patientId)??[],revision)
  const staff=(o:Opening)=>users.find(u=>u.id===o.userId)?.name||'Unbekannt'
  function reset() {
    action.clear()
    select('')
    change({})
    setNotice('')
    reload(n=>n+1)
  }
  return <Modal title="Lücken aus Absagen" onClose={()=>{if(!action.busy)close()}} className="planning-dialog">
    <div className="opening-controls" inert={action.busy}>
      <div className="planning-head">
        <Button variant="link" onPress={back}>Zur Warteliste</Button>
        <Button variant="outline" onPress={reset}>Neu laden</Button>
      </div>
      <Label>31 Tage ab<Input type="date" min={calendarDate()} max="9999-12-31" value={from}
        onChange={e=>{setFrom(e.target.value);reset()}}/></Label>
      {!valid?<small>Datum ab heute wählen.</small>:!list.data?<Loading error={list.error}/>:!list.data.length?
        <Empty icon={CalendarSearch}>Keine vollständig freien Absagen in diesem Zeitraum.</Empty>:
        <Label>Freier Platz<NativeSelect value={id} onChange={e=>{action.clear();change({});setNotice('');select(e.target.value)}}>
          <option value="">Platz auswählen</option>
          {list.data.map(o=><option key={o.id} value={o.id}>{padDate(o.date)} · {o.start} – {o.end} · {staff(o)} · {o.room||'Ohne Raum'}</option>)}
        </NativeSelect></Label>}
      <small>Rückrufe erfolgen persönlich. Erst die Buchung reserviert den Platz.</small>
    </div>
    <div role="status">{notice}</div>
    <ErrorBox message={action.error}/>
    {id && (!details.data || !names.data ? <Loading error={details.error||names.error}/> :
      !details.data.suggestions.length?<Empty icon={CalendarSearch}>Keine passenden Wünsche für diesen Platz.</Empty>:
      <ul className="planning-list" inert={action.busy}>{details.data.suggestions.map(({wish,start,end,lastCall})=>{
        const person=names.data?.find(p=>p.id===wish.patientId)
        const previous=lastCall?.id??null
        const o=details.data!.opening
        return <li key={o.id+wish.id}>
          <div className="planning-description">
            <b>{fullName(person)} {person && '· '+padDate(person.birthDate)}</b>
            <span>{padDate(o.date)} · {start} – {end} · {wish.type}{wish.seriesId && ' · Serie '+wish.seriesId.slice(0,8)}</span>
            <small>Wunsch {padDate(wish.from)} – {padDate(wish.to)} · {wish.start} – {wish.end}</small>
            <small>{minutes(end)-minutes(start)} Min. {wish.duration?'wie gewünscht':'bei flexibler Dauer'}</small>
            <small>{staff(o)} ({wish.preferredStaff?'gewünscht':'freie Wahl'}) · {o.room||'Ohne Raum'} ({wish.preferredRoom?'gewünscht':'freie Wahl'})</small>
            {person && <Phone patientId={person.id}/>}
            {lastCall && <strong>{callbackOutcomes[lastCall.outcome]} · {formatTimestamp(lastCall.createdAt)}</strong>}
          </div>
          {person && <Form className="opening-actions" aria-label={'Rückruf für '+fullName(person)} key={previous}
            onSubmit={action.submit(async form=>{
              await api(route+'/callback','POST',{waitlistId:wish.id,previous,outcome:form.get('outcome')})
              reload(n=>n+1)
              setNotice('Rückruf gespeichert.')
            })}>
            <NativeSelect name="outcome" aria-label="Rückrufergebnis" required defaultValue=""
              onChange={event=>{if(previous) change({...pending,[previous]:!!event.target.value})}}>
              <option value="">Ergebnis wählen</option>
              {Object.entries(callbackOutcomes).map(([v,label])=><option value={v} key={v}>{label}</option>)}
            </NativeSelect>
            <Button variant="outline" type="submit">Rückruf festhalten</Button>
            {lastCall?.outcome==='accepted' && <Button isDisabled={pending[lastCall.id]} type="button" onPress={()=>action.run(async()=>{
              await api(route+'/book','POST',{waitlistId:wish.id,previous,confirmed:true})
              reset()
              setNotice('Gebucht für '+fullName(person)+' · '+padDate(o.date)+' · '+start+' – '+end)
              refresh()
            })}>Verbindlich buchen</Button>}
          </Form>}
        </li>
      })}</ul>)}
  </Modal>
}
