import { Button, Toggle } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Label } from '@/components/ui/field'
import { FileInput, NativeCheckbox } from '@/components/ui/input'
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table'
import {useState} from 'react'
import {ArrowDownToLine, FileCheck, RotateCw, ScanSearch} from 'lucide-react'
import {importLabels,type ImportReport,type ImportStatus} from '../../shared/import'
import type {ExitInventory,ExitReceipt} from '../../shared/exit'
import {api,ErrorBox,formatTimestamp,Loading,saveFile,useAction,useQuery} from './common'

const labels:Record<ImportStatus,string>={ready:'Eindeutig',existing:'Vorhanden',duplicate:'Dublette',error:'Fehler',imported:'Übernommen'}
async function readFile(file:File,max:number){
  if(file.size>max) throw new Error('Datei ist zu groß. Bitte das Format und die Größe prüfen.')
  try {return JSON.parse(await file.text())} catch {throw new Error('Die Datei enthält kein gültiges JSON.')}
}
function download(data:unknown,name:string){
  saveFile(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),name+'.json')
}

export function Transfer({changed}:{changed:()=>void}){
  const [data,set]=useState<unknown>()
  const [report,show]=useState<ImportReport>()
  const [filter,choose]=useState('all')
  const [confirmed,confirm]=useState(false)
  const action=useAction()
  const preview=async(source:Promise<unknown>)=>{
    show(undefined);set(undefined);confirm(false);choose('all')
    const value=await source
    const result=await api<ImportReport>('/imports/preview','POST',{data:value})
    set(value);show(result)
  }
  async function commit(){
    if(!report || !confirmed) return
    confirm(false)
    const result=await api<ImportReport>('/imports/commit','POST',{data,token:report.token,confirmed:true})
    changed();show(result);choose('all')
  }
  return <section className="rh-detail">
    <h2>Übernahme prüfen</h2>
    <p>Nur synthetische Quellen im Format <code>openhealth-lab/1</code> mit bis zu 200 Zeilen und 256 KiB pro Anfrage. Das Beispiel benötigt Physiotherapie 1.1.0, die Praxisleitung und zwei freie Testtermine.</p>
    <div className="rh-tools"><Button isDisabled={action.busy} onPress={()=>action.run(()=>preview(api('/imports/example')))}><ScanSearch/>Beispiel prüfen</Button>
      <Label className="rh-file">Eigene JSON-Datei prüfen<FileInput disabled={action.busy} accept=".json,application/json" onChange={e=>{
        const file=e.target.files?.[0]
        e.target.value=''
        if(file) void action.run(()=>preview(readFile(file,256*1024)))
      }}/></Label>
    </div>
    <Disclosure><DisclosureTrigger>Feldzuordnung und bekannte Verluste</DisclosureTrigger>
      <p>Die Quellkennung verknüpft die Zeilen der Datei. Name und Geburt werden Stammdaten. Teamkonto, Datum, Uhrzeit und Raum bestimmen den Termin. Text und Titel werden einem Akteneintrag zugeordnet. Anhänge bleiben bis zur Prüfung in Quarantäne. Modul, Fassung, Formular und Werte benötigen ein passendes aktives Modul.</p>
      <p>Die Testquelle enthält keine frühere Kontenverwaltung, Signaturen oder Abrechnung. Unbekannte Felder und ungeklärte Verweise werden zurückgestellt. Patientenzuordnungen werden nicht automatisch zusammengeführt.</p>
    </Disclosure>
    <ErrorBox message={action.error}/>
    {action.busy && <Loading/>}
    {report && <>
      <div className="rh-bar"><h3>{report.committed?'Abgleich':'Vorschau'} · {report.source}</h3>
        <div className="rh-tools"><Button variant="outline" onPress={()=>download(data,'Testquelle')}>Quelle speichern</Button>
          <Button variant="outline" onPress={()=>download({...report,token:undefined},report.committed?'Importabgleich':'Importvorschau')}><ArrowDownToLine/>Prüfbericht</Button>
        </div></div>
      <p>{report.committed?'Die bestätigte Übernahme ist abgeschlossen. Den zweiten Durchlauf mit derselben Quelle prüfen.':'Die Vorschau verändert den fachlichen Bestand nicht. „Danach“ zeigt den erwarteten Bestand.'}</p>
      <div className="rh-scroll" tabIndex={0} role="region" aria-label="Bestandsvergleich">
        <Table><thead><TableRow>{['Bereich','Quelle','Vorher','Neu','Vorhanden','Zurückgestellt','Danach'].map(name=><TableHead key={name}>{name}</TableHead>)}</TableRow></thead>
          <tbody>{report.counts.map(row=><TableRow key={row.kind}><TableHead>{importLabels[row.kind]}</TableHead>
            {[row.source,row.before,row.added,row.existing,row.deferred,row.after].map((n,i)=><TableCell key={i}>{n}</TableCell>)}</TableRow>)}</tbody></Table>
      </div>
      <div className="rh-tabs" role="group" aria-label="Zeilen filtern">{['all',...new Set(report.items.map(r=>r.status))].map(s=>
        <Toggle variant="plain" key={s} onPress={()=>choose(s)} isSelected={s===filter}>{s==='all'?'Alle':labels[s as ImportStatus]} · {report.items.filter(i=>s==='all'||i.status===s).length}</Toggle>)}</div>
      {report.items.filter(row=>filter==='all'||row.status===filter).map(row=>
        <div className="rh-import" key={row.row}>
          <div><b>{row.key}</b><small>Zeile {row.row} · {importLabels[row.kind]}</small></div>
          <b className={row.status==='duplicate'||row.status==='error'?'rh-warn':''}>{labels[row.status]}</b>
          <span>{row.message}
            {row.sha256 && <small>SHA-256 {row.sha256===row.verifiedSha256?'geprüft':'ungeklärt'} · {row.sha256}</small>}
            {row.targetId && <small>Ziel · {row.targetId}</small>}</span>
        </div>)}
      {!report.committed && <Label className="checkbox"><NativeCheckbox checked={confirmed} onChange={e=>confirm(e.target.checked)}/>Testdaten, Zuordnungen und Gründe für alle Rückstellungen geprüft.</Label>}
      <div className="rh-tools">
        {!report.committed && <Button isDisabled={!confirmed||action.busy} onPress={()=>action.run(commit)}>Übernahme bestätigen</Button>}
        <Button variant="outline" isDisabled={action.busy} onPress={()=>action.run(()=>preview(Promise.resolve(data)))}><RotateCw/>Erneut prüfen</Button>
      </div>
    </>}
  </section>
}

