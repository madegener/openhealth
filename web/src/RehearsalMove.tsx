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
    <div className="rh-tools"><button className="btn primary" disabled={action.busy} onClick={()=>action.run(()=>preview(api('/imports/example')))}><ScanSearch/>Beispiel prüfen</button>
      <label className="rh-file">Eigene JSON-Datei prüfen<input disabled={action.busy} type="file" accept=".json,application/json" onChange={e=>{
        const file=e.target.files?.[0]
        e.target.value=''
        if(file) void action.run(()=>preview(readFile(file,256*1024)))
      }}/></label>
    </div>
    <details><summary>Feldzuordnung und bekannte Verluste</summary>
      <p>Die Quellkennung verknüpft die Zeilen der Datei. Name und Geburt werden Stammdaten. Teamkonto, Datum, Uhrzeit und Raum bestimmen den Termin. Text und Titel werden einem Akteneintrag zugeordnet. Anhänge bleiben bis zur Prüfung in Quarantäne. Modul, Fassung, Formular und Werte benötigen ein passendes aktives Modul.</p>
      <p>Die Testquelle enthält keine frühere Kontenverwaltung, Signaturen oder Abrechnung. Unbekannte Felder und ungeklärte Verweise werden zurückgestellt. Patientenzuordnungen werden nicht automatisch zusammengeführt.</p>
    </details>
    <ErrorBox message={action.error}/>
    {action.busy && <Loading/>}
    {report && <>
      <div className="rh-bar"><h3>{report.committed?'Abgleich':'Vorschau'} · {report.source}</h3>
        <div className="rh-tools"><button className="btn" onClick={()=>download(data,'Testquelle')}>Quelle speichern</button>
          <button className="btn" onClick={()=>download({...report,token:undefined},report.committed?'Importabgleich':'Importvorschau')}><ArrowDownToLine/>Prüfbericht</button>
        </div></div>
      <p>{report.committed?'Die bestätigte Übernahme ist abgeschlossen. Den zweiten Durchlauf mit derselben Quelle prüfen.':'Die Vorschau verändert den fachlichen Bestand nicht. „Danach“ zeigt den erwarteten Bestand.'}</p>
      <div className="rh-scroll" tabIndex={0} role="region" aria-label="Bestandsvergleich">
        <table><thead><tr>{['Bereich','Quelle','Vorher','Neu','Vorhanden','Zurückgestellt','Danach'].map(name=><th key={name}>{name}</th>)}</tr></thead>
          <tbody>{report.counts.map(row=><tr key={row.kind}><th>{importLabels[row.kind]}</th>
            {[row.source,row.before,row.added,row.existing,row.deferred,row.after].map((n,i)=><td key={i}>{n}</td>)}</tr>)}</tbody></table>
      </div>
      <div className="rh-tabs" role="group" aria-label="Zeilen filtern">{['all',...new Set(report.items.map(r=>r.status))].map(s=>
        <button key={s} onClick={()=>choose(s)} aria-pressed={s===filter}>{s==='all'?'Alle':labels[s as ImportStatus]} · {report.items.filter(i=>s==='all'||i.status===s).length}</button>)}</div>
      {report.items.filter(row=>filter==='all'||row.status===filter).map(row=>
        <div className="rh-import" key={row.row}>
          <div><b>{row.key}</b><small>Zeile {row.row} · {importLabels[row.kind]}</small></div>
          <b className={row.status==='duplicate'||row.status==='error'?'rh-warn':''}>{labels[row.status]}</b>
          <span>{row.message}
            {row.sha256 && <small>SHA-256 {row.sha256===row.verifiedSha256?'geprüft':'ungeklärt'} · {row.sha256}</small>}
            {row.targetId && <small>Ziel · {row.targetId}</small>}</span>
        </div>)}
      {!report.committed && <label className="checkbox"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>Testdaten, Zuordnungen und Gründe für alle Rückstellungen geprüft.</label>}
      <div className="rh-tools">
        {!report.committed && <button className="btn primary" disabled={!confirmed||action.busy} onClick={()=>action.run(commit)}>Übernahme bestätigen</button>}
        <button className="btn" disabled={action.busy} onClick={()=>action.run(()=>preview(Promise.resolve(data)))}><RotateCw/>Erneut prüfen</button>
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
    <div className="rh-bar"><h2>Vollständiger Ausstieg</h2><button className="btn" onClick={()=>reload(v=>v+1)}><RotateCw/>Bestand aktualisieren</button></div>
    <p>Das unverschlüsselte Facharchiv enthält auch private Entwürfe und gesperrte Originale. Es wird nur auf dem Server durch autorisierte Betriebsverantwortliche erstellt. Ein geschütztes Ziel mit Modus 0700 und einen neuen Dateinamen verwenden.</p>
    <details><summary>Anleitung für den Betrieb</summary>
      <p>Projekt, Profil und Pfade am tatsächlichen Host prüfen. Nur die aktive Freigabe der Praxisleitung verwenden. Den Leser auf einem separaten, geschützten Rechner ausführen.</p>
      <pre>python3 -B scripts/exit_export.py --project {demo?'openhealth-demo --profile local --env .env.demo':'openhealth --profile https'} --owner {owner} --out /geschuetzt/ausstieg.zip --confirmed</pre>
      <pre>python3 -I -B scripts/exit_reader.py /geschuetzt/ausstieg.zip --report /geschuetzt/beleg.json</pre>
    </details>
    <label className="rh-file"><FileCheck size={18}/>Beleg des unabhängigen Lesers<input type="file" disabled={action.busy} accept=".json,application/json" onChange={e=>{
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
    }}/></label>
    <ErrorBox message={action.error}/>
    {receipt && <div role="status" className={'rh-note'+(match?'':' rh-warn')}>
      <strong>{match?'Mengen und Versionsstand stimmen überein.':'Abweichung im Bestand oder Versionsstand. Bitte klären.'}</strong>
      <p>Prüfung vom {formatTimestamp(receipt.verifiedAt)} · SHA-256 {receipt.sha256}</p>
      Nur lokaler Mengenvergleich. Originale, Herkunft und Prüfsummen im unabhängigen Leser prüfen.
    </div>}
    <div className="rh-scroll"><table><thead><tr><th>Bereich</th><th>Aktuell</th><th>Beleg</th></tr></thead>
      <tbody>{keys.map(k=><tr key={k}><th>{names[k]}</th><td>{data.counts[k]}</td><td className={receipt && receipt.counts[k]!==data.counts[k]?'rh-warn':''}>{receipt?.counts[k] ?? '–'}</td></tr>)}
        <tr><th>Originale in Byte</th><td>{data.documentBytes}</td><td>{receipt?.documentBytes ?? '–'}</td></tr>
      </tbody></table></div>
  </section>
}
