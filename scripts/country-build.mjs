// SPDX-License-Identifier: AGPL-3.0-only
// Direct comparison runs with Node and Python only, without loading a kit's code.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {execFileSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {appendFileSync,copyFileSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,rmSync,utimesSync} from 'node:fs'
import {homedir,tmpdir} from 'node:os'
import {delimiter,dirname,isAbsolute,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')

// Measure the actual payloads, not just the two checksum manifests. No extraction.
function inspect(path){
  const run=spawnSync('python3',['-I','-B','-c',String.raw`
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
import json,re,stat,sys,unicodedata

def check(ok,reason):
    if not ok: sys.exit(reason)

p=Path(sys.argv[1])
check(p.is_file() and p.stat().st_size<=32*1024*1024,'Paketgröße oder Dateipfad prüfen.')
raw=p.read_bytes()
with ZipFile(BytesIO(raw)) as z:
    rows=z.infolist()
    check(0<len(rows)<=2048 and sum(r.file_size for r in rows)<=64*1024*1024,'Unerwarteter Paketumfang.')
    root=rows[0].filename.split('/')[0]
    check(re.fullmatch(r'OpenHealth-Landesmodule-\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?',root),'Unbekanntes Paket.')
    seen=set()
    files={}
    manifest=None
    for item in rows:
        name=item.filename
        local=name[:-1] if name.endswith('/') else name
        parts=local.split('/')
        normalized=unicodedata.normalize('NFC',local).casefold()
        check(name==item.orig_filename and name.startswith(root+'/') and name.isprintable()
            and ':' not in name and '\\' not in name and normalized not in seen
            and all(k and not k.endswith((' ','.')) and k!='node_modules' for k in parts),'Doppelter oder unzulässiger Pfad.')
        seen.add(normalized)
        mode=stat.S_IFMT(item.external_attr>>16)
        check(mode in (0,stat.S_IFDIR if item.is_dir() else stat.S_IFREG),'Keine Verknüpfungen im Paket.')
        if item.is_dir():
            check(item.file_size==0,'Unerwarteter Ordnerinhalt.')
            continue
        path='/'.join(parts[1:])
        data=z.read(item)
        if path=='SHA256SUMS': manifest=data.decode('utf-8')
        else: files[path]=sha256(data).hexdigest()
    required={'landesmodule.html','LICENSE','docs/landesmodule.md','Quellen/package.json',
              'Quellen/package-lock.json','Quellen/scripts/country-kit.mjs'}
    for country in ('DE','XZ'):
        required.update(('Belege/'+country+'.json','Ergebnisse/'+country+'.ohvergleich'))
        required.update('Module/'+country+'-'+v+'.ohland' for v in ('1.0.0','1.1.0','1.1.1'))
    check(manifest and required<=files.keys(),'Unvollständiges Übungspaket.')
    expected={}
    for line in manifest.splitlines():
        m=re.fullmatch(r'([a-f0-9]{64})  (.+)',line)
        check(m and m[2] not in expected,'Ungültige oder doppelte Zeile in SHA256SUMS.')
        expected[m[2]]=m[1]
    check(files==expected,'Prüfsumme oder Dateiliste stimmt nicht.')
    print(json.dumps(dict(root=root,files=files,sha256=sha256(raw).hexdigest())))
`,resolve(path)],{encoding:'utf8'})
  if(run.error)throw run.error
  if(run.status!==0)throw Error(run.stderr.trim().split('\n').pop()||'Paketprüfung abgebrochen.')
  return JSON.parse(run.stdout)
}

export function compareKits(a,b){
  const left=inspect(a),right=inspect(b)
  if(left.root!==right.root)throw Error('Paketversionen stimmen nicht überein.')
  const names=new Set([...Object.keys(left.files),...Object.keys(right.files)])
  const different=[...names].filter(name=>left.files[name]!==right.files[name])
  if(different.length)throw Error('Abweichender Inhalt in '+different.slice(0,8).join(', '))
  if(left.sha256!==right.sha256||!readFileSync(a).equals(readFileSync(b)))
    throw Error('Gleiche Nutzdateien, abweichende Prüfliste oder ZIP-Metadaten.')
  return {files:left.files,first:left.sha256,second:right.sha256}
}

function sourcePath(root,name){
  assert.ok(!isAbsolute(name)&&!name.includes('\\'))
  let path=root
  for(const part of name.split('/')){
    assert.ok(part&&!part.startsWith('.')&&part!=='node_modules')
    path=join(path,part)
    assert.ok(!lstatSync(path).isSymbolicLink(),name)
  }
  assert.ok(lstatSync(path).isFile(),name)
  return path
}

async function reproduce(t){
  const {sources}=await import('./country-kit.mjs')
  const root=process.cwd()
  const names=sources()
  const snapshot=new Map(names.map(file=>[file,hash(sourcePath(root,file))]))
  assert.equal(snapshot.size,names.length)
  for(const path of ['scripts/country-kit.mjs','package.json','package-lock.json'])assert.ok(snapshot.has(path),path)
  const {version}=JSON.parse(readFileSync('package.json','utf8'))
  const archive='OpenHealth-Landesmodule-'+version+'.zip'
  const tmp=mkdtempSync(join(tmpdir(),'oh-country-'))
  t.after(()=>rmSync(tmp,{recursive:true,force:true}))
  const check=folder=>{
    for(const [name,sha] of snapshot)assert.equal(hash(sourcePath(folder,name)),sha,name)
  }

  function build(label,tz,locale,mtime){
    const base=join(tmp,label),work=join(base,'source'),home=join(base,'home')
    mkdirSync(home,{recursive:true})
    for(const file of names){
      const dest=join(work,file)
      mkdirSync(dirname(dest),{recursive:true})
      copyFileSync(sourcePath(root,file),dest)
      utimesSync(dest,mtime,mtime)
    }
    check(work)
    // Only the pre-filled npm cache is shared. In particular do not inherit
    // credentials, NODE_PATH, the original npm script path or any app settings.
    const env={PATH:process.env.PATH.split(delimiter).filter(s=>isAbsolute(s)&&!s.includes('node_modules')).join(delimiter),
      TZ:tz,LANG:locale,LC_ALL:locale,HOME:home,TMPDIR:base,TEMP:base,TMP:base,
      npm_config_cache:process.env.npm_config_cache||join(homedir(),'.npm'),npm_config_logs_dir:join(base,'npm-logs'),
      npm_config_update_notifier:'false'}
    const run=(program,args)=>execFileSync(program,args,{cwd:work,env,encoding:'utf8',timeout:120000})
    const python=run('python3',['-I','-B','-c','import sys,zlib; print(sys.version.split()[0], "· zlib", zlib.ZLIB_RUNTIME_VERSION)'])
    t.diagnostic(label+' · '+tz+' · '+locale+' · Node '+process.version+' · npm '+
      run('npm',['--version']).trim()+' · Python '+python.trim())
    run('npm',['ci','--offline','--no-fund','--no-audit'])
    const pack=folder=>{
      const target=join(base,folder)
      run(process.execPath,['--import','tsx','scripts/country-kit.mjs',target])
      return join(target,archive)
    }
    const path=pack('out')
    check(work)
    return {path,work,pack}
  }
  const first=build('A','Europe/Berlin','de_DE.UTF-8',1600000000)
  const second=build('Team B mit langem Pfad','Pacific/Honolulu','en_US.UTF-8',1777777777)
  const result=compareKits(first.path,second.path)
  t.diagnostic('A · SHA-256 '+result.first)
  t.diagnostic('B · SHA-256 '+result.second)
  t.diagnostic(Object.keys(result.files).length+' geprüfte Nutzdateien · '+names.length+' Quelldateien')
  for(const [file,sha] of snapshot)assert.equal(result.files['Quellen/'+file],sha,file)

  // A third, internally consistent build has one altered input and new hashes.
  // A valid checksum manifest alone must never pass the comparison.
  const changed='docs/landesmodule-paketbau.md'
  appendFileSync(sourcePath(second.work,changed),'\nTestabweichung\n')
  const modified=second.pack('changed')
  assert.throws(()=>compareKits(first.path,modified),/Abweichender Inhalt .*landesmodule-paketbau/)
  // Distinguish stale checksums from a metadata-only change. The latter is
  // still a failure for this kit, even if all of its payloads are identical.
  const stale=join(tmp,'stale.zip'),metadata=join(tmp,'metadata.zip')
  execFileSync('python3',['-I','-B','-c',[
    'from zipfile import ZipFile',
    'import sys,shutil',
    'with ZipFile(sys.argv[1]) as source, ZipFile(sys.argv[2],"x") as z:',
    '    for row in source.infolist():',
    '        b=source.read(row)',
    '        z.writestr(row,b+b" " if row.filename.endswith("/landesmodule.html") else b)',
    'shutil.copyfile(sys.argv[1],sys.argv[3])',
    'with ZipFile(sys.argv[3],"a") as z: z.comment=b"changed"',
  ].join('\n'),first.path,stale,metadata])
  assert.throws(()=>compareKits(first.path,stale),/Prüfsumme oder Dateiliste/)
  assert.throws(()=>compareKits(first.path,metadata),/ZIP-Metadaten/)
  t.diagnostic('Geänderte Quelle, veraltete Prüfsumme und ZIP-Kommentar einzeln abgewiesen.')
  check(root)
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.length===2){
    test('9.5 · Zwei Offline-Bauten und ein abweichender Kontrollbau',{timeout:360000},reproduce)
  }else{
    try{
      if(process.argv.length!==4)throw Error('node scripts/country-build.mjs <erstes.zip> <zweites.zip>')
      const {files,first,second}=compareKits(...process.argv.slice(2))
      console.log('A · SHA-256 '+first+'\nB · SHA-256 '+second+'\n'+Object.keys(files).length+' Nutzdateien geprüft, Archive bytegleich.')
    }catch(error){
      console.error('Vergleich abgebrochen. '+error.message)
      process.exitCode=1
    }
  }
}
