// SPDX-License-Identifier: AGPL-3.0-only
import {Button} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput,NativeCheckbox} from '@/components/ui/input'
import {useEffect,useState} from 'react'
import {AlarmClock,ArrowRight,Download,Lightbulb,Monitor,Settings2} from 'lucide-react'
import {demand,parseFile} from '../../shared/portfolio-copy'
import {bridgeFeedbackSchema,type BridgeFeedback,type BridgePlan} from '../../shared/household-bridge'
import {alertTime,applyFeedback,bind,issuePlan,planFor,portableRule,setRule,suppression,unpair,type Household} from '../../shared/household'
import {outputs,readRule,rehearseRule,requested,timeLabel,wall,type Output,type Rule} from '../../shared/household-rules'
import {Check,download,read,task} from './parts'
import type {Save} from './Household'
type Settings={h:Household,save:Save}

function Preview({rule,h,imported}:{rule:Rule,h:Household,imported:boolean}){
  const example=rehearseRule(rule)
  const next=setRule(h,rule,imported)
  return <section className="sheet">
    <h2><AlarmClock/>Regelvorschau</h2>
    <p>Nur Berechnung · keine Gerätelaufzeit und kein Versand</p>
    <h3>Meine Abfahrten</h3>
    {!h.appointments.length&&<p>Noch keine Termine.</p>}
    {next.appointments.map(e=><div className="line" key={e.booking.id}>
      <span>{timeLabel(e.booking)}</span>
      <b>{suppression(next,e)??(requested(next.rule).length?timeLabel(wall(alertTime(next,e))):'Keine Ausgabe gewählt')}</b>
    </div>)}
    <h3>Probe mit drei Terminen</h3>
    <small>Eine Umbuchung und eine Absage am 18. Dezember</small>
    {example.scenarios.map(row=><div className="line" key={row.appointment}>
      <span>{row.appointment.slice(-9)}</span>
      <b className={row.skipped?'':'ok'}>{row.skipped??'Hinweis · '+row.departure.slice(-9)}</b>
    </div>)}
    <span className="pill">{example.pending} {example.pending===1?'Hinweis bleibt':'Hinweise bleiben'}</span>
    <p>Geplante Ausgaben · {requested(rule).map(key=>outputs[key]).join(', ')||'Nur Terminliste'}</p>
    {imported&&<div className="reason">Nach dem Einlesen Licht und Taste neu zuordnen. Die Stimme bleibt bis zur persönlichen Aktivierung aus.</div>}
    {h.rule.travelMinutes!==rule.travelMinutes&&<div className="reason">Die Abholzeiten ändern sich. Begleitungen erneut anfragen. Bisherige Zusagen und Hinweise verfallen.</div>}
  </section>
}

