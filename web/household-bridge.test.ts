// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {authorizedDevices,bridgeMappingSchema,bridgeFeedbackSchema,bridgePlanSchema,
  isDue,buttonActive,pairPlans,type BridgePlan} from '../shared/household-bridge.js'

const channel=crypto.randomUUID(),id=crypto.randomUUID(),other=crypto.randomUUID()
const at='2026-12-18T10:00:00.000Z'
const signal={id,at,light:true,button:true}
const plan:BridgePlan={format:'openhealth-signals-v1',synthetic:true,channel,revision:1,signals:[signal]}
const pairing={channel,light:'light.openhealth_test_a',ack:'input_button.openhealth_test_a'}
const mapping=bridgeMappingSchema.parse({format:'openhealth-mapping-v1',synthetic:true,mappings:[pairing]})

test('Haussteuerung · Signale und Rückmeldungen erlauben nur die notwendigen Felder',()=>{
  assert.deepEqual(bridgePlanSchema.parse(plan),plan)
  const event={id,at,action:'ack'}
  const feedback={format:'openhealth-feedback-v1',synthetic:true,channel,revision:2,actions:[event]}
  assert.deepEqual(bridgeFeedbackSchema.parse(feedback),feedback)
  assert.ok(bridgePlanSchema.safeParse({...plan,signals:[]}).success)
  for(const item of [{name:'Privat'},{revision:0},{channel:'Taster'},{synthetic:false},
    {signals:[signal,signal]},{signals:[{...signal,id:'BBBBBBBB-0000-4000-8000-000000000000'}]},{signals:[{...signal,patientId:other}]},
    {signals:[{...signal,at:'2026-02-29T11:00:00.000Z'}]},{signals:[{...signal,at:'2026-12-18T11:00:00+01:00'}]},
    {signals:[{...signal,light:false,button:false}]}])
    assert.equal(bridgePlanSchema.safeParse({...plan,...item}).success,false)
  for(const item of [{appointment:other},{actions:[event,event]},{actions:[{...event,action:'confirm'}]},
    {actions:[{...event,device:pairing.ack}]}])
    assert.equal(bridgeFeedbackSchema.safeParse({...feedback,...item}).success,false)
})

test('Haussteuerung · keine automatische Gerätewahl, keine Doppelbelegung, nur erlaubte Funktionen',()=>{
  const [{assigned}]=pairPlans(mapping,[plan])
  assert.deepEqual(authorizedDevices(assigned,{...signal,light:false}),{
    light:undefined,ack:pairing.ack,snooze:undefined})
  assert.deepEqual(authorizedDevices(assigned,{...signal,button:false}),{
    light:pairing.light,ack:undefined,snooze:undefined})
  assert.throws(()=>pairPlans(mapping,[plan,plan]))
  assert.throws(()=>pairPlans(mapping,[{...plan,channel:other}]))
  assert.throws(()=>pairPlans({...mapping,mappings:[{channel,light:pairing.light}]},[plan]))
  assert.throws(()=>pairPlans({...mapping,mappings:[{channel,ack:pairing.ack}]},[plan]))
  for(const mappings of [[{channel}],[{...pairing,light:'light.wohnzimmer'}],[{...pairing,snooze:pairing.ack}],
    [pairing,{channel:other,light:pairing.light}],[pairing,{channel:other,ack:pairing.ack}],
    [pairing,{channel,light:'light.openhealth_test_b'}],[{...pairing,token:'opaque'}]])
    assert.equal(bridgeMappingSchema.safeParse({...mapping,mappings}).success,false)
})

test('Haussteuerung · vergangene Ausgaben entfallen beim Start, persönliche Eingabe endet nach 15 Minuten',()=>{
  const due=Date.parse(at)
  assert.equal(isDue(at,due-1,due-1),false)
  assert.equal(isDue(at,due-1,due),true)
  assert.equal(isDue(at,due,due+59999),true)
  assert.equal(isDue(at,due,due+60000),false)
  assert.equal(isDue(at,due+1,due+2),false)
  assert.equal(buttonActive(at,due-1),false)
  assert.equal(buttonActive(at,due+899999),true)
  assert.equal(buttonActive(at,due+900000),false)
})
