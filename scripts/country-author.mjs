// SPDX-License-Identifier: AGPL-3.0-only
// Node 24, no imports from the project. Set COUNTRY_SDK to an unpacked SDK
// to run this outside the source tree. No reference profile is an author input.
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {test} from 'node:test'

const versions=['1.0.0','1.1.0','1.1.1']
const filename=v=>'xz-'+v+'.json'
const body=value=>JSON.stringify(value,null,2)+'\n'
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')

// This branch runs in an empty working directory. Node grants read access
// to this source alone, and write access only to the new output directory.
function author(){
  assert.ok(process.permission)
  assert.equal(process.permission.has('fs.read',process.cwd()),false)
  const rows=[
    ['1.0.0','Prüftafel XZ 2026 · Zeile 1','2026-01-01','2027-01-15','XZ-1'],
    ['1.1.0','Prüftafel XZ 2027 · Zeile 2','2027-01-15',null,'XZ-2'],
  ]
  const checks=[
    ['2026-01-01','1.0.0','XZ-1'],
    ['2027-01-10','1.0.0','XZ-1'],
    ['2027-01-14','1.0.0','XZ-1'],
    ['2027-01-15','1.1.0','XZ-2'],
    ['2027-01-20','1.1.0','XZ-2'],
  ]
  const island={
    format:'openhealth-country-v1',apiVersion:1,synthetic:true,license:'AGPL-3.0-only',
    permissions:[],dependencies:[],id:'country-xz',country:'XZ',name:'Insel Auen',
  }
  for(const [index,version] of versions.entries()){
    const patch=index===2
    const data={...island,version,
      labels:{
        de:{receipt:'Sitzungsnachweis',regionalId:patch?'Inselkennung':'Kennung'},
        en:{receipt:'Session record',regionalId:patch?'Island ID':'ID'},
      },
      prefix:'XZ',timeZone:'Atlantic/Reykjavik',dateFormat:'YYYY-MM-DD',decimal:'.',addressFormat:'house-first',
      maintenance:{team:patch?'Team C':'Team B',contact:patch?'team-c@landesprobe.invalid':'team-b@landesprobe.invalid',
        until:'2028-12-31'},
      rules:rows.slice(0,index?2:1).map(([v,source,from,until,code])=>({id:'xz-session',version:v,source,from,until,code})),
      tests:checks.slice(0,index?5:3).map(([day,v,code])=>({day,version:v,code})),
    }
    writeFileSync(filename(version),body(data),{flag:'wx'})
  }
}

if(process.argv[2]==='--author')author()
else test('Landesmodul · drei Insel-Fassungen ohne Zugriff auf Beispiele oder Praxis erstellen und im SDK vergleichen',t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'oh-auen-')))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const sdk=process.env.COUNTRY_SDK?realpathSync(resolve(process.env.COUNTRY_SDK)):join(root,'sdk')
  if(!process.env.COUNTRY_SDK){
    const builder=fileURLToPath(new URL('./sdk-kit.mjs',import.meta.url))
    execFileSync(process.execPath,[builder,sdk])
  }
  const cwd=join(root,'Insel Auen')
  mkdirSync(cwd)
  const runtime=join(root,'Werkzeug')
  mkdirSync(join(runtime,'modules'),{recursive:true})
  const cli=join(runtime,'sdk.cjs')
  copyFileSync(join(sdk,'sdk.cjs'),cli)
  const reference=join(sdk,'beispiele','country')
  const baseline=()=>[join(sdk,'sdk.cjs'),...versions.map(v=>join(reference,'de-'+v+'.json'))].map(path=>sha(readFileSync(path)))
  const original=baseline()
  const common=['--permission','--no-global-search-paths','--disallow-code-generation-from-strings']
  const script=fileURLToPath(import.meta.url)
  execFileSync(process.execPath,[...common,'--allow-fs-read='+script,'--allow-fs-write='+cwd,script,'--author'],
    {cwd,env:{}})
  // The verifier can now read the author's three outputs and the SDK runtime.
  // Reference files and SDK sources are outside this second process's grants.
  const check=(status,...files)=>{
    const result=spawnSync(process.execPath,[...common,'--allow-fs-read='+runtime,
      '--allow-fs-read='+cwd,cli,'country',...files],{cwd,env:{},encoding:'utf8'})
    assert.equal(result.status,status,result.stderr||result.stdout)
    return JSON.parse(status===0?result.stdout:result.stderr)
  }
  const sources=versions.map(filename)
  const reports=sources.map((file,i)=>i?check(0,sources[i-1],file):check(0,file))
  assert.deepEqual(reports.map(r=>r.version),versions)
  assert.deepEqual(reports.map(r=>r.checks.length),[3,5,5])
  assert.equal(reports[1].previous.teamChanged,false)
  assert.equal(reports[2].previous.teamChanged,true)
  assert.deepEqual(reports[2].checks,reports[1].checks)
  assert.deepEqual(reports[2].checks.slice(2,4).map(r=>r.code),['XZ-1','XZ-2'])
  const wrong=JSON.parse(readFileSync(join(cwd,sources[2]),'utf8'))
  wrong.rules[0].source='Neue Quelle für die alte Fassung'
  writeFileSync(join(cwd,'versuch.json'),body(wrong),{flag:'wx'})
  assert.match(check(1,sources[1],'versuch.json').error,/rückwirkend/)
  // Only here does the supervising process compare the finished XZ files.
  for(const [i,name] of sources.entries()){
    const bytes=readFileSync(join(cwd,name))
    assert.equal(reports[i].country,'XZ')
    assert.equal(reports[i].liveApproval,false)
    assert.equal(reports[i].sha256,sha(bytes))
    assert.deepEqual(bytes,readFileSync(join(reference,name)))
    t.diagnostic(name+' · '+reports[i].sha256)
  }
  assert.deepEqual(baseline(),original)
  assert.equal(sha(readFileSync(cli)),original[0])
})
