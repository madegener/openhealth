import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/native-select'
import {ArrowLeft, ArrowRight, CalendarClock, RefreshCw} from 'lucide-react'
import {calendarDate} from '../../shared/dates'
import {goalDue,goalSummaries,type GoalSummary} from '../../shared/goals'
import type {ModuleEntry} from '../../shared/modules'
import {padDate} from './common'
import './goal-history.css'

const states={open:'Offen',changed:'Ersetzt',completed:'Abgeschlossen',stopped:'Abgebrochen'}
const date=(entry:ModuleEntry)=>padDate(String(entry.values.date))
export type GoalInput={form:string,values:ModuleEntry['values'],context:GoalSummary}

interface Props {
  entries:ModuleEntry[]
  labels:Map<string,string>
  selected?:string
  select:(id:string)=>void
  edit:(input:GoalInput)=>void
  writable:(id:string)=>boolean
  amended:(id:string)=>boolean
  refresh?:()=>void
}

export function GoalHistory({entries,labels,selected,select,edit,writable,amended,refresh}:Props) {
  const items=goalSummaries(entries)
  const state=selected ? items.find(s=>s.goal.id===selected) : items.find(s=>!s.closed) ?? items[0]
  if (!items.length && !selected) return null
  const today=calendarDate()
  function original(entry:ModuleEntry) {
    return <Button variant="link" type="button" onPress={()=>document.getElementById('module-entry-'+entry.id)?.focus()}>
      {labels.get(entry.id)}{amended(entry.id) && ' · Nachtrag beachten'}
    </Button>
  }
  function actions(context:GoalSummary) {
    if (context.closed) return null
    const {goal,latestSession,latestEvaluation}=context
    const start=(form:string,values:ModuleEntry['values'])=>edit({form,values,context})
    return <div className="module-buttons">
      {writable('session') && <Button variant="outline" onPress={()=>start('session',{goal:goal.id})}>Maßnahme</Button>}
      {latestSession && writable('evaluation') && <Button variant={latestEvaluation ? 'outline' : 'default'}
        onPress={()=>start('evaluation',{session:latestSession.id})}>Zielabgleich</Button>}
      {latestEvaluation && writable('goal') && <Button variant="outline"
        onPress={()=>start('goal',{assessment:goal.values.assessment,previous:goal.id})}>Ziel ändern oder fortführen</Button>}
      {latestEvaluation && writable('report') && <Button variant="outline"
        onPress={()=>start('report',{evaluation:latestEvaluation.id})}>Ergotherapiebericht</Button>}
    </div>
  }
  return <section className="goal-history" aria-label="Zielverlauf">
    <div className="goal-picker">
      <Label>Zielverlauf
        <NativeSelect value={state?.goal.id??''} onChange={event=>select(event.target.value)}>
          {!state && <option value="" disabled>Ziel wählen</option>}
          {items.map(item=><option key={item.goal.id} value={item.goal.id}>
            {labels.get(item.goal.id)} · {states[item.status]}{item.legacy?' · Vorgänger ungeklärt':''}
            {goalDue(item,today)?' · Fällig':''}
          </option>)}
        </NativeSelect>
      </Label>
      {refresh && <Button variant="outline" onPress={refresh}><RefreshCw/>Neu laden</Button>}
    </div>
    {!state ? <p role="alert">Das gewählte Ziel ist in dieser Akte nicht verfügbar.</p> : <>
      {state.assessment && <div>Alltagsbefund · {original(state.assessment)}</div>}
      {state.legacy && <p className="goal-warning" role="status">Vorgänger ungeklärt · Der Altbestand enthält keine eindeutige Verknüpfung.</p>}
      <div className="goal-comparison">
        {state.previous && <div>
          <small>Bisheriges Ziel · {date(state.previous)}</small>
          <strong>{state.previous.values.title}</strong>
          <p>{state.previous.values.criterion}</p>
          <Button variant="link" type="button" onPress={()=>select(state.previous!.id)}><ArrowLeft size={15}/>Zum Vorgänger</Button>
        </div>}
        <div>
          <small>{state.goal.values.kind} · {states[state.status]} · {date(state.goal)}</small>
          <strong>{state.goal.values.title}</strong>
          <p>{state.goal.values.criterion}</p>
          {state.successor && <Button variant="link" type="button" onPress={()=>select(state.successor!.id)}>
            Zum Nachfolger <ArrowRight size={15}/>
          </Button>}
        </div>
        <div className={goalDue(state,today)?'goal-warning':''}>
          <small><CalendarClock size={15}/> Auswertung am</small>
          <strong>{padDate(String(state.goal.values.review))}</strong>
          <p>{state.latestEvaluation ? 'Abgeglichen am '+date(state.latestEvaluation)
            : state.closed ? states[state.status] : goalDue(state,today) ? (state.goal.values.review===today?'Heute fällig':'Überfällig') : 'Vorgemerkt'}</p>
        </div>
      </div>
      <div className="goal-trail">
        <span>Vereinbarung · {original(state.goal)}</span>
        {state.latestSession ? <span>Letzte Maßnahme · {original(state.latestSession)}</span> : <span>Vor dem Abgleich eine Maßnahme erfassen.</span>}
        {state.latestEvaluation && <span>Zielabgleich · {original(state.latestEvaluation)}</span>}
        {state.latestReport && <span>Bericht · {original(state.latestReport)}</span>}
      </div>
      {actions(state)}
    </>}
  </section>
}
