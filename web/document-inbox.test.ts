import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inspectBatch,maxBatch} from './src/document-intake'

test('Eingang · Dateiinhalte lokal trennen und identische Scans unter anderem Namen zurückhalten',async()=>{
  const text='%PDF-1.6\n(Testseite) Tj\n/URI'
  const [first,again,different,unreadable]=await inspectBatch([
    new File([text],'1.pdf'),new File([text],'2.pdf'),new File([text+'x'],'1.pdf'),new File([],'3.pdf'),
  ])
  assert.equal(first.text,'Testseite')
  assert.match(first.hash!,/^[a-f0-9]{64}$/)
  assert.equal(again.duplicateOf,0)
  assert.equal(again.text,undefined)
  assert.equal(different.duplicateOf,undefined)
  assert.ok(unreadable.problem)
  await assert.rejects(inspectBatch(Array(maxBatch+1).fill(first.file)),/höchstens/)
})

test('Eingang · untergeschobenes Format und zu große Bildabmessungen vor der Vorschau abweisen',async()=>{
  const header=Uint8Array.from(Buffer.from('89504e470d0a1a0a0000000d494844520000000100000001','hex'))
  const oversized=header.slice()
  oversized[16]=1
  const [fake,huge,png]=await inspectBatch([
    new File(['<html>Test</html>'],'1.png'),new File([oversized],'2.png'),new File([header],'3.png'),
  ])
  assert.ok(fake.problem)
  assert.ok(huge.problem)
  assert.equal(png.image,'image/png')
})
