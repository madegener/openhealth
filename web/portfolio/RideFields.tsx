// SPDX-License-Identifier: AGPL-3.0-only
import {Clock,MapPin,Plus,Trash2} from 'lucide-react'
import type {Interval,Request} from '../../shared/household-rides'
import {date} from './parts'

export const blankWindow=()=>({start:'',end:''})
export function Windows({items}:{items:Interval[]}) {
  return <div className="ride-times">{items.map(w=><span className="pill" key={w.start}>
    <Clock/>{w.start} – {w.end} Uhr
  </span>)}</div>
}
export function WindowEditor({items,set}:{items:Interval[],set:(items:Interval[])=>void}) {
  function change(index:number,key:keyof Interval,value:string) {
    set(items.map((w,i)=>index===i?{...w,[key]:value}:w))
  }
  return <div className="ride-stack">
    {items.map((w,i)=><div className="ride-window" key={i}>
      <label>Von {i+1}<input type="time" required value={w.start} onChange={e=>change(i,'start',e.target.value)}/></label>
      <label>Bis {i+1}<input type="time" required value={w.end} onChange={e=>change(i,'end',e.target.value)}/></label>
      {items.length>1&&<button type="button" aria-label={'Zeitfenster '+(i+1)+' entfernen'}
        onClick={()=>set(items.filter((_,index)=>index!==i))}><Trash2/></button>}
    </div>)}
    {items.length<8&&<button type="button" onClick={()=>set([...items,blankWindow()])}><Plus/>Weiteres Zeitfenster</button>}
  </div>
}
export function RideContent({request:r}:{request:Request}){
  return <article className="ride-paper" aria-label="Inhalt der Anfrage">
    <h3>{r.kind==='availability'?'Wann kannst du mich begleiten?':r.kind==='pickup'?'Kannst du mich abholen?':'Diese Abholung entfällt.'}</h3>
    <div><Clock/>{date(r.day)}{r.kind==='availability'?'':' · '+r.time+' Uhr'}</div>
    {r.kind==='pickup'&&<div><MapPin/>{r.point}</div>}
  </article>
}
