import {test} from 'node:test'
import assert from 'node:assert/strict'
import {encodeFragment,parseFragment} from '@openhealth/kvdt'
import sample from '@openhealth/kvdt/example.json' with {type:'json'}

const {fragment}=sample
const expected='01380000101\r\n0163000TEST-42\r\n017500020260303\r\n014500100001\r\n014500100002\r\n017500020260304\r\n014500100003\r\n'
test('0101 · Exakte Feldlängen und Reihenfolge der Gebührennummern',()=>{
  assert.equal(encodeFragment(fragment),expected)
  assert.deepEqual(parseFragment(expected),fragment)
})
test('Leistungstag fehlt, ist ungültig oder steht in falscher Reihenfolge',()=>{
  for(const text of [expected.replace('017500020260303\r\n',''),expected.replace('0303','0230'),
    expected.replace('0304','0302'),expected.replace('0304','0303')]) assert.throws(()=>parseFragment(text))
  assert.throws(()=>encodeFragment({...fragment,days:fragment.days.toReversed()}))
})
test('Feldinjektion, fremde Kennungen, falsche Längen und leere Tage abweisen',()=>{
  assert.throws(()=>encodeFragment({...fragment,patientId:'TEST\r\n'}))
  for(const text of [expected.replace('5001','5002'),expected.replace('0163000','0153000'),
    expected.replace('014500100003\r\n',''),expected.replace('0101','0102')]) assert.throws(()=>parseFragment(text))
})
