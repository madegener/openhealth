import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {build} from 'esbuild'
import {build as buildStyles} from 'vite'
import tailwindcss from '@tailwindcss/vite'

export async function offlineLab(title,destination,contents) {
  // Keep the self-contained page on the same prefixed Tailwind theme as the app.
  const {output}=await buildStyles({
    configFile:false, publicDir:false, logLevel:'error', plugins:[tailwindcss()],
    build:{write:false, rollupOptions:{input:'web/src/tailwind.css'}},
  })
  const utilities=output.find(asset=>asset.fileName.endsWith('.css')).source
  const result=await build({
    stdin:{contents, resolveDir:process.cwd(),loader:'tsx'},
    bundle:true,write:false,outfile:'lab.js',format:'iife',jsx:'automatic',minify:true,target:'es2022',
    loader:{'.woff2':'dataurl'},define:{'process.env.NODE_ENV':'"production"'}
  })
  const script=result.outputFiles.find(f=>f.path.endsWith('.js')).text.replace(/<\/script/gi,'<\\/script')
  const css=utilities+'\n'+result.outputFiles.find(f=>f.path.endsWith('.css')).text
  const sha=createHash('sha256').update(script).digest('base64')
  const page='<!doctype html><html lang="de"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-'+sha+
    '\'; style-src \'unsafe-inline\'; font-src data:; form-action \'none\'; base-uri \'none\'">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>OpenHealth · '+title+'</title>'+
    '<style>'+css+' body{overflow:auto;background:#f4f6fb}#lab{background:white;max-width:980px;padding:clamp(16px,4vw,36px);margin:2vh auto;border-radius:16px}</style>'+
    '</head><body><main id="lab"></main><script>'+script+'</script></body></html>'
  writeFileSync(destination,page)
  console.log('Offline öffnen · '+destination)
}
