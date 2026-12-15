import assert from 'node:assert/strict'
import { test } from 'node:test'
import { api, setSessionId } from './src/common'

test('Terminfragen · nur Änderungen ohne Geheimnisse werden mit Vorgangskennung wiederholt',async t=>{
  setSessionId('behandlung')
  t.after(()=>setSessionId())
  const keys:(string|null)[]=[]
  t.mock.method(globalThis,'fetch',async (_url:string,options:RequestInit)=>{
    keys.push(new Headers(options.headers).get('Idempotency-Key'))
    return Response.json({ok:true})
  })
  for(const action of ['invite','download','import','answer','note','withdraw'])
    await api('/patients/123/network','POST',{action})
  assert.deepEqual(keys.slice(0,3),[null,null,null])
  assert.ok(keys.slice(3).every(Boolean))
  assert.equal(new Set(keys.slice(3)).size,3)
})

test('Bei einer verlorenen Bestätigung behält der erneute Klick den Schlüssel bis zum Erfolg',async t=>{
  setSessionId('test')
  t.after(()=>setSessionId())
  const keys:string[]=[]
  t.mock.method(globalThis,'fetch',async (_url:string,options:RequestInit)=>{
    keys.push(new Headers(options.headers).get('Idempotency-Key')!)
    if(keys.length<3) throw new Error('Antwort unterbrochen')
    return Response.json({ok:true})
  })
  const send=()=>api('/patients','POST',{firstName:'Lina'})
  await assert.rejects(send,/Speicherung nicht bestätigt/)
  await send()
  assert.equal(keys.length,3)
  assert.ok(keys[0])
  assert.equal(new Set(keys).size,1)
  await send()
  assert.notEqual(keys[0],keys[3])
})

test('Verspätete Exportantworten bleiben nach dem Wechsel der Sitzung gesperrt',async t=>{
  setSessionId('vorher')
  t.after(()=>setSessionId())
  t.mock.method(globalThis,'fetch',async ()=>{
    setSessionId('nachher')
    return Response.json({data:'synthetisch'})
  })
  await assert.rejects(api('/patients/123/export/fhir'),/Sitzung wurde gewechselt/)
})

test('Teilzahlung · nach einer verlorenen Antwort wird dieselbe Buchungskennung wiederholt',async t=>{
  setSessionId('kasse')
  t.after(()=>setSessionId())
  const keys:string[]=[]
  t.mock.method(globalThis,'fetch',async (_url:string,options:RequestInit)=>{
    keys.push(new Headers(options.headers).get('Idempotency-Key')!)
    if(keys.length===1) throw new Error('Bestätigung fehlt')
    return Response.json({id:'gebucht'})
  })
  const send=()=>api('/modules/billing/patients/123/billing','POST',{action:'pay',amount:100})
  await send()
  await send()
  assert.ok(keys[0])
  assert.equal(keys[0],keys[1])
  assert.notEqual(keys[0],keys[2])
})
