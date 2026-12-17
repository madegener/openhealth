// SPDX-License-Identifier: AGPL-3.0-only
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import type {Plugin} from 'vite'

// Only embed styles for features included in each self-contained HTML file.
const styles = {
  main: ['style','diary','conversation','rides','household'],
  practice: ['style'],
  companion: ['style','rides'],
  screen: ['style','household'],
  personal: ['style','discharge-personal'],
  discharge: ['style','discharge','discharge-evidence'],
  country: ['country'],
}

export async function standalone(root:string,entry:keyof typeof styles='main') {
  const bundle=await build({entryPoints:[join(root,'portfolio',entry+'.tsx')],bundle:true,
    write:false,format:'iife',jsx:'automatic',minify:true,target:'es2022',legalComments:'inline',
    define:{'process.env.NODE_ENV':'"production"'}})
  const script=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
  const digest=createHash('sha256').update(script).digest('base64')
  const css=styles[entry].map(name=>readFileSync(join(root,'portfolio',name+'.css'),'utf8')).join('\n')
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${({main:'Meine Unterlagen',practice:'Testpraxis',companion:'Begleitung',screen:'Anzeige',personal:'Meine Entlassung',discharge:'Entlassungsprobe',country:'Landesmodule'})[entry]} · OpenHealth</title><style>${css}</style></head>
<body><main id="reader"><p>Diese Datei auf dem eigenen Gerät speichern und im Browser öffnen.</p></main>
<script>${script}</script></body></html>`
}
const readers=[['unterlagen.html','main'],['begleitung.html','companion'],['anzeige.html','screen'],
  ['entlassung.html','discharge'],['uebersicht.html','personal'],['landesmodule.html','country']] as const
export function portfolioPlugin():Plugin {
  let root=''
  return {name:'personal-reader',configResolved(config){root=config.root},
    configureServer(server){
      for(const [name,entry] of readers)server.middlewares.use('/'+name,async (_req,res,next)=>{
        try {
          res.setHeader('Content-Type','text/html; charset=utf-8')
          res.setHeader('Content-Disposition','attachment; filename="'+name+'"')
          res.end(await standalone(root,entry))
        } catch(e){next(e)}
      })
    },
    async generateBundle(){
      for(const [fileName,entry] of readers)
        this.emitFile({type:'asset',fileName,source:await standalone(root,entry)})
    },
  }
}
