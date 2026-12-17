// SPDX-License-Identifier: AGPL-3.0-only
// Only these minimal, synthetic snapshots cross the offline reader boundary.
// Mapping, HA credentials and the durable delivery history stay on the bridge.
import {z} from 'zod'

export const signalWindowMs=60_000
export const buttonWindowMs=15*60_000
const id=z.uuid().refine(v=>v===v.toLowerCase())
const utc=z.iso.datetime({precision:3}).refine(value=>Number.isFinite(Date.parse(value)) &&
  value===new Date(value).toISOString())
const header={synthetic:z.literal(true),channel:id,revision:z.int().positive()}
const uniqueIds=(rows:{id:string}[])=>new Set(rows.map(r=>r.id)).size===rows.length
export const bridgePlanSchema=z.strictObject({
  format:z.literal('openhealth-signals-v1'),...header,
  signals:z.array(z.strictObject({id,at:utc,light:z.boolean(),button:z.boolean()})
    .refine(s=>s.light||s.button)).max(500).refine(uniqueIds),
})
export const bridgeFeedbackSchema=z.strictObject({
  format:z.literal('openhealth-feedback-v1'),...header,
  actions:z.array(z.strictObject({id,at:utc,action:z.enum(['ack','snooze'])})).max(500).refine(uniqueIds),
})
export type BridgePlan=z.infer<typeof bridgePlanSchema>
export type BridgeFeedback=z.infer<typeof bridgeFeedbackSchema>

// A channel represents one explicit pairing. A device, especially a button,
// must never be able to address two channels or two different actions.
const lamp=z.string().regex(/^light\.openhealth_test_[a-z0-9][a-z0-9_]{0,60}$/)
const button=z.string().regex(/^input_button\.openhealth_test_[a-z0-9][a-z0-9_]{0,60}$/)
const binding=z.strictObject({
  channel:id,light:lamp.optional(),ack:button.optional(),snooze:button.optional(),
}).refine(m=>!!(m.light||m.ack||m.snooze))
export const bridgeMappingSchema=z.strictObject({
  format:z.literal('openhealth-mapping-v1'),synthetic:z.literal(true),
  mappings:z.array(binding).min(1).max(16),
}).refine(({mappings})=>{
  const channels=mappings.map(m=>m.channel)
  const devices=mappings.flatMap(m=>[m.light,m.ack,m.snooze]).filter(Boolean)
  return new Set(channels).size===channels.length && new Set(devices).size===devices.length
})
export type BridgeMapping=z.infer<typeof bridgeMappingSchema>
type Binding=BridgeMapping['mappings'][number]

export function pairPlans(mapping:BridgeMapping,plans:BridgePlan[]) {
  if(!plans.length || plans.length>16 || plans.length!==new Set(plans.map(p=>p.channel)).size)
    throw Error('Pro Kopplung genau einen aktuellen Plan wählen.')
  return plans.map(plan=>{
    const assigned=mapping.mappings.find(m=>m.channel===plan.channel)
    if(!assigned) throw Error('Kopplung fehlt. Geräte erst ausdrücklich zuordnen.')
    for(const s of plan.signals) {
      if(s.light&&!assigned.light) throw Error('Lichtsignal ohne zugeordnete Testlampe.')
      if(s.button&&!assigned.ack&&!assigned.snooze) throw Error('Tasteneingabe ohne zugeordnete Taste.')
    }
    return {plan,assigned}
  })
}
export function authorizedDevices(assigned:Binding,signal:BridgePlan['signals'][number]) {
  return {
    light:signal.light?assigned.light:undefined,
    ack:signal.button?assigned.ack:undefined,
    snooze:signal.button?assigned.snooze:undefined,
  }
}

export function isDue(at:string,started:number,now:number) {
  const due=Date.parse(at)
  return started<=due && due<=now && now<due+signalWindowMs
}
export function buttonActive(at:string,now:number) {
  const due=Date.parse(at)
  return due<=now && now<due+buttonWindowMs
}
