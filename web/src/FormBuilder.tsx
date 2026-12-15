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
      {modes.map(m=><button type="button" className="btn" aria-pressed={mode===m} key={m} onClick={()=>setMode(m)}>
        {m}{m==='Vergleich'?' ('+changes.length+')':''}</button>)}
    </div>
    {editing && <div className="builder-identity">
      <label>Modulname<input ref={title} value={draft.name} maxLength={100} onChange={e=>update(draft.forms,e.target.value)}/></label>
      <label>Formularname<input value={form.name} maxLength={100} onChange={e=>change({name:e.target.value})}/></label>
    </div>}
    {mode!=='Vergleich' && <div className="builder-tools">
      <label>Formular<select value={current} onChange={e=>pickForm(Number(e.target.value))}>
        {draft.forms.map((f,i)=><option value={i} key={f.id}>{i+1} · {f.name}</option>)}
      </select></label>
      {editing && <>
        <button className="btn" disabled={draft.forms.length>=20} onClick={addForm}><Plus/>Folgeformular</button>
        {current>0 && <button className="link danger" disabled={linked} onClick={()=>{
          update(draft.forms.filter(f=>f.id!==form.id));pickForm(current-1)
        }}>Formular entfernen</button>}
      </>}
    </div>}
    {editing && <>
      {linked && <small>Dieses Formular ist Ziel eines Verweises. Vor dem Entfernen zuerst das Ziel ändern.</small>}
      <div className="builder-grid">
        <div className="builder-fields">
          <div className="builder-row"><b>Felder · {form.fields.length}</b>
            <button type="button" className="link" disabled={form.fields.length>=50} onClick={append}><Plus size={16}/>Feld ergänzen</button>
          </div>
          <div className="builder-list" role="group" aria-label="Felder">
            {form.fields.map((item,i)=><button key={item.id} aria-pressed={i===index} onClick={()=>select(i)}>
              <span>{i+1}</span><div>{item.label||'Neues Feld'}{item.required?' *':''}
                <small>{item.group && item.group+' · '}{fieldTypes[item.type]}</small></div>
            </button>)}
          </div>
        </div>
        <section className="builder-field">
          <div className="builder-row"><b aria-live="polite">Feld {index+1} von {form.fields.length}</b>
            <button className="btn square" disabled={!index} aria-label="Nach oben" onClick={()=>move(-1)}><ArrowUp/></button>
            <button className="btn square" disabled={index===form.fields.length-1} aria-label="Nach unten" onClick={()=>move(1)}><ArrowDown/></button>
          </div>
          <label>Bezeichnung<input ref={fieldLabel} maxLength={100} value={field.label} onChange={e=>edit({label:e.target.value})}/></label>
          <label>Gruppe<input list="builder-groups" placeholder="Optional" value={field.group} maxLength={96} onChange={e=>edit({group:e.target.value})}/></label>
          <datalist id="builder-groups">{groups.map(g=><option key={g} value={g}/>)}</datalist>
          <label>Feldtyp<select value={field.type} onChange={e=>edit({type:e.target.value as EditedField['type'],
            target:field.target||targets[0]?.id||''})}>
            {Object.entries(fieldTypes).map(([v,label])=><option key={v} value={v} disabled={v==='reference' && !targets.length}>{label}</option>)}
          </select></label>
          {field.type==='select' && <label>Auswahlwerte · einer je Zeile<textarea rows={4} maxLength={5050}
            value={field.choices} onChange={e=>edit({choices:e.target.value})}/></label>}
          {field.type==='reference' && <label>Ziel des Verweises<select value={field.target} onChange={e=>edit({target:e.target.value})}>
            {targets.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
          </select></label>}
          <div className="builder-row">
            <label className="builder-check"><input type="checkbox" checked={field.required} onChange={e=>edit({required:e.target.checked})}/>Pflichtfeld</label>
            <button className="link danger" disabled={form.fields.length===1} onClick={()=>{
              change({fields:form.fields.filter(f=>f.id!==field.id)})
              select(Math.max(0,index-1))
            }}>Feld entfernen</button>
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
        <button className="btn" disabled={!!errors.length} onClick={()=>window.print()}><Printer/>Drucken</button></div>
      <Sheet manifest={manifest} form={manifest.forms[current]} blank/>
    </>}
    {createPortal(<div className="builder-print"><Sheet manifest={manifest} form={manifest.forms[current]} blank/></div>,document.body)}
    {mode==='Vergleich' && <section>
      <h3>Vergleich mit {taken?source.name+' · '+source.version:'dem Ausgangsentwurf'}</h3>
      {!changes.length && <small>Keine Änderungen.</small>}
      {changes.map(({item,change,incompatible},i)=><div className="builder-diff" key={i}>
        <b>{item}</b><span>{incompatible && <strong>Nicht kompatibel · </strong>}{change}</span>
      </div>)}
      {warnings>0 && <label className="builder-check"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>
        Unterschiede geprüft. Alte Einträge werden weder geändert noch übernommen.</label>}
    </section>}
    {warnings>0 && <div className="builder-warning" role="status">{warnings} nicht kompatibel ·
      {' '}<button className="link" onClick={()=>setMode('Vergleich')}>Änderungen prüfen</button></div>}
    <ErrorBox message={errors[0]||action.error}/>
    <details><summary>JSON anzeigen</summary><pre>{JSON.stringify(manifest,null,2)}</pre></details>
    <small>Dieses Modul erhält eine eigene Kennung. Zunächst erhält nur die Praxisleitung Formularrechte. Installation und Aktivierung erfolgen getrennt.</small>
    <footer className="actions">
      <button className="btn" onClick={cancel}>Verwerfen</button>
      <span className="grow"/>
      <button className="btn primary" disabled={!!errors.length || (!!warnings && !confirmed)}
        onClick={()=>action.run(()=>accept(manifest))}>Zur Manifestprüfung</button>
    </footer>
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
        <label>{label}{f.required?' *':''}
          {blank ? f.type==='select'?<span>{f.options.map(x=>'□ '+x).join('     ')}</span>:
            <span className={'write-line '+f.type}>{target && 'Verweis auf '+target}</span>:
            f.type==='select'?<select defaultValue=""><option value="">Bitte wählen</option>{f.options.map((x,i)=><option key={i}>{x}</option>)}</select>:
            f.type==='reference'?<select disabled><option>Eintrag aus {target}</option></select>:
            f.type==='textarea'?<textarea autoComplete="off"/>:<input type={f.type} autoComplete="off"/>}
        </label>
      </div>
    })}
  </article>
}
