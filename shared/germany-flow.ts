// SPDX-License-Identifier: AGPL-3.0-only
// One synthetic submission chain, with no transport adapter or cryptographic action.
import {z} from 'zod'

export const routes=['A3','F2','V3','B2'] as const
export type Route=typeof routes[number]
export const eventLabels={
  sign:'Signatur simulieren',send:'Abgabe simulieren',down:'Ausfall protokollieren',
  fallback:'Ersatzweg dokumentieren',retry:'Erneut versuchen',receipt:'Eingang quittieren',
  reject:'Zurückweisen',accept:'Fachlich annehmen',correct:'Korrektur anlegen',
  cancel:'Storno anlegen',cancelled:'Storno bestätigen',
}
export type Action=keyof typeof eventLabels
const transitions={
  draft:{sign:'signed',send:'sent'},
  signed:{send:'sent'},
  sent:{receipt:'received',down:'failed',reject:'rejected'},
  failed:{retry:'sent',fallback:'fallback'},
  fallback:{retry:'sent'},
  received:{accept:'accepted',reject:'rejected'},
  rejected:{correct:'draft'},
  accepted:{cancel:'cancelling'},
  cancelling:{sign:'cancelSigned'},
  cancelSigned:{send:'cancelSent'},
  cancelSent:{cancelled:'cancelled',reject:'cancelRejected'},
  cancelRejected:{correct:'cancelling'},
  cancelled:{correct:'draft'},
} as const
type Phase=keyof typeof transitions
export const phases:Record<Phase,string>={
  draft:'Entwurf',signed:'Testsignatur',sent:'Antwort ausstehend',failed:'Transport ausgefallen',
  fallback:'Ersatzweg vermerkt',received:'Eingang bestätigt',rejected:'Zurückgewiesen',accepted:'Angenommen',
  cancelling:'Stornoentwurf',cancelSigned:'Storno mit Testsignatur',cancelSent:'Storno versandt',
  cancelRejected:'Storno zurückgewiesen',cancelled:'Storniert',
}
const event=z.strictObject({
  action:z.enum(Object.keys(eventLabels) as Action[]),document:z.int().positive(),
  reference:z.int().positive().nullable(),receipt:z.string().regex(/^TEST-[A-Z0-9-]{1,32}$/).nullable(),
})
export type LabEvent=z.infer<typeof event>
export const journal=z.array(event).max(100)
const reply=(action:Action)=>['receipt','reject','accept','cancelled'].includes(action)

function choices(route:Route,phase:Phase) {
  const digital=route==='F2'||route==='V3'
  return (Object.keys(transitions[phase]) as Action[]).filter(key=>{
    if(phase==='draft') return key===(digital?'sign':'send')
    if(key==='cancel'||key==='fallback') return route==='F2'
    return true
  })
}

// Replay also validates imported documents. Never trust a persisted final state.
export function replay(route:Route,events:LabEvent[]) {
  let phase:Phase='draft'
  let document=1
  let reference:number|null=null
  let corrections=0
  const receipts=new Set<string>()
  for(const entry of journal.parse(events)){
    const {action,receipt}=entry
    if(!choices(route,phase).includes(action)) throw Error('Dieser Schritt passt nicht zum aktuellen Stand.')
    if(action==='correct'&&phase!=='cancelRejected') corrections++
    if(action==='correct'||action==='cancel'){
      if(phase!=='cancelRejected'&&phase!=='cancelled') reference=document
      document++
    }
    if(entry.document!==document||entry.reference!==reference) throw Error('Falscher Dokumentbezug.')
    if(reply(action)!==(receipt!==null)||receipt&&receipts.has(receipt)) throw Error('Fehlende oder doppelte Quittung.')
    if(receipt) receipts.add(receipt)
    const next:Partial<Record<Action,Phase>>=transitions[phase]
    phase=next[action]!
  }
  return {phase,document,reference,corrections,choices:events.length>=100?[]:choices(route,phase)}
}

export function appendEvent(route:Route,events:LabEvent[],action:Action):LabEvent[] {
  const state=replay(route,events)
  const fresh=action==='correct'||action==='cancel'
  const updated=[...events,{
    action,document:state.document+Number(fresh),
    reference:fresh&&state.phase!=='cancelRejected'&&state.phase!=='cancelled'?state.document:state.reference,
    receipt:reply(action)?'TEST-'+route+'-'+(events.length+1):null,
  }]
  replay(route,updated)
  return updated
}
