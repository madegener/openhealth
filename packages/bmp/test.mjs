import {test} from 'node:test'
import assert from 'node:assert/strict'
import {encodeMedication,medicationSchema} from '@openhealth/bmp'
import sample from '@openhealth/bmp/example.json' with {type:'json'}

const {medication}=sample
test('PZN ohne führende Nullen und eindeutige Tageszeiten',()=>{
  assert.equal(encodeMedication(medication),'<M p="1" m="1" v="2" dud="Test"/>')
  assert.equal(encodeMedication({...medication,dosage:{noon:2,night:1,unit:'Test'}}),'<M p="1" d="2" h="1" dud="Test"/>')
})
test('Freitext maskiert XML-Sonderzeichen',()=>{
  assert.equal(encodeMedication({...medication,dosage:{text:'A & "B" <C>'}}),'<M p="1" t="A &amp; &quot;B&quot; &lt;C&gt;"/>')
})
test('Keine gemischte, leere oder nicht darstellbare Dosierung',()=>{
  for(const dosage of [{...medication.dosage,text:'Test'},{unit:'Test'},{morning:-1,unit:'Test'},{text:'Z\nX'}])
    assert.throws(()=>encodeMedication({...medication,dosage}))
  for(const pzn of ['00000000','1','0000TEST']) assert.equal(medicationSchema.safeParse({...medication,pzn}).success,false)
})
