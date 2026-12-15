// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {diarySchema,diaryWeek,dueReminder,emptyDiary,exampleDiary,exampleFitbit,exampleMeasurements,
  fitbitSelection,importReadings,manualReading,readFitbitSteps,reviewMeasurements,statusGroups,
  updateEntry,validateDiary,weekOf} from '../shared/home-diary.js'
import {localSearch,topicGroups,type Source} from '../shared/home-intelligence.js'
import {parseFile} from '../shared/portfolio-copy.js'

const plans={old:'583b8b25-0109-4c7b-8db9-530c51446780',plan:'63457d0c-ec90-40a8-b50d-ab86f61b585c'}
const week=exampleDiary(plans)
const blank=emptyDiary()
const enabled={...blank,deviceEnabled:true}
const file=exampleMeasurements
const first=file.samples[0]

test('Die Beispielwoche trennt bestätigte Tage, Pausen und Lücken trotz Messung am Freitag',()=>{
  const days=diaryWeek(week,'2026-11-29')
  assert.deepEqual(statusGroups(days),{
    practised:['2026-11-23','2026-11-24','2026-11-26','2026-11-28'],
    pause:['2026-11-25'],missing:['2026-11-27','2026-11-29'],unknown:[],
  })
  assert.equal(days[2].entry?.note,'')
  assert.ok(week.measurements.some(m=>m.time.startsWith(days[4].day)))
  assert.deepEqual(days.map(d=>d.entry?.plan),[plans.old,plans.old,undefined,plans.plan,undefined,plans.plan,undefined])
  validateDiary(week,Object.values(plans))
  assert.throws(()=>validateDiary(week,[plans.plan]),/Planfassung/)
  const added=updateEntry(week,{day:'2026-11-27',status:'unknown',note:'Eine Notiz ohne Angabe.'})
  assert.deepEqual(statusGroups(diaryWeek(added,'2026-11-23')).unknown,['2026-11-27'])
  const edited=updateEntry(added,{day:'2026-11-27',status:'pause',note:''})
  assert.equal(edited.entries.length,6)
  assert.equal(week.entries.length,5)
  assert.equal(edited.entries[0].plan,plans.old)
})

test('Leere Mappe, Jahreswechsel und Sommerzeit ergeben sieben echte Kalendertage',()=>{
  assert.equal(weekOf('2027-01-01'),'2026-12-28')
  assert.equal(weekOf('2024-02-29'),'2024-02-26')
  assert.equal(diaryWeek(blank,'2026-03-29')[6].day,'2026-03-29')
  assert.equal(statusGroups(diaryWeek(blank,'2026-10-25')).missing.length,7)
  assert.deepEqual(diarySchema.parse(blank),blank)
  assert.equal(blank.intelligenceEnabled,false)
  assert.equal(blank.deviceEnabled,false)
})

test('Das Mappenformat weist mehrdeutige Einträge, unbekannte Felder und ungültige Verweise ab',()=>{
  const row=week.entries[0]
  for(const payload of [
    {entries:[row,row]},{entries:[{...row,day:'2026-02-29'}]},{entries:[{...row,plan:'v1'}]},
    {entries:[{...row,note:'x'.repeat(801)}]},{entries:[{...row,note:'\u202e'}]},
    {entries:[{...row,status:'unknown',note:' '}]},{entries:[{...row,automatic:true}]},
    {goals:[{week:'2026-11-24',text:'Falscher Wochentag'}]},{goals:[week.goals[0],week.goals[0]]},
    {measurements:[week.measurements[0],week.measurements[0]]},
    {measurements:[{...week.measurements[0],origin:'manual'}]},
    {reminder:{time:'24:00',paused:false}},{history:[]},
  ])assert.equal(diarySchema.safeParse({...week,...payload}).success,false)
})

