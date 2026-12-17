// Build an offline laboratory only in output/. No KBV payload enters the web or Docker build.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {build} from 'esbuild'
import {readProfiles} from '../shared/dmp.ts'

const args=process.argv.slice(2)
execFileSync(process.env.PYTHON || 'python3',['-B','scripts/dmp_data.py',...args],{stdio:'inherit'})
if(args.some(a=>['--check','--audit','--help','-h'].includes(a))) process.exit(0)
const bytes=new Uint8Array(readFileSync('output/dmp/laborprofile.json'))
await readProfiles(bytes.buffer)
const result=await build({
  stdin:{contents:
    'import "./web/src/validation";import {createRoot} from "react-dom/client";import DmpLab from "./web/src/DmpLab";'+
    'import "./web/src/styles.css";'+
    'createRoot(document.getElementById("lab")).render(<DmpLab initial={'+new TextDecoder().decode(bytes)+'}/>);',
    resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,write:false,outfile:'lab.js',format:'iife',jsx:'automatic',minify:true,target:'es2022',
  loader:{'.woff2':'dataurl'},define:{'process.env.NODE_ENV':'"production"'}
})
const script=result.outputFiles.find(f=>f.path.endsWith('.js')).text.replace(/<\/script/gi,'<\\/script')
const css=result.outputFiles.find(f=>f.path.endsWith('.css')).text
const sha=createHash('sha256').update(script).digest('base64')
const page='<!doctype html><html lang="de"><head><meta charset="utf-8">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-'+sha+
  '\'; style-src \'unsafe-inline\'; font-src data:; form-action \'none\'; base-uri \'none\'">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1"><title>OpenHealth · DMP &amp; eHKS</title>'+
  '<style>'+css+' body{overflow:auto;background:#f4f6fb}#lab{background:white;max-width:980px;padding:clamp(16px,4vw,36px);margin:2vh auto;border-radius:16px}</style>'+
  '</head><body><main id="lab"></main><script>'+script+'</script></body></html>'
writeFileSync('output/dmp/Prueflabor.html',page)
console.log('Offline öffnen · output/dmp/Prueflabor.html')
