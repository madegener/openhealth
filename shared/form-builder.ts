import type {ModuleManifest,ModuleField,ModuleForm,ModuleInfo} from './modules.js'

export const fieldTypes={
  text:'Kurztext',textarea:'Langtext',date:'Datum',number:'Ganzzahl',select:'Auswahl',reference:'Verweis',
}
type Kind=ModuleField['type']
export type EditedField={id:string,label:string,group:string,required:boolean,type:Kind,choices:string,target:string}
export type EditedForm={id:string,name:string,fields:EditedField[]}
export type Draft={id:string,version:string,name:string,forms:EditedForm[]}
export type Difference={item:string,change:string,incompatible:boolean}

// A copy can only express plain forms. No actions, grants, dependencies or
// publication metadata are inherited from a catalog item.
export function copyable(m:ModuleInfo) {
  return m.installed && m.id.startsWith('praxis-') && m.author==='Lokaler Entwurf' &&
    m.kind==='declarative' && m.apiVersion===1 && !!m.explicitAccess && !m.series && !m.goalSeries &&
    !m.quotaSeries && !m.invoicing && !m.dependencies.length && !m.publication &&
    m.permissions.includes('entries:write') && m.permissions.includes('entries:read') &&
    m.forms.every(form=>!form.output && form.fields.every(f=> f.type!=='number' ||
      (!f.count && f.min===undefined && f.max===undefined)))
}

export function asDraft(source:ModuleManifest,taken?:string[]):Draft {
  let {id,name,version}=source
  if(taken) {
    // All revisions get a fresh namespace, including their form permissions.
    const stem=source.id.replace(/-v\d+$/,'').slice(0,49).replace(/-+$/,'')
    let number=Number(source.version.split('.')[0])+1
    if(!Number.isSafeInteger(number) || number>99999999) number=2
    number=Math.max(2,number)
    while(taken.includes(stem+'-v'+number) || source.id===stem+'-v'+number) number++
    id=stem+'-v'+number
    version=number+'.0.0'
    name=name.replace(/ · Fassung \d+$/,'').slice(0,78)+' · Fassung '+number
  }
  return {id,name,version,forms:source.forms.map(({id,name,fields})=>({id,name,fields:fields.map(f=>{
    const i=f.label.indexOf(' · ')
    return {id:f.id,type:f.type,required:f.required,label:i===-1?f.label:f.label.slice(i+3),group:i===-1?'':f.label.slice(0,i),
      choices:f.type==='select'?f.options.join('\n'):'',target:f.type==='reference'?f.formId:''}
  })}))}
}

const clean=(value:string)=>value.trim() && value.trim().length<=100 && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)
const unique=(arr:string[])=>new Set(arr.map(x=>x.toLowerCase())).size===arr.length
function asField(f:EditedField):ModuleField {
  const label=[f.group.trim(),f.label.trim()].filter(Boolean).join(' · ')
  const base={id:f.id,required:f.required,label}
  if(f.type==='select') return {...base,type:f.type,options:f.choices.split('\n').map(x=>x.trim()).filter(Boolean)}
  if(f.type==='reference') return {...base,type:f.type,formId:f.target}
  return {...base,type:f.type}
}

export function prepare(draft:Draft,source:ModuleManifest) {
  const forms=draft.forms.map(form=>({id:form.id,name:form.name.trim(),fields:form.fields.map(asField)}))
  const manifest:ModuleManifest={
    id:draft.id,name:draft.name.trim(),version:draft.version,author:'Lokaler Entwurf',
    description:draft.id===source.id?source.description:'Eigene Fassung von '+source.id+' · '+source.version+
      '. Bisherige Einträge bleiben im bisherigen Modul. Rechte separat prüfen.',
    apiVersion:1,kind:'declarative',explicitAccess:true,permissions:['entries:read','entries:write'],dependencies:[],forms,
  }
  const errors:string[]=[]
  if(!clean(draft.name) || forms.some(f=>!clean(f.name)) || !unique(forms.map(f=>f.name)))
    errors.push('Modul und Formulare benennen. Formularnamen müssen eindeutig sein und dürfen bis zu 100 Zeichen enthalten.')
  const previous=new Set<string>()
  for(const [i,form] of forms.entries()) {
    if(!unique(form.fields.map(f=>f.label))) errors.push(form.name+' · Feldnamen innerhalb einer Gruppe eindeutig wählen.')
    for(const [j,field] of form.fields.entries()) {
      const editable=draft.forms[i].fields[j]
      const prefix=form.name+' · Feld '+(j+1)+' · '
      if(!clean(editable.label) || !clean(field.label) || [editable.group,editable.label].some(v=>v.includes(' · ')))
        errors.push(prefix+'Bezeichnung prüfen. Gruppe und Name zusammen dürfen bis zu 100 Zeichen einschließlich Trennzeichen enthalten. Der Mittelpunkt trennt Gruppen.')
      if(field.type==='select' && (field.options.length<1 || field.options.length>50 || !unique(field.options) || !field.options.every(clean)))
        errors.push(prefix+'1 bis 50 verschiedene Auswahlwerte mit je bis zu 100 Zeichen eintragen.')
      if(field.type==='reference' && !previous.has(field.formId)) errors.push(prefix+'Ein früheres Formular als Ziel wählen.')
    }
    previous.add(form.id)
  }
  if(new TextEncoder().encode(JSON.stringify(manifest)).length>128*1024) errors.push('Der Entwurf ist größer als 128 KiB.')
  return {manifest,errors,changes:compare(source,manifest)}
}

function compare(source:ModuleManifest,next:ModuleManifest) {
  const changes:Difference[]=[]
  const add=(item:string,change:string,incompatible=false)=>changes.push({item,change,incompatible})
  const target=(forms:ModuleForm[],id:string)=>forms.find(f=>f.id===id)?.name??'Ziel fehlt'
  if(source.name!==next.name) add('Modul',source.name+' → '+next.name)
  for(const old of source.forms) if(!next.forms.some(f=>f.id===old.id)) add(old.name,'Formular entfernt',true)
  for(const form of next.forms) {
    const old=source.forms.find(f=>f.id===form.id)
    if(!old) add(form.name,'Formular ergänzt')
    else if(old.name!==form.name) add(old.name,'Formular umbenannt in '+form.name)
    for(const before of old?.fields??[]) if(!form.fields.some(f=>f.id===before.id)) add(form.name+' · '+before.label,'Feld entfernt',true)
    form.fields.forEach((f,i)=>{
      const item=form.name+' · '+f.label
      const before=old?.fields.find(b=>b.id===f.id)
      if(!before) {
        add(item,(f.required?'Pflichtfeld':'Feld')+' ergänzt · '+fieldTypes[f.type],!!old && f.required)
        return
      }
      if(f.label!==before.label) add(item,before.label+' → '+f.label)
      if(old!.fields.indexOf(before)!==i) add(item,'Position '+(old!.fields.indexOf(before)+1)+' → '+(i+1))
      if(f.required!==before.required) add(item,f.required?'Jetzt Pflichtfeld':'Jetzt optional',f.required)
      if(f.type!==before.type) add(item,fieldTypes[before.type]+' → '+fieldTypes[f.type],true)
      if(f.type==='select' && before.type==='select' && JSON.stringify(f.options)!==JSON.stringify(before.options))
        add(item,before.options.join(', ')+' → '+f.options.join(', '),before.options.some(x=>!f.options.includes(x)))
      if(f.type==='reference' && before.type==='reference' && f.formId!==before.formId)
        add(item,target(source.forms,before.formId)+' → '+target(next.forms,f.formId),true)
    })
  }
  return changes
}
