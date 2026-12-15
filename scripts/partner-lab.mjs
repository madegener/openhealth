// SPDX-License-Identifier: AGPL-3.0-only
import {z} from 'zod'
import {Failure} from './partner-lab-io.mjs'
import {quarterLab} from './partner-lab-ebm.mjs'
import {exchangeLab} from './partner-lab-ti.mjs'

try {
  const [lab,command,...args]=process.argv.slice(2)
  if(lab!=='ebm' && lab!=='ti') throw new Failure('Prüfbereich ebm oder ti wählen. Siehe docs/partnerlabor.md.')
  const result=lab==='ebm'?quarterLab(command,args):exchangeLab(command,args)
  console.log(JSON.stringify(result,null,2))
  if(lab==='ebm' && command==='check' && result.issues.length) process.exitCode=2
} catch(e) {
  console.error(e instanceof Failure?e.message:e instanceof z.ZodError?'Nur gültige synthetische Laborangaben verwenden.':
    e.code==='EEXIST'?'Ziel existiert bereits oder der Testvorgang wird bearbeitet.':
      'Datei, Testschlüssel oder Optionen prüfen. Siehe docs/partnerlabor.md.')
  process.exitCode=1
}
