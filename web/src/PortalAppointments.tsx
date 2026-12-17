// SPDX-License-Identifier: AGPL-3.0-only
import {useState} from 'react'
import {Download,FileUp} from 'lucide-react'
import type {PortalBooking,PortalSlot,PortalTime,Receipt} from '../../shared/portal'
import type {User} from '../../shared/types'
import {appointmentFileSchema,wishFileSchema} from '../../shared/household-office'
import {parseFile} from '../../shared/portfolio-copy'
import {api,ErrorBox,fullName,Loading,Modal,padDate,saveFile,useAction,useQuery} from './common'

export const moment=(t:PortalTime)=>padDate(t.date)+' · '+t.start+' – '+t.end
export const slotName=(s:PortalSlot,users:User[])=>[moment(s),users.find(u=>u.id===s.userId)?.name,s.site,s.room].filter(Boolean).join(' · ')

// Public surface. Deliberately separate from the workbench API client,
// identity lookups and its persistent login.
export async function publicRequest<T>(path:string,body?:object):Promise<T> {
  const response=await fetch('/api/v1/portal/'+path,{method:body?'POST':'GET',cache:'no-store',redirect:'error',
    headers:body?{'Content-Type':'application/json'}:undefined,body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
  const result=await response.json()
  if(!response.ok) throw new Error(result.error||'Bitte in der Praxis nachfragen.')
  return result
}

export function WishPanel({wish,set,choose}:{wish?:PortalTime,set:(wish?:PortalTime)=>void,choose:()=>void}) {
  const action=useAction()
  return <details className="portal-info">
    <summary><FileUp size={16}/>Terminwunsch aus Home</summary>
    <p>Hier nur die Wunschdatei auswählen. Ihre gemeinsame Zeit wird zuerst in diesem Browser mit den freien Plätzen verglichen.</p>
    <label>Wunschdatei<input type="file" accept=".json" disabled={action.busy} onChange={event=>{
      const file=event.target.files?.[0]
      event.target.value=''
      set(undefined)
      if(!file)return
      void action.run(async()=>{
        if(!file.size||file.size>2048)throw Error('Bitte eine kleine Wunschdatei bis 2 KiB auswählen.')
        const result=wishFileSchema.safeParse(parseFile(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())))
        if(!result.success)throw Error('Diese Datei ist kein gültiger Terminwunsch.')
        const {day:date,start,end}=result.data
        set({date,start,end})
      })
    }}/></label>
    {wish&&<>
      <b>Zeitwunsch · {moment(wish)}</b>
      <p>Unten einen freien Platz wählen oder den Zeitraum selbst anfragen. Die Praxis erhält erst nach der Bestätigung Angaben.</p>
      <div className="portal-buttons">
        <button className="btn" onClick={choose}>Zeitraum anfragen</button>
        <button className="btn" onClick={()=>set()}>Wunsch entfernen</button>
      </div>
    </>}
    <ErrorBox message={action.error}/>
  </details>
}

export function BookingReceipt({receipt,code,show}:{receipt:Receipt,code:string,show:(r:Receipt)=>void}) {
  const action=useAction()
  const [reference,remember]=useState('')
  const {move,slot,revision,status}=receipt
  if(status!=='booked'&&status!=='cancelled')return null
  async function respond(accept:boolean) {
    await action.run(async()=>{
      show(await publicRequest<Receipt>('move',{code,revision,accept,confirmed:true}))
    })
  }
  async function save(){
    const file=appointmentFileSchema.parse(await publicRequest('appointment',{code,revision,status,confirmed:true}))
    const expected=status==='cancelled'?'cancelled':move?'proposed':'confirmed'
    if(file.revision!==revision+Number(status==='cancelled')||file.day!==slot.date||file.time!==slot.start||file.status!==expected||
      file.proposal?.day!==move?.slot.date||file.proposal?.time!==move?.slot.start)
      throw Error('Die angezeigte Buchung hat sich geändert. Bitte den Stand erneut prüfen.')
    saveFile(new Blob([JSON.stringify(file)],{type:'application/json'}),'Termin.json')
    remember('Stand '+file.revision+' · '+file.id)
  }
  return <div className="portal-stack portal-booking" inert={action.busy}>
    {move&&<div className="portal-info">
      <strong>Vorschlag zur Umbuchung</strong>
      <b>{moment(move.slot)}</b>
      <p>Bis die Praxis die Umbuchung abschließend bestätigt, gilt der bisherige Termin um {slot.start} Uhr.</p>
      {!move.available?<p>Der Vorschlag ist nicht mehr verfügbar. Bitte bei der Praxis nachfragen.</p>:
        move.agreed?<p>Zustimmung eingegangen. Die Praxis prüft die Umbuchung.</p>:
        <div className="portal-buttons">
          <button className="btn primary" onClick={()=>respond(true)}>Umbuchung zustimmen</button>
          <button className="btn" onClick={()=>respond(false)}>Umbuchung ablehnen</button>
        </div>}
    </div>}
    {receipt.review&&<p>Der Vorschlag muss erneut durch die Praxis geprüft werden. Bis dahin gilt die angezeigte Buchung.</p>}
    {!receipt.review&&(!move||move.available)&&<div className="portal-info">
      <b>{status==='cancelled'?'Absage für '+moment(slot):'Termin in Home abgleichen'}</b>
      <small>Die unverschlüsselte Datei enthält nur Beginn, Status, gegebenenfalls den Vorschlag und technische Angaben.
        In Ihrer privaten Mappe die Kennung und Uhrzeit prüfen.</small>
      <button className="btn" onClick={()=>action.run(save)}><Download/>Termin für Home speichern</button>
      {reference&&<small role="status">{reference}</small>}
    </div>}
    <ErrorBox message={action.error}/>
  </div>
}

type Props={slots:PortalSlot[],users:User[],revision:number,update:(text:string)=>void}
export function Bookings({slots,users,revision,update}:Props) {
  const {data,error}=useQuery<PortalBooking[]>('/portal-staff/bookings',revision)
  const [picked,select]=useState<PortalBooking>()
  const action=useAction()
  if(!data)return <Loading error={error}/>
  const slot=(id:string)=>slots.find(s=>s.id===id)
  const old=picked&&slot(picked.slotId)
  const move=picked?.move
  const proposed=move&&slot(move.slotId)
  const choices=slots.filter(s=>old&&s.available&&s.type===old.type&&(s.date!==old.date||s.start!==old.start))
  const close=()=>{if(!action.busy)select(undefined)}
  function send(command:object,message:string){
    if(!picked)return
    const {id,revision,appointmentRevision,patientRevision}=picked
    return action.run(async()=>{
      await api('/portal-staff/requests/'+id+'/move','POST',{revision,appointmentRevision,patientRevision,confirmed:true,...command})
      select(undefined)
      update(message)
    })
  }
  return <>
    <p>Geplante Portalbuchungen. Die bisherige Zeit gilt bis zur bestätigten Umbuchung.
      Eine Absage erfolgt im Kalender und wird mit dem Abrufbeleg sichtbar.</p>
    {!data.length&&<p>Keine verschiebbaren Buchungen.</p>}
    {data.map(b=>{
      const current=slot(b.slotId)
      return <article className="card portal-row" key={b.id}>
        <div>
          <small>{b.channel==='phone'?'Telefon':'Portal'} · {padDate(b.contact.birthDate)}</small>
          <h3>{fullName(b.contact)}</h3>
          <p>{current?slotName(current,users):'Bitte neu laden.'}</p>
        </div>
        <div className="portal-buttons">
          {b.move&&<span className="chip">{!b.move.available?'Erneut prüfen':b.move.agreed?'Zugestimmt':'Vorgeschlagen'}</span>}
          <button className="btn" disabled={!current} onClick={()=>{action.clear();select(b)}}>Umbuchung prüfen</button>
        </div>
      </article>
    })}
    {picked&&old&&<Modal title="Umbuchung prüfen" onClose={close}>
      <div className="portal-stack" inert={action.busy}>
        <div className="portal-info">
          <h3>{fullName(picked.contact)} · {padDate(picked.contact.birthDate)}</h3>
          <small>Rückruf · {picked.contact.phone}</small>
          <b>Bestätigt · {slotName(old,users)}</b>
          {proposed&&<strong>Vorschlag · {slotName(proposed,users)}</strong>}
        </div>
        {move?<div className="portal-stack">
          {!move.available?<p>Belegung oder Zuordnung hat sich geändert. Bitte den Vorschlag zurückziehen.</p>:
            move.agreed?<form className="portal-stack" onSubmit={e=>{
              e.preventDefault()
              send({action:'commit'},'Termin verbindlich umgebucht.')
            }}>
              <p>Die Person hat zugestimmt. Bestätigen verschiebt den bestehenden Kalendereintrag.
                Zugänge für bisherige Terminfragen verfallen.</p>
              <label className="portal-check"><input type="checkbox" required/>Identität sowie bisherige und neue Zeit geprüft</label>
              <button className="btn primary">Verbindlich umbuchen</button>
            </form>:picked.channel==='phone'?<>
              <p>Welche Antwort ist nach persönlichem Abgleich telefonisch eingegangen?</p>
              <div className="portal-buttons">
                <button className="btn" onClick={()=>send({action:'phone',accept:false},'Ablehnung erfasst. Der Termin bleibt bestehen.')}>Telefonisch abgelehnt</button>
                <button className="btn" onClick={()=>send({action:'phone',accept:true},'Telefonische Zustimmung erfasst. Bitte Umbuchung prüfen.')}>Telefonisch zugestimmt</button>
              </div>
            </>:<p>Antwort über den Abrufbeleg abwarten. Der bisherige Termin bleibt bestehen.</p>}
          <button className="btn" onClick={()=>send({action:'withdraw'},'Vorschlag zurückgezogen. Bisherige Zeit bleibt bestehen.')}>Vorschlag zurückziehen</button>
        </div>:!choices.length?<p>Zuerst ein neues Zeitfenster mit gleicher Terminart freigeben.</p>:
          <form className="portal-stack" onSubmit={e=>{
            e.preventDefault()
            send({action:'offer',slotId:new FormData(e.currentTarget).get('slot')},'Umbuchung vorgeschlagen. Der bestehende Termin bleibt gültig.')
          }}>
            <label>Neue Zeit<select required name="slot" defaultValue="">
              <option value="">Zeitfenster wählen</option>
              {choices.map(s=><option value={s.id} key={s.id}>{slotName(s,users)}</option>)}
            </select></label>
            <p>Der neue Zeitraum wird über den Abrufbeleg sichtbar. Der Vorschlag reserviert keinen Platz und löst keine Nachricht aus.</p>
            <label className="portal-check"><input type="checkbox" required/>Person und Termin abgeglichen</label>
            <button className="btn primary">Umbuchung vorschlagen</button>
          </form>}
        <ErrorBox message={action.error}/>
        <button className="btn" onClick={close}>Schließen</button>
      </div>
    </Modal>}
  </>
}
