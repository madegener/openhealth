import {z} from 'zod'
import {moduleManifest} from '../shared/modules.js'
import {triggers,triggerRight,type Trigger} from '../shared/practice.js'
import type {User} from '../shared/types.js'
import {can} from '../shared/access.js'
import {ApiError} from './helpers.js'

const label=z.string().trim().min(1).max(100).regex(/^[^\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+$/)
const type=z.enum(['text','textarea','date','number'])
const form=z.strictObject({name:label,fields:z.array(z.strictObject({label,type,required:z.boolean()})).min(1).max(12)})
const rule=z.strictObject({name:label,event:z.enum(Object.keys(triggers) as [Trigger,...Trigger[]]),title:label,delay:z.int().min(0).max(365)})
export const authoringRequest=z.strictObject({
  kind:z.enum(['form','rule']),mode:z.enum(['pattern','model']),description:z.string().trim().min(5).max(1600),
})
type Request=z.infer<typeof authoringRequest>

function pattern({kind,description}:Request) {
  if(kind==='form') {
    const m=/^(?:Erstelle (?:mir )?ein )?Formular (?:für )?(.+?) mit (?:den Feldern )?(.+)$/i.exec(description)
    if(!m) throw new ApiError(400,'Bitte das Beispiel mit Formularname und durch Kommas getrennten Feldern verwenden.')
    return {name:m[1],fields:m[2].replace(/\.$/,'').split(/,| und /).map(text=>{
      const required=/\*$/.test(text.trim())
      const field=text.trim().replace(/\*$/,'').trim()
      const key=field.toLowerCase()
      const type=/datum|beginn|ende$/.test(key)?'date':/anzahl|menge|minuten/.test(key)?'number':
        /notiz|kommentar|bemerkung|verlauf|beschreibung/.test(key)?'textarea':'text'
      return {label:field,type,required}
    })}
  }
  const m=/^Wenn (.+?), nach (\d{1,3}) Tagen? (.+)$/i.exec(description)
  const event=Object.entries(triggers).find(([,name])=>m && name.toLowerCase()===m[1].toLowerCase())?.[0]
  if(!m || !event) throw new ApiError(400,'Bitte einen der vorgegebenen Auslöser und eine Frist in Tagen angeben.')
  return {event,name:m[3],title:m[3],delay:Number(m[2])}
}

export function blueprintPrompt(kind:Request['kind']) {
  const format=z.toJSONSchema(kind==='form'?form:rule)
  const system='Erstelle nur einen neutralen deutschen Konfigurationsentwurf ohne personenbezogene Daten. '+
    'Keine Behandlungsentscheidung oder externe Aktion. Gib ausschließlich das JSON-Objekt zurück. '+
    (kind==='form'?'Ein Formular mit höchstens zwölf Feldern. Ein Stern bedeutet Pflichtfeld.':
      'Genau eine lokale Aufgabe. delay ist die Frist in Tagen. Erlaubte Ereignisse '+JSON.stringify(triggers))
  return {format,system}
}

// Convert a narrow, untrusted proposal to platform-owned fields. No executable
// input, package ID, authority, dependency, assignee or activation from a model.
export function blueprint(user:User,request:Request,response?:string) {
  let value:unknown
  if(request.mode==='pattern') value=pattern(request)
  else {
    try {value=JSON.parse(response ?? '')}
    catch {throw new ApiError(502,'Das Modell hat keinen lesbaren JSON-Entwurf geliefert.')}
  }
  const invalid=()=>new ApiError(request.mode==='pattern'?400:502,'Entwurf ist unvollständig oder enthält nicht unterstützte Angaben.')
  if(request.kind==='rule') {
    const parsed=rule.safeParse(value)
    if(!parsed.success) throw invalid()
    if(!can(user,triggerRight[parsed.data.event])) throw new ApiError(403,'Kein Zugriff auf den vorgeschlagenen Auslöser.')
    return {rule:{...parsed.data,active:false,onlyActor:null,assignee:null,notify:false}}
  }
  const parsed=form.safeParse(value)
  if(!parsed.success) throw invalid()
  const {name,fields}=parsed.data
  if(new Set(fields.map(f=>f.label.toLowerCase())).size!==fields.length) throw invalid()
  const slug=name.toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9]+/g,'-').slice(0,48).replace(/^-|-$/g,'')
  if(!slug) throw invalid()
  const manifest=moduleManifest.parse({id:'praxis-'+slug,name,author:'Lokaler Entwurf',version:'1.0.0',
    kind:'declarative',apiVersion:1,explicitAccess:true,dependencies:[],permissions:['entries:read','entries:write'],
    description:'Lokales Formular für '+name+'. Freigabe und Rechte vor der Verwendung prüfen.',
    forms:[{id:'entry',name,fields:fields.map((f,i)=>({...f,id:'field'+(i+1)}))}]})
  return {manifest}
}
