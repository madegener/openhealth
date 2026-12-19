import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseResult,profile} from '@openhealth/ldt'
import sample from '@openhealth/ldt/example.json' with {type:'json'}

const {payload}=sample
test('Auftragsbezug, Messwert und JJJJMMTT',()=>{
  assert.equal(profile,sample.profile)
  assert.deepEqual(parseResult(payload),{
    external:'LAB-137',firstName:'Mara',lastName:'Testarchiv',birthDate:'1980-08-14',date:'2026-03-04',
    reference:'L-176:LAB-X',label:'LDT · Musterparameter',value:'3 Test',
  })
})
test('Doppelte, abgeschnittene und falsch begrenzte Felder abweisen',()=>{
  for(const text of [payload.replace('8410','8411'),payload.slice(0,-1),payload.replace('\r\n','\n'),
    payload.replace('0163000','0153000'),payload+'0138421Test\r\n']) assert.throws(()=>parseResult(text))
})
test('Kein Ergebnis vor der Geburt oder an einem ungültigen Kalendertag',()=>{
  for(const date of ['20260229','19800813']) assert.throws(()=>parseResult(payload.replace('20260304',date)))
})
