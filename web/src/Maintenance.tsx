import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Form, Label } from '@/components/ui/field'
import { FileInput, Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {Download,RefreshCw,ShieldCheck} from 'lucide-react'
import {audience,fields,groups,hostReport,steps,type Maintenance as State,type Diagnostic,type Recipient} from '../../shared/maintenance'
import {api,ErrorBox,formatTimestamp,Loading,useAction,useQuery} from './common'
import './operations.css'

type Preview={packet:Diagnostic,token:string,until:number}
const keys=<T extends object>(obj:T)=>Object.keys(obj) as (keyof T)[]
const when=(time?:string|null)=>time?formatTimestamp(time):'Kein Nachweis'
function compare(seconds:number,limit:number|null) {
  return seconds+' s · '+(limit===null?'Ziel noch offen':(seconds<=limit*60?'innerhalb':'außerhalb')+' des Ziels von '+limit+' min')
}

export function Maintenance() {
  const [revision,reload]=useState(0)
  const {data,error}=useQuery<State>('/maintenance?reload='+revision)
  return data?<Board key={revision} initial={data} reload={()=>reload(n=>n+1)}/>:<Loading error={error}/>
}

function Board({initial,reload}:{initial:State,reload:()=>void}) {
  const [saved,store]=useState(initial)
  const [draft,set]=useState(initial)
  const [recipient,choose]=useState<Recipient>('internal')
  const [preview,review]=useState<Preview>()
  const [notice,show]=useState('')
  const action=useAction()
  const {plan,report,revision}=draft
  const restore=report?.restore
  const changed=JSON.stringify(saved)!==JSON.stringify(draft)
  const update=(patch:Partial<State>)=>{set({...draft,...patch});show('');review(undefined)}
  const edit=(patch:Partial<State['plan']>)=>update({plan:{...plan,...patch}})
  const load=(file:File)=>action.run(async()=>{
    if(file.size>16384) throw Error('Bitte die reduzierte Wartungsdatei auswählen.')
    const result=hostReport.safeParse(await file.text().then(text=>JSON.parse(text)).catch(()=>null))
    if(!result.success) throw Error('Ungültiger Wartungsbericht. Nur die Ausgabe von maintenance.py verwenden.')
    const report=result.data
    if(!report.restore && draft.report?.restore && report.mode===draft.report.mode && report.project===draft.report.project) report.restore=draft.report.restore
    update({report})
    show('Bericht eingelesen. Bitte Werte prüfen und Wartungsstand speichern.')
  })
  const save=()=>action.run(async()=>{
    const result=await api<State>('/maintenance','POST',draft)
    store(result);set(result);review(undefined);show('Wartungsstand gespeichert.')
  })
  const prepare=()=>action.run(async()=>{
    show('')
    review(await api<Preview>('/maintenance/preview','POST',{revision,recipient}))
  })
  return <section className="page oh-ops"><div className="ops-wrap">
    <SectionHeader><h2>Wartung und Übergabe</h2>
      <Button variant="outline" isDisabled={action.busy} onPress={()=>{
        if(!changed || window.confirm('Lokale Änderungen verwerfen und neu laden?')) reload()
      }}><RefreshCw/>Neu laden</Button></SectionHeader>
    <Card variant="operations">
      <h3>Betriebsprüfung</h3>
      <p>Am Server die Prüfung mit host.py ausführen. Status und Sicherungsnachweise mit maintenance.py zusammenführen. Hier nur die reduzierte JSON-Datei einlesen.</p>
      <Label>Wartungsbericht<FileInput accept=".json" disabled={action.busy} onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file) void load(file)
      }}/></Label>
      {report && <>
        <strong>{report.mode==='test'?'Testsystem':'Praxiskonfiguration'} · {when(report.checkedAt)}</strong>
        <p>Importierter Stand · keine Live-Überwachung oder unabhängige Bestätigung der Angaben</p>
        <p>Störungen · {report.errors.map(v=>groups[v]).join(', ') || 'Keine gemeldet'}</p>
        <p>Zu prüfen · {report.warnings.map(v=>groups[v]).join(', ') || 'Keine gemeldet'}</p>
      </>}
    </Card>
    <div className="ops-split">
      <Card variant="operations"><h3>Letzte erfolgreiche Sicherung</h3>
        <strong>{when(report?.backupAt)}</strong>
        {report && <><p>Letzter Versuch · {report.lastRunOk?'erfolgreich':'fehlgeschlagen'}</p>
          <p>Zweite Kopie · {report.replica?'laut Protokoll erstellt':'Zugang prüfen'}</p></>}
      </Card>
      <Card variant="operations"><h3>Geprüfte Wiederherstellung</h3>
        <strong>{when(restore?.restoredAt)}</strong>
        {restore && <><p>Sicherungsstand · {when(restore.snapshotAt)}</p>
          <p>Wiederaufbau · {compare(restore.elapsedSeconds,plan.outageMinutes)}</p>
          <p>Alter zu Beginn · {compare(restore.ageAtStartSeconds,plan.lossMinutes)}</p>
          {report?.backupAt && restore.snapshotAt<report.backupAt && <b>Die jüngere Sicherung wurde in dieser Probe nicht geprüft.</b>}</>}
      </Card>
    </div>
    <Card variant="operations"><h3>Betreuung übergeben · {plan.checked.length} von {keys(steps).length}</h3>
      <p>Ziele vor der Übung vereinbaren. Wiederaufbauzeit und Sicherungsalter sind Teilmessungen. Die gesamte Ausfallzeit und tatsächliche Verluste separat dokumentieren.</p>
      <div className="ops-split">{(['outageMinutes','lossMinutes'] as const).map(k=><Label key={k}>
        {k==='outageMinutes'?'Maximale Ausfallzeit in Minuten':'Tolerierter Datenverlust in Minuten'}
        <Input type="number" disabled={action.busy} min={k==='outageMinutes'?1:0} max={10080}
          value={plan[k]??''} onChange={e=>edit({[k]:e.target.value===''?null:e.target.valueAsNumber})}/></Label>)}</div>
      <p>Nur Kürzel und Verweise auf Unterlagen eintragen. Keine Passwörter, Schlüssel oder Patientenangaben.</p>
      <div className="ops-split">{keys(fields).map(k=><Label key={k}>{fields[k]}
        <Textarea maxLength={800} disabled={action.busy} value={plan.details[k]}
          onChange={e=>edit({details:{...plan.details,[k]:e.target.value}})}/></Label>)}</div>
      <div>{keys(steps).map(k=><Label className="ops-check" key={k}>
        <NativeCheckbox checked={plan.checked.includes(k)} disabled={action.busy}
          onChange={e=>edit({checked:e.target.checked?[...plan.checked,k]:plan.checked.filter(v=>v!==k)})}/>{steps[k]}</Label>)}</div>
      <div className="ops-actions"><Button isDisabled={!changed || action.busy} onPress={save}>Wartungsstand speichern</Button>
        <span>{changed?'Ungespeicherte Änderungen':'Stand '+revision}</span></div>
      <ErrorBox message={action.error}/>{notice && <strong role="status">{notice}</strong>}
    </Card>
    <Card variant="operations"><h3>Diagnosepaket</h3>
      <p>Die Vorschau enthält alle Angaben der Datei. Das Paket wird lokal heruntergeladen. Die Weitergabe erfolgt separat.</p>
      <div className="ops-actions"><Label>Empfängergruppe
        <NativeSelect value={recipient} disabled={action.busy} onChange={e=>{choose(e.target.value as Recipient);review(undefined)}}>
          {keys(audience).map(k=><option key={k} value={k}>{audience[k]}</option>)}
        </NativeSelect></Label>
        <Button variant="outline" isDisabled={!saved.report || changed || action.busy} onPress={prepare}><ShieldCheck/>Vorschau prüfen</Button>
      </div>
      {!saved.report && <small>Zunächst einen Wartungsbericht speichern.</small>}
      {preview && <Form key={preview.token} onSubmit={action.submit(async()=>{
        const {token,until}=preview
        const packet=await api<Diagnostic>('/maintenance/export','POST',{revision,recipient,token,until,confirmed:true})
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob([JSON.stringify(packet,null,2)],{type:'application/json'}))
        link.download='OpenHealth-Diagnose.json';link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),1000)
        review(undefined);show('Download vorbereitet. Es wurde nichts versendet.')
      })}>
        <pre>{JSON.stringify(preview.packet,null,2)}</pre>
        <Label className="ops-check"><NativeCheckbox required/>Inhalt und Empfängergruppe geprüft</Label>
        <Button type="submit" isDisabled={changed || action.busy}><Download/>Diagnosepaket herunterladen</Button>
      </Form>}
    </Card>
  </div></section>
}
