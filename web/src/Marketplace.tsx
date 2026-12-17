import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, FormActions, Label } from '@/components/ui/field'
import { NativeCheckbox } from '@/components/ui/input'
import {useState} from 'react'
import {Archive,FolderOpen,RefreshCw,ShieldCheck} from 'lucide-react'
import {can} from '../../shared/access'
import {marketKinds,type MarketOffer,type MarketplaceReview,type MarketSnapshot,type MarketSource} from '../../shared/marketplace'
import {profileKinds,profileLabel,type PracticeProfile} from '../../shared/profiles'
import type {User} from '../../shared/types'
import {api,ErrorBox,formatTimestamp,Loading,Modal,padDate,saveFile,useAction,useQuery} from './common'
import './module.css'
import './marketplace.css'

type Decision={label:string,action:'sync'|'pause'|'reconcile'|'install'|'download'|'archive',source:MarketSource,item?:MarketOffer}
type Decide=(d:Decision)=>void
const stamp=(time:number)=>formatTimestamp(new Date(time).toISOString())

function Snapshot({name,info}:{name:string,info:MarketSnapshot}) {
  return <section className="market-snapshot">
    <strong>{name} · Stand {info.revision}</strong>
    <p>Gültig bis {stamp(info.expires)}</p>
    <p>Rückrufe · {info.recalls.join(', ')||'Keine'}</p>
    <p>Lokale Sperren · {info.blocks.join(', ')||'Keine'}</p>
    <Disclosure><DisclosureTrigger>SHA-256 des Spiegels</DisclosureTrigger><code>{info.digest}</code></Disclosure>
  </section>
}

function Details({item}:{item:MarketOffer}) {
  return <>
    <p>{item.author} · {item.source}{item.manifest?.publication && ' · '+item.manifest.publication.license}</p>
    <p>Pflegeende · {item.maintainedUntil?padDate(item.maintainedUntil):'Keine Angabe'}</p>
    <p>Kompatibel · {item.compatible?'OpenHealth '+item.compatible.join(', '):'Nur API 1 angegeben'}</p>
    {item.manifest && <>
      <p>{item.manifest.description}</p>
      <p>Rechte · {item.manifest.forms.flatMap(f=>item.manifest!.permissions.map(p=>f.id+'.'+p.slice(8))).join(', ')}</p>
    </>}
    {item.profile && item.profile.items.map((row,i)=><p key={i}>{profileKinds[row.kind]} · {profileLabel(row)}</p>)}
    <Disclosure><DisclosureTrigger>Prüfsumme und Inhalt</DisclosureTrigger>
      <code>{item.sha256}</code>
      {(item.manifest || item.profile) && <pre>{JSON.stringify(item.manifest??item.profile,null,2)}</pre>}
    </Disclosure>
  </>
}

function Offer({item,source,decide}:{item:MarketOffer,source:MarketSource,decide:Decide}) {
  return <article className="market-offer" aria-label={item.name}>
    <div>
      <small>{marketKinds[item.kind]} · {item.id} · {item.version}</small>
      <h3>{item.name}</h3>
      <Details item={item}/>
    </div>
    <div className="market-decisions">
      {item.conflicts.length>0 && <strong>Herausgeberkonflikt mit {item.conflicts.join(', ')}.</strong>}
      {item.blocked && !item.blocked.startsWith('Herausgeberkonflikt') && <p>{item.blocked}</p>}
      {item.installed && <p>{item.installed.active?'Aktiv':'Inaktiv · Einträge im Modularchiv'}</p>}
      {item.installed?.active && <Button variant="outline" onPress={()=>decide({source,item,action:'archive',label:'Fassung archivieren'})}>
        <Archive/>Fassung archivieren
      </Button>}
      {!item.blocked && (item.profile?
        <Button variant="outline" onPress={()=>decide({source,item,action:'download',label:'Profil herunterladen'})}>Profil prüfen</Button>:
        <Button variant="outline" onPress={()=>decide({source,item,action:'install',label:'Inaktiv installieren'})}>Installation prüfen</Button>)}
    </div>
  </article>
}

function Directory({source,decide}:{source:MarketSource,decide:Decide}) {
  const {local,candidate,recovery,error,recoveryError,paused}=source
  const changed=candidate && candidate.digest!==local?.digest
  return <Card as="section" className="market-directory package-meta" aria-label={'Verzeichnis '+source.id}>
    <SectionHeader>
      <div>
        <h2>{source.catalog}</h2>
        <p>{source.id} · {paused?'Pausiert':local?'Übernommen':'Zur Prüfung'} · {candidate?'Signatur geprüft':'Quelle nicht verfügbar'}</p>
      </div>
      {local && !paused && <Button variant="outline" onPress={()=>decide({source,action:'pause',label:'Quelle pausieren'})}>Quelle pausieren</Button>}
    </SectionHeader>
    <p>Herausgeberschlüssel · SHA-256</p><code>{source.anchor}</code>
    <ErrorBox message={error}/>
    <ErrorBox message={recoveryError && 'Getrennte Sperrliste · '+recoveryError}/>
    <div className="market-comparison">
      {local && <Snapshot name="Lokal" info={local}/>}
      {changed && <Snapshot name="Angeboten" info={candidate}/>}
      {recovery && <Snapshot name="Getrennte Sperrliste" info={recovery}/>}
    </div>
    {recovery?
      <Button onPress={()=>decide({source,action:'reconcile',label:'Sperrliste abgleichen'})}>Sperrliste abgleichen</Button>:
      !recoveryError && candidate && (paused || changed) &&
      <Button onPress={()=>decide({source,action:'sync',label:'Stand übernehmen'})}>Stand übernehmen</Button>}
    {source.offers.map(item=><Offer key={item.id+'@'+item.version} item={item} source={source} decide={decide}/>)}
    {!source.offers.length && <p>Keine Pakete verfügbar.</p>}
  </Card>
}

