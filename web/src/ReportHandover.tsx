import { Button } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Form, Label } from '@/components/ui/field'
import { FileInput, Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {ArrowDownLeft,ArrowUpRight,Download} from 'lucide-react'
import type {Patient} from '../../shared/types'
import {handoverKinds,type Delivery,type DeliveryPreview,type DeliveryResult,type Mailbox} from '../../shared/handover'
import {api,ErrorBox,fullName,Loading,Modal,padDate,useAction,useQuery} from './common'
import './handover.css'

function Message({packet:p}:{packet:Delivery}) {
  return <div className="transfer-message">
    <strong>{handoverKinds[p.kind]} · Fassung {p.version} vom {padDate(p.date)}</strong>
    <p>{p.person.firstName} {p.person.lastName} · {padDate(p.person.birthDate)}</p>
    <p>Von {p.sender} an {p.recipient}</p>
    <p>Anlass · {p.purpose}</p>
    <div>{p.text}</div>
  </div>
}

function download(result:DeliveryResult) {
  const blob=new Blob([JSON.stringify(result.file)],{type:'application/json'})
  const link=document.createElement('a')
  link.download='uebergabe-'+result.id+'.json'
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

export function ReportHandover({patient}:{patient:Patient}) {
  const url='/patients/'+patient.id+'/handover'
  const [revision,update]=useState(0)
  const {data,error}=useQuery<Mailbox>(url,revision)
  const [preview,setPreview]=useState<(DeliveryPreview & {input:object,incoming:boolean})>()
  const [result,setResult]=useState<DeliveryResult>()
  const action=useAction()
  const commit=useAction()
  async function review(input:object,incoming=false) {
    const view=await api<DeliveryPreview>(url+'/preview','POST',input)
    commit.clear()
    setPreview({...view,input,incoming})
  }
  function close() {if(!commit.busy) setPreview(undefined)}
  if(error) return <ErrorBox message={error}/>
  if(!data) return <Loading/>
  return <section className="transfer">
    <div><h2>Berichtsübergabe</h2>
      <p>{data.practice} · Testbetrieb mit erfundenen Daten. Identität und Gegenstelle vor jeder Übergabe separat prüfen.</p></div>
    {action.error && <ErrorBox message={action.error}/>}
    <div className="transfer-grid">
      <Form onSubmit={action.submit(async f=>review({action:'send',reportId:f.get('report'),recipient:f.get('recipient'),purpose:f.get('purpose')}))}>
        <h3>Bericht bereitstellen</h3>
        {!data.reports.length?<p>Es liegt kein freigegebener Abschlussbericht einer abgeschlossenen Serie vor.</p>:<>
          <Label>Abschlussbericht<NativeSelect name="report" required>{data.reports.map(r=>
            <option key={r.id} value={r.id}>{r.title} · {padDate(r.date)}{r.source!==r.id?' · berichtigt':''}</option>)}</NativeSelect></Label>
          <Label>Empfängerpraxis<Input name="recipient" maxLength={100} required placeholder="Genauer Name der Gegenstelle"/></Label>
          <Label>Anlass<Input name="purpose" maxLength={500} required/></Label>
          <Button type="submit" isDisabled={action.busy}>Bericht prüfen</Button>
        </>}
      </Form>
      <Form autoComplete="off" onSubmit={action.submit(async f=>{
        const file=f.get('file')
        if(!(file instanceof File) || file.size>220000) throw Error('Bitte eine Übergabedatei bis 220 KB auswählen.')
        let envelope:unknown
        try {envelope=JSON.parse(await file.text())} catch {throw Error('Übergabedatei ist nicht lesbar.')}
        await review({action:'receive',code:String(f.get('code')).trim(),file:envelope},true)
      })}>
        <h3>Datei empfangen</h3>
        <Label>Übergabedatei<FileInput name="file" required accept=".json"/></Label>
        <Label>Übergabecode<Input type="password" autoComplete="off" name="code" required pattern="[0-9a-f]{64}"/></Label>
        <Button variant="outline" type="submit" isDisabled={action.busy}>Eingang prüfen</Button>
      </Form>
    </div>
    <h3>Verlauf · {fullName(patient)}</h3>
    {!data.items.length && <p>Noch keine Berichte übergeben oder empfangen.</p>}
    {data.items.map(({direction,packet:p,reportId,source})=>{
      const current=data.reports.find(r=>r.id===reportId)
      const superseded=data.items.some(r=>r.packet.previous===p.id && r.packet.kind==='correction')
      const sentReceipt=data.items.some(r=>r.packet.previous===p.id && r.packet.kind==='receipt')
      return <Disclosure key={p.id}>
        <DisclosureTrigger>{direction==='in'?<ArrowDownLeft/>:<ArrowUpRight/>}
          {direction==='in'?'Eingang von '+p.sender:'Ausgabe an '+p.recipient} · {handoverKinds[p.kind]} · Fassung {p.version}{superseded?' · inzwischen berichtigt':''}</DisclosureTrigger>
        <Message packet={p}/>
        {direction==='out' && (!reportId || current) && <Button variant="outline" isDisabled={action.busy}
          onPress={()=>action.run(()=>review({action:'resend',id:p.id}))}>
          {superseded?'Frühere Fassung erneut prüfen':'Datei erneut erstellen'}</Button>}
        {current && !superseded && source!==current.source && <Button variant="outline" isDisabled={action.busy}
          onPress={()=>action.run(()=>review({action:'send',reportId,recipient:p.recipient,purpose:p.purpose}))}>Berichtigung prüfen</Button>}
        {direction==='in' && ['report','correction','question'].includes(p.kind) && <>
          {p.kind!=='question' && !sentReceipt && <Button variant="outline" isDisabled={action.busy} onPress={()=>action.run(()=>review({
            action:'reply',kind:'receipt',text:'Empfang bestätigt',previous:p.id}))}>Empfang bestätigen</Button>}
          <Form onSubmit={action.submit(f=>review({action:'reply',previous:p.id,kind:p.kind==='question'?'answer':'question',text:f.get('text')}))}>
            <Label>{p.kind==='question'?'Antwort':'Rückfrage'}<Textarea name="text" maxLength={5000} required/></Label>
            <Button variant="outline" type="submit" isDisabled={action.busy}>{p.kind==='question'?'Antwort prüfen':'Rückfrage prüfen'}</Button>
          </Form>
        </>}
      </Disclosure>
    })}
    {preview && <Modal title={preview.incoming?'Eingang prüfen':'Ausgabe prüfen'} onClose={close}>
      <Form className="transfer-review" onSubmit={commit.submit(async()=>{
        const saved=await api<DeliveryResult>(url+'/commit','POST',{input:preview.input,token:preview.token,confirmed:true})
        setPreview(undefined)
        setResult(saved)
        update(n=>n+1)
      })}>
        <Message packet={preview.packet}/>
        {preview.duplicate && <p>Diese Fassung ist bereits erfasst. Sie bleibt ein einzelner Vorgang.</p>}
        <Label><NativeCheckbox required/> Person, Gegenstelle, Anlass und Inhalt geprüft</Label>
        {commit.error && <ErrorBox message={commit.error}/>}
        <Button type="submit" isDisabled={commit.busy}>{preview.incoming?'Eingang übernehmen':'Datei erstellen'}</Button>
      </Form>
    </Modal>}
    {result && <Modal title={result.file?'Übergabe bereit':result.duplicate?'Bereits eingegangen':'Eingang übernommen'} onClose={()=>setResult(undefined)}>
      <div className="transfer-review">
        {result.file?<><p>Die Datei wurde nicht versendet. Übergabecode und Datei über getrennte, geprüfte Wege übergeben. Dieser Code wird nur hier angezeigt.</p>
          <Label>Übergabecode<Input value={result.code} readOnly onFocus={e=>e.target.select()}/></Label>
          <Button onPress={()=>download(result)}><Download/>Datei herunterladen</Button>
        </>:<p>{result.duplicate?'Keine zweite Kopie angelegt.':'Die Übergabe ist jetzt im Verlauf sichtbar.'}</p>}
      </div>
    </Modal>}
  </section>
}
