import { Badge } from '@/components/ui/badge'
import { Button, Toggle } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Card, SectionHeader } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, FormActions, Label } from '@/components/ui/field'
import { FileInput, NativeCheckbox } from '@/components/ui/input'
import { SearchInput } from '@/components/ui/search-input'
import { Community } from './Community'
import { Blueprint } from './Blueprint'
export { Audit } from './Audit'
import { lazy, Suspense, useState } from 'react'
import { FileUp, Blocks, Download, Power, Puzzle, ShieldCheck } from 'lucide-react'
import type { ModuleInfo, ModuleManifest, ModuleInspection, ModuleEvent } from '../../shared/modules'
import { api, Empty, Modal, ErrorBox, formatTimestamp, useAction } from './common'
import './module.css'

const Studio=lazy(()=>import('./Studio').then(m=>({default:m.Studio})))

const sources={bundled:'Programmpaket',offline:'Offline-Import',pinned:'Gespeicherte Fassung · Herkunft offen'}
const actions={
  'module.installed':'Installiert','module.imported':'Offline importiert','module.community':'Community-Signatur geprüft','module.upgraded':'Aktualisiert',
  'module.activated':'Aktiviert','module.deactivated':'Deaktiviert',
}
function PackageDetails({inspection,manifest,history,preview}:{
  inspection:ModuleInspection,manifest:ModuleManifest,history?:boolean,preview?:boolean,
}) {
  const action=useAction()
  const [events,setEvents]=useState<ModuleEvent[]>()
  const {publication,origin,sha256,blocked}=inspection
  const source=inspection.communityVerifiedAtImport?'Geprüfter Community-Import':sources[origin]
  return <section className="package-meta">
    <small>{source} · {publication?.license ?? 'Lizenz offen'} · {blocked ? 'Gesperrt' : 'Kompatibel'}</small>
    <Disclosure open={preview}>
      <DisclosureTrigger>Paketdetails</DisclosureTrigger>
      <dl>
        <div><dt>Kennung</dt><dd>{manifest.id} · Version {manifest.version}</dd></div>
        <div><dt>Technische Prüfung</dt><dd>Manifest gültig · API v{manifest.apiVersion} · {blocked ?? 'Laufzeit und Abhängigkeiten passen'}</dd></div>
        <div><dt>Quelle laut Herausgeber</dt><dd>{publication?.source ?? 'Keine Angabe'}</dd></div>
        <div><dt>Lizenz laut Herausgeber</dt><dd>{publication?.license ?? 'Vor Verwendung separat klären'}</dd></div>
        <div><dt>Änderungen laut Herausgeber</dt>
          {publication?.changes.map(c=><dd key={c.version}><b>{c.version}</b> · {c.summary}</dd>) ?? <dd>Keine Angaben</dd>}
        </div>
        <div><dt>SHA-256 des geprüften Manifests</dt><dd><code>{sha256}</code></dd></div>
      </dl>
      <small>Technische Prüfung ohne fachliche Freigabe. {inspection.communityVerifiedAtImport
        ? 'Die Signatur des Verzeichnisses wurde beim Import geprüft. Die Aktivierung prüft den aktuellen Stand erneut.'
        : 'Die Angaben zum Modul sind nicht einzeln signiert.'}</small>
      {history && <>
        <Button variant="link" type="button" isDisabled={action.busy} onPress={()=>action.run(async()=>{
          setEvents(await api<ModuleEvent[]>('/modules/'+manifest.id+'/history'))
        })}>{events?'Verlauf aktualisieren':'Lokalen Verlauf anzeigen'}</Button>
        <ErrorBox message={action.error}/>
        {events && <dl>
          <div><dt>{events.length ? 'Letzte Änderungen · maximal 25' : 'Keine Änderungen protokolliert'}</dt>
            {events.map((event,i)=><dd key={i}>
              {formatTimestamp(event.createdAt)} · {event.userName} · {actions[event.action]}
              {event.action==='module.upgraded' && ' auf '+event.entityId.slice(manifest.id.length+1)}
            </dd>)}
          </div>
        </dl>}
      </>}
    </Disclosure>
  </section>
}

