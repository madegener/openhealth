// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,createPublicKey,verify} from 'node:crypto'
import {catalogue,roots} from './country-data.js'
import {canonical,compareReceipts,confirmedSeries,issueReceipt,receiptDifferences,referenceSeries,
  resultFor,validateResult,type CountryReceipt} from '../shared/country-lab.js'
import {advance,completed,emptyBook,journal,nextStep,practiceReceipt,reopen,series,
  type Book,type Catalogue,type Step} from '../shared/country-practice.js'
import {countryFile,payload,verifyRelease,type Country} from '../shared/country-release.js'

const countries:Country[]=['DE','XZ']
const appointments=[11,12,14,15,18,19].map(day=>'2027-01-'+day+'T09:00:00.000Z')
const cancelled='2027-01-13T09:00:00.000Z'
const read=(value:unknown)=>countryFile(JSON.stringify(value))
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')

// Check the portable raw key, payload digest and fixed-width signature once
// more with Node's classic crypto API, independently of Web Crypto imports.
function verified(key:string,signature:string,message:Uint8Array){
  const point=Buffer.from(key,'base64')
  assert.equal(point.length,65)
  assert.equal(point[0],4)
  const publicKey=createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',
    x:point.subarray(1,33).toString('base64url'),y:point.subarray(33).toString('base64url')}})
  return verify('sha256',message,{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64'))
}

test('Landespakete · alle sechs Signaturen, zwei Vertrauensanker und eine gebundene Übergabe',async()=>{
  const all=await catalogue()
  const hashes=new Set<string>()
  for(const country of countries){
    const chain=all[country]
    assert.deepEqual(chain.map(s=>s.profile.version),['1.0.0','1.1.0','1.1.1'])
    assert.equal(chain[0].data.key,roots[country].key)
    for(const [i,entry] of chain.entries()){
      const {key,profile,previous,signature,transfer}=entry.data
      const prior=chain[i-1]
      assert.equal(previous,prior?.digest??null)
      assert.equal(profile.country,country)
      assert.deepEqual(profile.permissions,[])
      assert.deepEqual(await verifyRelease(read(entry.data),roots[country],country,prior),entry)
      const bytes=payload(profile,key,previous)
      assert.equal(hash(bytes),entry.digest)
      assert.equal(entry.signer,hash(Buffer.from(key,'base64')))
      assert.ok(verified(key,signature,bytes))
      hashes.add(entry.digest)
      if(country==='XZ'&&i===2){
        assert.ok(transfer)
        assert.notEqual(key,prior.data.key)
        assert.equal(prior.profile.maintenance.team,'Team B')
        assert.equal(profile.maintenance.team,'Team C')
        assert.ok(verified(prior.data.key,transfer,payload(profile,key,previous,true)))
        assert.equal(verified(prior.data.key,transfer,bytes),false)
      }else{
        assert.equal(transfer,undefined)
        assert.equal(key,roots[country].key)
      }
    }
  }
  assert.equal(hashes.size,6)
})

test('Paketprüfung · falsche Herkunft, geänderte Nutzdaten, Rechteausweitung und fehlende Freigabe sperren',async()=>{
  const {DE,XZ}=await catalogue()
  const [base,next,patch]=XZ
  const transfer=(data:unknown)=>verifyRelease(read(data),roots.XZ,'XZ',next)
  await assert.rejects(verifyRelease(base.data,roots.DE,'XZ'))
  await assert.rejects(verifyRelease(base.data,roots.XZ,'DE'))
  await assert.rejects(verifyRelease(next.data,roots.XZ,'XZ'))
  await assert.rejects(verifyRelease(patch.data,roots.XZ,'XZ',base))
  await assert.rejects(verifyRelease(next.data,roots.XZ,'XZ',next))
  await assert.rejects(verifyRelease({...base.data,key:roots.DE.key},roots.XZ,'XZ'))
  await assert.rejects(verifyRelease({...next.data,signature:base.data.signature},roots.XZ,'XZ',base))
  await assert.rejects(verifyRelease({...next.data,transfer:patch.data.transfer},roots.XZ,'XZ',base))
  await assert.rejects(verifyRelease({...next.data,profile:{...next.profile,labels:patch.profile.labels}},roots.XZ,'XZ',base))
  for(const change of [
    {key:next.data.key},{key:DE[1].data.key},{previous:base.digest},
    {transfer:undefined},{transfer:next.data.signature},{transfer:patch.data.signature},
    {signature:next.data.signature},{signature:DE[2].data.signature},
    {profile:{...patch.profile,permissions:['entries:read']}},
    {profile:{...patch.profile,synthetic:false}},
    {profile:{...patch.profile,maintenance:{...patch.profile.maintenance,contact:'wrong@team.invalid'}}},
    {extra:'Fremdes Feld'},
  ])await assert.rejects(transfer({...patch.data,...change}))
  assert.throws(()=>countryFile('{"abc":1,"\\u0061bc":2}'))
  assert.throws(()=>countryFile('{"field":"'+ 'ü'.repeat(32768)+'"}'))
  assert.throws(()=>countryFile('{'))
  assert.throws(()=>canonical(Number.NaN))
  assert.throws(()=>canonical(Array.from({length:22}).reduce<unknown>(value=>[value],null)))
})

const steps:Step[]=['plan','cancel','replace','confirm','confirm','confirm','upgrade','confirm','confirm','confirm','issue']
function exercise(country:Country,all:Catalogue){
  let book=emptyBook(country)
  for(const [i,step] of steps.entries()){
    assert.equal(nextStep(book),step)
    const previous=structuredClone(book)
    const next=advance(book,step,all)
    assert.deepEqual(book,previous)
    assert.deepEqual(reopen(read(journal(next,all)),all),next)
    if(i===0)assert.equal(next.rows.length,6)
    if(i===1)assert.equal(next.rows.filter(r=>r.status==='cancelled')[0].start,cancelled)
    if(i===2)assert.equal(next.rows.length,7)
    if(step==='upgrade'){
      assert.equal(completed(book),3)
      assert.equal(next.index,1)
      assert.deepEqual(next.rows,book.rows)
      assert.throws(()=>advance(book,'confirm',all))
      assert.throws(()=>advance(next,'upgrade',all))
    }
    if(i<steps.length-1)assert.throws(()=>advance(book,'issue',all))
    book=next
  }
  assert.equal(nextStep(book),undefined)
  assert.equal(completed(book),6)
  assert.deepEqual(series(book),referenceSeries())
  assert.equal(book.receipts.length,1)
  return book
}

function facts(receipt:CountryReceipt){
  return receipt.sessions.map(r=>({start:r.start,minutes:r.minutes,replaces:r.replaces,version:r.rule.version}))
}

test('Zwei getrennte Praxen · sechs bestätigte Sitzungen, ein Ersatz und genau die vorgesehenen Unterschiede',async()=>{
  const all=await catalogue()
  const de=exercise('DE',all),xz=exercise('XZ',all)
  const [a]=de.receipts,[b]=xz.receipts
  assert.deepEqual(facts(a),facts(b))
  assert.deepEqual(facts(a),appointments.map((start,i)=>({start,minutes:30,replaces:i===2?cancelled:null,
    version:i<3?'1.0.0':'1.1.0'})))
  for(const r of [a,b]){
    assert.equal(r.totalMinutes,180)
    assert.equal(r.sessions.length,6)
    assert.equal(r.sessions[2].rule.until,'2027-01-15')
    assert.equal(r.sessions[3].rule.from,'2027-01-15')
    assert.ok(r.sessions.every(s=>s.rule.source.length>0))
  }
  assert.deepEqual(a.sessions.map(s=>s.rule.code),['DE-A','DE-A','DE-A','DE-B','DE-B','DE-B'])
  assert.deepEqual(b.sessions.map(s=>s.rule.code),['XZ-1','XZ-1','XZ-1','XZ-2','XZ-2','XZ-2'])
  assert.equal(a.hours,'3,00')
  assert.equal(b.hours,'3.00')
  assert.deepEqual(compareReceipts(a,b),[...receiptDifferences])
  assert.throws(()=>practiceReceipt(de,all.XZ[1]))
  assert.throws(()=>practiceReceipt(xz,all.DE[1]))
})

test('Pflegewechsel · frühere Belege, Korrekturvorschau, Rückwechsel und erneutes Öffnen',async()=>{
  const all=await catalogue()
  for(const country of countries){
    const chain=all[country]
    const before=exercise(country,all)
    const original=structuredClone(before.receipts[0])
    assert.throws(()=>advance(before,'restore',all))
    const after=advance(before,'upgrade',all)
    assert.equal(after.index,2)
    assert.deepEqual(after.receipts,[original])
    assert.equal(nextStep(after),undefined)
    assert.throws(()=>advance(after,'issue',all))
    const corrected=practiceReceipt(after,chain[2])
    assert.deepEqual(read(corrected),corrected)
    assert.throws(()=>validateResult(read(resultFor(chain[2].profile,series(after))),chain[1].profile))
    assert.deepEqual(validateResult(read(resultFor(chain[1].profile,series(after))),chain[1].profile),original)
    assert.equal(original.module.version,'1.1.0')
    assert.equal(corrected.module.version,'1.1.1')
    assert.notEqual(chain[1].profile.labels.de.regionalId,chain[2].profile.labels.de.regionalId)
    assert.deepEqual(corrected.sessions,original.sessions)
    assert.equal(corrected.totalMinutes,original.totalMinutes)
    assert.equal(corrected.regionalId,original.regionalId)
    assert.throws(()=>advance(after,'upgrade',all))
    const reopened=reopen(read(journal(after,all)),all)
    assert.deepEqual(reopened,after)
    assert.deepEqual(practiceReceipt(reopened,chain[2]),corrected)
    const restored=advance(reopened,'restore',all)
    assert.equal(restored.index,1)
    assert.deepEqual(restored.rows,before.rows)
    assert.deepEqual(restored.receipts,[original])
    assert.deepEqual(practiceReceipt(restored,chain[1]),original)
    assert.deepEqual(reopen(read(journal(restored,all)),all),restored)
    assert.equal(advance(restored,'upgrade',all).index,2)
  }
})

test('Journal · keine fremden Bestände, vorgezogenen Schritte, unterschobenen Belege oder unpassenden Vorgänger',async()=>{
  const all=await catalogue()
  const full=exercise('XZ',all)
  const file=journal(full,all)
  assert.deepEqual(Object.keys(file).sort(),['chain','country','format','steps','synthetic'])
  for(const invalid of [
    full,all.XZ[0].data,full.receipts[0],{...file,country:'DE'},{...file,synthetic:false},
    {...file,chain:file.chain.slice().reverse()},{...file,chain:journal(emptyBook('DE'),all).chain},
    {...file,steps:['plan','confirm']},{...file,steps:['issue']},{...file,steps:['upgrade']},
    {...file,steps:[...file.steps,'cancel']},{...file,rows:full.rows},{...file,receipts:full.receipts},
    {...file,steps:Array(101).fill('plan')},
  ])assert.throws(()=>reopen(read(invalid),all))
  assert.throws(()=>series(advance(emptyBook('DE'),'plan',all)))
  const wrong=structuredClone(all)
  wrong.XZ[2].data.previous=all.DE[1].digest
  assert.throws(()=>advance(full,'upgrade',wrong))
  const changed:Book=structuredClone(full)
  changed.rows[0].rule!.code='XZ-2'
  assert.throws(()=>advance(changed,'upgrade',all))
})

test('Kalender · keine abweichende Zeit oder Dauer, Doppelbestätigung oder fehlender Ersatz',async()=>{
  const {DE}=await catalogue()
  const rows=referenceSeries()
  assert.deepEqual(confirmedSeries(rows.slice().reverse()),rows.filter(s=>s.status==='confirmed'))
  assert.throws(()=>issueReceipt(DE[0].profile,rows))
  assert.throws(()=>confirmedSeries(rows.slice(1)))
  for(const [i,patch] of [[0,{minutes:31}],[0,{start:rows[1].start}],[2,{status:'confirmed'}],
    [3,{replaces:undefined}],[3,{replaces:rows[0].start}],[4,{replaces:cancelled}],
    [6,{start:'2027-01-19T10:00:00.000Z'}],[6,{note:'Zusatz'}]] as const){
    const changed=rows.map((entry,j)=>i===j?{...entry,...patch}:entry)
    assert.throws(()=>confirmedSeries(changed))
  }
})

test('Ergebnisaustausch · ausschließlich vereinbarte Daten und erneut berechnete Belege zulassen',async()=>{
  const all=await catalogue()
  const a=all.DE[1].profile,b=all.XZ[1].profile
  const rows=referenceSeries()
  const first=resultFor(a,rows),second=resultFor(b,rows)
  const de=validateResult(read(first),a),xz=validateResult(read(second),b)
  assert.deepEqual(de,issueReceipt(a,rows))
  assert.deepEqual(xz,issueReceipt(b,rows))
  assert.deepEqual(compareReceipts(de,xz),[...receiptDifferences])
  assert.throws(()=>compareReceipts(xz,de))
  assert.throws(()=>compareReceipts(de,de))
  assert.throws(()=>compareReceipts(de,{...xz,address:de.address}))
  assert.throws(()=>compareReceipts(de,{...xz,totalMinutes:181}))
  const changed=structuredClone(xz)
  changed.sessions[3].rule.from='2027-01-16'
  assert.throws(()=>compareReceipts(de,changed))
  assert.doesNotMatch(JSON.stringify(second),/Nora|Testort|0042|Probeweg|maintenance|profile|address|regionalId|@/)
  for(const invalid of [first,xz,all.XZ[1].data,journal(emptyBook('XZ'),all),
    {...second,synthetic:false},{...second,firstName:'Nora'},{...second,totalMinutes:210},
    {...second,module:{...second.module,version:'1.1.1'}},{...second,sessions:second.sessions.slice(1)},
    {...second,sessions:second.sessions.slice().reverse()},
    ...[{minutes:20},{start:cancelled},{replaces:null},{code:'XZ-2'},{version:'1.1.0'},{name:'Nora'}]
      .map(change=>({...second,sessions:second.sessions.map((line,i)=>i===2?{...line,...change}:line)}))
  ])assert.throws(()=>validateResult(read(invalid),b))
})
