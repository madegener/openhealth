import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkOrder,correct} from '@openhealth/heilmittel'
import sample from '@openhealth/heilmittel/example.json' with {type:'json'}

const {order,catalog,state}=sample
test('P3-11 · Höchstmenge genau erreicht, Prüfpreis in Cent',()=>{
  const result=checkOrder(order,catalog,state)
  assert.deepEqual(result.messages,[])
  assert.equal(result.blocked,false)
  assert.equal(result.receipt.cents,600)
})
test('P3-11 · Überschreitung sperrt, Korrektur erfordert erneute Prüfung',()=>{
  const input={...order,primary:[{...order.primary[0],qty:7}]}
  const result=checkOrder(input,catalog,state)
  assert.ok(result.blocked && result.messages.some(m=>m.rule==='P3-11' && m.level==='correct'))
  const revised=correct(input,result)
  assert.equal(input.primary[0].qty,7)
  assert.deepEqual(revised,order)
  assert.equal(checkOrder(revised,catalog,state).blocked,false)
})
test('P2-01 · Abgelaufener Katalog sperrt',()=>{
  const result=checkOrder(order,{...catalog,validUntil:'2026-03-03'},state)
  assert.ok(result.blocked && result.messages.some(m=>m.rule==='P2-01'))
})
test('P3-09 · Verlauf endet nach sechs Monaten oder bei Storno',()=>{
  const first={...checkOrder(order,catalog,state).receipt,id:'TEST-A',author:'Test',authorId:'TEST-1'}
  const previous=(date,entry)=>checkOrder({...order,date},catalog,{...state,history:[entry]}).receipt.cases
  assert.deepEqual(previous('2026-09-04',first),['TEST-A'])
  assert.deepEqual(previous('2026-09-05',first),[])
  assert.deepEqual(previous('2026-09-04',{...first,canceled:'2026-03-05'}),[])
})
test('P3-13 · Umgekehrte Frequenzspanne sperrt',()=>{
  const result=checkOrder({...order,frequency:{...order.frequency,low:3,high:2}},catalog,state)
  assert.ok(result.blocked && result.messages.some(m=>m.rule==='P3-13' && m.field==='frequency'))
})
test('P3-16 · Blankoentscheidung, leere Therapie und Ausschluss von Einheiten',()=>{
  const data={...catalog,blank:[{first:'X00',second:'',group:'TEST',min:null,max:null}]}
  const undecided=checkOrder({...order,blank:null},data,state)
  assert.ok(undecided.blocked && undecided.messages.some(m=>m.rule==='P3-16'))
  assert.ok(checkOrder({...order,blank:true},data,state).blocked)
  assert.equal(checkOrder({...order,blank:true,primary:[],frequency:null},data,state).blocked,false)
})
test('Eingabeschema lehnt negative Mengen und zusätzliche Felder ab',()=>{
  assert.throws(()=>checkOrder({...order,primary:[{...order.primary[0],qty:-1}]},catalog,state))
  assert.throws(()=>checkOrder({...order,other:true},catalog,state))
})
