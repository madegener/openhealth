// SPDX-License-Identifier: AGPL-3.0-only
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import type {Plugin} from 'vite'

export async function standalone(root:string,entry:'main'|'practice'='main') {
  const bundle=await build({entryPoints:[join(root,'portfolio',entry+'.tsx')],bundle:true,
    write:false,format:'iife',jsx:'automatic',minify:true,target:'es2022',legalComments:'inline',
    define:{'process.env.NODE_ENV':'"production"'}})
  const script=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
  const digest=createHash('sha256').update(script).digest('base64')
  const css=['style','diary','conversation'].map(name=>readFileSync(join(root,'portfolio',name+'.css'),'utf8')).join('\n')
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${entry==='main'?'Meine Unterlagen':'Testpraxis'} · OpenHealth</title><style>${css}</style></head>
<body><main id="reader"><p>Diese Datei auf dem eigenen Gerät speichern und im Browser öffnen.</p></main>
<script>${script}</script></body></html>`
}
export function portfolioPlugin():Plugin {
  let root=''
  return {name:'personal-reader',configResolved(config){root=config.root},
    configureServer(server){
      server.middlewares.use('/unterlagen.html',async (_req,res,next)=>{
        try {
          res.setHeader('Content-Type','text/html; charset=utf-8')
          res.setHeader('Content-Disposition','attachment; filename="unterlagen.html"')
          res.end(await standalone(root))
        } catch(e){next(e)}
      })
    },
    async generateBundle(){
      this.emitFile({type:'asset',fileName:'unterlagen.html',source:await standalone(root)})
    },
  }
}
