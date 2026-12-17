import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Progress } from '@/components/ui/feedback'
import { Form, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {ArrowRight,ClipboardCheck} from 'lucide-react'
import {calendarDate} from '../../shared/dates'
import {checks,type Assessment,type Attestation,type Check} from '../../shared/acceptance'
import type {PilotRun} from '../../shared/pilot'
import {Actions,Modal,useAction,padDate,formatTimestamp} from './common'
import {attestationLines} from './PilotReport'

type Props={result:Assessment,run:PilotRun,today:string,save:(value:Attestation)=>Promise<void>,report:()=>void}
function Metric({label,value,target}:{label:string,value:number,target:number}){
  return <div><dt>{label}</dt><dd><b>{value}</b> von {target}
    <Progress aria-label={label} value={Math.min(value,target)} max={target}/></dd></div>
}

export function Acceptance({result:a,run,today,save,report}:Props) {
  const [selected,edit]=useState<Check>()
  const o=a.observation
  const done=a.evidence.filter(e=>!e.issue).length
  const closed=run.phase==='closed'
  return <div className="pilot-flow">
    <Card as="section" variant="pilot" className="pilot-flow">
      <div className="pilot-top">
        <h3>Abschlussprüfung 1.0</h3>
        <span className="pilot-pill gray">{closed?'Bei Abschluss erfasst':'Zwischenstand'} · Nur Testdaten</span>
      </div>
      <dl className="pilot-data acceptance-meters">
        <Metric label="Tage in Folge" value={o?.days??0} target={a.targets.days}/>
        <Metric label="Abgeschlossene Serien" value={o?.series??0} target={a.targets.series}/>
        <Metric label="Bestätigte Prüfvermerke" value={done} target={a.evidence.length}/>
      </dl>
      <div><p>{o?.from?'Beobachtung vom '+formatTimestamp(o.from)+' bis '+formatTimestamp(o.to)+' Uhr. ':
        'Bisher kein durchgehender Beobachtungszeitraum. '}
        Jeder Ablauf muss täglich abgeglichen sein. Nach einer Unterbrechung beginnt die Zählung erneut.
        Es zählen vollständige Serien mit Nachweisen und Bericht, die das Team im Zeitraum abgeschlossen hat.</p></div>
    </Card>
    <div className="pilot-columns">
      <Card as="section" variant="pilot" className="pilot-flow">
        <div><h3>Prüfvermerke</h3>
          <p>{closed?'Nur Übungsbelege ohne Fallangaben verwenden. Frühere Fassungen bleiben im Bericht.':
            'Nach der Übergabe können Sie die Ergebnisse hier für die Simulation festhalten.'}</p></div>
        <div>{a.evidence.map(({id,value,issue})=><div key={id} className="pilot-item">
          <div className="pilot-top"><strong>{checks[id][0]}</strong>
            <span className={'pilot-pill '+(!issue?'green':value?'red':'gray')}>{issue||'Bestätigt'}</span></div>
          <p>{checks[id][1]}</p>
          {value && <Disclosure><DisclosureTrigger>Beleg vom {padDate(value.date)}</DisclosureTrigger>
            {attestationLines(value).slice(1).map((text,i)=><p key={i}>{text}</p>)}</Disclosure>}
          {closed && <Button variant="link" aria-label={checks[id][0]+' bearbeiten'} onPress={()=>edit(id)}>
            <ClipboardCheck size={16}/>{value?'Neue Fassung':'Beleg erfassen'}</Button>}
        </div>)}</div>
      </Card>
      <div className="pilot-flow acceptance-summary">
        <Card as="section" variant="pilot" className="pilot-flow">
          <h3>Geltungsbereich</h3><p>{a.scope}</p><p>{a.exclusions}</p>
          <p>Maximal {a.lossLimit} Minuten Verlustfenster und {a.targets.restartMinutes} Minuten bis zum Wiederanlauf.</p>
          <Button variant="outline" onPress={report}>Verlauf und Bericht öffnen<ArrowRight/></Button>
        </Card>
        <Card as="section" variant="pilot" className="pilot-flow">
          <h3>Offene Punkte · {a.blockers.length}</h3>
          <p className="pilot-alert">Auch eine vollständige Simulation erteilt keine Freigabe für echte Daten.</p>
          {!!a.blockers.length && <ul className="pilot-list">{a.blockers.map(b=><li key={b}>{b}</li>)}</ul>}
        </Card>
      </div>
    </div>
    {selected && run.closed && <Editor id={selected} today={today} earliest={calendarDate(new Date(run.closed))}
      close={()=>edit(undefined)} save={save} previous={a.evidence.find(e=>e.id===selected)?.value}/>}
  </div>
}

function Editor({id,today,earliest,close,save,previous}:{
  id:Check,today:string,earliest:string,close:()=>void,previous?:Attestation,save:Props['save']
}) {
  const action=useAction()
  return <Modal title={checks[id][0]} onClose={close} className="pilot-modal">
    <Form onSubmit={action.submit(async data=>{
      const get=(k:string)=>String(data.get(k)??'').trim()
      await save({id,passed:get('result')==='yes',owner:get('owner'),reviewer:get('reviewer'),date:get('date'),
        reference:get('reference'),note:get('note'),
        ...(id==='recovery'?{lossMinutes:Number(get('lossMinutes')),restartMinutes:Number(get('restartMinutes'))}:{}),
        ...(id==='support'?{until:get('until')}:{})})
      close()
    })}>
      <p>{checks[id][1]} Nur fiktive Angaben verwenden.</p>
      <section className="pilot-form-section">
        <Label>Ergebnis<NativeSelect name="result" data-focus required defaultValue="">
          <option value="" disabled>Auswählen</option><option value="yes">Bestätigt</option><option value="no">Klärung offen</option>
        </NativeSelect></Label>
        <Label>Geprüft am<Input name="date" type="date" required min={earliest} max={today} defaultValue={today}/></Label>
        <Label>Verantwortlich<Input name="owner" required maxLength={120} defaultValue={previous?.owner}/></Label>
        <Label>Gegenprüfung<Input name="reviewer" required maxLength={120} defaultValue={previous?.reviewer}/></Label>
        {id==='recovery' && <>
          <Label>Verlustfenster in Minuten<Input type="number" min="0" max="525600" name="lossMinutes" required/></Label>
          <Label>Wiederanlauf in Minuten<Input type="number" min="0" max="525600" name="restartMinutes" required/></Label>
        </>}
        {id==='support' && <Label>Wartung bis<Input type="date" name="until" min={earliest} required/></Label>}
        <Label className="wide">Beleg oder Protokollnummer<Input name="reference" required maxLength={240}/></Label>
        <Label className="wide">Feststellungen und offene Punkte<Textarea name="note" required maxLength={1000}/></Label>
      </section>
      <Actions onClose={close} action={action} label="Prüfvermerk speichern"/>
    </Form>
  </Modal>
}