test('Hinweis nach lokaler Uhrzeit nur bei aktivierter Erinnerung und fehlendem Eintrag',()=>{
  const now=new Date(2026,10,27,18,0,0)
  const reminder={time:'18:00',paused:false}
  assert.equal(dueReminder(week,now),false)
  assert.equal(dueReminder({...week,reminder},new Date(now.valueOf()-1)),false)
  assert.equal(dueReminder({...week,reminder},now),true)
  assert.equal(dueReminder({...week,reminder:{...reminder,paused:true}},now),false)
  assert.equal(dueReminder({...week,reminder},new Date(2026,10,25,18,1)),false)
})

test('Import ist abschaltbar, einzeln zu bestätigen, wiederholbar und verändert keinen Tagesstatus',()=>{
  assert.throws(()=>reviewMeasurements(blank,file),/aktivieren/)
  assert.throws(()=>importReadings(blank,file,[0]))
  const initial={...week,deviceEnabled:true}
  assert.deepEqual(reviewMeasurements(initial,file).map(r=>r.status),['duplicate','new'])
  for(const idx of [[],[0],[1,1],[0.5],[-1],[2]])assert.throws(()=>importReadings(initial,file,idx))
  const result=importReadings(initial,file,[1])
  assert.equal(result.measurements.length,initial.measurements.length+1)
  assert.deepEqual(result.entries,week.entries)
  assert.deepEqual(reviewMeasurements(result,file).map(r=>r.status),['duplicate','duplicate'])
  assert.throws(()=>importReadings(result,file,[1]))
  assert.equal(result.measurements.at(-1)?.time,file.samples[1].time)
  assert.equal(result.measurements.at(-1)?.origin,'file')
})

test('Gleiche Instanzen bei abweichenden Ortszeiten werden erkannt, Konflikte nie überschrieben',()=>{
  const same={...first,time:'2026-11-27T17:30:00Z'}
  const other={...same,value:42}
  const twice={...file,samples:[first,same]}
  assert.deepEqual(reviewMeasurements(enabled,twice).map(r=>r.status),['new','duplicate'])
  const conflict={...file,samples:[first,other,same]}
  assert.deepEqual(reviewMeasurements(enabled,conflict).map(r=>r.status),['conflict','conflict','conflict'])
  const withFile=importReadings(enabled,file,[0])
  assert.equal(reviewMeasurements(withFile,{...file,samples:[other]})[0].status,'conflict')
  const withBoth=manualReading(withFile,same)
  assert.equal(withBoth.measurements[1].source,'Von Hand')
  assert.throws(()=>manualReading(withBoth,first))
  assert.equal(manualReading(withBoth,{...same,unit:'km',value:1.75}).measurements.length,3)
})

test('Keine Anzeige oder Übernahme defekter und mehrdeutiger Messdateien',()=>{
  for(const time of ['2026-11-27T18:30:00','2026-11-27T18:30:00-00:00','2026-11-27T18:30:00+14:01',
    '2026-11-31T12:00:00Z','2026-11-23T12:60:00Z','2026-11-23T24:00:00Z'])
    assert.throws(()=>manualReading(enabled,{...first,time}))
  for(const change of [{value:-1},{value:0.2},{value:Infinity},{unit:'cm'},{location:'Berlin'}])
    assert.throws(()=>reviewMeasurements(enabled,{...file,samples:[{...first,...change}]}))
  for(const change of [{source:''},{source:'x\ny'},{synthetic:false},{samples:[]},{name:'Privat'}])
    assert.throws(()=>reviewMeasurements(enabled,{...file,...change}))
  assert.throws(()=>parseFile('[{"dateTime":"11/26/26 17:11:00","value":"1","value":"2"}]'))
})

