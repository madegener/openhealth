// Run with node --import tsx scripts/lab-contract.mjs after changing either command.
import {readFileSync,writeFileSync} from 'node:fs'
import {z} from 'zod'
import {authoringRequest} from '../server/authoring.ts'
import {remedyCommand} from '../server/modules/remedies.ts'

const path='/modules/remedies/patients/{patientId}/review'
const read=['core.patients.read','core.records.read','core.calendar.read','remedies.review.read',
  ...['series','session','proof','report','close'].map(f=>'physiotherapy.'+f+'.read')]
const content=schema=>({'application/json':{schema}})
const request=schema=>({required:true,content:content({$ref:'#/components/schemas/'+schema})})
const error={$ref:'openapi-modules.json#/components/responses/Error'}
const uuid={type:'string',format:'uuid'}
const string={type:'string'}
const object=(properties,optional=[])=>({type:'object',properties,required:Object.keys(properties).filter(k=>!optional.includes(k))})
const response= (description,schema)=>({description,content:content(schema)})
const source=JSON.parse(readFileSync('package.json'))
const spec={
  openapi:'3.1.0',info:{title:'OpenHealth · Heilmittel und Entwurfsassistent',version:source.version,
    description:'Ausschließlich lokaler Testbetrieb. Fallfreigaben, Sitzungsdauer und Pilotsperre gelten zusätzlich zu den einzelnen Rechten.'},
  servers:[{url:'/api/v1'}],security:[{SessionCookie:[],SessionHeader:[]}],
  paths:{
    [path]:{parameters:[{name:'patientId',in:'path',required:true,schema:uuid}],
      get:{operationId:'listRemedyCases',summary:'Physiotherapieserien mit Prüfhistorie, neuester Stand zuerst',
        'x-required-permissions':read,responses:{200:response('Serien gemäß shared/remedies.ts',{type:'array',items:object({
          id:uuid,title:string,prescribed:{type:'string',format:'date'},treatment:string,units:{type:'integer'},complete:{type:'boolean'},
          amendments:{type:'integer'},dates:{type:'array',items:{type:'string',format:'date'}},revision:{type:'string',pattern:'^[a-f0-9]{64}$'},
          history:{type:'array',items:object({id:uuid,stage:{enum:['Freigegeben','Ausgegeben','Abgewiesen','Angenommen','Zurückgezogen']},
            ticket:uuid,version:{type:'integer'},details:string,checksum:string,calculation:{type:'object'},input:{type:'object'}})}
        })}),default:error}},
      post:{operationId:'reviewRemedyCase',summary:'Prüffassung freigeben, herunterladen, zurückziehen oder Testantwort übernehmen',
        description:'previous muss ab der zweiten Aktion der letzten Eintragskennung entsprechen. download verlangt zusätzlich core.export.run. Tagespreise und Summen legt der Server fest. Beträge in Cent.',
        'x-required-permissions':[...read,'core.records.write','remedies.review.write'],
        parameters:[{name:'Idempotency-Key',in:'header',required:false,schema:uuid}],
        requestBody:request('ReviewCommand'),responses:{201:response('Bestätigung, nur bei download mit Testdatei',object({
          id:uuid,file:object({body:object({format:{const:'openhealth-heilmittel-test/1'},synthetic:{const:true},ticket:uuid,calculation:{type:'object'}}),checksum:string})
        },['file'])),default:error}}},
    '/ai/blueprint':{post:{operationId:'previewConfiguration',summary:'Unverbindlichen Vorschlag erzeugen',
      description:'form braucht core.modules.install, rule braucht core.workflows.manage und das Recht am Auslöser. pattern verarbeitet feste lokale Satzmuster, model erfordert ein konfiguriertes lokales Modell. Es wird nichts installiert oder aktiviert.',
      'x-required-permissions':['core.ai.use'],requestBody:request('Blueprint'),
      responses:{200:response('Ein lokales Manifest oder eine inaktive Regel',{oneOf:[
        object({manifest:{$ref:'../modules/manifest.schema.json'}}),
        object({rule:object({name:string,title:string,event:string,delay:{type:'integer'},active:{const:false},notify:{const:false},onlyActor:{type:'null'},assignee:{type:'null'}})})]}),
        502:{description:'Ungültige Modellantwort'},503:{description:'Modelldienst fehlt'},default:error}}}
  },
  components:{securitySchemes:JSON.parse(readFileSync('server/openapi-modules.json')).components.securitySchemes,
    schemas:{ReviewCommand:z.toJSONSchema(remedyCommand),Blueprint:z.toJSONSchema(authoringRequest)}}
}
writeFileSync('server/openapi-lab.json',JSON.stringify(spec,null,2)+'\n')
