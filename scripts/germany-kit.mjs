import {mkdirSync,writeFileSync} from 'node:fs'
import {tsImport} from 'tsx/esm/api'
import {offlineLab} from './offline-lab.mjs'

const {requests}=await tsImport('../web/src/germany-requests.ts',import.meta.url)
const {blankFolder,scenario,preflight,restore}=await tsImport('../shared/germany-lab.ts',import.meta.url)
const {reviewPoints}=await tsImport('../shared/germany-review.ts',import.meta.url)
const dir='output/deutschland'
mkdirSync(dir+'/Entwuerfe',{recursive:true})
const sample=restore(JSON.stringify(scenario()))
const template=blankFolder()
for(const id of reviewPoints){
  if(preflight(sample,id).issues.length)throw Error('Beispiel unvollständig · '+id)
  for(const {name,text} of requests(template,id)){
    writeFileSync(dir+'/Entwuerfe/'+name+'.txt',text)
  }
}
writeFileSync(dir+'/Beispiel-acht.json',JSON.stringify(sample,null,2)+'\n')
await offlineLab('Prüfmappe Deutschland','output/deutschland/Pruefmappe.html',
  'import {createRoot} from "react-dom/client";import GermanyLab from "./web/src/GermanyLab";'+
  'import "./web/src/styles.css";import "./web/src/practice.css";import "./web/src/studio.css";'+
  'createRoot(document.getElementById("lab")).render(<div className="studio"><GermanyLab/></div>);')
