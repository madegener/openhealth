import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { FieldSet, Form, FormActions, Label } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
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
    <Button variant="outline" onPress={()=>show(true)}><Sparkles size={16}/>{title}</Button>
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
        <Label>Installiertes Formular<NativeSelect value={source} disabled={action.busy} onChange={e=>pick(e.target.value)}>
          <option value="">Vorlage auswählen</option>
          {eligible.map(m=><option key={m.id} value={m.id}>{m.name} · {m.version} · {m.id}</option>)}
        </NativeSelect></Label>
        <small>Der Baukasten übernimmt nur den Aufbau. Antworten und Rechte bleiben im Original.</small>
        <FormActions as="div"><Button variant="outline" isDisabled={!base || action.busy} onPress={()=>base && set({manifest:base})}>
          Als Kopie bearbeiten</Button></FormActions>
      </section>}
    </>}
    <Form onSubmit={action.submit(async()=>{
      pick('')
      set(await api<Proposal>('/ai/blueprint','POST',{kind:config.kind,mode,description:text}))
    })}>
      <FieldSet disabled={action.busy}>
        <Label>Methode<NativeSelect value={mode} onChange={e=>{setMode(e.target.value);set(undefined);action.clear()}}>
          <option value="pattern">Satzmuster · ohne Modell</option>
          {ai.data?.model && <option value="model">Lokales Modell · {ai.data.model}</option>}
        </NativeSelect></Label>
        <Label>Beschreibung<Textarea rows={3} data-focus value={text} minLength={5} maxLength={1600} required placeholder={sample}
          onChange={e=>{change(e.target.value);set(undefined);action.clear()}}/></Label>
        <small>{mode==='model'?'Nur die Beschreibung wird an den lokalen Modelldienst übermittelt.':
          form?'Felder durch Kommas trennen, Pflichtfelder mit * kennzeichnen.':'Verfügbare Auslöser · '+Object.values(triggers).join(' · ')}</small>
        <FormActions as="div">
          <Button variant="link" type="button" onPress={()=>{change(sample);set(undefined);action.clear()}}>Beispiel einsetzen</Button>
          <span className="grow"/>
          <Button variant="outline" type="submit" isDisabled={action.busy}>{action.busy?'Bitte warten …':'Entwurf erzeugen'}</Button>
        </FormActions>
      </FieldSet>
    </Form>
    {proposal && 'rule' in proposal && <section>
      <h3>{proposal.rule.name}</h3>
      <p>{triggers[proposal.rule.event!]} · nach {proposal.rule.delay} Tagen · {proposal.rule.title}</p>
      <small>Die Regel ist zunächst pausiert. Zuständigkeit und Vorschau im Regeleditor prüfen.</small>
      <Disclosure><DisclosureTrigger>JSON anzeigen</DisclosureTrigger><pre>{JSON.stringify(proposal.rule,null,2)}</pre></Disclosure>
    </section>}
    <ErrorBox message={action.error}/>
    <FormActions>
      <Button variant="outline" onPress={close}>Verwerfen</Button>
      {proposal && <Button isDisabled={action.busy} onPress={()=>action.run(accept)}>
        Im Regeleditor prüfen</Button>}
    </FormActions>
  </div>
}
