import { Button, Toggle } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Form, Label } from '@/components/ui/field'
import { FileInput, Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {Inbox,MailPlus,RefreshCw,Send} from 'lucide-react'
import {addresses,mailbox,offices,type KimBox,type KimDraft,type KimItem,type KimLetter,
  type KimPreview,type KimReport,type KimTransfer,type Mailbox} from '../../shared/kim'
import {api,ErrorBox,formatTimestamp,fullName,Loading,Modal,padDate,saveFile,useAction,useQuery} from './common'
import {useDirectory} from './directory'
import './operations.css'
import './kim.css'

const post=(body:object)=>api<KimTransfer>('/kim','POST',body)
const title=(m:KimLetter)=>fullName(m.person)+' · '+padDate(m.person.birthDate)
function Letter({message:m}:{message:KimLetter}) {
  return <div className="kim-letter">
    <strong>{m.parent?'Antwort · ':''}{m.subject}</strong>
    <p>{addresses[m.from]} → {addresses[m.to]}</p>
    <p>{title(m)}</p>
    <div>{m.body}</div>
    {m.attachment?<div><b>{m.attachment.name}</b>{'\n'}{m.attachment.text}</div>:<small>Ohne Anlage</small>}
    <small>Nachricht {m.id}{m.parent && <><br/>Bezug {m.parent.id}</>}</small>
  </div>
}

function FiledContents({patientId}:{patientId:string}) {
  const {data,error}=useQuery<Pick<KimItem,'letter'|'conflict'>[]>('/kim/filed/'+patientId)
  if(!data) return <Loading error={error}/>
  if(!data.length) return <p>Keine bestätigten Testbriefe für diese Akte.</p>
  return <div className="ops-wrap">{data.map(({letter,conflict})=><article key={letter.id}>
    {conflict && <ErrorBox message="Abweichende Fassung im Postfach. Bitte mit der Gegenstelle klären."/>}
    <Letter message={letter}/>
  </article>)}</div>
}

export function KimFiledLetters({patientId}:{patientId:string}) {
  const [patient,show]=useState<string>()
  return <>
    <Button variant="outline" type="button" onPress={()=>show(patientId)}><Inbox/>Briefe aus dem KIM-Postfach</Button>
    {patient===patientId && <Modal title="Briefe aus dem KIM-Postfach" onClose={()=>show(undefined)}>
      <FiledContents patientId={patientId}/>
    </Modal>}
  </>
}

function Review({input,done}:{input:KimDraft,done:(note:string)=>void}) {
  const [preview,set]=useState<KimPreview>()
  const action=useAction()
  return <div className="kim-review">
    {!preview?<Button isDisabled={action.busy} onPress={()=>action.run(async()=>{
      set(await api<KimPreview>('/kim/preview','POST',input))
    })}>Vorschau prüfen</Button>:<Form onSubmit={action.submit(async()=>{
      const result=await post({action:'approve',input,token:preview.token,confirmed:true})
      done(result.duplicate?'Dieser Brief ist bereits im Ausgang.':'Brief freigegeben. Jetzt im Ausgang zustellen.')
    })}>
      <Letter message={preview.letter}/>
      <Label className="ops-check"><NativeCheckbox required/>
        Testperson, Empfänger, Bericht und Anlagen geprüft. Nur für die Laborübertragung mit Testsiegel freigeben.</Label>
      <div className="ops-actions">
        <Button type="submit" isDisabled={action.busy}>Brief freigeben</Button>
        <Button variant="outline" type="button" isDisabled={action.busy} onPress={()=>{action.clear();set(undefined)}}>Vorschau verwerfen</Button>
      </div>
    </Form>}
    <ErrorBox message={action.error}/>
  </div>
}

function Compose({from,done,reply}:{from:Mailbox,done:(text:string)=>void,reply?:KimItem}) {
  const [query,search]=useState('')
  const [patientId,select]=useState('')
  const [to,choose]=useState<Mailbox>(from==='sued'?'nord':'sued')
  const [report,setReport]=useState('example')
  const [attachment,attach]=useState('')
  const [text,write]=useState('')
  const people=useDirectory(query,0,30,!reply)
  const sources=useQuery<Omit<KimReport,'text'>[]>(patientId?'/kim/reports/'+patientId:null)
  if(reply) return <Card variant="operations">
    <h3>Antwort an {addresses[reply.letter.from]}</h3>
    <Letter message={reply.letter}/>
    <Label>Antworttext<Textarea maxLength={2000} value={text} onChange={e=>write(e.target.value)}/></Label>
    {text.trim() && <Review key={text} input={{kind:'reply',inbox:reply.id,text}} done={done}/>}
  </Card>
  const input:KimDraft={kind:'letter',from,to,patientId,report,attachment:attachment||null}
  return <Card variant="operations">
    <h3>Brief aus einem Testbericht erstellen</h3>
    <p>Nur gespeicherte Berichte der Psychotherapie oder das fiktive Muster stehen zur Wahl. Sitzungsnotizen und private Dokumente bleiben in der Praxis.</p>
    <div className="ops-split">
      <Label>Person suchen<Input type="search" value={query} onChange={e=>{search(e.target.value);select('')}} placeholder="Name oder Geburtsdatum"/></Label>
      <Label>Testakte<NativeSelect value={patientId} disabled={!people.data} onChange={e=>{
        select(e.target.value);setReport('example');attach('')
      }}>
        <option value="">Bitte auswählen</option>
        {people.data?.items.map(p=><option key={p.id} value={p.id}>{fullName(p)} · {padDate(p.birthDate)}</option>)}
      </NativeSelect></Label>
    </div>
    <ErrorBox message={people.error}/>
    <Label>Empfänger im Testverzeichnis<NativeSelect value={to} onChange={e=>choose(e.target.value as Mailbox)}>
      {mailbox.options.filter(box=>box!==from).map(box=><option key={box} value={box}>Praxis {offices[box]} · {addresses[box]}</option>)}
    </NativeSelect></Label>
    {patientId && !sources.data && <Loading error={sources.error}/>}
    {sources.data && <>
      <div className="ops-split">
        <Label>Bericht<NativeSelect value={report} onChange={e=>{setReport(e.target.value);attach('')}}>
          {sources.data.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}
        </NativeSelect></Label>
        <Label>Anlage<NativeSelect value={attachment} onChange={e=>attach(e.target.value)}>
          <option value="">Ohne Anlage</option><option value="sample-sheet">Musteranlage</option>
          {sources.data.filter(r=>r.id!==report).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}
        </NativeSelect></Label>
      </div>
      <Review key={JSON.stringify(input)} input={input} done={done}/>
    </>}
  </Card>
}

type Tab='in'|'out'|'compose'
export function Kim({refresh,openPatient}:{refresh:()=>void,openPatient:(id:string)=>void}) {
  const [revision,reload]=useState(0)
  const {data,error}=useQuery<KimBox>('/kim',revision)
  const action=useAction()
  const [selected,select]=useState<Mailbox>()
  const [tab,go]=useState<Tab>('in')
  const [reply,respond]=useState<KimItem>()
  const [note,notify]=useState('')
  const [file,pick]=useState<File>()
  if(!data) return <section className="page oh-ops"><div className="ops-wrap">
    <Loading error={error}/>
    {error && <Button variant="outline" onPress={()=>reload(n=>n+1)}>Postfach erneut laden</Button>}
  </div></section>
  const office=selected??data.boxes[0]
  const paired=data.paired
  const items=data.items.filter(i=>i.direction==='in'?i.letter.to===office:i.letter.from===office)
  const incoming=items.filter(i=>i.direction==='in')
  const outgoing=items.filter(i=>i.direction==='out')
  function navigate(tab:Tab,row?:KimItem) {
    notify('');action.clear();respond(row);go(tab)
  }
  function update(text:string) {notify(text);reload(n=>n+1);refresh()}
  const transfer=(input:object,note:string)=>action.run(async()=>{
    notify('')
    const result=await post(input)
    if(result.file) saveFile(new Blob([result.file],{type:'application/octet-stream'}),'KIM-Test-'+Date.now()+'.ohkim')
    update(result.conflict?'Inhalt weicht ab. Die Ablage bleibt gesperrt.':
      result.duplicate?'Bereits bearbeitet. Kein doppelter Eintrag.':note)
  })
  return <section className="page oh-ops"><div className="ops-wrap kim">
    <SectionHeader>
      <h2>eArztbriefe im Testbetrieb</h2>
      <Button variant="outline" onPress={()=>reload(n=>n+1)}><RefreshCw/>Aktualisieren</Button>
    </SectionHeader>
    <Card variant="operations">
      <div className="ops-actions">
        {paired?<strong>{addresses[office]}</strong>:<Label>Postfach
          <NativeSelect value={office} disabled={action.busy} onChange={e=>{select(e.target.value as Mailbox);navigate('in')}}>
            {data.boxes.map(box=><option key={box} value={box}>Praxis {offices[box]} · {addresses[box]}</option>)}
          </NativeSelect>
        </Label>}
        <p>{paired?'Zwei Testsysteme mit verschlüsselter Datei.':'Lokale Probe. Für die Gegenseite das Postfach wechseln.'}
          <br/>Nur erfundene Daten. Kein TI-Versand, keine qualifizierte Signatur.</p>
      </div>
      {paired && <div className="ops-actions">
        <FileInput aria-label="Testdatei" accept=".ohkim" onChange={e=>pick(e.target.files?.[0])}/>
        <Button variant="outline" isDisabled={!file||action.busy} onPress={()=>action.run(async()=>{
          if(!file || file.size>200000) throw Error('Bitte eine Testdatei bis 200 kB auswählen.')
          const result=await post({action:'receive',file:await file.text()})
          navigate('in')
          update(result.conflict?'Abweichende Nachricht. Bitte mit der Gegenstelle klären.':
            result.duplicate?'Bereits eingelesen.':'Testdatei mit dem Postfach abgeglichen.')
        })}>Testdatei einlesen</Button>
      </div>}
      <div className="ops-actions" role="group" aria-label="Postfachansicht">
        <Toggle isSelected={tab==='in'} onPress={()=>navigate('in')}><Inbox/>Eingang ({incoming.length})</Toggle>
        <Toggle isSelected={tab==='out'} onPress={()=>navigate('out')}><Send/>Ausgang ({outgoing.length})</Toggle>
        <Button onPress={()=>navigate('compose')}><MailPlus/>Neuer eArztbrief</Button>
      </div>
    </Card>
    <ErrorBox message={action.error}/>
    {note && <p role="status">{note}</p>}
    {tab==='compose'?<Compose key={reply?.id??office} from={office} reply={reply}
      done={text=>{navigate('out');update(text)}}/>:
      !(tab==='in'?incoming:outgoing).length?<Card variant="operations">
        <h3>{tab==='in'?'Keine eingegangenen Briefe':'Keine freigegebenen Briefe'}</h3>
        <p>Für die erste Probe einen neuen eArztbrief mit einem Musterbericht erstellen.</p>
      </Card>:(tab==='in'?incoming:outgoing).map(row=>{
        const m=row.letter
        const replies=incoming.filter(i=>i.letter.parent?.id===m.id && !i.blocked && !i.conflict)
        return <Card as="article" variant="operations" key={row.id}>
          <div className="ops-actions">
            <h3>{title(m)}</h3>
            {row.patientId && <Button variant="outline" onPress={()=>openPatient(row.patientId!)}>Akte öffnen</Button>}
          </div>
          <Letter message={m}/>
          {row.direction==='out'?<>
            <div className="kim-log">
              <span>Freigabe · {formatTimestamp(row.created)}</span>
              {row.sent && <span>{paired?'Dateiausgabe':'Zustellung'} · {formatTimestamp(row.sent)}</span>}
              {row.sent && <span>{row.receipt?'Technische Quittung · '+formatTimestamp(row.receipt):'Quittung ausstehend'}</span>}
              {replies.map(r=><span key={r.id}>Fachliche Antwort · {formatTimestamp(r.created)}</span>)}
            </div>
            <div className="ops-actions">
              {(!row.sent || paired) && <Button isDisabled={action.busy}
                onPress={()=>transfer({action:'send',id:row.id},paired?'Die gespeicherte Briefdatei bitte an die Gegenstelle übergeben.':'Zugestellt an Praxis '+offices[m.to]+'. Die technische Quittung steht noch aus.')}>
                {paired?'Briefdatei speichern':'Im Labor zustellen'}</Button>}
              {!paired && row.sent && !row.receipt && <Button variant="outline" isDisabled={action.busy}
                onPress={()=>transfer({action:'receipt',id:row.id},'Technische Quittung eingegangen.')}>Quittung abgleichen</Button>}
            </div>
          </>:<>
            <p>Eingang · {formatTimestamp(row.created)} · {paired?'Testsiegel geprüft':'Lokale Testzustellung'}</p>
            {row.conflict?<ErrorBox message="Inhalt unter derselben Kennung verändert. Mit der Gegenstelle klären."/>:<>
              {paired && <Button variant="outline" isDisabled={action.busy} onPress={()=>transfer(
                {action:'receipt',id:row.id},'Die gespeicherte Quittungsdatei bitte an den Absender übergeben.')}>Technische Quittung speichern</Button>}
              {row.entryId?<div className="ops-actions"><strong>In der Akte abgelegt</strong>
                {!m.parent && <Button variant="outline" onPress={()=>navigate('compose',row)}>Antworten</Button>}
              </div>:row.blocked?<ErrorBox message={row.blocked}/>:<Form key={row.patientId}
                onSubmit={e=>{e.preventDefault();void transfer({action:'file',id:row.id,patientId:row.patientId,confirmed:true},'Zuordnung und Herkunft in der Akte dokumentiert.')}}>
                <Label className="ops-check"><NativeCheckbox required/>Identität, Herkunft, Testsiegel und Anlagen geprüft</Label>
                <Button type="submit" isDisabled={action.busy || !row.patientId}>In Akte übernehmen</Button>
              </Form>}
            </>}
          </>}
        </Card>
      })}
  </div></section>
}
