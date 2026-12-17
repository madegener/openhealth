// SPDX-License-Identifier: AGPL-3.0-only
import { Button, LinkButton } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, Label } from '@/components/ui/field'
import { NativeCheckbox } from '@/components/ui/input'
import { ItemGroup } from '@/components/ui/item'
import {useEffect,useRef,useState} from 'react'
import {CalendarDays,ClipboardCheck,Download,FilePenLine,FileText,Fingerprint,RefreshCw} from 'lucide-react'
import type {Patient} from '../../shared/types'
import type {Issued} from '../../shared/portfolio-format'
import {Actions,api,downloadFile,ErrorBox,fullName,Loading,Modal,padDate,saveFile,useAction,useQuery} from './common'
import './PortfolioIssuer.css'

type Choice=Pick<Issued,'id'|'kind'|'title'|'version'|'eventDate'|'createdAt'> & {blocked?:string,corrections:number}
type Listing={state:'ready',items:Choice[],fingerprint:string}|{state:'disabled'|'invalid'}
type Review={item:Issued,token:string,corrections:number,fingerprint:string}
const icons={report:FileText,correction:FilePenLine,plan:ClipboardCheck,appointment:CalendarDays}
const stamp=(time:string)=>new Date(time).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'})

function FingerprintHint({value}:{value:string}) {
  return <div className="issuer-fingerprint"><Fingerprint size={19} aria-hidden="true"/>
    <div><strong>Fingerabdruck der Praxis · SHA-256</strong>
      <code>{value}</code><small>Zum Abgleich getrennt von der Datei übergeben.</small></div></div>
}