const names:Record<keyof ExitInventory['counts'],string>={
  patients:'Personen',appointments:'Termine',entries:'Akteneinträge',amendments:'Änderungen',
  documents:'Originaldateien',quarantined:'Davon in Quarantäne',moduleEntries:'Moduleinträge',modules:'Module',
  drafts:'Entwürfe',tasks:'Aufgaben',
}
export function ExitCheck({owner,demo}:{owner:string,demo:boolean}){
  const [revision,reload]=useState(0)
  const {data,error}=useQuery<ExitInventory>('/exit',revision)
  const [receipt,compare]=useState<ExitReceipt>()
  const action=useAction()
  if(!data) return <Loading error={error}/>
  const keys=Object.keys(names) as (keyof typeof names)[]
  const match=receipt && keys.every(k=>receipt.counts[k]===data.counts[k]) && receipt.version===data.version &&
    receipt.schema===data.schema && receipt.documentBytes===data.documentBytes
  return <section className="rh-detail">
    <div className="rh-bar"><h2>Vollständiger Ausstieg</h2><Button variant="outline" onPress={()=>reload(v=>v+1)}><RotateCw/>Bestand aktualisieren</Button></div>
    <p>Das unverschlüsselte Facharchiv enthält auch private Entwürfe und gesperrte Originale. Es wird nur auf dem Server durch autorisierte Betriebsverantwortliche erstellt. Ein geschütztes Ziel mit Modus 0700 und einen neuen Dateinamen verwenden.</p>
    <Disclosure><DisclosureTrigger>Anleitung für den Betrieb</DisclosureTrigger>
      <p>Projekt, Profil und Pfade am tatsächlichen Host prüfen. Nur die aktive Freigabe der Praxisleitung verwenden. Den Leser auf einem separaten, geschützten Rechner ausführen.</p>
      <pre>python3 -B scripts/exit_export.py --project {demo?'openhealth-demo --profile local --env .env.demo':'openhealth --profile https'} --owner {owner} --out /geschuetzt/ausstieg.zip --confirmed</pre>
      <pre>python3 -I -B scripts/exit_reader.py /geschuetzt/ausstieg.zip --report /geschuetzt/beleg.json</pre>
    </Disclosure>
    <Label className="rh-file"><FileCheck size={18}/>Beleg des unabhängigen Lesers<FileInput disabled={action.busy} accept=".json,application/json" onChange={e=>{
      const file=e.target.files?.[0]
      e.target.value=''
      if(file) void action.run(async()=>{
        compare(undefined)
        const r=await readFile(file,16384)
        if(r?.format!==data.format || !keys.every(k=>Number.isSafeInteger(r.counts?.[k]) && r.counts[k]>=0) ||
          !Number.isSafeInteger(r.documentBytes) || r.documentBytes<0 || typeof r.verifiedAt!=='string' ||
          typeof r.sha256!=='string' || !/^[0-9a-f]{64}$/.test(r.sha256) || !Number.isFinite(Date.parse(r.verifiedAt)))
          throw new Error('Bitte die Belegdatei des unabhängigen Lesers auswählen.')
        compare(r)
      })
    }}/></Label>
    <ErrorBox message={action.error}/>
    {receipt && <div role="status" className={'rh-note'+(match?'':' rh-warn')}>
      <strong>{match?'Mengen und Versionsstand stimmen überein.':'Abweichung im Bestand oder Versionsstand. Bitte klären.'}</strong>
      <p>Prüfung vom {formatTimestamp(receipt.verifiedAt)} · SHA-256 {receipt.sha256}</p>
      Nur lokaler Mengenvergleich. Originale, Herkunft und Prüfsummen im unabhängigen Leser prüfen.
    </div>}
    <div className="rh-scroll"><Table><thead><TableRow><TableHead>Bereich</TableHead><TableHead>Aktuell</TableHead><TableHead>Beleg</TableHead></TableRow></thead>
      <tbody>{keys.map(k=><TableRow key={k}><TableHead>{names[k]}</TableHead><TableCell>{data.counts[k]}</TableCell><TableCell className={receipt && receipt.counts[k]!==data.counts[k]?'rh-warn':''}>{receipt?.counts[k] ?? '–'}</TableCell></TableRow>)}
        <TableRow><TableHead>Originale in Byte</TableHead><TableCell>{data.documentBytes}</TableCell><TableCell>{receipt?.documentBytes ?? '–'}</TableCell></TableRow>
      </tbody></Table></div>
  </section>
}