function ModuleCard({module:m, isAdmin, owner, done}: {module:ModuleInfo, isAdmin:boolean,owner:boolean, done:(message:string) => void}) {
  const action = useAction()
  const [review,show]=useState(false)
  const next = m.active ? 'deactivate' : m.installed ? 'activate' : 'install'
  const verb = {deactivate:'deaktiviert', activate:'aktiviert', install:'installiert'}[next]
  return <Card as="article" className="module-card">
    <SectionHeader>
      <span className="module-icon"><Puzzle/></span>
      <div className="grow"><h3>{m.name}</h3><small>{m.author} · Version {m.version} · API v{m.apiVersion}</small></div>
      <Badge className={m.active ? 'green' : ''}>{m.active ? 'Aktiv' : m.installed ? 'Inaktiv' : 'Verfügbar'}</Badge>
    </SectionHeader>
    <p>{m.description}</p>
    <div className="form-tags">{m.forms.map(f=><Badge key={f.id}>{f.name}</Badge>)}</div>
    {import.meta.env.MODE === 'public-demo' && <Disclosure className="demo-fields">
      <DisclosureTrigger>Formularfelder ansehen</DisclosureTrigger>
      {m.forms.map(form=><div key={form.id}><b>{form.name}</b>
        <p>{form.fields.map(field=>field.label).join(' · ')}</p>
      </div>)}
    </Disclosure>}
    <div className="permissions">
      <b><ShieldCheck size={16}/>Berechtigungen</b>
      <span>{m.permissions.map(p => p === 'entries:read' ? 'Eigene Einträge lesen' : 'Eigene Einträge anlegen').join(' · ') || 'Keine'}</span>
      {m.series && <span>Empfang · Verordnung und Terminplanung ohne Behandlungsnotizen</span>}
      {m.reservations && <span>Platzvergabe · {m.reservations.capacity} Plätze je Termin · {m.reservations.waitlist?'Mit':'Ohne'} Warteliste. Die Anmeldung lässt sich ohne Aktenzugriff freigeben.</span>}
      {(m.quotaSeries || m.explicitAccess) && <span>Vertrauliche Inhalte · Nur die Praxisleitung erhält automatisch Zugriff. Formularrechte für weitere Rollen einzeln vergeben.</span>}
      {m.invoicing && <span>Die Behandlung erfasst Leistungen. Nur die Praxisleitung hat automatisch Zugriff auf Rechnungen und Zahlungen.</span>}
      {m.dependencies.length > 0 && <span>Benötigt {m.dependencies.map(d => d.id + ' ' + d.version).join(', ')}</span>}
    </div>
    {m.inspection && <PackageDetails key={m.version+String(m.active)} inspection={m.inspection} manifest={m} history={owner && m.installed}/>}
    <ErrorBox message={action.error || m.inspection?.blocked || m.unsupportedReason}/>
    {owner && m.upgrade?.invoicing && <p>Mit dem Update wird die Leistungserfassung zur Privatabrechnung.</p>}
    {owner && m.upgrade && <Button variant="outline" onPress={()=>show(true)}>Update auf {m.upgrade.version} prüfen</Button>}
    {owner && review && m.upgrade && <Modal title="Modul aktualisieren" onClose={()=>{if(!action.busy)show(false)}}>
      <Form layout="grid" onSubmit={action.submit(async()=>{
        await api('/modules/'+m.id+'/upgrade','POST',{from:m.version,version:m.upgrade!.version,confirmed:true})
        show(false)
        done(m.name+' aktualisiert')
      })}>
        <h3 className="wide">{m.name} · {m.version} → {m.upgrade.version}</h3>
        <p className="wide">{m.upgrade.description}</p>
        {m.upgrade.publication && <p className="wide">{m.upgrade.publication.license} · {m.upgrade.publication.changes[0].summary}</p>}
        <div className="wide form-tags">{m.upgrade.forms.map(f=><Badge key={f.id}>{f.name}</Badge>)}</div>
        {m.upgrade.invoicing ? <>
          <p className="wide">Erfasste Leistungen und die CSV-Ausgabe bleiben erhalten. Es entstehen keine Rechnungen oder Zahlungen durch das Update. Ein Rückwechsel benötigt eine Sicherung.</p>
          <p className="wide">Die Behandlung behält die Leistungserfassung. Nur die Praxisleitung erhält automatisch Zugriff auf die Privatabrechnung. Alle Finanzleserechte sind miteinander verbunden. Schreiben, Ausstellen, Stornieren und Buchen lassen sich einzeln vergeben.</p>
        </> : m.upgrade.quotaSeries ? <>
          <p className="wide">Nur die Praxisleitung erhält alle Formularrechte automatisch. Eigene Leserechte bleiben erhalten. Schreibrechte ohne die nötigen Leserechte entfallen. Betroffene Sitzungen werden beendet.</p>
          <p className="wide">Bestehende Verweise und dokumentierte Einheiten bleiben erhalten. Sitzungen ohne Mengenangabe zählen jeweils als eine Einheit. Vor der Rechtevergabe auch alte Notizen prüfen. Ein Rückwechsel benötigt eine Sicherung.</p>
        </> : m.upgrade.goalSeries ? <p className="wide">Alte Ziele bleiben erhalten. Ohne eindeutige Verknüpfung bleibt der Vorgänger ungeklärt. Für Änderungen am Zielverlauf alle fünf Leserechte einzeln prüfen. Das Update gewährt keine zusätzlichen Rechte. Ein Rückwechsel benötigt eine Sicherung.</p> : <>
          <p className="wide">Empfang und Behandlung dürfen Verordnungen aufnehmen und Termine zuordnen. Nur die Behandlung und die Praxisleitung erhalten automatisch die neuen klinischen Formularrechte. Eigene Rollen prüfen.</p>
          <p className="wide">Alte Einträge bleiben erhalten. Für die Zählung älterer Sitzungen Termin und Nachweis ergänzen. Ein Rückwechsel benötigt eine Sicherung.</p>
        </>}
        <Label className="wide practice-check"><NativeCheckbox required disabled={action.busy}/>Sicherung und zusätzliche Rechte geprüft</Label>
        <ErrorBox message={action.error}/>
        <FormActions><Button variant="outline" type="button" isDisabled={action.busy} onPress={()=>show(false)}>Abbrechen</Button>
          <Button type="submit" isDisabled={action.busy}>Update installieren</Button></FormActions>
      </Form>
    </Modal>}
    <div className="module-actions">
      <small>{m.kind === 'declarative' ? 'Deklaratives Modul' : m.kind}</small>
      {isAdmin && <Button variant={!m.active ? 'default' : 'outline'} isDisabled={(!m.active && !!(m.inspection?.blocked || m.unsupportedReason)) || action.busy} onPress={() => action.run(async () => {
        await api('/modules/' + m.id + '/' + next, 'POST')
        done(m.name + ' ' + verb)
      })}>{!m.installed ? <Download/> : <Power/>}{m.active ? 'Deaktivieren' : m.installed ? 'Aktivieren' : 'Installieren'}</Button>}
    </div>
  </Card>
}

