import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calendarDate, plusDays} from '../shared/dates.js'
import {registerBlockers, registerItems, registerLimits, registerRows, type RegisterEntry} from '../shared/pilot-register.js'
import {registerEntry} from '../server/pilot-register.js'

const today=calendarDate()
const yesterday=plusDays(today,-1)
const tomorrow=plusDays(today,1)
const sample:RegisterEntry={
  id:'privacy', feature:'Übungsaufnahme', purpose:'Einweisung', source:'Prüfbogen', version:'Stand A',
  basis:'Übung im Testnetz', owner:'Leitung', reviewer:'Externe Prüfung', decision:'verified',
  evidence:'Laborbeleg A-01', date:yesterday, next:'Standortwechsel', reviewBy:'',
}
const all=registerItems.map(item=>({...sample,id:item.id}))

test('Sieben Prüfthemen und vier zusätzliche Nachweise. Jede Lücke und offene Entscheidung sperrt.',()=>{
  assert.equal(registerItems.filter(item=>item.group==='review').length,7)
  assert.equal(registerItems.filter(item=>item.group==='start').length,4)
  assert.equal(new Set(all.map(entry=>entry.id)).size,all.length)
  assert.equal(registerBlockers([],today).length,11)
  assert.deepEqual(registerBlockers(all,today),[])
  for (const {id,title} of registerItems) {
    const remaining=all.filter(entry=>entry.id!==id)
    assert.ok(registerBlockers(remaining,today)[0].includes(title))
    for (const decision of ['verified','open'] as const) {
      const current=registerEntry.parse({...sample,id,decision})
      assert.equal(registerBlockers([...remaining,current],today).length,decision==='open'?1:0)
    }
    const attempted={...sample,id,decision:'exception' as const}
    const mandatory=registerItems.find(item=>item.id===id)!.group==='start'
    assert.equal(registerEntry.safeParse(attempted).success,!mandatory)
    assert.equal(registerBlockers([...remaining,attempted],today).length,mandatory?1:0)
  }
  assert.equal(registerBlockers([...all,sample],today).length,1)
  assert.equal(registerBlockers([...all,{...sample,id:'sonstiges'}],today).length,1)
})

test('Prüfdatum, Gültigkeit einschließlich letztem Tag und erneute Prüfung im Berliner Kalender',()=>{
  const expires={...sample,reviewBy:today}
  const list=[expires,...all.slice(1)]
  assert.deepEqual(registerEntry.parse(expires),expires)
  assert.equal(registerBlockers(list,today).length,0)
  assert.equal(registerBlockers(list,tomorrow).length,1)
  assert.equal(registerBlockers(all,tomorrow).length,0)
  assert.equal(registerBlockers(all,plusDays(yesterday,-1)).length,all.length)
  assert.equal(registerEntry.safeParse({...sample,date:tomorrow}).success,false)
  assert.equal(registerEntry.safeParse({...sample,date:'2025-02-29'}).success,false)
  assert.equal(registerEntry.safeParse({...sample,reviewBy:plusDays(yesterday,-1)}).success,false)
  assert.equal(registerEntry.safeParse({...sample,reviewBy:'2026-02-30'}).success,false)
})

test('Auch Ausnahmen brauchen alle Nachweise. Unbekannte Angaben, fehlende Begründung und überlange Texte werden abgelehnt.',()=>{
  const entry={...sample,decision:'exception' as const}
  assert.deepEqual(registerEntry.parse({...entry,basis:'  '+entry.basis+'  '}),entry)
  for (const [k,size] of Object.entries(registerLimits)) {
    assert.equal(registerEntry.safeParse({...entry,[k]:' \n '}).success,false,k)
    assert.equal(registerEntry.safeParse({...entry,[k]:'A'.repeat(size+1)}).success,false,k)
    assert.equal(registerBlockers([{...entry,[k]:''},...all.slice(1)],today).length,1,k)
  }
  for (const invalid of [{extra:'ok'},{decision:'approved'},{decision:''},{id:'missing'},{id:''},{date:''},{owner:'A\0B'}])
    assert.equal(registerEntry.safeParse({...entry,...invalid}).success,false)
})

test('Der Bericht enthält alle Prüfthemen, Fristüberschreitungen und die begründete Ausnahme mit Quellenstand.',()=>{
  const entry={...sample,decision:'exception' as const,reviewBy:yesterday}
  const rows=registerRows([entry],today)
  assert.equal(rows.length,registerItems.length)
  const row=rows[0].join('\n')
  assert.match(row,/Erneute Prüfung fällig/)
  assert.match(row,/Begründete Ausnahme/)
  for (const key of Object.keys(registerLimits))
    assert.ok(row.includes(entry[key as keyof typeof registerLimits]))
  assert.ok(rows.slice(1).every(([headline])=>headline.includes('Nachweis fehlt')))
})
