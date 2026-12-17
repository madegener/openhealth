// SPDX-License-Identifier: AGPL-3.0-only
// Build only from the public exercise inputs. Never load .env, a practice
// installation, a local signing key or the current date.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync,mkdtempSync,rmSync,lstatSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {readerUiSources,readerLicenses} from './reader-ui.mjs'
import {standalone} from '../web/portfolio/build.ts'
import {catalogue} from '../web/country-data.ts'
import {compareReceipts,issueReceipt,referenceSeries,resultFor} from '../shared/country-lab.ts'

const docs=['landesmodule','landesmodul-sdk','landesmodule-paketbau']
const countries=['DE','XZ']
const versions=['1.0.0','1.1.0','1.1.1']
export function sources(){
  return [...readerUiSources,'package.json','package-lock.json','LICENSE','tsconfig.json',
    'shared/portfolio-copy.ts','shared/portfolio-format.ts','shared/country-profile.ts','shared/country-lab.ts',
    'shared/country-practice.ts','shared/country-release.ts','web/country-data.ts',
    'web/country-profile.test.ts','web/country-lab.test.ts','web/portfolio/build.ts',
    'web/portfolio/country.tsx','web/portfolio/CountryDetails.tsx','web/portfolio/country.css',
    'scripts/country-browser.mjs','scripts/country-sign-examples.mjs','scripts/country-build.mjs',
    'scripts/country-author.mjs','scripts/country-kit.mjs','docs/examples/country-approval.json',
    'docs/examples/country/country.schema.json',...docs.map(d=>'docs/'+d+'.md'),
    ...countries.flatMap(c=>versions.map(v=>'docs/examples/country/'+c.toLowerCase()+'-'+v+'.json'))]
}
const sha=b=>createHash('sha256').update(b).digest('hex')
const pack=[
  'import sys,zipfile,stat',
  'from pathlib import Path',
  'root=Path(sys.argv[1])',
  'with zipfile.ZipFile(sys.argv[2],"x",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:',
  ' for file in sorted(p for p in root.rglob("*") if p.is_file()):',
  '  info=zipfile.ZipInfo(root.name+"/"+file.relative_to(root).as_posix(),(1980,1,1,0,0,0))',
  '  info.create_system=3',
  '  info.external_attr=(stat.S_IFREG|0o644)<<16',
  '  z.writestr(info,file.read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)',
].join('\n')
export async function buildCountryKit(output){
  const version=JSON.parse(readFileSync('package.json','utf8')).version
  const name='OpenHealth-Landesmodule-'+version
  const temp=mkdtempSync(join(tmpdir(),'oh-country-'))
  const root=join(temp,name),files=new Map()
  function put(path,data){
    const value=typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data,null,2)+'\n'
    mkdirSync(dirname(join(root,path)),{recursive:true})
    writeFileSync(join(root,path),value,{flag:'wx'})
    files.set(path,sha(value))
  }
  try{
    const all=await catalogue(),rows=referenceSeries()
    compareReceipts(issueReceipt(all.DE[1].profile,rows),issueReceipt(all.XZ[1].profile,rows))
    for(const c of countries){
      for(const entry of all[c])put('Module/'+c+'-'+entry.profile.version+'.ohland',entry.data)
      const p=all[c][1].profile
      put('Ergebnisse/'+c+'.ohvergleich',resultFor(p,rows))
      put('Belege/'+c+'.json',issueReceipt(p,rows))
    }
    put('landesmodule.html',await standalone('web','country'))
    put('Zuerst lesen.txt',[
      'OpenHealth '+version+' · Eine Serie in zwei Landesprofilen',
      '',
      '1. ZIP entpacken und landesmodule.html im Browser öffnen. Kein Konto nötig.',
      '2. Deutschland wählen, Serie planen, absagen und Ersatz einplanen.',
      '3. Drei Sitzungen bestätigen. Die Regelfassung 1.1.0 prüfen und freigeben.',
      '   Die drei weiteren Termine bestätigen und den Testbeleg erstellen.',
      '4. Unter Vergleich die Datei Ergebnisse/XZ.ohvergleich prüfen. Oder die',
      '   Serie in einem zweiten Fenster mit Insel Auen selbst wiederholen.',
      '5. Auf der Insel unter Pflegewechsel die Übergabe an Team C prüfen.',
      '   Anschließend zur Vorversion zurückkehren. Die Belege bleiben erhalten.',
      '',
      'Nur erfundene Daten. Keine Abrechnung. Alle Übungsdateien sind lesbar.',
      'Nur die Landesmodule tragen Signaturen für diese lokale Übung.',
      'Die Anleitung liegt unter docs/landesmodule.md. Das SDK ist separat erhältlich.',
      'Neubau in Quellen mit Node.js 24 und Python 3 nach npm ci über',
      'npm run landesmodule:paket. Keine neuen Schlüssel erzeugen.',
    ].join('\n')+'\n')
    for(const path of sources()){
      if(!lstatSync(path).isFile())throw Error('Keine reguläre Quelldatei: '+path)
      put('Quellen/'+path,readFileSync(path))
    }
    for(const doc of docs){
      const path='docs/'+doc+'.md'
      const raw=readFileSync(path,'utf8').replace(/\[([^\]]+)\]\(([^)]+)\)/g,(link,label,target)=>
        docs.includes(target.split('.md')[0])||target.startsWith('#')?link:label)
      put(path,raw)
    }
    put('LICENSE',readFileSync('LICENSE'))
    for(const pkg of readerLicenses)
      put('Lizenzen/'+pkg+'.txt',readFileSync('node_modules/'+pkg+(pkg==='clsx'?'/license':'/LICENSE')))
    put('SHA256SUMS',[...files.keys()].sort().map(key=>files.get(key)+'  '+key+'\n').join(''))
    const bundle=join(temp,'package.zip')
    execFileSync('python3',['-B','-c',pack,root,bundle])
    const bytes=readFileSync(bundle)
    mkdirSync(output,{recursive:true})
    writeFileSync(join(output,name+'.zip'),bytes,{flag:'wx'})
    console.log(name+' · '+files.size+' Dateien · SHA-256 '+sha(bytes))
  }finally{rmSync(temp,{force:true,recursive:true})}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await buildCountryKit(resolve(process.argv[2]||'output'))
