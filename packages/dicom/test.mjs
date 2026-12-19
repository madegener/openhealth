import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseStudy,profile} from '@openhealth/dicom'
import sample from '@openhealth/dicom/example.json' with {type:'json'}

const {payload,source}=sample
test('Studie · Name, Patient ID und Study Instance UID',()=>{
  assert.equal(profile,sample.profile)
  const result=parseStudy(payload,source)
  assert.equal(result.reference,'2.25.20700121068245012345678912345678901234')
  assert.equal(result.external,'D-1873')
  assert.equal(result.lastName,'Testarchiv')
  assert.equal(result.date,'2026-03-05')
})
test('Fremde Aussteller, falsche VR und ungültige UID abweisen',()=>{
  assert.throws(()=>parseStudy(payload,'Zweitarchiv'))
  assert.throws(()=>parseStudy(payload.replace('"UI"','"LO"'),source))
  assert.throws(()=>parseStudy(payload.replace('2.25.','2.025.'),source))
})
test('Doppelte Schlüssel und zusätzliche Bilddaten abweisen',()=>{
  for(const field of ['"00100020":{},','"7FE00010":{"InlineBinary":"AA=="},'])
    assert.throws(()=>parseStudy(payload.replace('[{','[{'+field),source))
})
