import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

function trial(command:string,args:Record<string,string>,ok=true) {
  const cmd=['scripts/model-trial.mjs',command,...Object.entries(args).flatMap(([k,v])=>['--'+k,v])]
  const result=spawnSync(process.execPath,cmd,{encoding:'utf8',timeout:15000})
  assert.ifError(result.error)
  assert.equal(result.status,ok?0:1,result.stderr)
  if(!ok) return result.stderr
  return JSON.parse(result.stdout)
}
const json=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
function setup(t:TestContext) {
  const root=mkdtempSync(join(tmpdir(),'oh-model-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const plan=join(root,'plan.json')
  const dir=join(root,'attempt')
  const init=trial('plan',{adapter:'test',out:plan})
  const run=(confirm:string,ok=true)=>trial('run',{plan,confirm,out:dir},ok)
  const assess=(name:string,ok=true)=>trial('assess',{dir,out:join(root,name+'.json')},ok)
  return {plan,dir,init,run,assess}
}

test('Modellprobe · festgelegte Grenzen, Zeit und Speicher, Verneinung und Störgeräusch, manuelle Fehlerzählung',t=>{
  const {plan,dir,init,run,assess}=setup(t)
  const changed=json(plan)
  changed.limits.maxKiB=1
  writeFileSync(plan,JSON.stringify(changed))
  assert.match(run(init.sha256,false),/Grenzen/)
  const measured=run(trial('show',{plan}).sha256)
  assert.equal(measured.approved,false)
  assert.equal(measured.cases,4)
  const report=json(join(dir,'report.json'))
  assert.match(report.rows[0].source,/Keine Absage.+12.+OH/)
  assert.match(report.rows[0].text,/Absage.+21/)
  assert.match(report.rows[2].source,/unklar.+AB/)
  assert.equal(report.rows[3].source,'')
  assert.match(report.rows[3].text,/Termin/)
  assert.ok(report.rows.every((row:{peakKiB:number,ms:number})=>row.peakKiB>0 && row.ms>=0))
  const wav=readFileSync(join(dir,'rauschen-noise.wav'))
  assert.equal(wav.toString('ascii',0,4),'RIFF')
  assert.equal(wav.readUInt32LE(24),16000)
  assert.ok(wav.subarray(44).some(b=>b))
  const pending=assess('before')
  assert.equal(pending.totals,null)
  assert.equal(pending.missing.length,5)
  assert.equal(pending.issues.filter((i:{reason:string})=>i.reason==='Speicher').length,4)
  const path=join(dir,'review.json')
  const form=json(path)
  form.reviewer='TEST'
  const comments=['OH fehlt, Verneinung und Raum geändert.','Sinn erhalten.','Zeit erfunden, Unsicherheit fehlt.','Text trotz Rauschen.']
  for(const [index,row] of form.observations.entries()) {
    Object.assign(row,{omissions:[1,0,1,0][index],changes:index===0?2:0,
      inventions:index>=2?1:0,comment:comments[index]})
  }
  writeFileSync(path,JSON.stringify(form))
  const result=assess('after')
  assert.equal(result.manualReview,'dokumentiert')
  assert.equal(result.approved,false)
  assert.deepEqual(result.totals,{omissions:2,changes:2,inventions:2})
  assert.equal(result.issues.length,7)
  form.observations.pop()
  writeFileSync(path,JSON.stringify(form))
  assert.match(assess('incomplete',false),/Unvollständige/)
})

test('Modellprobe · kein automatischer Entscheid bei erfüllten Grenzwerten, abweichende Berichte und Eingaben blockieren',t=>{
  const {dir,init,run,assess}=setup(t)
  run(init.sha256)
  const file=join(dir,'review.json')
  const form=json(file)
  form.reviewer='LAB'
  for(const row of form.observations) Object.assign(row,{omissions:0,changes:0,inventions:0,comment:'Grenzfallprüfung'})
  writeFileSync(file,JSON.stringify(form))
  const result=assess('zero')
  assert.deepEqual(result.issues,[])
  assert.equal(result.approved,false)
  const path=join(dir,'rauschen-noise.wav')
  writeFileSync(path,'changed')
  assert.match(assess('modified',false),/Prüfeingabe/)
  const report=join(dir,'report.json')
  const value=json(report)
  value.rows[0].text='Geändert'
  writeFileSync(report,JSON.stringify(value))
  assert.match(assess('altered',false),/Messbericht/)
})
