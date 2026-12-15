import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {calculateFee,catalogVersion,feeAdvisories,feeCatalog,feeLimits,privateVersion,type FeeInput} from '../../shared/fees.js'

const date='2026-03-01'
const own:FeeInput={
  scheme:'Privat',description:'Übungsbehandlung',date,code:'P1',version:privateVersion,
  quantity:3,amount:3950,
}
function example(code:string,scheme:'GOÄ'|'GOP'='GOÄ'):FeeInput {
  const fee=feeCatalog.find(f=>f.scheme===scheme && f.code===code)
  assert.ok(fee)
  return {...fee,date}
}

test('Privatpreise · ganzzahlige Cent, unabhängiger Vertragsstand und normalisierter Bezug',()=>{
  const serviceId=randomUUID()
  const original=Object.freeze({...own,serviceId:serviceId.toUpperCase(),description:'  Übungsbehandlung  ',reason:'   '})
  assert.deepEqual(calculateFee(original),{...own,serviceId,total:11850})
  assert.equal(calculateFee({...own,amount:1,quantity:999,version:'Vereinbarung vom 2. Februar'}).total,999)
  for (const change of [{amount:0},{amount:-1},{amount:10000001},{amount:1.1},{amount:'3950'},{amount:null},
    {factor:100},{points:80},{section:'G'},{analog:'Bezeichnung'},{version:catalogVersion}]) {
    assert.throws(()=>calculateFee({...own,...change}))
  }
})

test('Katalog · Stand, Abschnitt, Punkte, Mindestdauer und Ziffer gehören zusammen',()=>{
  assert.equal(new Set(feeCatalog.map(f=>f.scheme+'/'+f.code)).size,feeCatalog.length)
  for (const sample of feeCatalog) {
    const data={...sample,date}
    assert.ok(calculateFee(data).amount>0)
    if (sample.scheme==='GOP') assert.ok(['B','G'].includes(sample.section!))
    for (const change of [{description:'Geändert'},{points:sample.points!+1},{version:'Andere Quelle'},{amount:25}]) {
      assert.throws(()=>calculateFee({...data,...change}))
    }
    const minimum=sample.minutes
    if (minimum) {
      assert.throws(()=>calculateFee({...data,minutes:undefined}),/Minuten/)
      assert.throws(()=>calculateFee({...data,minutes:minimum-1}),/Minuten/)
      assert.equal(calculateFee({...data,minutes:minimum+1}).minutes,minimum+1)
    }
  }
  assert.throws(()=>calculateFee({...example('1'),code:'56'}),/Quelle/)
  assert.throws(()=>calculateFee({...example('870'),section:'B'}),/Abschnitt/)
  assert.throws(()=>calculateFee({...example('506'),scheme:'GOP'}),/GOP/)
})

test('GOÄ und GOP · je Leistung einmal runden, keine vorgerundeten Einfachsätze',()=>{
  const consultation=calculateFee({...example('1'),quantity:3})
  assert.equal(consultation.amount,1072) // 1072.486320 Cent
  assert.equal(consultation.total,3216)
  assert.equal(calculateFee(example('3')).amount,2011)
  assert.equal(calculateFee(example('861','GOP')).amount,9250)
  assert.equal(calculateFee(example('870','GOP')).amount,10055)
  assert.equal(calculateFee(example('3501')).amount,402)
  assert.equal(calculateFee(example('855','GOP')).amount,7575)
  const increased={...example('870','GOP'),factor:300,reason:'  Testaufwand ',requested:true,analog:'  Testleistung '}
  assert.deepEqual(calculateFee(increased),{...increased,reason:'Testaufwand',analog:'Testleistung',amount:13115,total:13115})
  // Synthetic point count to isolate the exact half-cent rounding boundary.
  const half={...example('1'),version:'Testquelle 1',code:'82',description:'Grenzfall',points:50000,factor:100}
  assert.equal(calculateFee(half).amount,291437)
})

