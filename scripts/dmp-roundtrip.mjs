import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fieldsFor,initialValues,issues,profileHash,readDraft,readProfiles,saveDraft,schemaExample,screeningExercises} from '../shared/dmp.ts'

const cache=process.env.DMP_CACHE || 'tmp/dmp'
const run=(...args)=>execFileSync(process.env.PYTHON || 'python3',
  ['-B','scripts/dmp_data.py','--offline','--cache',cache,...args],{encoding:'utf8',stdio:'pipe'})

test('E1–E14 · Originalschemata, Referenzabgleich, geänderte Werte und Negativkontrollen',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'oh-dmp-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  run()
  const bytes=new Uint8Array(readFileSync('output/dmp/laborprofile.json'))
  const docs=await readProfiles(bytes.buffer)
  assert.equal(docs.length,30)
  assert.equal(new Set(docs.map(d=>d.code)).size,30)
  const sources=JSON.parse(readFileSync('shared/dmp-sources.json'))
  for(const {id,version} of sources) {
    const profiles=docs.filter(d=>d.id===id)
    assert.equal(profiles.length,id==='E14'?4:2)
    assert.ok(profiles.every(p=>p.version===version))
  }
  bytes[10]^=1
  await assert.rejects(readProfiles(bytes.buffer),/Profilstand/)
  let editable=0
  for(const doc of docs) {
    const fields=fieldsFor(doc)
    const blank=initialValues(fields)
    const original=initialValues(fields,true)
    const fixture=join(folder,doc.code)
    assert.throws(()=>schemaExample(doc,blank),/Offene/)
    assert.equal(issues(fields,original,doc.date).filter(Boolean).length,0,doc.code)
    assert.deepEqual(readDraft(docs,saveDraft(doc,original)),{code:doc.code,values:original})
    writeFileSync(fixture+'.xml',schemaExample(doc,original))
    const edited=[...original]
    let changed=false
    for(const f of fields) {
      if(f.fixed) continue
      editable++
      const invalid=[...original]
      invalid[f.index]=''
      assert.throws(()=>schemaExample(doc,invalid),/Offene/)
      invalid[f.index]='"><patient/>'
      assert.throws(()=>schemaExample(doc,invalid),/Offene/)
      assert.throws(()=>readDraft(docs,saveDraft(doc,invalid)),/Auswahlwerte/)
      if(changed) continue
      edited[f.index]=f.tag==='Ergebnistext'?f.options.find(v=>v!==f.example):
        f.tag==='Zeitpunkt_dttm'?'2020-02-29':f.unit==='m'?'1,77':'24'
      if(edited[f.index]!==original[f.index] && !issues(fields,edited,doc.date).some(Boolean)) changed=true
      else edited[f.index]=original[f.index]
    }
    assert.ok(changed,doc.code+' ohne editierbare Werte')
    writeFileSync(fixture+'-edit.xml',schemaExample(doc,edited))
  }
  const scenarios=JSON.parse(run('--audit',folder))
  assert.equal(scenarios.length,30)
  await t.test('E14 · Befundteile 8001–8004, 8007 sowie Fehler aus 8005 und Zwischenstand 8006',()=>{
    const checked=[]
    for(const doc of docs.filter(d=>d.id==='E14')) {
      for(const exercise of screeningExercises(doc)) {
        const path=join(folder,'SCHEMATEST-'+doc.code+'.xml')
        const xml=schemaExample(doc,exercise.values)
        const text=Buffer.from(xml).toString('latin1')
        if(exercise.no==='8001') assert.doesNotMatch(text,/Malignes Melanom/)
        if(exercise.no==='8003') assert.doesNotMatch(text,/Histopathologie|Anzahl der entnommenen/)
        if(['8004','8007'].includes(exercise.no)) {
          assert.match(text,/Histopathologie/)
          assert.doesNotMatch(text,/Grading/)
        }
        writeFileSync(path,xml)
        assert.match(run('--check',path),/XSD und Testkopf/)
        checked.push(exercise.no)
      }
    }
    assert.deepEqual(checked,['8001','8002','8003','8004','8007'])
    const profile=docs.find(d=>d.code==='EHKS_D')
    const fields=fieldsFor(profile)
    const example=initialValues(fields,true)
    for(const [name,value] of [['Patient kommt',''],['Überweisender Arzt',''],['Anzahl der entnommenen','100'],
      ['Anzahl der entnommenen',''],['anderweitige Therapie','Ja'],['Malignes Melanom › Klassifikation',''],
      ['Basalzellkarzinom › horizontaler','0'],['Basalzellkarzinom › vertikaler','1000'],['Biopsie zu','Nein']]) {
      const partial=[...example]
      const i=fields.findIndex(f=>f.name.startsWith(name))
      assert.notEqual(i,-1,name)
      partial[i]=value
      assert.throws(()=>schemaExample(profile,partial),/Offene/,name)
      const saved=readDraft(docs,saveDraft(profile,partial))
      assert.deepEqual(saved.values,partial)
      saved.values[i]=example[i]
      assert.deepEqual(schemaExample(profile,saved.values),schemaExample(profile,example))
    }
  })
  const exported=join(folder,'SCHEMATEST-'+docs[0].code+'.xml')
  copyFileSync(join(folder,docs[0].code+'-edit.xml'),exported)
  assert.match(run('--check',exported),/XSD und Testkopf/)
  copyFileSync(join(folder,docs[1].code+'.xml'),exported)
  assert.throws(()=>run('--check',exported),/Kopf|DocumentInvalid/)
  writeFileSync(join(folder,sources[0].path.split('/').pop()),'abweichend')
  assert.throws(()=>run('--cache',folder),/Abweichende KBV-Datei/)
  const report={kind:'OpenHealth SCHEMATEST',profileHash,editable,scenarios,xpm:false,submitted:false}
  writeFileSync('output/dmp/schema-bericht.json',JSON.stringify(report,null,2)+'\n')
  assert.deepEqual(report,JSON.parse(readFileSync('docs/dmp-schema-bericht.json')),
    'Die neuen Hashwerte vor Übernahme in die Dokumentation fachlich prüfen.')
  if(process.env.DMP_EVIDENCE==='1') {
    const dir=mkdtempSync('output/dmp/Pruefbelege-')
    for(const {code} of scenarios) {
      for(const suffix of ['','-edit']) {
        const name=code+suffix+'.xml'
        copyFileSync(join(folder,name),join(dir,'SCHEMATEST-'+name))
      }
    }
    copyFileSync('output/dmp/schema-bericht.json',join(dir,'schema-bericht.json'))
    console.log('Interne Referenzen und Änderungen · '+dir)
  }
  console.log('30 XML-Referenzen + 30 Änderungen + 30 Negativkontrollen · '+editable+' editierbare Felder')
})
