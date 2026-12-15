import {useState} from 'react'
import {RefreshCw,Upload} from 'lucide-react'
import {sampleMeasurement,type DeviceResult} from '../../shared/devices'
import {api,ErrorBox,Loading,padDate,useAction,useQuery} from './common'
import './operations.css'

const explanation={missing:'Keine passende Akte',multiple:'Mehrere passende Akten',changed:'Bisherige Zuordnung abweichend',unique:'Genau eine passende Akte'}

export function Devices({refresh}:{refresh:()=>void}) {
  const [revision,reload]=useState(0)
  const [note,message]=useState('')
  const [file,select]=useState<File>()
  const action=useAction()
  const {data,error}=useQuery<DeviceResult[]>('/devices',revision)
  const open=data?.filter(r=>r.approved!==r.data.version)
  const done=data?.filter(r=>r.approved===r.data.version)
  const update=(text:string)=>{message(text);reload(n=>n+1);refresh()}
  const receive=(demo?:number)=>action.run(async()=>{
    message('')
    if(!demo && (!file || file.size>8192)) throw Error('Eine JSON-Datei bis 8 KiB auswählen.')
    const result=await api<{duplicate:boolean}>('/devices','POST',{file:demo?JSON.stringify({...sampleMeasurement,
      version:demo,count:demo===1?12:14}):await file!.text()})
    update(result.duplicate?'Bereits eingelesen. Es wurde kein weiterer Eintrag angelegt.':'Messung zur Prüfung eingelesen.')
  })
  return <section className="page oh-ops"><div className="ops-wrap">
    <div className="section-head"><h2>Geräteeingang</h2><button className="btn" onClick={()=>reload(n=>n+1)}><RefreshCw/>Aktualisieren</button></div>
    <div className="ops-card">
      <h3>OH-Sim-1 · Adapter 1.0.0</h3>
      <p>Nur synthetische Zählwerte. Erst nach Abgleich mit der Testakte und Bestätigung wird eine Messung übernommen.</p>
      <div className="ops-actions"><input aria-label="Messdatei" type="file" accept=".json" onChange={e=>select(e.target.files?.[0])}/>
        <button className="btn primary" disabled={!file || action.busy} onClick={()=>receive()}><Upload/>Einlesen</button></div>
      <div className="ops-actions"><button className="btn" disabled={action.busy} onClick={()=>receive(1)}>Testmessung einlesen</button>
        <button className="btn" disabled={action.busy} onClick={()=>receive(2)}>Testkorrektur einlesen</button></div>
    </div>
    <ErrorBox message={action.error}/>{note && <p role="status">{note}</p>}
    {!data?<Loading error={error}/>:<>
      <h3>Zur Prüfung · {open?.length}</h3>
      {[...open!,...done!].map(({id,data:m,match,patientId,approved,previous},index)=><div className="ops-card" key={id+'-'+m.version+'-'+(patientId??'')}>
        {index===open!.length && <h3>Bestätigte Ergebnisse</h3>}
        <strong>{m.person.firstName} {m.person.lastName} · {padDate(m.person.birthDate)}</strong>
        <p>{m.serial} / {m.reference} · {padDate(m.date)} · Fassung {m.version}</p>
        <p><b>{m.count} Wiederholungen</b>{previous!==undefined && ' · Vorige Lieferung '+previous}{approved && ' · Fassung '+approved+' in der Akte'}</p>
        {approved!==m.version && <><p>{explanation[match]}{patientId?' · '+patientId.slice(0,8):' · bleibt offen'}</p>
          {patientId && <form onSubmit={action.submit(async()=>{
            await api('/devices/'+id+'/approve','POST',{patientId,version:m.version,confirmed:true})
            update(approved?'Korrektur beim ursprünglichen Eintrag ergänzt.':'Messung in die Testakte übernommen.')
          })}><label className="ops-check"><input type="checkbox" required/>Person, Quelle und Fassung geprüft</label>
          <button disabled={action.busy} className="btn primary">{approved?'Korrektur bestätigen':'In Akte übernehmen'}</button></form>}
        </>}
      </div>)}
    </>}
  </div></section>
}
