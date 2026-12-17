import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { FieldSet, Form, Label } from '@/components/ui/field'
import { FileInput, Input, NativeCheckbox } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {ClipboardCheck,Download,RefreshCw,Upload} from 'lucide-react'
import {can} from '../../shared/access'
import {euro} from '../../shared/billing'
import {coverageOptions,prescriptionOptions,priceSeries,schedule,type Calculation,type RemedyCase,type ReviewInput} from '../../shared/remedies'
import type {Patient,User} from '../../shared/types'
import {api,Empty,ErrorBox,formatTimestamp,Loading,padDate,saveFile,useAction,useQuery} from './common'
import './remedies.css'

export function Remedies({me,patient}:{me:User,patient:Patient}) {
  const path='/modules/remedies/patients/'+patient.id+'/review'
  const [revision,load]=useState(0)
  const [selected,select]=useState('')
  const result=useQuery<RemedyCase[]>(path,revision)
  const current=result.data?.find(s=>s.id===selected) ?? result.data?.[0]
  return <section className="remedy">
    <SectionHeader>
      <div><h2>Heilmittelprüfung</h2><small>Physiotherapie · Lokaler Prüflauf · Kein Kassenversand</small></div>
      <Button variant="outline" className="square" title="Prüfliste aktualisieren" aria-label="Prüfliste aktualisieren" onPress={()=>load(n=>n+1)}><RefreshCw/></Button>
    </SectionHeader>
    {!result.data?<Loading error={result.error}/>:!current?<Empty icon={ClipboardCheck}>
      Noch keine Verordnung. Unter „Physiotherapie“ eine Serie mit Terminen und Nachweisen anlegen.
    </Empty>:<>
      <Label className="remedy-choice">Verordnung
        <NativeSelect value={current.id} onChange={e=>select(e.target.value)}>
          {result.data.map((s,i)=><option value={s.id} key={s.id}>{i+1} · {s.title} · {padDate(s.prescribed)} · {s.history[0]?.stage ?? (s.complete?'Prüfbereit':'Unvollständig')}</option>)}
        </NativeSelect>
      </Label>
      <Review key={current.id+'/'+revision} s={current} birthDate={patient.birthDate} writer={can(me,'remedies.review.write')}
        output={can(me,'core.export.run')} path={path} refresh={()=>load(n=>n+1)}/>
    </>}
  </section>
}

function Summary({c}:{c:Calculation}) {
  return <>
    <dl className="remedy-metrics">
      <div><dt>Gesamt</dt><dd>{euro(c.subtotal)}</dd></div>
      <div><dt>Zuzahlung</dt><dd>{euro(c.copay)}</dd></div>
      <div><dt>Kassenanteil</dt><dd>{euro(c.payer)}</dd></div>
    </dl>
    <Disclosure className="remedy-lines"><DisclosureTrigger>{c.lines.length} Positionen prüfen</DisclosureTrigger>
      <Table><thead><TableRow><TableHead>Termin</TableHead><TableHead>Position</TableHead><TableHead>Preis</TableHead><TableHead>Anteil</TableHead></TableRow></thead>
        <tbody>{c.lines.map((l,i)=><TableRow key={i}><TableCell>{padDate(l.day)}</TableCell><TableCell>{l.code}</TableCell><TableCell>{euro(l.amount)}</TableCell><TableCell>{euro(l.share)}</TableCell></TableRow>)}</tbody>
      </Table>
      <small>Zuzahlung enthält {euro(c.fixed)} je Verordnung. Beträge gemäß Testkatalog.</small>
    </Disclosure>
  </>
}

