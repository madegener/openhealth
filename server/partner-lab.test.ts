// SPDX-License-Identifier: AGPL-3.0-only
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

function folder(t:TestContext) {
  const dir=mkdtempSync(join(tmpdir(),'oh-partner-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

type Args=Record<string,string>
function call(lab:string,command:string,args:Args,expected=0) {
  const parameters=Object.entries(args).flatMap(([name,value])=>['--'+name,value])
  const result=spawnSync(process.execPath,['scripts/partner-lab.mjs',lab,command,...parameters],
    {encoding:'utf8',timeout:15000})
  assert.ifError(result.error)
  assert.equal(result.status,expected,command+' '+result.stderr+' '+result.stdout)
  if(expected===1) {
    assert.equal(result.stdout,'')
    assert.ok(result.stderr)
    return result.stderr
  }
  return JSON.parse(result.stdout)
}

const json=(file:string)=>JSON.parse(readFileSync(file,'utf8'))
const ebm=(command:string,args:Args,status=0)=>call('ebm',command,args,status)

test('Quartalslabor · Prüfliste, Korrektur mit Vorversion, Arbeitsdatei und Gegenprüfung',t=>{
  const dir=folder(t)
  const file=join(dir,'input.json')
  const out=join(dir,'checked.json')
  const work=join(dir,'work.json')
  const first=ebm('example',{quarter:'2026-Q4',out:file})
  assert.deepEqual(first.issues,[{id:'TEST-ZEILE-0002',rule:'MENGE'}])
  assert.deepEqual(first,ebm('check',{file},2))
  assert.match(ebm('export',{file,confirm:first.sha256,out:work},1),/Prüfliste/)
  assert.equal(existsSync(work),false)
  const patch={file,id:'TEST-ZEILE-0002',field:'units',value:'2',out}
  assert.match(ebm('correct',{...patch,confirm:'0'.repeat(64)},1),/Quellstand/)
  const corrected=ebm('correct',{...patch,confirm:first.sha256})
  assert.deepEqual(corrected.issues,[])
  assert.deepEqual([corrected.revision,corrected.cases,corrected.services,corrected.units],[1,2,3,4])
  assert.deepEqual(ebm('check',{file:out}),corrected)
  assert.deepEqual(json(out).services,json(file).services)
  assert.equal(json(out).changes[0].previous,first.sha256)
  assert.match(ebm('export',{file:out,confirm:first.sha256,out:work},1),/Quellstand/)
  const receipt=ebm('export',{file:out,confirm:corrected.sha256,out:work})
  assert.deepEqual(ebm('compare',{file:out,work}),receipt)
  const contents=json(work)
  assert.equal(contents.synthetic,true)
  assert.equal(contents.submission,false)
  assert.equal(contents.cases[0].services[1].units,2)
  contents.cases[0].services[1].units=3
  writeFileSync(work,JSON.stringify(contents))
  assert.match(ebm('compare',{file:out,work},1),/abweicht|weicht/)
  const changed=json(out)
  changed.services[0].units=3
  writeFileSync(out,JSON.stringify(changed))
  assert.match(ebm('check',{file:out},1),/Vorversion/)
})

test('Quartalslabor · Zeitgrenzen, ungültige Zuordnungen, Dubletten und Aufhebung',t=>{
  const dir=folder(t)
  const file=join(dir,'input.json')
  const out=join(dir,'next.json')
  ebm('example',{quarter:'2028-Q1',out:file})
  const entry=json(file)
  const row=entry.services[0]
  entry.services=[
    {...row,date:'2028-02-29'},
    {...row,id:'TEST-ZEILE-0002',date:'2028-02-29'},
    {...row,id:'TEST-ZEILE-0003',date:'2028-02-29',code:'TEST-B'},
    {...row,id:'TEST-ZEILE-0004',visit:'TEST-FALL-9999',date:'2028-04-01',code:'TEST-Z'},
    {...row,id:'TEST-ZEILE-0005',code:'TEST-C'},
  ]
  writeFileSync(file,JSON.stringify(entry))
  const report=ebm('check',{file},2)
  const rules=(data:{issues:{rule:string}[]})=>data.issues.map(i=>i.rule).sort()
  assert.deepEqual(rules(report),['ANDERES-QUARTAL','BASIS-FEHLT','DOPPELT','FALL-FEHLT','KOMBINATION','POSITION-UNBEKANNT'])
  const patch={id:'TEST-ZEILE-0002',field:'void',value:'TEST-FEHLER'}
  const after=ebm('correct',{file,out,...patch,confirm:report.sha256})
  assert.equal(after.services,4)
  assert.ok(!rules(after).includes('DOPPELT'))
  assert.match(ebm('correct',{file:out,out:join(dir,'fail.json'),...patch,confirm:after.sha256},1),/aufgehoben/)
})

test('Quartalslabor · nur geschlossene synthetische Eingaben und keine Befunde',t=>{
  const file=join(folder(t),'input.json')
  ebm('example',{quarter:'2026-Q1',out:file})
  const data=json(file)
  for(const patch of [{synthetic:false},{quarter:'2026-Q5'},{diagnosis:'Nicht zugelassen'},
    {cases:[{id:'TEST-FALL-0001',person:'Fremdkennung'}]},
    {services:[{...data.services[0],code:'12345'}]},
    {services:[{...data.services[0],date:'2026-02-29'}]}]) {
    writeFileSync(file,JSON.stringify({...data,...patch}))
    assert.match(ebm('check',{file},1),/synthetische/)
  }
})

function setup(t:TestContext) {
  const store=folder(t)
  const key=join(store,'probe.key')
  const pub=key+'.pub'
  const anchor=call('ti','keys',{out:key}).anchor
  const person='TEST-PERSON-0001'
  const id='TEST-VORGANG-0001'
  const start=(action:string,recipient:string,number=id,status=0)=>
    call('ti','new',{store,key:pub,id:number,person,recipient,action},status)
  const inspect=(number=id,status=0,trust=pub)=>call('ti','status',{store,id:number,key:trust},status)
  const step=(command:string,prior:{sha256:string,id:string},fields:Args={},status=0)=>
    call('ti',command,{store,key,id:prior.id,confirm:prior.sha256,...fields},status)
  return {id,store,key,pub,anchor,start,step,inspect}
}

test('TI-Probe · sechs getrennte Vorgänge mit Empfängerprüfung, Testsignatur und Wiederholungsschutz',t=>{
  const {start,step,inspect,anchor,key}=setup(t)
  const routes=call('ti','routes',{}).recipients
  assert.deepEqual(Object.keys(routes),['kim-receive','kim-send','epa-read','epa-write','rezept-create','rezept-cancel'])
  let count=0
  for(const [action,targets] of Object.entries(routes as Record<string,string[]>)) {
    const recipient=targets[0]
    const id='TEST-VORGANG-000'+(++count)
    const draft=start(action,recipient,id)
    assert.equal(draft.state,'PRÜFUNG')
    assert.equal(draft.anchor,anchor)
    const approved=step('approve',draft,{recipient})
    assert.equal(approved.state,'FREIGEGEBEN')
    const result=step('attempt',approved,{result:'success'})
    assert.deepEqual(inspect(id),result)
    assert.equal(result.state,'BESTÄTIGT')
    assert.equal(result.network,false)
    assert.equal(result.attempts,1)
  }
  assert.equal(statSync(key).mode&0o077,0)
})

test('TI-Probe · Fehler, unklare Rückmeldung, Abgleich und begrenzte Wiederholungen',t=>{
  const {start,step,inspect}=setup(t)
  const recipient='TEST-KIM-01'
  const draft=start('kim-send',recipient)
  assert.match(step('attempt',draft,{result:'success'},1),/gesperrt/)
  assert.match(step('approve',draft,{recipient:'TEST-KIM-02'},1),/Empfänger/)
  const approved=step('approve',draft,{recipient})
  assert.match(step('approve',draft,{recipient},1),/Prüfwert/)
  const retry=step('attempt',approved,{result:'unavailable'})
  assert.equal(retry.state,'WIEDERHOLBAR')
  const unclear=step('attempt',retry,{result:'unknown'})
  assert.equal(unclear.state,'ABGLEICH')
  assert.match(step('attempt',unclear,{result:'success'},1),/gesperrt/)
  assert.match(step('stop',unclear,{},1),/gesperrt/)
  const missing=step('reconcile',unclear,{result:'missing'})
  const final=step('attempt',missing,{result:'unavailable'})
  assert.equal(final.state,'VERSUCHE-ERSCHÖPFT')
  assert.equal(final.attempts,3)
  assert.match(step('attempt',final,{result:'success'},1),/gesperrt/)
  assert.deepEqual(final,inspect())
  const next=step('approve',start('kim-send',recipient,'TEST-VORGANG-0002'),{recipient})
  const unknown=step('attempt',next,{result:'unknown'})
  const confirmed=step('reconcile',unknown,{result:'matched'})
  assert.equal(confirmed.state,'BESTÄTIGT')
  assert.equal(confirmed.attempts,1)
  assert.match(step('attempt',confirmed,{result:'success'},1),/gesperrt/)
})

test('TI-Probe · Abbruch, Ablehnung, falsche Schlüssel und Änderungen nach Freigabe',t=>{
  const {id,store,key,start,step,inspect}=setup(t)
  const recipient='TEST-KIM-01'
  start('kim-send','Fremdadresse',id,1)
  start('epa-read',recipient,id,1)
  const draft=start('kim-send',recipient)
  start('kim-send',recipient,id,1)
  const approved=step('approve',draft,{recipient})
  const refused=step('attempt',approved,{result:'rejected'})
  assert.equal(refused.state,'ABGELEHNT')
  assert.match(step('attempt',refused,{result:'success'},1),/gesperrt/)
  const open=start('kim-send',recipient,'TEST-VORGANG-0002')
  const stopped=step('stop',open)
  assert.equal(stopped.state,'ABGEBROCHEN')
  assert.match(step('approve',stopped,{recipient},1),/bereits geprüft/)
  const other=key+'-other'
  call('ti','keys',{out:other})
  assert.match(inspect(id,1,other+'.pub'),/Testschlüssel/)
  const path=join(store,id+'.json')
  const file=json(path)
  file.request.recipient='TEST-KIM-02'
  writeFileSync(path,JSON.stringify(file))
  assert.match(inspect(id,1),/Signatur/)
  file.request.recipient=recipient
  file.events[1].outcome='success'
  writeFileSync(path,JSON.stringify(file))
  assert.match(inspect(id,1),/Signatur/)
  file.request.content='Freitext nicht erlaubt'
  writeFileSync(path,JSON.stringify(file))
  assert.match(inspect(id,1),/synthetische/)
})
