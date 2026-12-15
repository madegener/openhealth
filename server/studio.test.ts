import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {withRequirements} from '../shared/access.js'
import {checkStudio,studioExample,studioFiles,studioManifest,studioProject,studioRevision} from '../shared/studio.js'
import {declaredPermissions} from './access.js'
import {reviewUpdate} from './modules/reservation-update.js'

const example=JSON.parse(readFileSync('docs/examples/gruppenangebot/manifest.json','utf8'))

test('Studio · bearbeitbares Projekt aus der Offline-Werkstatt, Rollentrennung und erneute Prüfung aller Schritte',()=>{
  const first=checkStudio(studioProject())
  const files=studioFiles(first)
  const restored=checkStudio(JSON.parse(files['studio.json']))
  assert.deepEqual(restored,first)
  assert.deepEqual(JSON.parse(files['manifest.json']),example)
  assert.deepEqual(JSON.parse(files['probe.json']),first.data.probe)
  assert.deepEqual(JSON.parse(files['lesson.json']),first.data.lesson)
  assert.deepEqual(JSON.parse(files['pruefung.json']),first.report)
  assert.deepEqual(JSON.parse(files['rechte.json']),first.rights)
  assert.match(files['Anleitung.txt'],/Team C · Vertretung/)
  assert.match(files['Anleitung.txt'],/node sdk.cjs probe gruppenangebot/)
  assert.deepEqual(first.rights.Empfang,['core.patients.read','gruppenangebot.booking.read','gruppenangebot.booking.write'])
  assert.ok(!first.rights.Behandlung.includes('gruppenangebot.booking.write'))
  assert.ok(first.rights.Behandlung.includes('gruppenangebot.feedback.write'))
  const permissions=declaredPermissions([{...first.manifest,active:true,installed:true}])
  for(const ids of Object.values(first.rights)) {
    assert.ok(ids.every(id=>permissions.some(p=>p.id===id)))
    assert.deepEqual(withRequirements(ids,permissions),[...ids].sort())
  }
})

test('Studio · lokale Plätze, Zuständigkeiten und Versionsfolge von der Quelle bis zur Updateprüfung',()=>{
  const local=studioManifest({...studioExample,capacity:4,waitlist:false})
  const next=studioRevision(studioExample)
  const extras=[{id:'support',label:'Hilfsmittel'}]
  const checked=checkStudio(studioProject({...next,author:'Team C',maintenance:'Team C',extras,
    receptionWrites:false,treatmentWrites:false}))
  assert.equal(checked.manifest.version,'1.1.0')
  assert.deepEqual(checked.manifest.publication?.changes.slice(1),local.publication?.changes)
  assert.deepEqual(checked.manifest.forms[1].fields.at(-1),{...extras[0],required:false,type:'text'})
  assert.ok(Object.values(checked.rights).flat().every(id=>!id.endsWith('.write')))
  assert.ok(checked.manifest.permissions.includes('entries:write'))
  const preview=reviewUpdate(local,checked.manifest)
  assert.ok(!preview.blocked)
  assert.deepEqual(preview.addedFields,['Hilfsmittel'])
  assert.equal(preview.capacity,4)
  assert.equal(preview.waitlist,false)
  assert.equal(checked.manifest.reservations?.capacity,6)
  assert.ok(reviewUpdate(local,studioManifest({...next,notesLabel:'Andere Bedeutung'})).blocked)
  assert.ok(reviewUpdate(checked.manifest,studioManifest(studioRevision(next))).blocked)
})

test('Studio · keine fremden Rechte, Ausführungsanweisungen, widersprüchlichen Tests oder manipulierten Prüfergebnisse',()=>{
  const draft=studioProject()
  for(const patch of [
    {synthetic:false},{format:'other'},{approved:true},{report:{steps:[]}},{rights:{Empfang:['core.records.read']}},
    {lesson:{...draft.lesson,synthetic:false}},{probe:{...draft.probe,capacity:4}},
  ]) assert.throws(()=>checkStudio({...draft,...patch}))
  for(const patch of [
    {id:'core'},{capacity:101},{waitlist:1},{script:'unused'},{dependencies:[]},{version:'1'},
    {extras:[{id:'notes',label:'Zusatz'}]},{extras:[{id:'extra',label:'Buchung'}]},
    {extras:[{id:'extra',label:'Zusatz',required:true}]},{notesLabel:'  '},
    {author:'Team\u202eC'},{origin:''},{deputy:' '},{instructions:''},
  ]) assert.throws(()=>checkStudio({...draft,source:{...draft.source,...patch}}))
  const other=structuredClone(draft)
  other.probe.steps[0].expect=['Gebucht','Gebucht']
  assert.throws(()=>checkStudio(other),/Ergebnis weicht ab/)
  assert.deepEqual(checkStudio(draft).manifest,example)
})
