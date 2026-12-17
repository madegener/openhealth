// SPDX-License-Identifier: AGPL-3.0-only
import {useState} from 'react'
import {useFieldArray,useFormContext} from 'react-hook-form'
import {assignProof,preflight,type Folder,type Entry,type Point} from '../../shared/germany-lab'
import {extraFields,lockedBy,prerequisites,type ReviewPoint} from '../../shared/germany-review'
import {FormField} from './components/form-field'
import {requests} from './germany-requests'
import {saveFile} from './local-file'

export async function fileDigest(file:File){
  if(!file.size||file.size>32*1024*1024||!crypto.subtle)
    throw Error('Nur nichtleere Testdateien bis 32 MiB lokal, über HTTPS oder localhost prüfen.')
  const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}

function Risks({disabled}:{disabled:boolean}){
  const {control,register}=useFormContext<Folder>()
  const name='entries.M3.review.risks'
  const {fields,append,remove}=useFieldArray({control,name})
  return <>
    {fields.map((field,i)=><fieldset key={field.id} disabled={disabled} className="studio-source studio-example">
      <legend>Risiko {i+1}</legend>
      <div className="form-grid">
        <FormField label="Gefährdung" maxLength={240} {...register(`${name}.${i}.hazard` as const)}/>
        <FormField label="Schutzmaßnahme" maxLength={240} {...register(`${name}.${i}.control` as const)}/>
        <FormField label="Test-ID" maxLength={240} {...register(`${name}.${i}.test` as const)}/>
        <FormField as="select" label="Wirksamkeitstest" {...register(`${name}.${i}.result` as const)}>
          <option value="">Bitte auswählen</option><option>Bestanden</option><option>Fehler</option>
        </FormField>
        <FormField label="Restrisiko" maxLength={240} {...register(`${name}.${i}.residual` as const)}/>
        <FormField label="Verantwortlich" maxLength={240} {...register(`${name}.${i}.owner` as const)}/>
      </div>
      <button type="button" className="btn" onClick={()=>{if(confirm('Risiko '+(i+1)+' entfernen?'))remove(i)}}>Risiko {i+1} entfernen</button>
    </fieldset>)}
    <button type="button" className="btn" disabled={disabled||fields.length>=25}
      onClick={()=>append({hazard:'',control:'',test:'',result:'',owner:'',residual:''})}>Risiko ergänzen</button>
  </>
}

export function GermanyReview({folder,id,go,update,wait}:{folder:Folder,id:ReviewPoint,go:(p:Point)=>void,
  update:(entry:Entry)=>void,wait:(busy:boolean)=>void}){
  const {register}=useFormContext<Folder>()
  const row=folder.entries[id]
  const [message,notify]=useState('')
  const [checked,show]=useState(false)
  const {issues,notes,roles,missing,invalid}=preflight(folder,id)
  const blocker=lockedBy(folder,id)
  const drafts=requests(folder,id)
  async function checkFile(file:File,role:string,existing?:string){
    wait(true)
    notify('')
    try{
      const digest=await fileDigest(file)
      if(existing)notify(roles[role]+(digest===existing?' · SHA-256 stimmt überein.':' · Datei weicht ab. Zuordnung unverändert.'))
      else update(assignProof(folder,id,role,digest))
    }catch(error){notify(error instanceof Error?error.message:'Datei konnte nicht geprüft werden.')}
    finally{wait(false)}
  }
  return <details className="de-review">
    <summary>Vorprüfung und Entwürfe · {issues.length?issues.length+' Hinweise':'Regeln im Test erfüllt'} · {missing.length} Belege fehlen</summary>
    <div className="studio-source">
      {!!prerequisites[id]?.length&&<div className="studio-row">
        <strong>Bezug prüfen</strong>
        {prerequisites[id]!.map(p=><button type="button" key={p} className="btn" onClick={()=>go(p)}>Zu {p}</button>)}
      </div>}
      <div className="form-grid">
        {Object.entries(extraFields[id]).map(([key,f])=>{
          const attrs=register(`entries.${id}.review.fields.${key}` as const)
          const common={label:f.label,disabled:!!blocker,error:checked?invalid[key]:undefined}
          return f.options?<FormField key={key} as="select" {...attrs} {...common}>
            <option value="">Bitte auswählen</option>{f.options.map(o=><option key={o}>{o}</option>)}
          </FormField>:<FormField key={key} {...attrs} {...common} type={f.date?'date':'text'} maxLength={240}/>
        })}
      </div>
      {id==='M3'&&<Risks disabled={!!blocker}/>}
      {notes.map(note=><div className="studio-banner" key={note}>{note}</div>)}
      {issues.length?<div>
        <strong>Vor der Belegzuordnung</strong>
        <ul>{[...new Set(issues)].map(issue=><li key={issue}>{issue}</li>)}</ul>
        <button type="button" className="btn" onClick={()=>show(true)}>Fehlende Prüffelder markieren</button>
      </div>:<strong>Interne Regeln im Test erfüllt. Externe Entscheidung ausstehend.</strong>}
      <div className="studio-row">
        {drafts.map(d=><button className="btn" key={d.name} type="button"
          onClick={()=>saveFile(new Blob([d.text],{type:'text/plain;charset=utf-8'}),'DE-'+d.name+'.txt')}>
          Entwurf {d.name} laden</button>)}
      </div>
      <small>Bearbeitbare Textdateien mit Testwerten. Vor einer Anfrage unabhängig prüfen. Kein Versand.</small>
      <details>
        <summary>Einzelbelege · {Object.keys(roles).length-missing.length} von {Object.keys(roles).length} zugeordnet</summary>
        <div className="studio-source">
          <small>Je Rolle eine eigene Testdatei. Nur der SHA-256-Wert bleibt in der Mappe. Inhalt, Herkunft und Signatur bleiben ungeprüft.</small>
          {Object.entries(roles).map(([role,label])=>{
            const hash=row.review?.proofs.find(p=>p.role===role)?.sha256
            return <div key={role} className="studio-banner">
              <strong>{label}</strong>
              {hash&&<small>SHA-256 · {hash}</small>}
              <div className="studio-row">
                {issues.length?<small>Vorprüfung abschließen</small>:<label className="btn file-button">{hash?'Vergleichen':'Zuordnen'}
                  <input type="file" aria-label={(hash?'Vergleichen · ':'Zuordnen · ')+label} onChange={e=>{
                    const file=e.target.files?.[0]
                    e.target.value=''
                    if(file)void checkFile(file,role,hash)
                  }}/>
                </label>}
                {hash&&<button type="button" className="btn" aria-label={'Lösen · '+label}
                  onClick={()=>{update(assignProof(folder,id,role));notify('')}}>Lösen</button>}
              </div>
            </div>
          })}
          <div role="status">{message}</div>
        </div>
      </details>
    </div>
  </details>
}
