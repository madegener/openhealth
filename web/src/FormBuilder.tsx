import { Button, Toggle } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { FormActions, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {ArrowDown,ArrowUp,Plus,Printer} from 'lucide-react'
import type {ModuleForm,ModuleManifest} from '../../shared/modules'
import {asDraft,fieldTypes,prepare,type EditedField,type EditedForm} from '../../shared/form-builder'
import {ErrorBox,useAction} from './common'
import './form-builder.css'

type Props={
  source:ModuleManifest,taken?:string[],cancel:()=>void,accept:(manifest:ModuleManifest)=>Promise<void>,
}
const modes=['Bearbeiten','Vorschau','Vergleich','Druckansicht'] as const
const newField=(id:string):EditedField=>({id,label:'',group:'',type:'text',required:false,choices:'',target:''})

export function FormBuilder({source,taken,cancel,accept}:Props) {
  const [draft,setDraft]=useState(()=>asDraft(source,taken))
  const [mode,setMode]=useState<typeof modes[number]>('Bearbeiten')
  const [current,open]=useState(0)
  const [index,select]=useState(0)
  const [confirmed,confirm]=useState(false)
  const sequence=useRef(0)
  const title=useRef<HTMLInputElement>(null)
  const fieldLabel=useRef<HTMLInputElement>(null)
  const action=useAction()
  const form=draft.forms[current]
  const field=form.fields[index]
  const targets=draft.forms.slice(0,current)
  const {manifest,errors,changes}=prepare(draft,source)
  const warnings=changes.filter(c=>c.incompatible).length
  const editing=mode==='Bearbeiten'
  const groups=Array.from(new Set(form.fields.map(f=>f.group.trim()).filter(Boolean)))
  const linked=draft.forms.some(f=>f.fields.some(item=>item.type==='reference' && item.target===form.id))
  useEffect(()=>{title.current?.focus()},[])
  function update(forms:EditedForm[],name=draft.name) {
    confirm(false)
    action.clear()
    setDraft({...draft,name,forms})
  }
  function change(part:Partial<EditedForm>) {
    update(draft.forms.map(f=>f.id===form.id?{...f,...part}:f))
  }
  function edit(part:Partial<EditedField>) {
    change({fields:form.fields.map(f=>f.id===field.id?{...f,...part}:f)})
  }
  function move(by:number) {
    const fields=[...form.fields]
    fields.splice(index,1)
    fields.splice(index+by,0,field)
    change({fields})
    select(index+by)
  }
  function fresh(prefix:string) {
    let id:string
    do {id=prefix+(++sequence.current)}
    while(source.forms.some(f=>f.id===id || f.fields.some(item=>item.id===id)))
    return id
  }
  function pickForm(n:number) {
    open(n)
    select(0)
  }
  function append() {
    change({fields:[...form.fields,newField(fresh('field'))]})
    select(form.fields.length)
    fieldLabel.current?.focus()
  }
  function addForm() {
    const next={id:fresh('form'),name:'Folgebogen '+draft.forms.length,fields:[newField(fresh('field'))]}
    update([...draft.forms,next])
    pickForm(draft.forms.length)
    fieldLabel.current?.focus()
  }
  return <div className="builder" inert={action.busy}>
    <small>{taken?'Kopie von '+source.name+' · ':''}{draft.id} · Version {draft.version}</small>
    <div className="builder-tabs" role="group" aria-label="Ansicht">
      {modes.map(m=><Toggle isSelected={mode===m} key={m} onPress={()=>setMode(m)}>
        {m}{m==='Vergleich'?' ('+changes.length+')':''}</Toggle>)}
    </div>
    {editing && <div className="builder-identity">
      <Label>Modulname<Input ref={title} value={draft.name} maxLength={100} onChange={e=>update(draft.forms,e.target.value)}/></Label>
      <Label>Formularname<Input value={form.name} maxLength={100} onChange={e=>change({name:e.target.value})}/></Label>
    </div>}
    {mode!=='Vergleich' && <div className="builder-tools">
      <Label>Formular<NativeSelect value={current} onChange={e=>pickForm(Number(e.target.value))}>
        {draft.forms.map((f,i)=><option value={i} key={f.id}>{i+1} · {f.name}</option>)}
      </NativeSelect></Label>
      {editing && <>
        <Button variant="outline" isDisabled={draft.forms.length>=20} onPress={addForm}><Plus/>Folgeformular</Button>
        {current>0 && <Button variant="link" className="danger" isDisabled={linked} onPress={()=>{
          update(draft.forms.filter(f=>f.id!==form.id));pickForm(current-1)
        }}>Formular entfernen</Button>}
      </>}
    </div>}
    {editing && <>
      {linked && <small>Dieses Formular ist Ziel eines Verweises. Vor dem Entfernen zuerst das Ziel ändern.</small>}
      <div className="builder-grid">
        <div className="builder-fields">
          <div className="builder-row"><b>Felder · {form.fields.length}</b>
            <Button variant="link" type="button" isDisabled={form.fields.length>=50} onPress={append}><Plus size={16}/>Feld ergänzen</Button>
          </div>
          <div className="builder-list" role="group" aria-label="Felder">
            {form.fields.map((item,i)=><Toggle variant="plain" key={item.id} isSelected={i===index} onPress={()=>select(i)}>
              <span>{i+1}</span><div>{item.label||'Neues Feld'}{item.required?' *':''}
                <small>{item.group && item.group+' · '}{fieldTypes[item.type]}</small></div>
            </Toggle>)}
          </div>
        </div>
        <section className="builder-field">
          <div className="builder-row"><b aria-live="polite">Feld {index+1} von {form.fields.length}</b>
            <Button variant="outline" className="square" isDisabled={!index} aria-label="Nach oben" onPress={()=>move(-1)}><ArrowUp/></Button>
            <Button variant="outline" className="square" isDisabled={index===form.fields.length-1} aria-label="Nach unten" onPress={()=>move(1)}><ArrowDown/></Button>
          </div>
          <Label>Bezeichnung<Input ref={fieldLabel} maxLength={100} value={field.label} onChange={e=>edit({label:e.target.value})}/></Label>
          <Label>Gruppe<Input list="builder-groups" placeholder="Optional" value={field.group} maxLength={96} onChange={e=>edit({group:e.target.value})}/></Label>
          <datalist id="builder-groups">{groups.map(g=><option key={g} value={g}/>)}</datalist>
          <Label>Feldtyp<NativeSelect value={field.type} onChange={e=>edit({type:e.target.value as EditedField['type'],
            target:field.target||targets[0]?.id||''})}>
            {Object.entries(fieldTypes).map(([v,label])=><option key={v} value={v} disabled={v==='reference' && !targets.length}>{label}</option>)}
          </NativeSelect></Label>
          {field.type==='select' && <Label>Auswahlwerte · einer je Zeile<Textarea rows={4} maxLength={5050}
            value={field.choices} onChange={e=>edit({choices:e.target.value})}/></Label>}
          {field.type==='reference' && <Label>Ziel des Verweises<NativeSelect value={field.target} onChange={e=>edit({target:e.target.value})}>
            {targets.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
          </NativeSelect></Label>}
          <div className="builder-row">
            <Label className="builder-check"><NativeCheckbox checked={field.required} onChange={e=>edit({required:e.target.checked})}/>Pflichtfeld</Label>
            <Button variant="link" className="danger" isDisabled={form.fields.length===1} onPress={()=>{
              change({fields:form.fields.filter(f=>f.id!==field.id)})
              select(Math.max(0,index-1))
            }}>Feld entfernen</Button>
          </div>
          <small>Gruppen stehen später vor dem Feldnamen. Verweise führen von einem Folgeformular zu einem früheren Formular dieser Fassung.</small>
        </section>
      </div>
    </>}
    {mode==='Vorschau' && <>
      <small>Nur synthetische Eingaben. Die Vorschau speichert keine Antworten und lädt keine Akten.</small>
      <Sheet manifest={manifest} form={manifest.forms[current]}/>
    </>}
    {mode==='Druckansicht' && <>
      <div className="builder-row"><small>Nur der ausgewählte leere Bogen wird gedruckt.</small>
        <Button variant="outline" isDisabled={!!errors.length} onPress={()=>window.print()}><Printer/>Drucken</Button></div>
      <Sheet manifest={manifest} form={manifest.forms[current]} blank/>
    </>}
    {createPortal(<div className="builder-print"><Sheet manifest={manifest} form={manifest.forms[current]} blank/></div>,document.body)}
    {mode==='Vergleich' && <section>
      <h3>Vergleich mit {taken?source.name+' · '+source.version:'dem Ausgangsentwurf'}</h3>
      {!changes.length && <small>Keine Änderungen.</small>}
      {changes.map(({item,change,incompatible},i)=><div className="builder-diff" key={i}>
        <b>{item}</b><span>{incompatible && <strong>Nicht kompatibel · </strong>}{change}</span>
      </div>)}
      {warnings>0 && <Label className="builder-check"><NativeCheckbox checked={confirmed} onChange={e=>confirm(e.target.checked)}/>
        Unterschiede geprüft. Alte Einträge werden weder geändert noch übernommen.</Label>}
    </section>}
    {warnings>0 && <div className="builder-warning" role="status">{warnings} nicht kompatibel ·
      {' '}<Button variant="link" onPress={()=>setMode('Vergleich')}>Änderungen prüfen</Button></div>}
    <ErrorBox message={errors[0]||action.error}/>
    <Disclosure><DisclosureTrigger>JSON anzeigen</DisclosureTrigger><pre>{JSON.stringify(manifest,null,2)}</pre></Disclosure>
    <small>Dieses Modul erhält eine eigene Kennung. Zunächst erhält nur die Praxisleitung Formularrechte. Installation und Aktivierung erfolgen getrennt.</small>
    <FormActions>
      <Button variant="outline" onPress={cancel}>Verwerfen</Button>
      <span className="grow"/>
      <Button isDisabled={!!errors.length || (!!warnings && !confirmed)}
        onPress={()=>action.run(()=>accept(manifest))}>Zur Manifestprüfung</Button>
    </FormActions>
  </div>
}

function Sheet({manifest,form,blank=false}:{manifest:ModuleManifest,form:ModuleForm,blank?:boolean}) {
  let group=''
  return <article className="builder-sheet">
    <small>{manifest.name} · {manifest.version}</small>
    <h2>{form.name}</h2>
    <small>* Pflichtfeld</small>
    {form.fields.map(f=>{
      const parts=f.label.split(' · ')
      const label=parts.pop()
      const current=parts.join(' · ')
      const heading=group!==current
      group=current
      const target=f.type==='reference'?manifest.forms.find(item=>item.id===f.formId)?.name:undefined
      return <div key={form.id+f.id}>
        {heading && <h3>{current||'Weitere Angaben'}</h3>}
        <Label>{label}{f.required?' *':''}
          {blank ? f.type==='select'?<span>{f.options.map(x=>'□ '+x).join('     ')}</span>:
            <span className={'write-line '+f.type}>{target && 'Verweis auf '+target}</span>:
            f.type==='select'?<NativeSelect defaultValue=""><option value="">Bitte wählen</option>{f.options.map((x,i)=><option key={i}>{x}</option>)}</NativeSelect>:
            f.type==='reference'?<NativeSelect disabled><option>Eintrag aus {target}</option></NativeSelect>:
            f.type==='textarea'?<Textarea autoComplete="off"/>:<Input type={f.type} autoComplete="off"/>}
        </Label>
      </div>
    })}
  </article>
}