function Review({s,birthDate,writer,output,path,refresh}:{
  s:RemedyCase,birthDate:string,writer:boolean,output:boolean,path:string,refresh:()=>void,
}) {
  const action=useAction()
  const last=s.history[0]
  const choices=schedule.items.filter(p=>p.treatment===s.treatment)
  const [form,set]=useState<ReviewInput>(()=>last ? {...last.input,correction:undefined} : {
    type:'Regulär',code:choices.length===1?choices[0].code:'',copay:'Pflichtig',visit:'',visitDays:[],
  })
  const [checked,confirm]=useState(false)
  const [answer,receive]=useState<{message:string,decision:string}|null>(null)
  function change(patch:Partial<ReviewInput>) {set({...form,...patch});confirm(false);action.clear()}
  const editable=!last || ['Abgewiesen','Zurückgezogen'].includes(last.stage)
  const review=priceSeries(s,birthDate,form)
  const downloading=last?.stage==='Ausgegeben' || last?.stage==='Freigegeben'
  const issues=[...review.issues]
  if(editable && last && !form.correction?.trim()) issues.push('Korrektur begründen.')
  async function send(command:object) {
    const {file}=await api<{file?:unknown}>(path,'POST',{seriesId:s.id,previous:last?.id,confirmed:true,...command})
    if(file) saveFile(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}),'Prueflauf-'+last.ticket+'.json')
    refresh()
  }
  async function read(file:File) {
    if(file.size>4096) throw Error('Rückmeldung zu groß.')
    let data
    try {data=JSON.parse(await file.text())} catch {throw Error('Keine gültige JSON-Datei.')}
    if(!data || data.format!=='openhealth-heilmittel-antwort/1' || data.ticket!==last.ticket || data.checksum!==last.checksum ||
      data.synthetic!==true || typeof data.message!=='string' || !data.message.trim() || data.message.length>500 ||
      !['Angenommen','Abgewiesen'].includes(data.decision)) throw Error('Die Rückmeldung passt nicht zu dieser Ausgabe.')
    receive(data)
  }
  return <div className="remedy-grid">
    <Card as="section">
      <div className="remedy-head"><h3>{s.treatment}</h3>
        <Badge className={last?.stage==='Abgewiesen'?'orange':'blue'}>{last?.stage ?? (s.complete?'Prüfbereit':'Unvollständig')}</Badge>
      </div>
      <p>{s.dates.length} von {s.units} Einheiten dokumentiert · Verordnung vom {padDate(s.prescribed)}</p>
      {!!s.amendments && <p className="hint">{s.amendments} Nachträge oder Berichtigungen vorhanden. Vor der Freigabe mit der Akte abgleichen.</p>}
      {editable?<Form layout="grid" onSubmit={action.submit(async()=>{
        if(!checked || issues.length || !writer) return
        await send({action:'release',revision:s.revision,input:form})
      })}>
        <Label>Verordnungsart<NativeSelect value={form.type} onChange={e=>change({type:e.target.value as ReviewInput['type']})}>
          {prescriptionOptions.map(x=><option key={x}>{x}</option>)}</NativeSelect></Label>
        <Label>Zuzahlungsstatus<NativeSelect value={form.copay} onChange={e=>change({copay:e.target.value as ReviewInput['copay'],evidence:undefined})}>
          {coverageOptions.map(x=><option key={x}>{x}</option>)}</NativeSelect></Label>
        {form.copay==='Befreit' && <Label className="wide">Befreiung für alle Termine geprüft<Input maxLength={500}
          value={form.evidence ?? ''} required onChange={e=>change({evidence:e.target.value || undefined})}/></Label>}
        <Label className="wide">Leistungsposition<NativeSelect required value={form.code} onChange={e=>change({code:e.target.value})}>
          <option value="">Position auswählen</option>
          {choices.map(p=><option value={p.code} key={p.code}>{p.code} · {p.label} · {euro(p.price)}</option>)}</NativeSelect></Label>
        <Label className="wide">Hausbesuch<NativeSelect value={form.visit} onChange={e=>change({visit:e.target.value,visitDays:[]})}>
          <option value="">Kein Hausbesuch</option>{schedule.visits.map(p=><option value={p.code} key={p.code}>{p.code} · {p.label} · {euro(p.price)}</option>)}
        </NativeSelect></Label>
        {form.visit && <FieldSet className="wide"><legend>Verordnete und bestätigte Hausbesuche</legend>
          {s.dates.map((day,i)=><Label className="checkbox" key={i}>
            <NativeCheckbox checked={form.visitDays.includes(day)} onChange={e=>change({visitDays:e.target.checked?
              [...form.visitDays,day]:form.visitDays.filter(d=>d!==day)})}/>{padDate(day)}</Label>)}</FieldSet>}
        <small className="wide">Behandlungsbeginn bis {padDate(review.deadline)} · Nur reguläre Einzelbehandlungen. Entlassmanagement und Blankoverordnungen sind ausgeschlossen.</small>
        {!!review.breaks.length && <Label className="wide">Begründung für Unterbrechung vor {review.breaks.map(padDate).join(', ')}
          <Textarea maxLength={500} required value={form.interruption ?? ''} onChange={e=>change({interruption:e.target.value || undefined})}/></Label>}
        {last && <Label className="wide">Korrekturgrund<Textarea maxLength={500} required value={form.correction ?? ''}
          onChange={e=>change({correction:e.target.value || undefined})}/></Label>}
        <div className="wide">
          {issues.length?<ul className="remedy-issues">{issues.map(i=><li key={i}>{i}</li>)}</ul>:<Summary c={review.calculation}/>}
        </div>
        {writer && <><Label className="checkbox wide"><NativeCheckbox required checked={checked} onChange={e=>confirm(e.target.checked)}/>
          Verordnung, Termine, Hausbesuche und Beträge mit den Testunterlagen abgeglichen</Label>
          <Button type="submit" className="wide" isDisabled={!checked || !!issues.length || action.busy}><ClipboardCheck/>Prüffassung freigeben</Button></>}
      </Form>:<>
        <Summary c={last.calculation}/>
        <p>Prüffassung {last.version} · <code>{last.ticket}</code></p>
        {writer && output && downloading && <>
          <Button isDisabled={action.busy} onPress={()=>action.run(()=>send({action:'download'}))}><Download/>Testdatei herunterladen</Button>
          <p className="hint">Unverschlüsselte JSON-Datei mit Behandlungstagen. Nur im lokalen Test verwenden. Kein §-302-Übertragungsformat.</p>
        </>}
        {writer && last.stage==='Ausgegeben' && <Form className="remedy-feedback" onSubmit={action.submit(async()=>{
          if(answer) await send({action:'feedback',response:answer})
        })}>
          <Label>Lokale Testrückmeldung<FileInput accept=".json,application/json" disabled={action.busy} onChange={e=>{
            const file=e.target.files?.[0]
            receive(null)
            if(file) void action.run(()=>read(file))
          }}/></Label>
          {answer && <><p><strong>{answer.decision}</strong> · {answer.message}</p>
            <Button type="submit" isDisabled={action.busy}><Upload/>Rückmeldung übernehmen</Button></>}
        </Form>}
        {writer && downloading && <Disclosure className="remedy-withdraw"><DisclosureTrigger>Prüffassung zurückziehen</DisclosureTrigger>
          <Form onSubmit={action.submit(d=>send({action:'withdraw',reason:d.get('reason')}))}>
            <Label>Grund der Rücknahme<Textarea name="reason" maxLength={500} required/></Label>
            <Label className="checkbox"><NativeCheckbox required/>Frühere Testdateien nicht weiter verwenden</Label>
            <Button variant="outline" type="submit" isDisabled={action.busy}>Rücknahme bestätigen</Button>
          </Form>
        </Disclosure>}
      </>}
      <ErrorBox message={action.error}/>
    </Card>
    <Card as="section">
      <h3>Prüfverlauf</h3>
      {!s.history.length && <p>Noch keine Freigabe.</p>}
      {s.history.map(r=><Disclosure key={r.id}>
        <DisclosureTrigger><b>{r.stage}</b> · Fassung {r.version}<small>{formatTimestamp(r.createdAt)} · {r.authorName}</small></DisclosureTrigger>
        {r.reason && <p>{r.reason}</p>}
        <p className="pre">{r.details}</p><small>SHA-256 · {r.checksum}</small>
      </Disclosure>)}
      <p className="hint">{schedule.id}<br/>{schedule.rules}<br/>Prüfzeitraum 2026 · Auswahl</p>
    </Card>
  </div>
}
