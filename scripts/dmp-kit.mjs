// Build an offline laboratory only in output/. No KBV payload enters the web or Docker build.
import {execFileSync} from 'node:child_process'
import {offlineLab} from './offline-lab.mjs'
import {readFileSync} from 'node:fs'
import {readProfiles} from '../shared/dmp.ts'

const args=process.argv.slice(2)
execFileSync(process.env.PYTHON || 'python3',['-B','scripts/dmp_data.py',...args],{stdio:'inherit'})
if(args.some(a=>['--check','--audit','--help','-h'].includes(a))) process.exit(0)
const bytes=new Uint8Array(readFileSync('output/dmp/laborprofile.json'))
await readProfiles(bytes.buffer)
await offlineLab('DMP &amp; eHKS','output/dmp/Prueflabor.html',
  'import "./web/src/validation";import {createRoot} from "react-dom/client";import DmpLab from "./web/src/DmpLab";'+
  'import "./web/src/styles.css";'+
  'createRoot(document.getElementById("lab")).render(<DmpLab initial={'+new TextDecoder().decode(bytes)+'}/>);')
