// SPDX-License-Identifier: AGPL-3.0-only
import {z} from 'zod'
import {formPermission,moduleManifest,type ModuleManifest} from './modules.js'
import {academyLesson,defaultLesson,defaultProbe,reservationProbe,runProbe} from './academy.js'

// The editable project contains only source data. The manifest, proposed
// grants and local test results are always rebuilt, never accepted on trust.
const label=z.string().trim().min(1).max(100).regex(/^[^\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+$/)
const text=z.string().trim().min(1).max(500).regex(/^[^\0]+$/)
const version=z.string().max(32).regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)
const source=z.strictObject({
  id:z.string().regex(/^[a-z][a-z0-9-]{0,62}$/),name:label,version,author:label,origin:label,license:label,
  description:text,summary:text,history:z.array(z.strictObject({version,summary:text})).max(49),
  capacity:z.int().min(1).max(100),waitlist:z.boolean(),
  bookingName:label,feedbackName:label,notesLabel:label,
  extras:z.array(z.strictObject({id:z.string().regex(/^[a-z][a-zA-Z0-9-]{0,62}$/),label})).max(48),
  receptionWrites:z.boolean(),treatmentWrites:z.boolean(),
  maintenance:label,deputy:label,instructions:z.string().trim().min(1).max(3000).regex(/^[^\0]+$/),
})
export type StudioSource=z.infer<typeof source>
export const studioExample:StudioSource={
  id:'gruppenangebot',name:'Sprachgruppe',version:'1.0.0',author:'Sprachwerkstatt · Team A',
  origin:'Lokale SDK-Werkstatt',license:'AGPL-3.0-only',summary:'Platzvergabe und persönliche Rückmeldung.',history:[],
  description:'Logopädie · Gruppenplätze vergeben, Absagen bearbeiten und Rückmeldungen je Person dokumentieren.',
  capacity:6,waitlist:true,bookingName:'Anmeldung',feedbackName:'Rückmeldung',notesLabel:'Persönliche Rückmeldung',
  extras:[],receptionWrites:true,treatmentWrites:true,maintenance:'Team A · Entwicklung',deputy:'Team C · Vertretung',
  instructions:'Empfang wählt die Testperson und den Gruppentermin aus. Bei einer Absage das Nachrücken mit der nächsten Person vereinbaren. Die Behandlung hält die Rückmeldung in der jeweiligen Akte fest.',
}
const project=z.strictObject({
  format:z.literal('openhealth-studio-v1'),synthetic:z.literal(true),source,
  lesson:academyLesson,probe:reservationProbe,
})
export type StudioProject=z.infer<typeof project>

export function studioManifest(input:StudioSource):ModuleManifest {
  const s=source.parse(input)
  const unique=(values:string[])=>new Set(values.map(v=>v.toLowerCase())).size===values.length
  if(!unique([s.bookingName,s.feedbackName]) || !unique(['Buchung',s.notesLabel,...s.extras.map(f=>f.label)]))
    throw new Error('Formularnamen und Feldbezeichnungen jeweils eindeutig wählen.')
  return moduleManifest.parse({
    id:s.id,name:s.name,version:s.version,author:s.author,description:s.description,
    publication:{source:s.origin,license:s.license,changes:[{version:s.version,summary:s.summary},...s.history]},
    apiVersion:1,kind:'declarative',explicitAccess:true,permissions:['entries:read','entries:write'],dependencies:[],
    reservations:{capacity:s.capacity,waitlist:s.waitlist},
    forms:[
      {id:'booking',name:s.bookingName,fields:[
        {id:'slot',label:'Gruppentermin',type:'text',required:true},
        {id:'capacity',label:'Plätze',type:'number',required:true,min:1,max:100},
        {id:'status',label:'Stand',type:'select',required:true,options:['Gebucht','Warteliste','Abgesagt','Nachgerückt']},
      ]},
      {id:'feedback',name:s.feedbackName,fields:[
        {id:'booking',label:'Buchung',type:'reference',formId:'booking',required:true},
        {id:'notes',label:s.notesLabel,type:'textarea',required:true},
        ...s.extras.map(f=>({...f,type:'text',required:false})),
      ]},
    ],
  })
}

export function studioRevision(s:StudioSource):StudioSource {
  const m=studioManifest(s)
  const [major,minor]=m.version.split('.')
  return {...s,version:major+'.'+(BigInt(minor)+1n)+'.0',history:m.publication!.changes.slice(0,49),
    summary:'Optionale Ergänzung des Rückmeldebogens.'}
}

export function studioRights(s:StudioSource) {
  const base=['core.patients.read',formPermission(s.id,'booking','read')]
  return {
    Empfang:[...base,...(s.receptionWrites?[formPermission(s.id,'booking','write')]:[])],
    Behandlung:[...base,'core.records.read',formPermission(s.id,'feedback','read'),
      ...(s.treatmentWrites?['core.records.write',formPermission(s.id,'feedback','write')]:[])],
  }
}

export function studioProject(s:StudioSource=studioExample):StudioProject {
  const manifest=studioManifest(s)
  return project.parse({format:'openhealth-studio-v1',synthetic:true,source:s,lesson:defaultLesson(),
    probe:defaultProbe(manifest.reservations!.capacity,s.waitlist)})
}

export function checkStudio(input:unknown) {
  const data=project.parse(input)
  const manifest=studioManifest(data.source)
  const report=runProbe(data.probe,manifest.reservations!)
  return {data,manifest,report,rights:studioRights(data.source)}
}

export function studioFiles(checked:ReturnType<typeof checkStudio>) {
  const {data,manifest,report,rights}=checked
  const s=data.source
  const json=(value:unknown)=>JSON.stringify(value,null,2)+'\n'
  const manual=[
    s.name+' · '+s.version+' · '+s.id+' · OpenHealth API v1',
    'Synthetische Fälle · technische Probe ohne Betriebsfreigabe',
    'Quelle laut Herausgeber · '+s.author+' · '+s.origin+' · '+s.license,
    'Pflege · '+s.maintenance,'Vertretung · '+s.deputy,'',s.instructions,'',
    'SDK-Ordner '+s.id+' mit manifest.json, probe.json und lesson.json anlegen.',
    'node sdk.cjs probe '+s.id,
    'Projekt im Studio öffnen. Platzanzahl und Warteliste vor Installation prüfen.',
    'Formularrechte laut rechte.json getrennt prüfen und bei Bedarf über eigene Rollen einrichten.',
    'Academy mit Testdaten ausführen. Zeit bis zur ersten Buchung, Hilfen, Fehler und Kernänderungen dokumentieren.',
    'Vor Updates die Sicherung und den Wiederanlauf in einem getrennten Ziel prüfen.',
    'Alte Rückmeldungen und Zugriffe nach dem Update und im Modularchiv kontrollieren.',
  ].join('\n')+'\n'
  return {
    'studio.json':json(data),'manifest.json':json(manifest),'probe.json':json(data.probe),
    'lesson.json':json(data.lesson),'rechte.json':json(rights),'pruefung.json':json(report),'Anleitung.txt':manual,
  }
}