test('Fitbit-Schrittarchiv erfordert bekannte Zeitzone, Bestätigung und Tagesauswahl',()=>{
  const days=readFitbitSteps('steps-2026-11-26.json',exampleFitbit)
  assert.deepEqual([...days.keys()],['2026-11-26','2026-11-27'])
  for(const offset of ['','-00:00','+03:60','+14:01','.000Z'])assert.throws(()=>fitbitSelection(days,'2026-11-26',offset,true))
  assert.throws(()=>fitbitSelection(days,'2026-11-26','Z',false))
  assert.throws(()=>fitbitSelection(days,'2026-11-25','Z',true))
  const selected=fitbitSelection(days,'2026-11-26','+01:00',true)
  assert.deepEqual(selected.samples.map(s=>s.time),['2026-11-26T17:10:00+01:00','2026-11-26T17:11:00+01:00'])
  const result=importReadings(enabled,selected,[0])
  assert.deepEqual(result.measurements,[{time:'2026-11-26T17:10:00+01:00',unit:'Schritte',source:'Fitbit · Schrittarchiv',origin:'file',value:53}])
  assert.deepEqual(reviewMeasurements(result,selected).map(r=>r.status),['duplicate','new'])
  assert.equal(fitbitSelection(days,'2026-11-27','Z',true).samples[0].value,0)
})

test('Schrittarchiv verwirft Standortdaten, Namen, falsche Metriken und unklare Zeitformate',()=>{
  for(const name of ['calories-2026-11-26.json','steps-2026-13-26.json','Maja.json'])
    assert.throws(()=>readFitbitSteps(name,exampleFitbit))
  for(const change of [{name:'Testfall'},{latitude:51},{deviceId:'abc'},{value:'1.2'},{value:'-2'},{value:1},
    {dateTime:'11/31/26 00:01:00'},{dateTime:'2026-11-26 10:01:00'}])
    assert.throws(()=>readFitbitSteps('steps-2026-11-26.json',[exampleFitbit[0],{...exampleFitbit[1],...change}]))
})

function sources():Source[]{
  return week.entries.filter(e=>!!e.note).map(e=>({id:e.day,text:e.note,label:e.day,target:{day:e.day}}))
}

test('Lokale Antwort enthält ausschließlich exakte Fundstellen aus der Auswahl und exakte Ziele',()=>{
  const [monday,tuesday]=sources()
  const plan:Source={id:plans.old,text:'Zeile eins.\nKein Eintrag zur Übungskarte A.',label:'Plan 1',target:{doc:plans.old}}
  assert.deepEqual(localSearch([monday,plan],'Was stand zur Mittagspause?'),[{quote:monday.text,source:monday}])
  assert.deepEqual(localSearch([monday,plan],'ÜBUNGSKARTE'),[{quote:'Kein Eintrag zur Übungskarte A.',source:plan}])
  assert.deepEqual(localSearch([plan,tuesday],'Mittagspause'),[])
  assert.deepEqual(localSearch([monday],'Was war das?'),[])
  assert.deepEqual(localSearch([],monday.text),[])
  const generic={...monday,text:'Arbeit und Freizeit mit sehr vielen weiteren Begriffen'}
  assert.equal(localSearch([generic,tuesday],'Arbeit')[0].source.id,tuesday.id)
})

test('Lokales Themenmodell trainiert neu und benennt die Gruppe mit einem gemeinsamen Quellenwort',()=>{
  const selected=sources()
  const topics=topicGroups(selected)
  assert.equal(topics[0].term,'Arbeit')
  assert.deepEqual(topics[0].sources.map(s=>s.id),['2026-11-24','2026-11-26'])
  assert.deepEqual(topics.flatMap(group=>group.sources.map(s=>s.id)).sort(),selected.map(s=>s.id).sort())
  assert.deepEqual(topicGroups([]),[])
  assert.ok(!topicGroups([selected[0]]).some(t=>t.term==='Arbeit'))
  for(const t of topics)assert.ok(t.sources.every(s=>s.text.includes(t.term)))
  const excess=Array<Source>(26).fill(selected[0])
  assert.throws(()=>topicGroups(excess))
  assert.throws(()=>localSearch(excess,'Begriff'))
})