test('Gebührenrahmen · auch Ausnahmen aus Abschnitt A und Nummer 437 beachten',()=>{
  const limits:[string,string,number,number][]=[
    ['B','1',230,350],['B','2',180,250],['C','250a',180,250],['A','602',180,250],
    ['F','617',180,250],['F','618',230,350],['N','4850',180,250],['O','5000',180,250],
    ['M','3501',115,130],['C','437',115,130],['G','855',180,250],['G','861',230,350],
    ['E','506',180,250],
  ]
  for (const [section,code,threshold,max] of limits) {
    assert.deepEqual(feeLimits(section,code),{threshold,max})
    // Unknown codes receive synthetic inputs to test the arithmetic only.
    const fee=feeCatalog.find(f=>f.scheme==='GOÄ' && f.code===code) ??
      {scheme:'GOÄ',description:'Testfall',section,code,version:'Labor 1',quantity:1,points:100}
    const data={...fee,date}
    assert.doesNotThrow(()=>calculateFee({...data,factor:threshold}))
    assert.throws(()=>calculateFee({...data,factor:threshold+1,reason:'    '}),/begründen/)
    assert.doesNotThrow(()=>calculateFee({...data,factor:max,reason:'Erhöhter Testaufwand'}))
    assert.throws(()=>calculateFee({...data,factor:max+1,reason:'Testfall'}),/Faktor/)
    assert.throws(()=>calculateFee({...data,factor:99}),/Faktor/)
  }
})

test('Freie Ziffer · Quellenangabe, Abschnitt, GOP-Bereich und unveränderliche Punktberechnung',()=>{
  const manual={...example('1'),version:'Beispielquelle 2',description:'Manuelle Position',code:'82',points:100}
  assert.equal(calculateFee(manual).amount,1341)
  for (const change of [{section:'G'},{section:'A'},{section:'Q'},{section:''},{code:'082'},{code:'x'},
    {code:'3501',scheme:'GOP'},{points:0},{points:1.5},{points:100001},{version:''},{version:privateVersion},
    {minutes:1441},{minutes:-1},{requested:'true'},{factor:2.3},{factor:'230'},{factor:null},{amount:10}]) {
    assert.throws(()=>calculateFee({...manual,...change}))
  }
})

test('Gebühreneingabe · keine Fremdtarife, ungültigen Tage, Steuerzeichen oder vorgegebenen Summen',()=>{
  for (const change of [{date:'2025-02-29'},{date:'0000-01-01'},{quantity:0},{quantity:1.5},{quantity:1000},
    {serviceId:'fremd'},{code:''},{description:'x\0y'},{description:'x'.repeat(301)},{reason:'x'.repeat(501)},
    {scheme:'§ 302 SGB V'},{scheme:'EBM'},{total:1},{tax:5}]) {
    assert.throws(()=>calculateFee({...own,...change}))
  }
  for (const bad of [false,null,{},[],[own]]) assert.throws(()=>calculateFee(bad))
})

test('Prüfhinweise · gemeinsame Sitzung nur zur Prüfung vorlegen, getrennte Tage und Analogansätze ausnehmen',()=>{
  const first=example('1','GOP'), session=example('870','GOP'), extended=example('3')
  const hints=feeAdvisories([calculateFee(first),calculateFee(session)])
  assert.equal(hints.length,1)
  assert.match(hints[0],/GOP am 01\.03\.2026 .* Nr\. 1 und Nr\. 870/)
  assert.deepEqual(feeAdvisories([first,{...session,date:'2026-03-02'}]),[])
  assert.deepEqual(feeAdvisories([first,{...session,analog:'Andere Leistung'}]),[])
  assert.deepEqual(feeAdvisories([first,example('870'),{...own,code:'1'}]),[])
  assert.deepEqual(feeAdvisories([extended,example('5')]),[])
  assert.match(feeAdvisories([extended,example('4')])[0],/Nr\. 3 nur allein/)
  assert.equal(feeAdvisories([extended,example('849')]).length,1)
})

test('Prüfhinweise · Wiederholungen in einer Zeile oder mehreren Zeilen erkennen',()=>{
  const first=example('1')
  assert.match(feeAdvisories([first,first])[0],/Uhrzeit.*auf Verlangen/)
  assert.match(feeAdvisories([{...example('3'),quantity:2}])[0],/Uhrzeit.*Nr\. 3 begründen/)
  assert.deepEqual(feeAdvisories([first,{...first,date:'2026-03-02'}]),[])
})