function Confirmation({decision,revision,close,done}:{decision:Decision,revision:number,close:()=>void,done:(note:string)=>void}) {
  const {action,label,source,item}=decision
  const submit=useAction()
  const snapshot=action==='reconcile'?source.recovery:source.candidate
  const messages={
    pause:'Alle aktiven Module dieser Quelle und ihre abhängigen Module werden deaktiviert. Bisherige Einträge bleiben im Modularchiv.',
    archive:'Die Fassung wird deaktiviert. Bisherige Einträge bleiben in der Patientenakte unter „Modularchiv“ lesbar.',
    install:'Die Installation bleibt inaktiv. Rollen und Rechte unter „Module“ vor der Aktivierung prüfen.',
    download:'Die JSON-Datei ist unverschlüsselt. Vor der Übernahme unter „Praxisprofile“ alle Inhalte und lokalen Zuordnungen prüfen.',
    sync:'Rückrufe und lokale Sperren bleiben erhalten. Betroffene Module und ihre abhängigen Module werden deaktiviert.',
    reconcile:'Getrennte Kopie mit dem wiederhergestellten Stand abgleichen. Betroffene Module und ihre abhängigen Module werden deaktiviert. Keine automatische Aktivierung.',
  }
  return <Modal title={label} onClose={close}>
    <Form className="package-meta market-confirm" onSubmit={submit.submit(async()=>{
      const common={source:source.id,revision,confirmed:true}
      const verified={...common,digest:snapshot?.digest}
      const selected={...verified,id:item?.id,sha256:item?.sha256}
      if(action==='archive') {
        await api('/modules/'+item!.id+'/deactivate','POST',{})
        done('Fassung archiviert. Einträge sind in der Patientenakte unter „Modularchiv“ lesbar.')
      } else if(action==='download') {
        const profile=await api<PracticeProfile>('/marketplace/download','POST',selected)
        saveFile(new Blob([JSON.stringify(profile)],{type:'application/json'}),item!.id+'-'+item!.version+'.json')
        done('Praxisprofil zum Einlesen gespeichert.')
      } else if(action==='install') {
        await api('/marketplace/install','POST',selected)
        done(item!.name+' inaktiv installiert.')
      } else {
        const result=await api<{stopped:string[]}>('/marketplace/'+action,'POST',action==='pause'?common:verified)
        done((action==='reconcile'?'Sperrliste abgeglichen.':action==='pause'?'Quelle pausiert.':'Stand übernommen.')+
          (result.stopped.length?' Deaktiviert · '+result.stopped.join(', '):''))
      }
    })}>
      <strong>{source.catalog} · {source.id}</strong>
      <p>Herausgeberschlüssel · SHA-256</p><code>{source.anchor}</code>
      {item?<><h3>{item.name} · {item.version}</h3><Details item={item}/></>:
        action!=='pause' && snapshot && <Snapshot name="Signatur geprüft" info={snapshot}/>}
      <p>{messages[action]}</p>
      <ErrorBox message={submit.error}/>
      <Label className="practice-check"><NativeCheckbox required/>Herkunft, Stand und Auswirkungen geprüft</Label>
      <FormActions>
        <Button variant="outline" type="button" onPress={close}>Abbrechen</Button>
        <Button type="submit" isDisabled={submit.busy}>{label}</Button>
      </FormActions>
    </Form>
  </Modal>
}

export function Marketplace({me,refresh}:{me:User,refresh:()=>void}) {
  const [epoch,update]=useState(0)
  const [decision,decide]=useState<Decision>()
  const [notice,show]=useState('')
  const allowed=me.roles?.includes('admin') && !me.coverageOnly && !me.teamOnly && can(me,'core.modules.install')
  const {data,error}=useQuery<MarketplaceReview>(allowed?'/marketplace':null,epoch)
  if(!allowed) return <ErrorBox message="Nur für die Praxisleitung verfügbar."/>
  if(!data || error) return <Loading error={error}/>
  return <section className="page marketplace">
    <div className="market-wrap">
      <SectionHeader>
        <div>
          <h2>Lokale Verzeichnisse</h2>
          <small>OpenHealth {data.version} · Abgleich mit freigegebenen Lesekopien</small>
        </div>
        <Button variant="outline" onPress={()=>{update(n=>n+1);show('')}}><RefreshCw/>Neu prüfen</Button>
      </SectionHeader>
      {notice && <p className="market-notice" role="status"><ShieldCheck size={18}/>{notice}</p>}
      {data.sources.length===0 && <Card as="section" className="market-empty">
        <FolderOpen/><h3>Noch kein Verzeichnis eingerichtet</h3>
        <p>Ein eigenes Verzeichnis oder das eines Herausgebers lokal spiegeln. Die technische Betreuung bindet die geprüfte Lesekopie und den öffentlichen Schlüssel am Praxisserver ein.</p>
        <p>Die Anleitung steht unter <code>docs/marktplatz.md</code> im Projekt.</p>
      </Card>}
      {data.sources.map(source=><Directory key={source.id} source={source} decide={decide}/>)}
      {decision && <Confirmation decision={decision} revision={data.revision} close={()=>decide(undefined)}
        done={note=>{decide(undefined);show(note);update(n=>n+1);refresh()}}/>}
    </div>
  </section>
}