export function RulePanel({h,save}:Settings) {
  const [draft,set]=useState(h.rule)
  const [preview,review]=useState<Rule>()
  const [imported,flag]=useState(false)
  const {run,error,busy}=task()
  function change(values:Partial<Rule>){set({...draft,...values});review(undefined)}
  return <div className="pair">
    <section className="sheet">
      <h2><Settings2/>Meine Abfahrtsregel</h2>
      <p>Die Regel gilt für alle bestätigten Termine in dieser Mappe. Die Fahrt beginnt um die Wegezeit früher.</p>
      <Form inert={busy} onSubmit={e=>{e.preventDefault();run(()=>review(readRule(draft)))}}>
        <Label>Wegezeit in Minuten<Input type="number" min={0} max={720} step={1} required value={Number.isNaN(draft.travelMinutes)?'':draft.travelMinutes}
          onChange={e=>change({travelMinutes:e.target.valueAsNumber})}/></Label>
        <Label className="check"><NativeCheckbox checked={!!draft.quiet} onChange={e=>
          change({quiet:e.target.checked?{start:'22:00',end:'07:00'}:null})}/>Ruhezeit berücksichtigen</Label>
        {draft.quiet&&<div className="pair">
          <Label>Ruhe ab<Input type="time" required value={draft.quiet.start} onChange={e=>change({quiet:{...draft.quiet!,start:e.target.value}})}/></Label>
          <Label>Ruhe bis<Input type="time" required value={draft.quiet.end} onChange={e=>change({quiet:{...draft.quiet!,end:e.target.value}})}/></Label>
        </div>}
        <div>{(Object.keys(outputs) as Output[]).map(key=>
          <Label className="check" key={key}><NativeCheckbox checked={draft[key]} onChange={e=>change({[key]:e.target.checked})}/>{outputs[key]}</Label>)}</div>
        <small>Schaltfläche und lokale deutsche Stimme benötigen die offene, entsperrte Mappe. Licht und Taste benötigen eine eigene Zuordnung. Ohne Ausgaben bleibt die Liste nutzbar.</small>
        <Button variant="plain" type="submit">Regel prüfen</Button>
      </Form>
      {preview&&<Form key={JSON.stringify(preview)+imported} onSubmit={e=>{
        e.preventDefault()
        run(()=>{
          const next=setRule(h,preview,imported)
          if(save(next,'Regel gespeichert.')){set(next.rule);review(undefined);flag(false)}
        })
      }}>
        <Check>Zeiten und Auswirkungen geprüft.</Check>
        <Button variant="plain" type="submit" className="primary" isDisabled={busy}>Regel übernehmen</Button>
      </Form>}
      {error}
      <div className="personal">
        <h3>Vorlage mitnehmen</h3>
        <small>Enthält nur die gespeicherte Regel ohne Termine, Geräte und Zugänge.</small>
        <Button variant="plain" onPress={()=>download('Abfahrtsregel.json',JSON.stringify(portableRule(h.rule),null,2))}><Download/>Regel exportieren</Button>
        <Label>Regelvorlage einlesen<FileInput accept=".json" disabled={busy} onChange={e=>{
          const file=e.target.files?.[0];e.target.value='';review(undefined)
          if(file)run(async()=>{
            const rule=readRule(parseFile(await read(file,8192)))
            set(rule);flag(true);review(rule)
          })
        }}/></Label>
        {imported&&<Button variant="plain" onPress={()=>{flag(false);set(h.rule);review(undefined)}}>Vorlage verwerfen</Button>}
      </div>
    </section>
    {preview?<Preview rule={preview} h={h} imported={imported}/>:<div className="sheet">
      <h2>Vor der Änderung</h2><p>„Regel prüfen“ berechnet alle persönlichen Hinweise und drei Beispiele mit erfundenen Daten. Erst nach Ihrer Bestätigung ändern sich Abfahrten.</p>
    </div>}
  </div>
}

function Feedback({h,save}:Settings){
  const {run,error,busy}=task()
  const [preview,show]=useState<BridgeFeedback>()
  return <div className="personal">
    <h3>Persönliche Taste</h3>
    <Label>Tasterrückmeldung<FileInput accept=".json" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0];e.target.value='';show(undefined)
      if(file)run(async()=>{
        const result=bridgeFeedbackSchema.safeParse(parseFile(await read(file)))
        demand(result.success,'Rückmeldung prüfen.')
        applyFeedback(h,result.data)
        show(result.data)
      })
    }}/></Label>{error}
    {preview&&<Form onSubmit={e=>{
      e.preventDefault()
      run(()=>{if(save(applyFeedback(h,preview),'Tasterrückmeldung übernommen.'))show(undefined)})
    }}>
      {preview.actions.map(a=><p key={a.id}>{timeLabel(wall(a.at))} · {a.action==='ack'?'Quittieren':'Um fünf Minuten verschieben'}</p>)}
      <Check>Meine Eingabe stimmt. Nur den Hinweis ändern.</Check>
      <Button variant="plain" type="submit" className="primary" isDisabled={busy}>Rückmeldung übernehmen</Button>
    </Form>}
  </div>
}

