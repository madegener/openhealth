import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

const names=['bmp','gdt','ldt','kvdt','heilmittel','fhir','dicom']
const selected=process.argv[2]
assert.ok(process.argv.length<=3 && (selected===undefined || names.includes(selected)),'Ein Paket oder alle Pakete prüfen.')
// A single-package run must not invalidate the hashes in the full report.
const output=resolve('output/interfaces',selected??'')
const temp=mkdtempSync(join(tmpdir(),'openhealth-interfaces-'))
const json=path=>JSON.parse(readFileSync(path,'utf8'))
const env={...process.env,npm_config_cache:join(temp,'cache'),npm_config_offline:'true'}
const run=(cwd,command,...args)=>execFileSync(command,args,{cwd,env,encoding:'utf8',stdio:['ignore','pipe','inherit']})

function verify(id) {
  const dir=resolve('packages',id)
  const {name,version,description,dependencies,license,publishConfig}=json(join(dir,'package.json'))
  assert.equal(name,'@openhealth/'+id)
  assert.equal(publishConfig.access,'public')
  assert.equal(license,'AGPL-3.0-only')
  const cwd=join(temp,id)
  mkdirSync(cwd)
  const [pack]=JSON.parse(run(dir,'npm','pack','--json','--pack-destination',cwd))
  const archive=pack.filename
  const files=pack.files.map(f=>f.path)
  for(const file of ['README.md','CHANGELOG.md','test.mjs','example.json','dist/LICENSE',
    'dist/interfaces/'+id+'.js','dist/interfaces/'+id+'.d.ts','dist/src/interfaces/'+id+'.ts'])
    assert.ok(files.includes(file),name+' missing '+file)
  assert.ok(files.every(f=>/^(?:package\.json|example\.json|README\.md|CHANGELOG\.md|test\.mjs|dist\/(?:LICENSE|(?:src\/)?(?:interfaces\/|hmv\/)?[\w-]+(?:\.d)?\.[jt]s))$/.test(f)),name)
  assert.ok(readFileSync(join(dir,'CHANGELOG.md'),'utf8').includes('## '+version+' '))

  // Install only declared runtime dependencies from the locked root install.
  // --install-links copies them instead of resolving through the checkout.
  writeFileSync(join(cwd,'package.json'),'{"private":true,"type":"module"}')
  const deps=Object.entries(dependencies).map(([dep,range])=>{
    assert.ok(['zod','yaml'].includes(dep))
    assert.equal(range,json('package.json').dependencies[dep])
    return realpathSync(join('node_modules',dep))
  })
  run(cwd,'npm','install','--offline','--ignore-scripts','--install-links','--no-fund','--no-audit','./'+archive,...deps)
  const installed=join(cwd,'node_modules',name)
  assert.equal(json(join(installed,'example.json')).synthetic,true)
  const readme=readFileSync(join(installed,'README.md'),'utf8')
  const example=readme.match(/```js\n([\s\S]*?)\n```/)?.[1]
  assert.ok(example,name+' needs an executable example')
  writeFileSync(join(cwd,'example.mjs'),example)
  run(cwd,process.execPath,'example.mjs')
  copyFileSync(join(installed,'test.mjs'),join(cwd,'test.mjs'))
  const tap=run(cwd,process.execPath,'--test','--test-reporter=tap','test.mjs')
  const counts=Object.fromEntries([...tap.matchAll(/^# (tests|pass|fail|skipped|cancelled|todo) (\d+)$/gm)]
    .map(([,key,n])=>[key,Number(n)]))
  assert.ok(counts.tests>=2 && counts.tests===counts.pass &&
    ['fail','skipped','cancelled','todo'].every(k=>counts[k]===0),tap)
  const cases=[...tap.matchAll(/^ok \d+ - (.+)$/gm)].map(([,title])=>title)
  assert.equal(cases.length,counts.tests,'Prüffallliste unvollständig')
  const profile=run(cwd,process.execPath,'--input-type=module','-e',"import {profile} from '"+name+"'; console.log(profile)").trim()
  writeFileSync(join(cwd,'consumer.mts'),"import {profile} from '"+name+"'\nexport const id:string=profile\n")
  const sha256=createHash('sha256').update(readFileSync(join(cwd,archive))).digest('hex')
  console.log(name,version,profile,counts.pass,'Prüffälle bestanden')
  return {name,version,description,profile,archive,sha256,tests:counts.pass,cases,status:'passed',certification:'not-assessed'}
}

try {
  const ids=selected?[selected]:names
  const packages=ids.map(verify)
  run(temp,process.execPath,resolve('node_modules/typescript/bin/tsc'),'--strict','--noEmit',
    '--module','nodenext','--target','es2022',...ids.map(id=>id+'/consumer.mts'))
  mkdirSync(output,{recursive:true})
  for(const [i,pkg] of packages.entries()) copyFileSync(join(temp,ids[i],pkg.archive),join(output,pkg.archive))
  writeFileSync(join(output,'status.json'),JSON.stringify({
    format:'openhealth-interfaces/1',checkedAt:new Date().toISOString(),synthetic:true,packages,
  },null,2)+'\n')
} catch(error) {
  if(error.stdout) console.error(error.stdout)
  throw error
} finally {
  rmSync(temp,{recursive:true,force:true})
}
