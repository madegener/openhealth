import { Button, Toggle } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import {useEffect, useRef, useState} from 'react'
import {ArrowRight, CalendarClock, CalendarPlus, FilePenLine, ListChecks, RefreshCw, Target} from 'lucide-react'
import type {ModuleInfo} from '../../shared/modules'
import {todayActions, type TodayItem, type TodayList, type TodaySource} from '../../shared/today'
import {api, err, ErrorBox, formatDay, fullName, Loading, padDate} from './common'
import './today.css'

const kinds=Object.keys(todayActions) as TodaySource[]
const icons={replacement:CalendarPlus,followUp:CalendarClock,draft:FilePenLine,evaluation:Target}
export type TodayView={
  filter:TodaySource|'all', order:'oldest'|'newest', focus?:{id:string,index:number}
}

type Props={
  view:TodayView, remember:(next:TodayView)=>void, open:(item:TodayItem)=>void,
  modules:ModuleInfo[], tasks:()=>void,
}

function reason(item:TodayItem) {
  switch(item.source) {
    case 'replacement':return 'Absage ohne Ersatz'
    case 'draft':return item.form==='report'?'Berichtsentwurf':'Sitzungsentwurf'
    case 'evaluation':return 'Zielabgleich fällig'
    case 'followUp':return 'Wiedervorlage fällig'
  }
}

export function Today({view,remember,open,modules,tasks}:Props) {
  const [list,setList]=useState<TodayList>()
  const [error,warn]=useState('')
  const [busy,choose]=useState('')
  const [revision,reload]=useState(0)
  const refresh=()=>reload(r=>r+1)
  const actions=useRef<HTMLUListElement>(null)
  const title=useRef<HTMLHeadingElement>(null)
  const back=useRef(view.focus)
  const pending=useRef<AbortController>(undefined)
  useEffect(()=>{
    const request=new AbortController()
    api<TodayList>('/today','GET',undefined,request.signal).then(result=>{
      if(request.signal.aborted) return
      const buttons=Array.from(actions.current?.querySelectorAll('button') ?? [])
      const index=buttons.findIndex(button=>button===document.activeElement)
      if(index>=0) back.current={id:buttons[index].dataset.item!,index}
      setList(result)
    }).catch(e=>{if(!request.signal.aborted) {setList(undefined);warn(err(e))}})
    return ()=>request.abort()
  },[revision])
  useEffect(()=>{
    const check=()=>{if (!document.hidden && !pending.current) refresh()}
    const timer=window.setInterval(check,60000)
    document.addEventListener('visibilitychange',check)
    return ()=>{
      clearInterval(timer)
      document.removeEventListener('visibilitychange',check)
      pending.current?.abort()
    }
  },[])
  useEffect(()=>{
    if (!list || !back.current) return
    const buttons=Array.from(actions.current?.querySelectorAll('button') ?? [])
    const {id,index}=back.current
    const target=buttons.find(node=>node.dataset.item===id) ?? buttons[Math.min(index,buttons.length-1)]
    ;(target ?? title.current)?.focus()
    back.current=undefined
  },[list])

  async function select(item:TodayItem,index:number) {
    if(pending.current) return
    const controller=new AbortController()
    pending.current=controller
    choose(item.id)
    try {
      const current=await api<TodayItem>('/today/'+item.source+'/'+item.id,'GET',undefined,controller.signal)
      if (controller.signal.aborted) return
      if(current.patient.id!==item.patient.id || current.reference!==item.reference || current.date!==item.date ||
          current.moduleId!==item.moduleId || current.source!==item.source || current.id!==item.id)
        throw new Error('Der Vorgang hat sich geändert. Bitte erneut prüfen.')
      remember({...view,focus:{id:item.id,index}})
      open(current)
    } catch(e) {
      if (!controller.signal.aborted) {
        warn(err(e))
        refresh()
      }
    } finally {
      pending.current=undefined
      choose('')
    }
  }

  const rows=list?.items.filter(row=>view.filter==='all' || row.source===view.filter) ?? []
  if(view.order==='newest') rows.reverse()
  const retry=()=>{warn('');refresh()}
  return <div className="page today-page">
    <Card as="section" className="today-card">
      <div className="today-head">
        <div><h2 ref={title} tabIndex={-1}>Offene Vorgänge</h2>
          {list && <small>{formatDay(list.day,{dateStyle:'full'})}</small>}</div>
        <Button variant="outline" onPress={tasks}><ListChecks/>Aufgaben und Übergabe</Button>
        <Button variant="outline" isDisabled={!!busy} onPress={retry}><RefreshCw/>Aktualisieren</Button>
      </div>
      <ErrorBox message={error}/>
      {!list ? error ? <Button variant="link" onPress={retry}>Erneut versuchen</Button> : <Loading/> : <>
        <div className="today-tools">
          <div role="group" aria-label="Vorgänge filtern">
            <Toggle variant="plain" isSelected={view.filter==='all'} onPress={()=>remember({...view,filter:'all',focus:undefined})}>
              Alle <b>{list.failed.length?'–':list.items.length}</b>
            </Toggle>
            {kinds.map(kind=><Toggle variant="plain" key={kind} isSelected={view.filter===kind}
              onPress={()=>remember({...view,filter:kind,focus:undefined})}>
              {todayActions[kind].name} <b>{list.failed.includes(kind)?'–':list.items.filter(row=>row.source===kind).length}</b>
            </Toggle>)}
          </div>
          <NativeSelect aria-label="Reihenfolge" value={view.order} onChange={event=>remember({...view,
            order:event.target.value==='oldest'?'oldest':'newest',focus:undefined})}>
            <option value="oldest">Älteste zuerst</option>
            <option value="newest">Neueste zuerst</option>
          </NativeSelect>
        </div>
        {list.failed.map(key=><p role="alert" key={key}>{todayActions[key].name} konnten nicht geladen werden.{' '}
          <Button variant="link" onPress={retry}>Erneut versuchen</Button></p>)}
        {!rows.length && !list.failed.length && <p role="status">{view.filter==='all' ? 'Alles erledigt. Keine offenen Vorgänge aus den Fachmodulen.' : 'Keine offenen Vorgänge für diesen Filter.'}</p>}
        <ul ref={actions} aria-label="Offene Vorgänge">
          {rows.map((item,index)=>{
            const Icon=icons[item.source]
            const {action,reference}=todayActions[item.source]
            return <li key={item.id}>
              <span className="today-icon"><Icon size={20}/></span>
              <div><b>{fullName(item.patient)}</b><small>Geb. {padDate(item.patient.birthDate)}</small></div>
              <div><b>{reason(item)}</b>
                <small>{modules.find(m=>m.id===item.moduleId)?.name} · {reference} {item.reference.slice(0,8)}</small></div>
              <time dateTime={item.date}>{padDate(item.date)} {item.start && <small>{item.start} Uhr</small>}</time>
              <Button variant="outline" data-item={item.id} isDisabled={!!busy} onPress={()=>select(item,index)}>
                {busy===item.id?'Wird geprüft …':action}<ArrowRight size={16}/>
              </Button>
            </li>
          })}
        </ul>
      </>}
    </Card>
  </div>
}
