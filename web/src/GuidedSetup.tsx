import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label, fieldGrid } from '@/components/ui/field'
import { NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {useState} from 'react'
import {ArrowRight,CheckCircle2,RefreshCw,TriangleAlert} from 'lucide-react'
import type {AccessOverview} from '../../shared/access'
import type {ModuleInfo} from '../../shared/modules'
import type {Practice} from '../../shared/practice'
import {setupChanged,setupStatus,setupTrial,type SetupCheck,type SetupExample,type SetupRole,type SetupState,type SetupStep} from '../../shared/setup'
import {appointmentTypes,type User} from '../../shared/types'
import {api,ErrorBox,Loading,useAction,useQuery} from './common'
import {Modules} from './Management'
import {PracticeSettings} from './Practice'
import {SettingsRoles} from './SettingsRoles'
import {SettingsTeam} from './SettingsTeam'
import {SettingsTitle,type Saved} from './SettingsParts'
import './setup.css'

interface Props {
  actor:User
  access:AccessOverview
  adminUrl?:string
  catalogRevision?:string
  revision:number
  saved:Saved
}
interface Loaded {practice:Practice,users:User[],modules:ModuleInfo[]}

export function GuidedSetup(props:Props) {
  const revision=props.revision+'/'+props.catalogRevision
  const practice=useQuery<Practice>('/practice',revision)
  const users=useQuery<User[]>('/users',revision)
  const modules=useQuery<ModuleInfo[]>('/modules',revision)
  const error=practice.error || users.error || modules.error
  if(error) return <><ErrorBox message={error}/>
    <Button variant="outline" onPress={()=>props.saved('Einrichtung wird neu geladen')}>Erneut versuchen</Button></>
  if(!practice.data || !users.data || !modules.data) return <Loading/>
  return <Steps {...props} data={{practice:practice.data,users:users.data,modules:modules.data}}/>
}

function Steps({actor,access,adminUrl,revision,saved,data}:Props & {data:Loaded}) {
  const status=setupStatus(data)
  const [step,select]=useState<SetupStep>(status.resume)
  const summary:Record<SetupStep,string>={
    practice:data.practice.revision?status.count+' Räume':'Noch nicht gespeichert',
    team:status.reception.length+' Empfang · '+status.practitioner.length+' Behandlung',
    roles:access.roles.length+' Rollen',
    modules:status.active.length+' aktiv',
    trial:'Nur Testdaten',
  }
  const steps:{id:SetupStep,title:string,hint:string}[]=[
    {id:'practice',title:'Räume',hint:'Standort prüfen, zum Beispiel zwei Räume mit eindeutigen Namen eintragen und speichern. Die Terminart wählen Sie später für die Probe.'},
    {id:'team',title:'Konten',hint:'Zuerst vorhandene Mitglieder suchen. Empfang und Behandlung benötigen getrennte aktive Zugänge. Für Mitglieder ohne Zugang das vorhandene Konto bearbeiten und die Identität in Keycloak prüfen.'},
    {id:'roles',title:'Rechte',hint:'Der Empfang plant Termine und soll keine Behandlungsnotizen sehen. Die Behandlung braucht Lese- und Schreibrechte in der Akte. Alle Rollen eines Kontos wirken zusammen.'},
    {id:'modules',title:'Module',hint:'Nur benötigte Module auswählen. Herkunft, Rechte und Abhängigkeiten vor der Installation prüfen. Erst die gesonderte Aktivierung macht ein Modul verfügbar. Die Probe funktioniert auch ohne Fachmodul.'},
    {id:'trial',title:'Rollenprobe',hint:'Mit zwei Konten eine fiktive Terminvergabe und Behandlung durchspielen. Die Probe liest Einstellungen und Rechte. Sie legt keine Personen, Termine oder Akteneinträge an.'},
  ]
  const index=steps.findIndex(s=>s.id===step)
  const next=steps[index+1]
  function go(id:SetupStep){
    select(id)
    document.getElementById('setup-title')?.scrollIntoView({block:'start'})
  }
  return <section className="guided-setup" id="setup-title">
    <SettingsTitle title="Geführte Einrichtung"
      subtitle="Gespeicherte Einstellungen bleiben erhalten. Nach einer Pause beginnt die Anleitung beim nächsten offenen Schritt.">
      <Button variant="outline" onPress={()=>saved('Stand wird neu geladen')}><RefreshCw/>Stand neu laden</Button>
    </SettingsTitle>
    <div className="setup-steps" role="group" aria-label="Einrichtungsschritte">
      {steps.map(({id,title},i)=><Button variant="plain" key={id} type="button" aria-current={id===step?'step':undefined} onPress={()=>go(id)}>
        <b>{i+1}. {title}</b><small>{summary[id]}</small>
      </Button>)}
    </div>
    <div className="setup-guide">
      <p>{steps[index].hint}</p>
      {next && <Button variant="outline" onPress={()=>go(next.id)}>Weiter · {next.title}<ArrowRight/></Button>}
    </div>
    {step==='practice' && <PracticeSettings key={data.practice.revision} practice={data.practice} done={saved}/>}
    {step==='team' && <SettingsTeam actor={actor} access={access} saved={saved} revision={revision} adminUrl={adminUrl}/>}
    {step==='roles' && <SettingsRoles actor={actor} access={access} saved={saved}/>}
    {step==='modules' && <Modules owner isAdmin modules={data.modules} done={saved}/>}
    {step==='trial' && <Examples key={revision} state={data} refresh={()=>saved('Prüfung zurückgesetzt')}/>}
  </section>
}

const roles={reception:'Empfang',practitioner:'Behandlung'} as const
const cases=Object.keys(roles) as SetupRole[]
type Results=Partial<Record<SetupRole,SetupCheck[]>>
const allPassed=(items?:SetupCheck[])=>!!items?.length && items.every(item=>item.ok)

function Examples({state,refresh}:{state:SetupState,refresh:()=>void}) {
  const [choice,choose]=useState<SetupExample>({room:'',type:'',reception:'',practitioner:''})
  const [results,setResults]=useState<Results>({})
  const [confirmed,confirm]=useState<Partial<Record<SetupRole,boolean>>>({})
  const action=useAction()
  const complete=cases.every(role=>allPassed(results[role]) && confirmed[role])
  function change(patch:Partial<SetupExample>) {
    choose(current=>({...current,...patch}))
    setResults({});confirm({});action.clear()
  }
  const selected=cases.every(role=>choice[role] && state.users.some(u=>u.id===choice[role])) && !!choice.room && !!choice.type
  async function run(role:SetupRole) {
    confirm(current=>({...current,[role]:false}))
    setResults(current=>({...current,[role]:undefined}))
    const [practice,users,modules]=await Promise.all([
      api<Practice>('/practice'),api<User[]>('/users'),api<ModuleInfo[]>('/modules'),
    ])
    const now={practice,users,modules}
    if(setupChanged(state,now,choice)) {
      setResults({})
      confirm({})
      throw Error('Einstellungen oder Konten wurden geändert. Bitte den Stand neu laden und beide Fälle prüfen.')
    }
    const checks=setupTrial(now,choice,role)
    setResults(current=>({...current,[role]:checks}))
  }
  return <>
    <Card as="section" className={fieldGrid}>
      <h3 className="wide">Termin für Kim Beispiel · synthetische Probe</h3>
      <Label>Praxisraum<NativeSelect disabled={action.busy} value={choice.room} onChange={event=>change({room:event.target.value})}>
        <option value="">Raum auswählen</option>
        {state.practice.locations.map(l=><optgroup key={l.name} label={l.name}>
          {l.rooms.map(room=><option key={room}>{room}</option>)}</optgroup>)}
      </NativeSelect></Label>
      <Label>Terminart<NativeSelect disabled={action.busy} value={choice.type} onChange={event=>change({type:event.target.value})}>
        <option value="">Terminart auswählen</option>{appointmentTypes.map(t=><option key={t}>{t}</option>)}
      </NativeSelect></Label>
      {cases.map(role=><Label key={role}>Konto für {roles[role]}
        <NativeSelect disabled={action.busy} value={choice[role]} onChange={event=>change({[role]:event.target.value})}>
          <option value="">Konto auswählen</option>
          {state.users.map(u=><option key={u.id} value={u.id}>{u.name} · {u.email}{!u.active?' · Inaktiv':!u.keycloakId?' · Ohne Zugang':''}</option>)}
        </NativeSelect>
      </Label>)}
      <small className="wide">Die gewählte Terminart gilt für diese Probe. Die festen Kalenderarten bleiben unverändert.</small>
    </Card>
    {action.error && <div className="settings-inline"><ErrorBox message={action.error}/>
      <Button variant="outline" onPress={refresh}>Probe zurücksetzen</Button></div>}
    <div className="setup-cases">
      {cases.map(role=>{
        const user=state.users.find(u=>u.id===choice[role])
        const items=results[role]
        return <Card as="article" key={role}>
          <h3>{roles[role]}</h3>
          <p>{role==='reception'?'Den Termin anlegen. Die Behandlungsnotiz muss für den Empfang verborgen bleiben.':
            'Den Termin für die eigene Behandlung übernehmen, die Akte öffnen und den Verlauf dokumentieren.'}</p>
          {user && <small>{user.name} · {user.roleNames?.join(' · ')}</small>}
          {(user?.coverageOnly || user?.teamOnly) && <p className="settings-note">Nur innerhalb einer gültigen Zuordnung simuliert. Den tatsächlichen Zugriff am Arbeitsplatz getrennt prüfen.</p>}
          <Button type="button" isDisabled={!selected || action.busy}
            onPress={()=>action.run(()=>run(role))}>{roles[role]} prüfen</Button>
          {items && <div role="status">
            <ul>{items.map(check=><li key={check.label} className={check.ok?'passed':'failed'}>
              {check.ok?<CheckCircle2 aria-label="Erfüllt"/>:<TriangleAlert aria-label="Offen"/>}{check.label}
            </li>)}</ul>
            {allPassed(items)?<Label className="practice-check"><NativeCheckbox disabled={action.busy}
              checked={!!confirmed[role]} onChange={event=>confirm({...confirmed,[role]:event.target.checked})}/>
              Ergebnis für {roles[role]} geprüft</Label>:<p>Abweichung bei Konten, Rechten oder Räumen klären und erneut prüfen.</p>}
          </div>}
        </Card>
      })}
    </div>
    {complete && <p className="setup-passed" role="status"><CheckCircle2/>Beide Rollenproben geprüft · {choice.type} · {choice.room}</p>}
    <p className="hint">Die Simulation prüft lokale Rollenrechte zum Zeitpunkt der Abfrage. Anmeldung, tatsächliche Zuordnungen und Abläufe im Fachmodul separat testen. Die Bestätigungen gelten nur für diese Ansicht.</p>
  </>
}
