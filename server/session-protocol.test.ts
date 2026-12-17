import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import type {AddressInfo} from 'node:net'
import {manualProtocol,protocolFields,protocolKeys} from '../shared/session-protocol.js'
import {classifyProtocol,sourceLines} from './session-protocol.js'
import {emptyReview,emptyStudy,evaluateProtocols,protocolCases} from './session-protocol-trial.js'
import {testServer} from './testing.js'

const assignment={ziel:[1],verlauf:[2],vereinbarung:[3]}
test('Sitzungsprotokoll · Zuordnung verwendet nur vollständige, belegte Zeilen in Originalreihenfolge',()=>{
  const text='Ziel\r\n\nKeine Absage.\nZeit fehlt.\nKorrektur prüfen.'
  const lines=sourceLines(text)
  const rows=classifyProtocol(JSON.stringify({...assignment,verlauf:[4,2],vereinbarung:[]}),lines)
  assert.deepEqual(rows.map(p=>p.text),['Ziel','Keine Absage.\nKorrektur prüfen.'])
  assert.deepEqual(rows.map(p=>p.field),['ziel','verlauf'])
  for (const invalid of [null,{},'Neuer Text',{...assignment,vereinbarung:['11 Uhr']},
    {...assignment,diagnose:'frei erfunden'},{...assignment,verlauf:[0]},{...assignment,ziel:[2]},
    {...assignment,vereinbarung:[5]},{...assignment,vereinbarung:[3,3]}]) {
    assert.deepEqual(classifyProtocol(JSON.stringify(invalid),lines),[])
  }
  assert.deepEqual(classifyProtocol('kein JSON',lines),[])
  for (const key of protocolKeys) assert.ok(manualProtocol.includes(protocolFields[key]))
})

test('Sitzungsprotokoll · zwanzig Paare, unabhängige Prüfung und Median samt Korrekturzeit',()=>{
  assert.equal(new Set(protocolCases.map(row=>row.id)).size,20)
  for (const row of protocolCases) assert.ok(row.required && row.forbidden && row.source)
  const base=emptyStudy()
  assert.throws(()=>emptyReview(base))
  const run=(totalMs:number)=>({totalMs, correctionMs:1000,protocol:'Beispiel für die Rechenprobe'})
  const study={...base,model:'Testadapter',hardware:'Test',pairs:base.pairs.map(({id},i)=>({
    id,manual:run(10000),assisted:run(i===0?50000:8000),
  }))}
  const blank=emptyReview(study)
  const rating={complete:true,critical:false}
  const a={...blank,reviewer:'A',ratings:blank.ratings.map(({id})=>({id,manual:rating,assisted:rating}))}
  const b={...a,reviewer:'B'}
  const result=evaluateProtocols(study,a,b)
  assert.equal(result.assistedMs,8000)
  assert.equal(result.timeTarget,true)
  assert.equal(result.recommendation,'Weitere Erprobung')
  assert.equal(result.approved,false)
  assert.throws(()=>evaluateProtocols(study,a,blank))
  assert.throws(()=>evaluateProtocols(study,a,a))
  assert.throws(()=>evaluateProtocols({...study,pairs:study.pairs.slice(1)},a,b))
  assert.throws(()=>evaluateProtocols(study,a,{...b,ratings:[...b.ratings].reverse()}))
  assert.throws(()=>evaluateProtocols(study,a,{...b,fingerprint:'andere Fassung'}))
  const missed=structuredClone(b)
  missed.ratings[0].assisted={complete:false,critical:false}
  assert.equal(evaluateProtocols(study,a,missed).recommendation,'Manuell fortsetzen')
  missed.ratings[2].assisted={complete:true,critical:true}
  assert.equal(evaluateProtocols(study,a,missed).recommendation,'Stopp')
  const slow={...study,pairs:study.pairs.map(row=>({...row,assisted:run(8001)}))}
  assert.throws(()=>evaluateProtocols(slow,a,b))
  const {fingerprint}=emptyReview(slow)
  assert.equal(evaluateProtocols(slow,{...a,fingerprint},{...b,fingerprint}).timeTarget,false)
})

