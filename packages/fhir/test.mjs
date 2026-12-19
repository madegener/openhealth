import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseObservation,profile} from '@openhealth/fhir'
import sample from '@openhealth/fhir/example.json' with {type:'json'}

const {payload,base}=sample
test('Collection · endgültige Observation und Patient',()=>{
  assert.equal(profile,sample.profile)
  const result=parseObservation(payload,base)
  assert.equal(result.external,'P1873')
  assert.equal(result.reference,'F428')
  assert.equal(result.value,'Im Beispiel eingegangen.')
  const other='https://labor.example.invalid/r4/'
  assert.deepEqual(parseObservation(payload.replaceAll(base,other),other),result)
})
test('Alle Referenzen müssen zur vertrauenswürdigen Basis und Ressourcen-ID passen',()=>{
  assert.throws(()=>parseObservation(payload,'https://andere.example.invalid/'))
  assert.throws(()=>parseObservation(payload.replace('Patient/P1873','Patient/P9999'),base))
  assert.throws(()=>parseObservation(payload.replace('/Observation/F428','/Observation/F999'),base))
})
test('Keine vorläufigen Befunde, doppelten Schlüssel oder unbekannten Felder',()=>{
  for(const text of [payload.replace('final','preliminary'),payload.replace('"id":','"id":"P999","id":'),
    payload.replace('"code":','"note":[],"code":')]) assert.throws(()=>parseObservation(text,base))
})
