import {useState} from 'react'
import {ShieldCheck} from 'lucide-react'
import type {CommunityCandidate,CommunityReview} from '../../shared/community'
import type {ModuleField} from '../../shared/modules'
import {api,ErrorBox,formatTimestamp,Loading,Modal,useAction,useQuery} from './common'

function Example({field}:{field:ModuleField}) {
  switch(field.type) {
    case 'reference':return <span>Verweis auf {field.formId}</span>
    case 'select':return <span>{field.options.join(' · ')}</span>
    case 'number':return <span>{field.min ?? field.max ?? 1}</span>
    case 'date':return <span>12.01.2026</span>
    default:return <span>Beispieleingabe</span>
  }
}

function Candidate({item,digest,close,done}:{item:CommunityCandidate,digest:string,close:()=>void,done:(message:string)=>void}) {
  const {manifest:m,added,removed,blocked,installed,sha256}=item
  const action=useAction()
  return <form className="package-meta" onSubmit={action.submit(async()=>{
    await api('/modules/community/install','POST',{id:m.id,sha256,digest,confirmed:true})
    close()
    done(m.name+' inaktiv installiert')
  })}>
    <h3>{m.name} · {m.version}</h3>
    <p>{m.description}</p>
    <dl>
      <div><dt>Herkunft laut Herausgeber</dt><dd>{m.author} · {m.publication?.source} · {m.publication?.license}</dd></div>
      <div><dt>SHA-256 des Manifests</dt><dd><code>{sha256}</code></dd></div>
      <div><dt>Formularrechte im Vergleich {installed?'zu '+installed:'zur Erstinstallation'}</dt>
        <dd>Neu · {added.join(', ') || 'Keine'}</dd>
        <dd>Entfallen · {removed.join(', ') || 'Keine'}</dd>
        <dd>Nach der Installation die Rollen für Praxisleitung und Behandlung prüfen. Die Aktivierung erfolgt separat.</dd>
      </div>
    </dl>
    <details open>
      <summary>Beispielvorschau ohne Patientendaten</summary>
      {m.forms.map(form=><div key={form.id} className="community-sample">
        <b>{form.name}</b>
        <dl>{form.fields.map(field=><div key={field.id}>
          <dt>{field.label} {field.required && '· Pflichtfeld'}</dt>
          <dd><Example field={field}/></dd>
        </div>)}</dl>
      </div>)}
    </details>
    <ErrorBox message={blocked || action.error}/>
    {!blocked && <>
      <label className="practice-check"><input type="checkbox" required/>Herkunft, Version und Rechte geprüft</label>
      <footer className="actions"><button type="submit" className="btn primary" disabled={action.busy}>Inaktiv installieren</button></footer>
    </>}
  </form>
}

function Mirror({close,done}:{close:()=>void,done:(message:string)=>void}) {
  const {data,error}=useQuery<CommunityReview>('/modules/community')
  const [picked,pick]=useState('')
  if(error) return <><ErrorBox message={error}/><p className="hint">Die Praxisleitung kann über die optionale Compose-Datei für Community-Module einen geprüften Offline-Spiegel einbinden.</p></>
  if(!data) return <Loading/>
  const item=data.items.find(m=>m.manifest.id===picked) ?? data.items[0]
  return <div className="package-meta">
    <strong>Signatur geprüft · {data.catalog} · Stand {data.revision}</strong>
    <p>Gültig bis {formatTimestamp(new Date(data.expires).toISOString())}</p>
    <details><summary>Prüfschlüssel und Spiegel</summary>
      <p>Öffentlicher Schlüssel · SHA-256</p><code>{data.anchor}</code>
      <p>Lokaler Spiegel · SHA-256</p><code>{data.digest}</code>
    </details>
    {item ? <>
      <label className="community-picker">Modul auswählen
        <select value={item.manifest.id} onChange={event=>pick(event.target.value)}>
          {data.items.map(({manifest:m,blocked})=><option key={m.id} value={m.id}>{m.name} · {m.version}{blocked?' · Gesperrt':''}</option>)}
        </select>
      </label>
      <Candidate key={item.sha256} item={item} digest={data.digest} close={close} done={done}/>
    </> : <p className="hint">Keine Module in diesem Verzeichnis.</p>}
  </div>
}

export function Community({done}:{done:(message:string)=>void}) {
  const [show,toggle]=useState(false)
  const close=()=>toggle(false)
  return <>
    <button className="btn" onClick={()=>toggle(true)}><ShieldCheck/>Community-Module</button>
    {show && <Modal title="Signierter Offline-Katalog" onClose={close}><Mirror close={close} done={done}/></Modal>}
  </>
}