test('Sitzungsprotokoll · nur eigene Quellen, verschlüsselter Entwurf, Korrektur, Rechte und Nachträge',
  {skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'},async t=>{
  const {url,login,pool}=await testServer(t)
  const prompts:string[]=[]
  let status=200
  let beforeReply=async()=>{}
  const local=createServer(async(req,res)=>{
    let data=''
    for await (const chunk of req) data+=chunk.toString()
    const {prompt,system}=JSON.parse(data)
    assert.match(system,/Sitzungsprotokoll/)
    prompts.push(prompt)
    await beforeReply()
    res.writeHead(status,{'content-type':'application/json'})
    res.end(JSON.stringify({response:JSON.stringify(assignment)}))
  }).listen(0,'127.0.0.1')
  await once(local,'listening')
  t.after(()=>{local.closeAllConnections();local.close()})
  for (const [k,v] of Object.entries({
    OLLAMA_URL:'http://127.0.0.1:'+(local.address() as AddressInfo).port, OLLAMA_MODEL:'test-only',
  })) {
    const old=process.env[k]
    process.env[k]=v
    t.after(()=>{if(old===undefined) delete process.env[k]; else process.env[k]=old})
  }
  const client=(session:Record<string,string>)=>async(path:string,body?:object,status=200,method=body?'POST':'GET')=>{
    const res=await fetch(url+path,{method,headers:{...session,'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(res.status!==status) assert.fail(path+' · '+res.status+' · '+await res.text())
    if (res.status!==204) return res.json()
  }
  const admin=client(await login())
  const add=async(firstName:string)=>'/patients/'+(await admin('/patients',{firstName,lastName:'Erfunden',birthDate:'2000-01-01'},201)).id
  const patient=await add('Eva')
  const other=await add('Lea')
  const endpoint=patient+'/ai/session'
  const {id}=await admin(patient+'/entries',{title:'Ziel',content:'Keine Absage.\nZeit unbekannt.'},201)
  const request={confirmed:true,source:{kind:'entry',id}}
  await admin(endpoint,{...request,confirmed:false},400)
  assert.ok((await admin(other+'/ai/session',request)).gap)
  assert.equal(prompts.length,0)
  const {passages}=await admin(endpoint,request)
  assert.deepEqual(prompts,['1. Ziel\n2. Keine Absage.\n3. Zeit unbekannt.'])
  assert.equal(passages[1].text,'Keine Absage.')
  const body={confirmed:true,revision:0,corrected:false,token:passages[1].token,text:passages[1].text}
  const accept=endpoint+'/accept'
  await admin(accept,{...body,confirmed:false},400)
  await admin(accept,{...body,text:'Absage.'},409)
  await admin(other+'/ai/session/accept',body,409)
  await admin(patient+'/ai/report/accept',{confirmed:true,text:body.text,token:body.token,revision:0},409)
  await client(await login())(accept,body,409)
  const sub=randomUUID()
  const {id:role}=await admin('/roles',{name:'Empfang '+sub,permissions:['core.patients.read']},201)
  await admin('/users',{name:'Test Empfang',keycloakId:sub,email:sub+'@example.invalid',roles:[role]},201)
  const reception=client(await login(sub))
  await reception(endpoint,request,403)
  await reception(accept,body,403)
  await reception(patient+'/draft',undefined,403)
  assert.equal((await admin(patient+'/draft')).content,'')
  const accepted=await admin(accept,{...body,text:'Keine Absage gemeldet.',corrected:true})
  assert.equal(accepted.content,'Sitzungsverlauf\nKeine Absage gemeldet.')
  assert.equal(accepted.revision,1)
  await admin(accept,{...body,revision:1},409)
  await admin(patient+'/amendments',{entryId:id,kind:'correction',reason:'Abgleich',content:'Ergänzung.'},201)
  await admin(accept,{...body,revision:1,token:passages[2].token,text:passages[2].text},409)
  status=500
  await admin(endpoint,{confirmed:true,source:{kind:'note',text:'Heute\nAbsage.\nKeine Zeit.'}},502)
  const recovered=await client(await login())(patient+'/draft')
  assert.equal(recovered.content,accepted.content)
  assert.equal((await admin(patient+'/entries')).length,1)
  assert.ok(!(await pool.query('SELECT encrypted FROM chart_drafts')).rows[0].encrypted.includes('Absage'))
  const logs=(await pool.query("SELECT action,entity_id FROM audit_log WHERE action LIKE 'ai.session.%' ORDER BY chain_position")).rows
  assert.deepEqual(logs.map(row=>row.action),['ai.session.requested','ai.session.viewed','ai.session.accepted','ai.session.requested'])
  assert.ok(!JSON.stringify(logs).includes('Absage'))

  // A grant can be revoked while the local model is still computing. Neither
  // that response nor an older token may survive the entitlement change.
  status=200
  const therapist=randomUUID()
  const {id:coverRole}=await admin('/roles',{name:'Vertretung '+therapist,permissions:['core.ai.use']},201)
  const {id:therapistId}=await admin('/users',{name:'Vertretung',keycloakId:therapist,
    email:therapist+'@example.invalid',roles:[coverRole],coverageOnly:true},201)
  const grants='/coverage/'+therapistId+'/grants'
  const {id:grant}=await admin(grants,{patientId:patient.split('/').at(-1),
    startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+300000)},201)
  const temporary=client(await login(therapist))
  const result=await temporary(endpoint,request)
  const prior={...body,token:result.passages[1].token,text:result.passages[1].text}
  beforeReply=async()=>{await admin(grants+'/'+grant,undefined,204,'DELETE')}
  await temporary(endpoint,request,404)
  await temporary(accept,prior,401)
  await client(await login(therapist))(accept,prior,404)
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM chart_drafts WHERE author_id=$1',[therapistId])).rows[0].n,0)
})
