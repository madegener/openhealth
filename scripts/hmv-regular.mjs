import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changeGroup,emptyLine,fresh} from '../shared/hmv/model.ts'

// Run in its own node:test process. A missing January dataset must fail the audit.
process.env.SEED_DEMO='true'
process.env.HMV_PROFILE='2027-01-01'
const {testServer}=await import('../server/testing.ts')
const {testData}=await import('../server/modules/hmv.ts')

test('Januarprofil · Testausstellung, Preis und Jahresgrenze auf dem Server',async t=>{
  const data=testData()
  assert.equal(data.groups.length,44)
  assert.equal(data.needs.length,1699)
  assert.equal(data.blank.length,117)
  assert.equal(Object.keys(data.icd).length,16905)
  assert.match(data.versions.SDICD,/^2\.4 .*2027-01-01/)
  assert.match(data.versions.SDHM,/^2\.10 /)
  assert.match(data.versions.SDKT,/^1\.05 /)
  assert.equal(Object.keys(data.prices).length,228)
  for(const g of data.groups) for(const m of [...g.primary,...g.extra,...g.combo])
    for(const pos of m.positions) assert.ok(Number.isInteger(data.prices[pos]),pos)
  const {url,login}=await testServer(t)
  const headers={...await login(),'Content-Type':'application/json'}
  async function send(path,body,status=body?201:200) {
    const res=await fetch(url+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)})
    const result=await res.json()
    assert.equal(res.status,status,JSON.stringify(result).slice(0,200))
    return result
  }
  for(const action of ['install','activate']) {
    const res=await fetch(url+'/modules/hmv/'+action,{method:'POST',headers,body:'{}'})
    assert.ok(res.ok)
  }
  const c=data.cards[0]
  const patient=await send('/patients',{firstName:c.Vorname,lastName:c.Nachname,birthDate:c.birth})
  const path='/modules/hmv/patients/'+patient.id+'/orders'
  const catalog=await send('/modules/hmv/catalog')
  assert.equal(catalog.validFrom,'2027-01-01')
  assert.equal(catalog.cards,undefined)
  const o={...changeGroup(fresh('2027-01-01'),data.groups.find(g=>g.id==='EX')),codes:['S82.21',''],
    diagnosis:'Test',symptoms:['a'],visit:false,primary:[emptyLine('KG',6)],memo:'nur intern'}
  const {revision}=await send(path)
  await send(path,{action:'proof',date:'2026-12-31',revision},400)
  await send(path,{action:'proof',date:o.date,revision})
  const issue={action:'issue',revision:(await send(path)).revision,confirmed:true,acceptWarnings:true}
  for(const date of ['2026-12-31','2027-02-01']) {
    const failure=await send(path,{...issue,order:{...o,date}},422)
    assert.match(JSON.stringify(failure),/P2-01/)
  }
  await send(path,{...issue,order:{...o,prices:{X9999:1}}},400)
  await send(path,{...issue,order:o})
  const {history}=await send(path)
  assert.equal(history.length,1)
  assert.equal(history[0].order.memo,o.memo)
  assert.equal(history[0].cents,6*3047)
  assert.equal(history[0].profile,data.profile)
  assert.equal((await send('/modules/hmv/statistics')).length,1)
})
