// SPDX-License-Identifier: AGPL-3.0-only
// This simulator receives exactly the same minimal files as the HA adapter.
import {bridgePlanSchema,bridgeFeedbackSchema,isDue,buttonActive,type BridgePlan,type BridgeFeedback} from './household-bridge.js'
import {demand} from './portfolio-copy.js'

export type DisplayState={
  plan:BridgePlan,started:number|null,seen:Record<string,string>,
  active:string[],actions:BridgeFeedback['actions']
}
export function attach(previous:DisplayState|undefined,input:unknown,now:number) {
  const valid=bridgePlanSchema.safeParse(input)
  demand(valid.success,'Nur einen neutralen Signalplan auswählen.')
  const plan=valid.data
  if(previous){
    const old=previous.plan
    demand(old.channel===plan.channel,'Anderer Kanal. Die Zuordnung zuerst lösen.')
    demand(plan.revision>=old.revision,'Veralteter Plan. Aktuelle Fassung abgleichen.')
    if(plan.revision===old.revision){
      demand(JSON.stringify(plan)===JSON.stringify(old),'Widersprüchliche Fassung.')
      if(previous.started!==null)return previous
    }
    for(const s of plan.signals)
      demand(!previous.seen[s.id]||previous.seen[s.id]===s.at,'Geänderte Uhrzeit benötigt eine neue Hinweiskennung.')
  }
  const same=previous?.plan.revision===plan.revision
  return {plan,started:now,seen:previous?.seen??{},active:previous?.active.filter(id=>
    plan.signals.some(s=>s.id===id&&buttonActive(s.at,now)))??[],actions:same?previous!.actions:[]} satisfies DisplayState
}
export function pauseScreen(state:DisplayState):DisplayState {
  return {...state,active:[],started:null}
}
export function advance(state:DisplayState,now:number):DisplayState{
  if(state.started===null)return state
  const active=state.active.filter(id=>state.plan.signals.some(s=>s.id===id&&buttonActive(s.at,now)))
  const fresh=state.plan.signals.filter(s=>!state.seen[s.id]&&isDue(s.at,state.started!,now))
  if(!fresh.length&&active.length===state.active.length)return state
  return {...state,active:[...active,...fresh.map(s=>s.id)],seen:{...state.seen,...Object.fromEntries(fresh.map(s=>[s.id,s.at]))}}
}
export function press(state:DisplayState,id:string,action:'ack'|'snooze',now:number):DisplayState {
  const s=state.plan.signals.find(row=>row.id===id)
  demand(state.started!==null&&s?.button&&state.active.includes(id)&&buttonActive(s.at,now),'Diese Taste gehört zu keinem aktiven Hinweis.')
  return {...state,active:state.active.filter(v=>v!==id),
    actions:[...state.actions,{id,action,at:new Date(now).toISOString()}]}
}
export function feedback(state:DisplayState):BridgeFeedback{
  return bridgeFeedbackSchema.parse({format:'openhealth-feedback-v1',synthetic:true,channel:state.plan.channel,
    revision:state.plan.revision,actions:state.actions})
}
