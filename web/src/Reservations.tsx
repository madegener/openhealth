import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/feedback'
import { Form, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {CalendarPlus,RefreshCw} from 'lucide-react'
import {can} from '../../shared/access'
import {formPermission} from '../../shared/permissions'
import type {ModuleEntry,ModuleInfo} from '../../shared/modules'
import type {SeatAction,Slot} from '../../shared/reservations'
import type {Patient,User} from '../../shared/types'
import {Actions,api,ErrorBox,fullName,Loading,Modal,padDate,useAction,useQuery} from './common'
import './studio.css'

type Props={module:ModuleInfo,patient:Patient,me:User,entries:ModuleEntry[],saved:()=>void}
const display=(slot:string)=>padDate(slot.slice(0,10))+' · '+slot.slice(11)+' Uhr'
const summary=(s:Slot)=>s.booked+' von '+s.capacity+' belegt'+(s.waiting?' · '+s.waiting+(s.waiting===1?' wartet':' warten'):'')
type Change={kind:'cancel'|'promote'|'feedback',slot:string,previous:string}

export function Reservations({module:m,patient,me,entries,saved}:Props) {
  const base='/modules/'+m.id+'/patients/'+patient.id
  const path=base+'/reservations'
  const [revision,reload]=useState(0)
  const {data,error}=useQuery<{slots:Slot[]}>(path,revision)
  const [picked,pick]=useState<string>()
  const [newTime,edit]=useState('')
  const [change,confirm]=useState<Change>()
  const [status,notify]=useState('')
  const action=useAction()
  const access=(form:string,mode:'read'|'write')=>can(me,formPermission(m.id,form,mode))
  const manage=access('booking','write')
  const clinical=can(me,'core.records.write') && access('feedback','read') && access('feedback','write')
  const [booking,feedback]=m.forms
  const rules=m.reservations!
  const refresh=()=>{reload(v=>v+1);saved()}
  const reset=()=>{notify('');action.clear()}
  if(error) return <Card><ErrorBox message={error}/><Button variant="link" onPress={refresh}>Erneut laden</Button></Card>
  if(!data) return <Loading/>
  const slots=data.slots
  const selected=picked ?? slots.find(s=>s.own)?.slot ?? slots[0]?.slot ?? ''
  const time=selected || newTime
  const slot=slots.find(s=>s.slot===time)
  const own=slot?.own
  const waiting=own?.status==='Warteliste'
  const full=slot && (slot.booked>=slot.capacity || slot.waiting>0)
  const documented=own && entries.some(e=>e.formId==='feedback' && e.values.booking===own.id)

  async function saveBooking(slot:string,action:SeatAction,previous?:string) {
    const entry=await api<ModuleEntry>(path,'POST',{slot,action,previous})
    notify(entry.values.status+' · '+display(slot))
    pick(slot)
    edit('')
    confirm(undefined)
    refresh()
  }
  function close() {
    if(!action.busy) {confirm(undefined);action.clear()}
  }
  const who=fullName(patient)+' · '+padDate(patient.birthDate)
  return <Card as="section" className="reservation-panel" aria-label="Platzvergabe">
    <div className="studio-row">
      <div className="grow"><h3>{booking.name}</h3><small>{who}</small></div>
      <Button variant="outline" isDisabled={action.busy} onPress={()=>{reset();refresh()}}><RefreshCw/>Belegung aktualisieren</Button>
    </div>
    <div className="studio-row">
      {slots.length>0 && <Label className="grow">Gruppentermin auswählen
        <NativeSelect value={selected} disabled={action.busy} onChange={e=>{pick(e.target.value);edit('');reset()}}>
          {slots.map(s=><option key={s.slot} value={s.slot}>{display(s.slot)} · {summary(s)}{s.own?' · '+s.own.status:''}</option>)}
          {manage && <option value="">Neuer Gruppentermin</option>}
        </NativeSelect>
      </Label>}
      {manage && selected && <Button variant="outline" isDisabled={action.busy} onPress={()=>{pick('');edit('');reset()}}>
        <CalendarPlus/>Neuer Gruppentermin
      </Button>}
      {!manage && !slots.length && <small>Noch keine Gruppentermine angelegt.</small>}
    </div>
    {slot && <div className="studio-meter">
      <strong>{summary(slot)}</strong>
      <Progress aria-label="Belegte Plätze" value={slot.booked} max={slot.capacity}/>
      {own && <Badge>{own.status}{waiting && ' · Position '+own.position}</Badge>}
    </div>}
    {!own && manage && <Form key={selected || 'start'} className="reservation-actions" onSubmit={action.submit(async fields=>{
      notify('')
      await saveBooking(time,fields.has('wait')?'wait':'book')
    })}>
      {!selected && <Label>Neuer Gruppentermin<Input type="datetime-local" value={newTime} required step={60}
        min="0001-01-01T00:00" max="9999-12-31T23:59" disabled={action.busy} onChange={e=>{edit(e.target.value);reset()}}/></Label>}
      {!slot && <small>{rules.capacity} {rules.capacity===1?'Platz':'Plätze'} · Die erste Buchung legt diesen Gruppentermin an. Kein Kalendereintrag.</small>}
      {rules.waitlist && <Label className="checkbox"><NativeCheckbox key={time} name="wait" required={!!full} disabled={action.busy}/>
        Falls kein Platz frei ist, mit Zustimmung auf die Warteliste setzen</Label>}
      {full && !rules.waitlist && <small>Alle Plätze sind belegt. Dieses Angebot hat keine Warteliste.</small>}
      <Button type="submit" isDisabled={action.busy || !!full && !rules.waitlist}>Anmelden</Button>
    </Form>}
    {own && <div className="studio-row">
      {manage && waiting && own.position===1 && slot && slot.booked<slot.capacity &&
        <Button onPress={()=>confirm({kind:'promote',slot:time,previous:own.id})}>Nachrücken</Button>}
      {manage && <Button variant="outline" onPress={()=>confirm({kind:'cancel',slot:time,previous:own.id})}>
        {waiting?'Warteliste verlassen':'Platz absagen'}</Button>}
      {!waiting && clinical && <Button onPress={()=>confirm({kind:'feedback',slot:time,previous:own.id})}>
        {feedback.name} erfassen</Button>}
      {documented && <small>Rückmeldung in der Akte vorhanden</small>}
    </div>}
    {status && <strong role="status">{status}</strong>}
    {!change && <ErrorBox message={action.error}/>}
    {change && <Modal title={change.kind==='feedback'?feedback.name:change.kind==='promote'?'Nachrücken bestätigen':'Anmeldung zurücknehmen'} onClose={close}>
      <Form layout="grid" autoComplete="off" onSubmit={action.submit(async fields=>{
        notify('')
        if(change.kind!=='feedback') return saveBooking(change.slot,change.kind,change.previous)
        const values={booking:change.previous,...Object.fromEntries(fields)}
        await api(base+'/entries','POST',{formId:'feedback',values})
        notify('Rückmeldung gespeichert · '+display(change.slot))
        confirm(undefined)
        refresh()
      })}>
        <div className="wide"><strong>{who}</strong><p>{display(change.slot)} · {m.name}</p></div>
        {change.kind==='feedback'?<>
          {feedback.fields.slice(1).map(f=><Label key={f.id} className="wide">{f.label}{!f.required && ' (optional)'}
            {f.id==='notes'?<Textarea name={f.id} rows={4} maxLength={10000} required data-focus/>:<Input name={f.id} maxLength={500}/>}
          </Label>)}
          <small className="wide">Nur Angaben zu dieser Person erfassen. Der Eintrag bleibt in dieser Akte erhalten.</small>
        </>:<p className="wide">{change.kind==='promote'?'Die wartende Person hat zugesagt und erhält den freien Platz.':
          'Die Anmeldung für diesen Termin endet. Ein freier Platz wird erst nach Bestätigung neu vergeben.'}</p>}
        <Actions action={action} onClose={close} label={change.kind==='feedback'?'Rückmeldung speichern':
          change.kind==='promote'?'Nachrücken bestätigen':'Absage bestätigen'}/>
      </Form>
    </Modal>}
  </Card>
}
