// End-to-end test of the six source files handed to the practice.
// Always synthetic. The test server creates and removes its own PostgreSQL schema.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {testServer} from '../server/testing.ts'
import {exportData} from '../server/exit.ts'
import {rotate} from '../server/rotation.ts'
import {verifyAudit} from '../server/audit-chain.ts'
import {snapshotTransaction} from '../server/helpers.ts'

const modules=['remedies','occupational-therapy','speech-therapy','family-care','ophthalmology','naturopathy']
test('Sechs Fachproben · Import, Ausgabe, Schlüsselwechsel, Stilllegung und unabhängige Ausstiegskontrolle',{timeout:120000},async t=>{
  const {url,login,pool}=await testServer(t)
  let session=await login()
  async function send(path,body) {
    const response=await fetch(url+path,{method:body?'POST':'GET',headers:{...session,'Content-Type':'application/json'},
      body:JSON.stringify(body)})
    if(!response.ok) assert.fail(path+' · '+response.status+' · '+await response.text())
    return response.json()
  }
  for(const id of ['physiotherapy','billing',...modules]) {
    await send('/modules/'+id+'/install',{})
    await send('/modules/'+id+'/activate',{})
  }
  const sources=[]
  for(const id of modules) {
    const file=id==='remedies'?'heilmittel':id
    const data=JSON.parse(readFileSync('docs/examples/'+file+'.json','utf8'))
    const preview=await send('/imports/preview',{data})
    assert.ok(preview.items.every(i=>i.status==='ready'))
    const report=await send('/imports/commit',{data,token:preview.token,confirmed:true})
    assert.ok(report.items.every(i=>i.status==='imported'))
    sources.push({data,ids:report.items.map(i=>i.targetId)})
  }
  const original=sources.flatMap(s=>s.ids)
  assert.equal(new Set(original).size,109)
  const pid=sources[0].ids[0]
  const path='/modules/remedies/patients/'+pid+'/review'
  const [{complete,id:seriesId,revision}]=await send(path)
  assert.ok(complete)
  const base={seriesId,confirmed:true}
  const version=await send(path,{...base,revision,action:'release',input:{
    type:'Regulär',code:'X0501',copay:'Pflichtig',visit:'X9950',visitDays:['2026-02-02']}})
  const first=await send(path,{...base,action:'download',previous:version.id})
  assert.equal(first.file.body.calculation.payer,6384)
  const before=process.env.OPENHEALTH_DATA_KEY
  t.after(()=>{process.env.OPENHEALTH_DATA_KEY=before})
  const next=randomBytes(32).toString('hex')
  assert.equal((await rotate(pool,{next})).status,'complete')
  process.env.OPENHEALTH_DATA_KEY=next
  assert.equal((await fetch(url+path,{headers:session})).status,401)
  session=await login()
  assert.deepEqual(await send(path,{...base,action:'download',previous:first.id}),first)
  for(const {data,ids} of sources) {
    const {items}=await send('/imports/preview',{data})
    assert.ok(items.every(i=>i.status==='existing'))
    assert.deepEqual(items.map(i=>i.targetId),ids)
  }
  for(const id of modules) await send('/modules/'+id+'/deactivate',{})
  const {counts}=await send('/exit')
  assert.equal(counts.modules,8)
  assert.equal(counts.patients,16)
  assert.equal(counts.appointments,2)
  assert.equal(counts.moduleEntries,93)
  const {user}=await send('/me')
  const rows=[]
  await exportData(pool,user.id,async row=>{rows.push(JSON.stringify(row))})
  const folder=mkdtempSync(join(tmpdir(),'oh-rehearsal-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  const archive=join(folder,'exit.zip')
  const python=(args,input)=>{
    const result=spawnSync('python3',['-I','-B',...args],{encoding:'utf8',input})
    assert.equal(result.status,0,result.stderr)
    return result.stdout
  }
  python(['-c',`import sys
sys.path.insert(0,'scripts')
from exit_export import package
with open(sys.argv[1],'xb') as f:
    package(sys.stdin.buffer,f)`,archive],rows.join('\n')+'\n')
  const hash=createHash('sha256').update(readFileSync(archive)).digest('hex')
  const read=(...args)=>JSON.parse(python(['scripts/exit_reader.py',archive,'--sha256',hash,...args]))
  assert.deepEqual(read().counts,counts)
  const stored=read('--table','module_entries')
  const proof=stored.find(e=>e.id===first.id)
  assert.equal(proof.patient_id,pid)
  const {body,checksum}=JSON.parse(proof.values.packet)
  assert.deepEqual({body,checksum},first.file)
  assert.equal(createHash('sha256').update(JSON.stringify(body)).digest('hex'),checksum)
  const ids=new Set(stored.map(e=>e.id))
  for(const {data,ids:sourceIds} of sources) {
    data.records.forEach((row,i)=>{if(row.kind==='module') assert.ok(ids.has(sourceIds[i]))})
  }
  assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
})