export function PortfolioIssuer({patient}:{patient:Patient}) {
  const endpoint='/patients/'+patient.id+'/portfolio'
  const [revision,update]=useState(0)
  const {data,error}=useQuery<Listing>(endpoint,revision)
  const [view,setView]=useState<Review>()
  const [message,setMessage]=useState('')
  const live=useRef(true)
  useEffect(()=>{live.current=true;return ()=>{live.current=false}},[])
  const preview=useAction()
  const issue=useAction()
  const item=view?.item
  function close() {if(!issue.busy) setView(undefined)}
  function refresh() {update(n=>n+1);preview.clear()}
  async function review(id:string) {
    setMessage('')
    issue.clear()
    const result=await api<Review>(endpoint+'/preview','POST',{id})
    setView(result)
  }
  async function download(form:FormData) {
    if(!view) return
    const blob=await downloadFile(endpoint+'/issue',{
      token:view.token,id:view.item.id,identityChecked:form.has('identityChecked'),
      thirdPartyChecked:form.has('thirdPartyChecked'),storageChecked:form.has('storageChecked'),
    })
    if(!live.current) return
    saveFile(blob,'OpenHealth-Kopie.json')
    setMessage(view.item.title+' · Download gestartet. '+(view.corrections && view.item.kind==='report'?
      'Alle zugehörigen Berichtigungen einzeln prüfen und mitgeben.':'Den Fingerabdruck der Praxis getrennt übergeben.'))
    setView(undefined)
    refresh()
  }
  if(error) return <ErrorBox message={error}/>
  if(!data) return <Loading/>
  return <section className="issuer">
    <div className="issuer-intro"><div>
      <h2>Persönliche Unterlagenmappe</h2>
      <p>Einzelne Kopien für {fullName(patient)} ausstellen. Nur für erfundene Daten.</p>
    </div>
    <LinkButton variant="outline" href="/unterlagen.html" download="OpenHealth-Unterlagen.html"><Download/>Offline-Leser laden</LinkButton></div>
    {data.state!=='ready'?<Card>
      <h3>{data.state==='invalid'?'Ausgabeschlüssel prüfen':'Ausgabeschlüssel einrichten'}</h3>
      <p>{data.state==='invalid'?'Die Schlüsseldatei ist nicht lesbar oder für diese Ausgabe ungeeignet.':
        'Für signierte Kopien benötigt diese Testpraxis einen eigenen Ausgabeschlüssel.'}</p>
      <p>Die Einrichtung durch die technische Betreuung ist in <code>docs/mappen-ausgabe.md</code> beschrieben.</p>
      <p>Der Offline-Leser lässt sich bereits mit signierten Beispielen verwenden.</p>
    </Card>:<>
      <FingerprintHint value={data.fingerprint}/>
      <SectionHeader><h3>Verfügbare Kopien</h3>
        <Button variant="outline" onPress={refresh} isDisabled={preview.busy}><RefreshCw/>Aktualisieren</Button></SectionHeader>
      <p role="status">{message}</p>
      <ErrorBox message={preview.error}/>
      {!data.items.length?<Card>Keine geeigneten Termine, freigegebenen Pläne oder Abschlussberichte gefunden.</Card>:
        <ItemGroup as="ul" className="issuer-list">{data.items.map(entry=>{
          const Icon=icons[entry.kind]
          return <li key={entry.id}>
            <Icon size={20} aria-hidden="true"/>
            <div><strong>{entry.title}</strong> · Fassung {entry.version}
              <small>{entry.eventDate?'Datum '+padDate(entry.eventDate):'Bezugsdatum offen'} · Erfasst am {stamp(entry.createdAt)} Uhr</small>
              {entry.kind==='report' && entry.corrections>0 && <strong>Mit {entry.corrections} {entry.corrections===1?'Berichtigung':'Berichtigungen'} übergeben</strong>}
              {entry.blocked && <small>{entry.blocked}</small>}
            </div>
            <Button variant="outline" type="button" isDisabled={!!entry.blocked || preview.busy}
              onPress={()=>preview.run(()=>review(entry.id))}>Kopie prüfen</Button>
          </li>
        })}</ItemGroup>}
      <p>Die Mappe bleibt bei der Person. Das Beenden des Portalzugangs zieht ausgehändigte Kopien und Ausdrucke nicht zurück.</p>
    </>}
    {view && item && <Modal title="Kopie prüfen" onClose={close} className="issuer-modal">
      <Form className="issuer-review" onSubmit={issue.submit(download)}>
        <div><h3>{item.title} · Fassung {item.version}</h3>
          <strong>{item.subject.name} · {padDate(item.subject.birthDate)}</strong>
          <p>{item.source} · {item.author}</p>
          <small>{item.eventDate?'Datum '+padDate(item.eventDate):'Bezugsdatum offen'} · Erfasst am {stamp(item.createdAt)} Uhr</small>
        </div>
        {item.reason && <strong>{item.reason}</strong>}
        <div className="issuer-text" tabIndex={0}>{item.body}</div>
        {item.corrects && <div>Ergänzt den Originalbericht <code>{item.corrects}</code>.</div>}
        {item.kind==='report' && view.corrections>0 && <strong>Dieser Bericht hat {view.corrections} {view.corrections===1?'Berichtigung':'Berichtigungen'}. Jede Berichtigung gesondert prüfen und mitgeben.</strong>}
        <Disclosure><DisclosureTrigger>Kennungen und Signaturschlüssel</DisclosureTrigger>
          <p>Kopie · <code>{item.id}</code></p><p>Serie · <code>{item.series}</code></p>
          <FingerprintHint value={view.fingerprint}/>
        </Disclosure>
        <strong>Die signierte JSON-Datei ist unverschlüsselt.</strong>
        <Label className="checkbox"><NativeCheckbox required name="identityChecked"/>Name und Geburtsdatum persönlich abgeglichen</Label>
        <Label className="checkbox"><NativeCheckbox required name="thirdPartyChecked"/>Inhalt und Bezüge geprüft, keine Angaben zu Dritten enthalten</Label>
        <Label className="checkbox"><NativeCheckbox required name="storageChecked"/>Geschützten Speicherort und Übergabeweg geprüft</Label>
        <Actions action={issue} onClose={close} label="Signieren und laden"/>
      </Form>
    </Modal>}
  </section>
}
