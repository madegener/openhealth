import { Badge } from '@/components/ui/badge'
import { Button, Toggle } from '@/components/ui/button'
import { Form, Label } from '@/components/ui/field'
import { NativeCheckbox } from '@/components/ui/input'
import { ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { useEffect, useRef, useState } from 'react'
import { ArrowRightLeft, Bell, CalendarDays, Check, Circle, CircleCheck, RefreshCw, Save, UserPlus } from 'lucide-react'
import { can } from '../../shared/access'
import { plusDays } from '../../shared/dates'
import {
  deadlines, handoverLimit, initialFilter, workspaces,
  type Desk, type DeskFilter, type DeskSettings, type DeskTask, type Workspace,
} from '../../shared/desk'
import { taskRight, taskEvents, type TaskEvent } from '../../shared/practice'
import type { User } from '../../shared/types'
import { Actions, api, Empty, ErrorBox, formatDay, formatTimestamp, fullName, Loading, Modal, padDate, statusLabels, useAction, useQuery } from './common'
import { useLookup } from './directory'
import './desk.css'

export type TasksProps = {
  me:User
  users:User[]
  readOnly?:boolean
  openPatient:(id:string)=>void
  openCalendar:(id?:string)=>void
  addPatient?:()=>void
}

type Props=TasksProps & {done:boolean}
export function TaskDesk(props:Props) {
  const {me,users,done}=props
  const [chosen,setChosen]=useState(me.id)
  const [revision,setRevision]=useState(0)
  const canDelegate=!done && me.roles?.includes('admin') && !me.teamOnly && !me.coverageOnly
  const ownerId=canDelegate ? chosen : me.id
  const query=useQuery<Desk>(ownerId===me.id?'/desk':'/desk?ownerId='+ownerId,revision)
  const reload=()=>setRevision(r=>r+1)
  useEffect(()=>{
    const timer=window.setInterval(()=>{
      if (!document.hidden && !document.querySelector('dialog[open]')) setRevision(r=>r+1)
    },60000)
    return ()=>window.clearInterval(timer)
  },[])
  return <section className="desk" aria-label="Persönliche Aufgaben">
    {(canDelegate || done || query.error) && <div className="desk-top">
      {canDelegate ?
        <Label>Zuständigkeit<NativeSelect value={ownerId} onChange={e=>setChosen(e.target.value)}>
          <option value={me.id}>Meine Aufgaben</option>
          <optgroup label="Übergabe bei Abwesenheit">{users.filter(u=>u.id!==me.id).map(u=>
            <option key={u.id} value={u.id}>{u.name} · {u.email}{u.active?'':' · Inaktiv'}</option>)}</optgroup>
        </NativeSelect></Label> :
        <h3>{done?'Erledigte Aufgaben':'Meine Aufgaben'}</h3>}
      {(done || ownerId!==me.id || query.error) && <Button variant="outline" onPress={reload}><RefreshCw size={16}/>Aktualisieren</Button>}
    </div>}
    {!query.data?<Loading error={query.error}/>:
      <DeskContent key={ownerId+String(done)} {...props} data={query.data} ownerId={ownerId} reload={reload} revision={revision}/>}
  </section>
}

function DeskContent({me,users,ownerId,done,data,reload,revision,openPatient,openCalendar,addPatient,readOnly}:Props & {
  ownerId:string, data:Desk, reload:()=>void, revision:number,
}) {
  const own=ownerId===me.id
  const {day,settings}=data
  const [draft,setDraft]=useState<{workspace:Workspace,filter:DeskFilter,revision:number}>()
  const workspace=draft?.workspace ?? settings.workspace
  const filter=draft?.filter ?? (own ? settings.filters[workspace] : initialFilter)
  const [selected,select]=useState<DeskTask[]>([])
  const [confirm,show]=useState(false)
  const [notice,setNotice]=useState('')
  const result=useRef<HTMLHeadingElement>(null)
  const action=useAction()
  const modify=(filter:DeskFilter,mode=workspace)=>{
    setDraft({workspace:mode,filter,revision:draft?.revision ?? settings.revision})
    select([])
    setNotice('')
    action.clear()
  }
  const restore=()=>{
    setDraft(undefined)
    select([])
    setNotice('')
    action.clear()
  }
  const choose=(row:DeskTask)=>select(prev=>prev.some(t=>t.id===row.id) ? prev.filter(t=>t.id!==row.id) : [...prev,row])
  const refreshed=!!draft && settings.revision>draft.revision
  const saved=settings.filters[workspace]
  const dirty=workspace!==settings.workspace || filter.deadline!==saved.deadline || filter.event!==saved.event || filter.incoming!==saved.incoming
  const save=()=>action.run(async()=>{
    const values=await api<DeskSettings>('/desk/settings','PUT',{workspace,filter,revision:draft?.revision ?? settings.revision})
    setDraft({workspace,filter,revision:values.revision})
    setNotice('Arbeitsbereich und Filter gespeichert.')
    reload()
  })
  const completed=(message:string)=>{
    select([])
    show(false)
    action.clear()
    setNotice(message)
    reload()
    result.current?.focus()
  }

  const tasks=data.tasks.filter(row=>row.done===done)
  const alerts=own && !done ? tasks.filter(t=>t.notify).length : 0
  const next=plusDays(day,6)
  const matches=(t:DeskTask,deadline:DeskFilter['deadline'])=>deadline==='all' || (deadline==='today' ? t.due===day :
    deadline==='overdue' ? t.due<day : t.due>=day && t.due<=next)
  const visible=tasks.filter(t=>(!filter.incoming || t.handedAt) && (filter.event==='all' || t.event===filter.event) &&
    (done || matches(t,filter.deadline)))
  const stale=selected.some(prior=>!visible.some(row=>row.id===prior.id && row.revision===prior.revision))
  const treatment=workspace==='treatment'
  const calendar=own && !done && can(me,'core.calendar.read')
  const slots=data.appointments.filter(slot=>!treatment || slot.userId===me.id)
  const lookup=useLookup([...visible.map(t=>t.patientId),...(calendar ? slots.map(s=>s.patientId):[])],revision)
  const names=new Map(lookup.data?.map(p=>[p.id,fullName(p)+' · '+padDate(p.birthDate)]))
  const person=(id:string)=>names.has(id)
    ? <Button variant="link" className="desk-person" onPress={()=>openPatient(id)}>{names.get(id)}</Button>
    : <small>{lookup.data || lookup.error?'Zuordnung prüfen':'Wird geladen …'}</small>
  const available=visible.every(t=>names.has(t.patientId))
  return <>
    {own && !done && <div className="desk-profile">
      <div className="desk-switch" role="group" aria-label="Arbeitsbereich">
        {(Object.keys(workspaces) as Workspace[]).filter(key=>key==='reception' || can(me,'core.records.read')).map(key=>
          <Toggle variant="plain" key={key} isSelected={workspace===key} onPress={()=>modify(settings.filters[key],key)}>{workspaces[key]}</Toggle>)}
      </div>
      <span className="grow"/>
      <Button variant="outline" onPress={reload}><RefreshCw size={16}/>Aktualisieren</Button>
      {calendar && <Button variant="outline" onPress={()=>openCalendar(treatment?me.id:undefined)}><CalendarDays size={16}/>Tageskalender</Button>}
      {!treatment && addPatient && <Button onPress={addPatient}><UserPlus size={16}/>Patient aufnehmen</Button>}
    </div>}
    {!own && <p className="desk-note">Für die Übergabe bei Abwesenheit sehen Sie nur die offenen Aufgaben dieses Kontos.</p>}
    {alerts>0 && <p role="status" className="workflow-alert"><Bell size={16}/>
      {alerts===1?'Eine offene Aufgabe mit Hinweis':alerts+' offene Aufgaben mit Hinweis'}
    </p>}
    {!done && <div className="desk-stats" role="group" aria-label="Schnellfilter">
      {(['all','overdue','today','next'] as const).map(deadline=>
        <Toggle variant="plain" key={deadline} isSelected={filter.deadline===deadline} onPress={()=>modify({...filter,deadline})}>
          <b>{tasks.filter(t=>matches(t,deadline)).length}</b>
          {deadline==='all'?'Insgesamt offen':deadlines[deadline]}
        </Toggle>)}
    </div>}
    <div className="desk-filters">
      <Label>Auslöser<NativeSelect value={filter.event} onChange={e=>modify({...filter,event:e.target.value as DeskFilter['event']})}>
        <option value="all">Alle Ereignisse</option>
        {Object.entries(taskEvents).filter(([id])=>can(me,taskRight[id as TaskEvent])).map(([id,name])=>
          <option key={id} value={id}>{name}</option>)}
      </NativeSelect></Label>
      <Label className="desk-check"><NativeCheckbox checked={filter.incoming}
        onChange={e=>modify({...filter,incoming:e.target.checked})}/>Nur übernommene</Label>
      <Button variant="link" onPress={()=>modify(initialFilter)}>Filter zurücksetzen</Button>
      {own && !done && !readOnly && <>
        <Button variant="outline" isDisabled={action.busy || !dirty || refreshed} onPress={save}><Save size={16}/>Filter speichern</Button>
        {(dirty || refreshed) && <Button variant="link" onPress={restore}>Gespeicherte Ansicht laden</Button>}
      </>}
    </div>
    {refreshed && <p className="desk-note">Die gespeicherte Ansicht wurde geändert. Bitte laden Sie die gespeicherte Ansicht.</p>}
    <p role="status" className="desk-status">{notice}</p>
    <ErrorBox message={action.error || lookup.error}/>
    <div className={'desk-grid'+(calendar?' with-day':'')}>
      <section>
        <div className="desk-heading">
          <h3 tabIndex={-1} ref={result} aria-live="polite">{visible.length} von {tasks.length} Aufgaben</h3>
          {!readOnly && !done && visible.length>0 && <>
            <Button variant="link" isDisabled={!available || visible.length>handoverLimit} onPress={()=>{
              select(selected.length===visible.length ? []:visible)
            }}>{selected.length===visible.length?'Auswahl aufheben':'Alle auswählen'}</Button>
            <Button variant="outline" isDisabled={action.busy || !selected.length || stale || !selected.every(t=>names.has(t.patientId))}
              onPress={()=>show(true)}><ArrowRightLeft size={16}/>Übergeben{selected.length?' ('+selected.length+')':''}</Button>
          </>}
        </div>
        {stale && <p className="desk-note">Die Auswahl ist veraltet. <Button variant="link" onPress={()=>select([])}>Auswahl aufheben</Button></p>}
        {!readOnly && visible.length>handoverLimit && !done && <small>Pro Übergabe sind bis zu {handoverLimit} Aufgaben möglich.</small>}
        {!visible.length ? <Empty icon={CircleCheck}>{tasks.length?'Keine Aufgaben für diese Filter.':done?'Noch keine erledigten Aufgaben.':'Keine offenen Aufgaben.'}</Empty>:
          <ItemGroup>{visible.map(t=>{
            const checked=selected.some(row=>row.id===t.id)
            return <div key={t.id} className="task-row" role="group" aria-label={t.title}>
              {!readOnly && !done && <NativeCheckbox aria-label={'Für Übergabe auswählen · '+t.title+' · '+(names.get(t.patientId) ?? '')}
                checked={checked} disabled={!names.has(t.patientId) || !checked && selected.length>=handoverLimit}
                onChange={()=>choose(t)}/>}
              <div className="grow">
                <b>{t.title}</b>{own && !done && t.notify && <Bell size={14} aria-label="Mit Hinweis"/>}<small>{t.source}</small>
                {person(t.patientId)}
                {t.handedAt && <small>Übernommen von {t.handedFrom} · {formatTimestamp(t.handedAt)}</small>}
              </div>
              <Badge className={!done && t.due<day?'overdue':''}>{!done && t.due<day?'Überfällig · ':''}{padDate(t.due)}</Badge>
              {own && !readOnly && <Button variant="outline" isDisabled={action.busy || !!selected.length || !names.has(t.patientId)}
                onPress={()=>action.run(async()=>{
                  await api('/tasks/'+t.id,'PATCH',{done:!done,revision:t.revision})
                  completed(done?'Aufgabe wieder geöffnet.':'Aufgabe erledigt.')
                })}>
                {done?<Circle size={16}/>:<Check size={16}/>}{done?'Wieder öffnen':'Erledigen'}
              </Button>}
            </div>
          })}</ItemGroup>}
      </section>
      {calendar && <section className="desk-day">
        <h3>{treatment?'Meine Behandlungen':'Termine der Praxis'}</h3>
        <small>{formatDay(day,{weekday:'long',day:'numeric',month:'long'})} · {slots.filter(s=>s.status==='arrived').length} eingetroffen</small>
        {!slots.length?<p>Keine weiteren Termine.</p>:slots.map(slot=><div key={slot.id}>
          <b>{slot.start} – {slot.end}</b>
          <Badge className={slot.status}>{statusLabels[slot.status]}</Badge>
          {person(slot.patientId)}
          <small>{[slot.room,!treatment && users.find(u=>u.id===slot.userId)?.name].filter(Boolean).join(' · ')}</small>
        </div>)}
      </section>}
    </div>
    {confirm && <Handover {...{ownerId,users,selected,names,completed}} close={()=>show(false)}/>}
  </>
}

export function Handover({ownerId,users,selected,names,completed,close}:{
  ownerId:string,users:User[],selected:DeskTask[],names:Map<string,string>,completed:(note:string)=>void,close:()=>void,
}) {
  const action=useAction()
  const recipients=users.filter(u=>u.active && u.id!==ownerId && u.keycloakId!==null &&
    (!u.permissions || (can(u,'core.patients.read') && selected.every(t=>can(u,taskRight[t.event])))))
  return <Modal title="Aufgaben übergeben" onClose={close}>
    <Form layout="grid" className="desk-dialog" onSubmit={action.submit(async fields=>{
      const targetId=fields.get('targetId')
      const tasks=selected.map(({id,revision})=>({id,revision}))
      await api('/desk/handover','POST',{ownerId,targetId,tasks})
      completed(selected.length===1?'Eine Aufgabe übergeben.':selected.length+' Aufgaben übergeben.')
    })}>
      <p className="wide">Bisher zuständig ist <b>{users.find(u=>u.id===ownerId)?.name}</b>. Die Zuständigkeit wechselt sofort.
        Das Zielkonto benötigt bereits alle Zugriffsrechte. Neue Aufgaben folgen weiterhin der bisherigen Regel.</p>
      <ul className="wide">{selected.map(t=><li key={t.id}><b>{t.title}</b> · {padDate(t.due)}<small>{names.get(t.patientId)}</small></li>)}</ul>
      <Label className="wide">Übergeben an<NativeSelect name="targetId" data-focus required defaultValue="">
        <option value="" disabled>Teammitglied wählen</option>
        {recipients.map(u=><option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}
      </NativeSelect></Label>
      {!recipients.length && <p className="wide">Kein weiteres verknüpftes Konto mit passenden Rechten verfügbar.</p>}
      <Actions action={action} onClose={close} label="Übergabe bestätigen"/>
    </Form>
  </Modal>
}
