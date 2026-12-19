import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseResult,profile} from '@openhealth/gdt'
import sample from '@openhealth/gdt/example.json' with {type:'json'}

const {payload}=sample
test('6310 · Messung und Bezug aus TTMMJJJJ',()=>{
  assert.equal(profile,sample.profile)
  assert.deepEqual(parseResult(payload),{
    external:'1873',firstName:'Mara',lastName:'Testarchiv',birthDate:'1980-08-14',date:'2026-03-03',
    reference:'1873:2026-03-03:152350:EKG01:MUSTER-A',label:'GDT · MUSTER-A',value:'1.25 Test',
  })
})
test('Feldlänge, Satzlänge, Zeichensatz und Satzart sind verbindlich',()=>{
  for(const [a,b] of [['0138000','0128000'],['00202','00201'],['6310','6301'],['Mara','Mära'],['02.10','03.00']])
    assert.throws(()=>parseResult(payload.replace(a,b)))
})
test('Zeitgrenzen und Messwert prüfen',()=>{
  for(const [a,b] of [['152350','246100'],['03032026','31022026'],['03032026','03031979'],['1.25','1,25']])
    assert.throws(()=>parseResult(payload.replace(a,b)))
})
