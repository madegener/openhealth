// SPDX-License-Identifier: AGPL-3.0-only
// Only used by the synthetic exercise and tests. Never call the installation.
import {portfolioExample} from './portfolio-fixture.js'
import {addCopy,emptyFolder} from '../shared/portfolio.js'
import {exampleDiary} from '../shared/home-diary.js'
import {newQuestion} from '../shared/home-conversation.js'

export const sampleQuestion='Wie kann ich meine Übungen besser in den Arbeitstag integrieren?'
export const password='Maja-Testmappe-7'
export function weekExample(){
  const {appointment,old,report,other,plan}=portfolioExample()
  let folder=emptyFolder()
  for(const copy of [appointment,old,report,other,plan])folder=addCopy(folder,copy,copy.fingerprint)
  folder.diary=exampleDiary({old:old.item.id,plan:plan.item.id})
  folder.conversation.questions=[sampleQuestion,'Wo bewahre ich meine Übungskarten auf?',
    'Wann kann ich meine Schwester um Hilfe bitten?'].map(newQuestion)
  return folder
}