export function DevicePanel({h,save}:Settings){
  const {run,error,busy}=task()
  const [selected,pick]=useState<string[]>([])
  const [preview,show]=useState<BridgePlan>()
  function reset(){show(undefined);pick([])}
  useEffect(()=>{show(undefined);pick([])},[h.appointments])
  const assigned=h.assignment.button||h.assignment.light
  return <div className="pair">
    <section className="sheet">
      <h2><Lightbulb/>Geräte zuordnen</h2>
      <p>Der Leser bleibt offline. Ausgewählte Signale als Datei an die Testanzeige oder den lokalen Home-Assistant-Adapter übergeben.</p>
      {!h.rule.light&&!h.rule.button?<p>Gewünschtes Licht oder persönliche Taste zuerst unter „Regeln“ auswählen.</p>:
        <Form key={JSON.stringify(h.assignment)+h.channel} onSubmit={e=>{
          e.preventDefault()
          const fields=new FormData(e.currentTarget)
          run(()=>{if(save(bind(h,{light:fields.has('light'),button:fields.has('button')}),'Zuordnung gespeichert.'))reset()})
        }}>
          {h.rule.light&&<Label className="check"><NativeCheckbox name="light" defaultChecked={h.assignment.light}/>Testlampe · nur neutrales Licht</Label>}
          {h.rule.button&&<Label className="check"><NativeCheckbox name="button" defaultChecked={h.assignment.button}/>Eigener Taster · quittieren oder verschieben</Label>}
          <Check>Nur diese Ausgaben für meinen Kanal erlauben.</Check>
          <Button variant="plain" type="submit">Zuordnung speichern</Button>
        </Form>}
      {h.channel&&<div className="personal">
        <h3>Mein Kanal</h3><code>{h.channel}</code>
        <small>Am Adapter nur diesen Kanal den gewünschten Geräten zuweisen. Beim Wechsel die frühere Steuerung ausschalten und den alten Plan durch eine leere Ausgabe ersetzen.</small>
        <Disclosure><DisclosureTrigger>Steuerung wechseln</DisclosureTrigger>
          <Form onSubmit={e=>{e.preventDefault();run(()=>{if(save(unpair(h),'Zuordnung entfernt. Neue Geräte bleiben inaktiv.'))reset()})}}>
            <Check>Die bisherige Steuerung ist getrennt und alte Pläne wurden entfernt.</Check>
            <Button variant="plain" type="submit" isDisabled={!!h.issued?.signals.length}>Kanal trennen</Button>
          </Form>
        </Disclosure>
      </div>}
      {h.issued&&<Feedback key={h.issued.revision+String(h.outdated)} {...{h,save}}/>}
    </section>
    <section className="sheet">
      <h2><Monitor/>Signalplan</h2>
      {h.issued&&<p>Letzte Ausgabe · Fassung {h.issued.revision} mit {h.issued.signals.length} Hinweisen</p>}
      <p>Jede Ausgabe ersetzt den bisherigen Plan erst beim Einlesen in der Steuerung. Eine leere Auswahl beendet alle dort geplanten Hinweise.</p>
      {assigned&&h.appointments.map(e=>{
        const why=suppression(h,e)
        return <Label key={e.signal.id} className="check"><NativeCheckbox disabled={!!why} checked={selected.includes(e.signal.id)}
          onChange={evt=>{show(undefined);pick(evt.target.checked?[...selected,e.signal.id]:selected.filter(id=>id!==e.signal.id))}}/>
          <span>{timeLabel(wall(alertTime(h,e)))}{why&&' · '+why}</span></Label>
      })}
      <Button variant="plain" isDisabled={!h.channel||busy} onPress={()=>run(()=>show(planFor(h,selected)))}>Signalplan prüfen <ArrowRight/></Button>
      {error}
      {preview&&<Form key={JSON.stringify(preview)} onSubmit={e=>{
        e.preventDefault()
        run(()=>{
          if(save(issuePlan(h,preview),'Plan erstellt. Jetzt in der Steuerung abgleichen und die Mappe sichern.')){
            download('Signalplan.json',JSON.stringify(preview,null,2))
            reset()
          }
        })
      }}>
        <h3>{preview.signals.length?'Ausgabe prüfen':'Leeren Ersatzplan prüfen'}</h3>
        <small>Die Datei ist unverschlüsselt. Sie enthält Kanal, Fassung, zufällige Kennungen, Uhrzeiten und erlaubte Signale. Uhrzeiten können Rückschlüsse auf den Alltag zulassen.</small>
        <Disclosure open><DisclosureTrigger>Vollständiger Dateiinhalt</DisclosureTrigger><pre className="text">{JSON.stringify(preview,null,2)}</pre></Disclosure>
        <Check>Diese Signale dürfen an meine Steuerung gehen.</Check>
        <Button variant="plain" type="submit" className="primary" isDisabled={busy}><Download/>Signalplan speichern</Button>
      </Form>}
    </section>
  </div>
}