export function Modules({modules,isAdmin,owner,done}: {modules:ModuleInfo[], isAdmin:boolean, owner:boolean, done:(message:string) => void}) {
  const [filter,setFilter]=useState('all')
  const [query,search]=useState('')
  type Review={manifest:ModuleManifest,inspection:ModuleInspection}
  const [review,setPreview]=useState<Review>()
  const preview=review?.manifest
  const action=useAction()
  const visible=modules.filter(m=> (filter==='all' || (filter==='installed'?m.installed:!m.installed)) &&
    [m.name,m.id,m.author,m.description,m.upgrade?.name,m.upgrade?.description,m.inspection?.publication?.license,m.inspection?.publication?.source,
      m.inspection && sources[m.inspection.origin],...m.forms.map(f=>f.name)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="page">
    <SectionHeader><div><h2>Modulkatalog</h2><small>{modules.filter(m=>m.active).length} aktiv · {modules.length} lokale Module</small></div>
      {isAdmin && <div className="catalog-author">
        {owner && <Suspense fallback={<small>Studio lädt …</small>}><Studio modules={modules} done={done}
          accept={async m=>setPreview(await api<Review>('/modules/preview?inspection=true','POST',m))}/></Suspense>}
        {owner && <Community done={done}/>}
        {owner && <Blueprint kind="form" accept={async m=>setPreview(await api<Review>('/modules/preview?inspection=true','POST',m))}/>}
        <Label button="outline" className="file-button"><FileUp/>Manifest importieren
        <FileInput accept=".json,.yaml,.yml" disabled={action.busy} onChange={event=>{
          const file=event.target.files?.[0];event.target.value=''
          if (file) void action.run(async()=>{
            if (file.size>128*1024) throw new Error('Das Manifest darf höchstens 128 KiB groß sein.')
            const raw=await file.text()
            let data
            try { data=/\.ya?ml$/i.test(file.name)?{format:'yaml',source:raw}:JSON.parse(raw) } catch { throw new Error('Bitte eine gültige JSON- oder YAML-Datei wählen.') }
            setPreview(await api<Review>('/modules/preview?inspection=true','POST',data))
          })
        }}/></Label></div>}
    </SectionHeader>
    <div className="catalog-tools">
      <ButtonGroup aria-label="Modulstatus">{[['all','Alle'],['installed','Installiert'],['available','Verfügbar']].map(([value,label])=>
        <Toggle variant="plain" key={value} isSelected={filter===value} onPress={()=>setFilter(value)}>{label}</Toggle>)}</ButtonGroup>
      <SearchInput aria-label="Module suchen" placeholder="Module oder Formulare suchen" value={query} onChange={e=>search(e.target.value)}/>
    </div>
    {!preview && <ErrorBox message={action.error}/>}
    {!visible.length && <Empty icon={Blocks}>Keine passenden Module gefunden.</Empty>}
    <div className="module-grid">{visible.map(m=><ModuleCard key={m.id} module={m} owner={owner} isAdmin={isAdmin} done={done}/>)}</div>
    <p className="hint">Aktive Formulare erscheinen bei entsprechender Berechtigung in der Patientenakte. Die Praxisleitung kann frühere Einträge inaktiver Module im Modularchiv der jeweiligen Akte nachlesen.</p>
    {preview && review && <Modal title="Manifest prüfen" onClose={()=>{if(!action.busy)setPreview(undefined)}}>
      <h3>{preview.name}</h3>
      <small>{preview.id} · {preview.author} · Version {preview.version}</small>
      <p className="hint">{preview.description}</p>
      {preview.reservations && <p className="hint">Platzgrenze je Termin · {preview.reservations.capacity} · Warteliste {preview.reservations.waitlist?'aktiv':'aus'}.
        Die Buchungsrechte können ohne Aktenzugriff vergeben werden. Die Regeln bleiben bei Updates erhalten.</p>}
      {preview.series && <p className="hint">Der Empfang erhält das Recht zur Verordnungsaufnahme und Terminplanung. Klinische Verlaufsangaben bleiben davon getrennt.</p>}
      <div className="form-tags">{preview.forms.map(f=><Badge key={f.id}>{f.name} · {f.fields.length} Felder</Badge>)}</div>
      <p className="hint">Eigene Einträge {preview.permissions.includes('entries:write')?'lesen und anlegen':'lesen'}. {preview.quotaSeries || preview.explicitAccess
        ? 'Nur die Praxisleitung erhält automatisch Formularrechte. Weitere Rollen einzeln prüfen.'
        : preview.invoicing ? 'Die Behandlung erhält die Leistungserfassung. Nur die Praxisleitung erhält automatisch alle Rechte der Privatabrechnung.'
        : 'Praxisleitung und Behandlung erhalten die Formularrechte.'} Die Aktivierung erfolgt separat.</p>
      {preview.dependencies.length>0 && <p className="hint">Benötigt {preview.dependencies.map(d=>d.id+' '+d.version).join(', ')}</p>}
      <PackageDetails inspection={review.inspection} manifest={preview} preview/>
      <ErrorBox message={action.error || review.inspection.blocked}/>
      <FormActions><span className="grow"/><Button variant="outline" type="button" onPress={()=>setPreview(undefined)}>Abbrechen</Button>
        <Button isDisabled={action.busy || !!review.inspection.blocked} type="button" onPress={()=>action.run(async()=>{
          await api('/modules/import','POST',preview)
          setPreview(undefined);setFilter('installed');search('');done(preview.name+' installiert')
        })}>Installieren</Button></FormActions>
    </Modal>}
  </div>
}

