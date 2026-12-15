import {useState} from 'react'
import {Sparkles} from 'lucide-react'
import {FormBuilder} from './FormBuilder'
import {copyable} from '../../shared/form-builder'
import type {ModuleManifest,ModuleInfo} from '../../shared/modules'
import {triggers,type Workflow} from '../../shared/practice'
import {api,ErrorBox,Modal,useAction,useQuery} from './common'
import './blueprint.css'

type Props={kind:'form',accept:(manifest:ModuleManifest)=>Promise<void>} |
  {kind:'rule',accept:(rule:Partial<Workflow>)=>void}
type Proposal={manifest:ModuleManifest}|{rule:Partial<Workflow>}

export function Blueprint(props:Props) {
  const [open,show]=useState(false)
  const title=props.kind==='form'?'Formular entwerfen':'Regel entwerfen'
  return <>
    <button className="btn" onClick={()=>show(true)}><Sparkles size={16}/>{title}</button>
    {open && <Modal title={title} className="blueprint" onClose={()=>show(false)}>
      <Compose config={props} close={()=>show(false)}/>
    </Modal>}
  </>
}

function Compose({config,close}:{config:Props,close:()=>void}) {
  const ai=useQuery<{model:string|null}>('/ai')
  const catalog=useQuery<ModuleInfo[]>(config.kind==='form'?'/modules':null)
  const [source,pick]=useState('')
  const [mode,setMode]=useState('pattern')
  const [proposal,set]=useState<Proposal>()
  const [text,change]=useState('')
  const action=useAction()
  const form=config.kind==='form'
  const sample=form?'Formular für Erstgespräch mit Datum*, Anliegen*, Anzahl Termine und Notizen':
    'Wenn Termin abgesagt, nach 2 Tagen Ersatztermin prüfen'
  const eligible=catalog.data?.filter(copyable)
  const base=eligible?.find(item=>item.id===source)
  if(config.kind==='form' && proposal && 'manifest' in proposal) {
    return <FormBuilder source={proposal.manifest} taken={source?catalog.data?.map(m=>m.id):undefined}
      cancel={close} accept={async m=>{await config.accept(m);close()}}/>
  }
  async function accept() {
    if(config.kind==='rule' && proposal && 'rule' in proposal) config.accept(proposal.rule)
    close()
  }
  return <div>
    <p>Nur allgemeine Abläufe beschreiben. Keine Personen- oder Behandlungsdaten eingeben.</p>
    {form && <>
      <ErrorBox message={catalog.error}/>
      {!!eligible?.length && <section>
        <h3>Eigene Fassung anlegen</h3>
        <label>Installiertes Formular<select value={source} disabled={action.busy} onChange={e=>pick(e.target.value)}>
          <option value="">Vorlage auswählen</option>
          {eligible.map(m=><option key={m.id} value={m.id}>{m.name} · {m.version} · {m.id}</option>)}
        </select></label>
        <small>Der Baukasten übernimmt nur den Aufbau. Antworten und Rechte bleiben im Original.</small>
        <div className="actions"><button className="btn" disabled={!base || action.busy} onClick={()=>base && set({manifest:base})}>
          Als Kopie bearbeiten</button></div>
      </section>}
    </>}
    <form onSubmit={action.submit(async()=>{
      pick('')
      set(await api<Proposal>('/ai/blueprint','POST',{kind:config.kind,mode,description:text}))
    })}>
      <fieldset disabled={action.busy}>
        <label>Methode<select value={mode} onChange={e=>{setMode(e.target.value);set(undefined);action.clear()}}>
          <option value="pattern">Satzmuster · ohne Modell</option>
          {ai.data?.model && <option value="model">Lokales Modell · {ai.data.model}</option>}
        </select></label>
        <label>Beschreibung<textarea rows={3} data-focus value={text} minLength={5} maxLength={1600} required placeholder={sample}
          onChange={e=>{change(e.target.value);set(undefined);action.clear()}}/></label>
        <small>{mode==='model'?'Nur die Beschreibung wird an den lokalen Modelldienst übermittelt.':
          form?'Felder durch Kommas trennen, Pflichtfelder mit * kennzeichnen.':'Verfügbare Auslöser · '+Object.values(triggers).join(' · ')}</small>
        <div className="actions">
          <button type="button" className="link" onClick={()=>{change(sample);set(undefined);action.clear()}}>Beispiel einsetzen</button>
          <span className="grow"/>
          <button className="btn" disabled={action.busy}>{action.busy?'Bitte warten …':'Entwurf erzeugen'}</button>
        </div>
      </fieldset>
    </form>
    {proposal && 'rule' in proposal && <section>
      <h3>{proposal.rule.name}</h3>
      <p>{triggers[proposal.rule.event!]} · nach {proposal.rule.delay} Tagen · {proposal.rule.title}</p>
      <small>Die Regel ist zunächst pausiert. Zuständigkeit und Vorschau im Regeleditor prüfen.</small>
      <details><summary>JSON anzeigen</summary><pre>{JSON.stringify(proposal.rule,null,2)}</pre></details>
    </section>}
    <ErrorBox message={action.error}/>
    <footer className="actions">
      <button className="btn" onClick={close}>Verwerfen</button>
      {proposal && <button className="btn primary" disabled={action.busy} onClick={()=>action.run(accept)}>
        Im Regeleditor prüfen</button>}
    </footer>
  </div>
}
