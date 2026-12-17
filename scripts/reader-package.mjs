// SPDX-License-Identifier: AGPL-3.0-only
// Only include explicitly listed sources, never local configuration, server keys or test databases.
import {mkdirSync,readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readerUiSources,readerLicenses} from './reader-ui.mjs'
import {standalone} from '../web/portfolio/build.ts'

const sha=raw=>createHash('sha256').update(raw).digest('hex')
export async function buildKit(title,include) {
  const version=JSON.parse(readFileSync('package.json','utf8')).version
  const project='OpenHealth-'+title+'-'+version
  const out=resolve(process.argv[2]||'output',project+'.zip')
  const temp=mkdtempSync(join(tmpdir(),'oh-personal-')),root=join(temp,project)
  const files={}
  function put(path,data) {
    mkdirSync(dirname(join(root,path)),{recursive:true})
    const bytes=typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data,null,2)+'\n'
    writeFileSync(join(root,path),bytes,{flag:'wx'})
    files[path]=sha(bytes)
  }
  try{
    await include({version,put,files,root,temp})
    put('unterlagen.html',await standalone('web'))
    put('LICENSE',readFileSync('LICENSE'))
    for(const path of [...readerUiSources,'web/src/components/ui/native-select.tsx','web/src/components/ui/textarea.tsx',
      ...(files['entlassung.html']?['web/src/components/ui/dialog.tsx']:[]),
      'shared/portfolio.ts','shared/portfolio-format.ts','shared/portfolio-lock.ts','shared/portfolio-copy.ts',
      'shared/home-network.ts','shared/home-diary.ts','shared/home-intelligence.ts','shared/home-conversation.ts',
      'shared/household.ts','shared/household-rules.ts','shared/household-office.ts','shared/household-rides.ts',
      'shared/household-screen.ts','shared/household-bridge.ts',
      'web/portfolio/Household.tsx','web/portfolio/HouseholdSettings.tsx','web/portfolio/household.css',
      'web/portfolio/Rides.tsx','web/portfolio/RideFields.tsx','web/portfolio/rides.css',
      'web/portfolio/main.tsx','web/portfolio/parts.tsx','web/portfolio/Timeline.tsx','web/portfolio/Delivery.tsx',
      'web/portfolio/Conversation.tsx','web/portfolio/Diary.tsx','web/portfolio/Intelligence.tsx','web/portfolio/Measurements.tsx',
      'web/portfolio/build.ts','web/portfolio/style.css','web/portfolio/diary.css','web/portfolio/conversation.css',
      'package-lock.json','package.json','tsconfig.json','web/portfolio-fixture.ts','scripts/reader-package.mjs'])
      put('Quellen/'+path,readFileSync(path))
    put('Quellen/build.mjs',"import {standalone} from './web/portfolio/build.ts'\n"+
      "import {writeFileSync} from 'node:fs'\nwriteFileSync('unterlagen.html',await standalone('web'))\n"+
      (files['entlassung.html']?"writeFileSync('entlassung.html',await standalone('web','discharge'))\n":'')+
      (files['uebersicht.html']?"writeFileSync('uebersicht.html',await standalone('web','personal'))\n":'')+
      (files['anzeige.html']?"writeFileSync('anzeige.html',await standalone('web','screen'))\n":'')+
      (files['begleitung.html']?"writeFileSync('begleitung.html',await standalone('web','companion'))\n":'')+
      (files['testpraxis.html']?"writeFileSync('testpraxis.html',await standalone('web','practice'))\n":''))
    put('Quellen/README.txt','Nur für den Neubau der HTML-Dateien mit Node.js 24 im Ordner Quellen\nnpm ci\nnode --import tsx build.mjs\n')
    for(const pkg of readerLicenses)
      put('Lizenzen/'+pkg+'.txt',readFileSync('node_modules/'+pkg+(pkg==='clsx'?'/license':'/LICENSE')))
    put('SHA256SUMS',Object.entries(files).map(([name,sum])=>sum+'  '+name+'\n').join(''))
    mkdirSync(dirname(out),{recursive:true})
    const bundle=join(temp,'bundle.zip')
    execFileSync('python3',['-B','-m','zipfile','-c',bundle,project],{cwd:temp})
    const bytes=readFileSync(bundle)
    writeFileSync(out,bytes,{flag:'wx'})
    console.log(project+' · '+Object.keys(files).length+' Dateien · SHA-256 '+sha(bytes))
  } finally {rmSync(temp,{recursive:true,force:true})}
}
