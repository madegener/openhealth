import {mkdirSync} from 'node:fs'
import {offlineLab} from './offline-lab.mjs'

mkdirSync('output/deutschland',{recursive:true})
await offlineLab('Prüfmappe Deutschland','output/deutschland/Pruefmappe.html',
  'import {createRoot} from "react-dom/client";import GermanyLab from "./web/src/GermanyLab";'+
  'import "./web/src/styles.css";import "./web/src/practice.css";import "./web/src/studio.css";'+
  'createRoot(document.getElementById("lab")).render(<div className="studio"><GermanyLab/></div>);')
