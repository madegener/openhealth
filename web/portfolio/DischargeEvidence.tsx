// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {NativeSelect} from '@/components/ui/native-select'
import {useState} from 'react'
import {CheckCircle2,Circle,FileSearch,FlaskConical,MessagesSquare,Send} from 'lucide-react'
import {evidenceProgress,labLines,planLines,reviewer,sampleLab,samplePlan,
  type EvidenceAction,type EvidenceState} from '../../shared/discharge-evidence'
import {Check,date} from './parts'

type Practice=Extract<EvidenceState,{station:'practice'}>
type Pharmacy=Extract<EvidenceState,{station:'pharmacy'}>
type Laboratory=Extract<EvidenceState,{station:'lab'}>
type Work={team:string,act:(a:EvidenceAction)=>void}
type Edition=keyof typeof planLines
const channel={phone:'telefonisch',personal:'persönlich'}

function Plan({s,team,act}:{s:Practice}&Work){
  const done=evidenceProgress(s).planDone
  const versions:Edition[]=s.version===2?[1,2]:[2,3]
  const current=s.inquiries.find(q=>q.question.version===s.version)
  const open=versions.filter(v=>!s.inquiries.some(q=>q.question.version===v))
  return <>
    <div className="row"><h2><FileSearch/>Medikationsplan vergleichen</h2>
      <span className="pill">{done?'Geklärt':'Widerspruch offen'}</span></div>
    <p>Im Testplan stehen zwei verschiedene Zeichen für dieselbe Zeile. Die Zeichen haben keine medizinische Bedeutung.</p>
    <div className="evidence-grid">{versions.map(v=>{
      const line=planLines[v]
      return <article className="note" key={v}>
        <small>Fassung {v} · {line.reference}</small>
        <b>Testpräparat H</b>
        <strong className="evidence-mark">{line.mark}</strong>
        <p>{line.source} · {line.author}</p>
        <small>{date(line.date)}</small>
      </article>
    })}</div>
    {s.version===3&&<Disclosure><DisclosureTrigger>Frühere Fassung 1</DisclosureTrigger>
      <p>Testpräparat H · {planLines[1].mark} · {planLines[1].reference}</p>
      <small>{planLines[1].source} · {planLines[1].author} · {date(planLines[1].date)}</small></Disclosure>}
    {s.inquiries.map(({question:q,answer})=><div key={q.reference} className="line">
      <div><b>{q.reference} · Apotheke am Tor</b>
        {q.version<s.version&&<small>Frühere Fassung · keine Freigabe für Fassung {s.version}</small>}</div>
      {answer?<div><p>{answer.reply}</p><small>{answer.author} · {date(answer.date)}</small></div>:<span className="pending">Antwort ausstehend</span>}
    </div>)}
    {!done&&!current&&<Form key={s.version+'-'+s.inquiries.length} onSubmit={e=>{
      e.preventDefault()
      const version=Number(new FormData(e.currentTarget).get('version')) as Edition
      act({kind:'askPlan',version})
    }}>
      <Label>Planausschnitt<NativeSelect name="version" required defaultValue="">
        <option value="">Eine Fassung auswählen</option>
        {open.map(v=><option key={v} value={v}>Fassung {v} · {planLines[v].reference} · {planLines[v].mark}</option>)}
      </NativeSelect></Label>
      <p>Stimmt das Zeichen mit der Vorlage überein?</p>
      <small>Die Apotheke erhält diese Frage und eine einzelne Zeile mit Quellenangabe. Für die Klärung wird die Antwort zu Fassung {s.version} benötigt.</small>
      <Button variant="plain" type="submit"><Send/>Ausschnitt anfragen</Button>
    </Form>}
    {!done&&current?.answer&&<Form key={s.version} onSubmit={e=>{
      e.preventDefault()
      act({kind:'documentPlan',version:s.version})
    }}>
      <h3>Fachliche Klärung · {reviewer(team)} · {team}</h3>
      <p>Die Fachperson dokumentiert, welches Zeichen die aktuelle Vorlage enthält. Die Antwort allein schließt den Vorgang nicht.</p>
      <Check>Antwort und beide Quellen geprüft. Ich bestätige das Zeichen „{current.question.mark}“ aus {current.question.reference}.</Check>
      <Button variant="plain" type="submit" className="primary">Klärung dokumentieren</Button>
    </Form>}
    {s.documents.map(d=><div className={d.version===s.version?'reason':'note'} key={d.version}>
      <b>{d.version===s.version?'Geklärt':'Frühere Klärung'} · {planLines[d.version].reference}</b>
      <p>Zeichen „{planLines[d.version].mark}“ geprüft · {d.reviewer} · {d.team} · {date(d.checked)}</p>
    </div>)}
    {done&&s.version===2&&<Disclosure><DisclosureTrigger>Weitere Planänderung erproben</DisclosureTrigger>
      <p>Eine dritte Vorlage mit einem abweichenden Zeichen öffnet die Planprüfung erneut.</p>
      <Button variant="plain" type="button" onPress={()=>act({kind:'revisePlan',version:3})}>Neue Planfassung einspielen</Button>
    </Disclosure>}
  </>
}

function Questions({s,act}:{s:Pharmacy}&Work){
  return <>
    <h2><MessagesSquare/>Rückfragen zu Planausschnitten</h2>
    {!s.inquiries.length&&<p>Noch keine Rückfrage eingegangen.</p>}
    {s.inquiries.map(({question:q,answer})=><article key={q.reference} className="personal">
      <h3>Fassung {q.version} · {q.reference}</h3>
      <p>{q.product} · Zeichen „{q.mark}“</p>
      <small>{q.source} · {q.author} · {date(q.date)}</small>
      <blockquote>{q.question}</blockquote>
      {answer?<div className="reason"><b>Bearbeitet · {answer.reference}</b><p>{answer.reply}</p>
        <small>{answer.author} · {date(answer.date)}</small></div>:<>
        <p>Die Übungsantwort bestätigt nur das Zeichen auf der genannten Vorlage. Die Praxis prüft den Widerspruch.</p>
        <Button variant="plain" type="button" onPress={()=>act({kind:'answerPlan',version:q.version})}><Send/>Antwort vorbereiten</Button>
      </>}
    </article>)}
  </>
}

function Lab({s,act}:{s:Laboratory}&Work){
  const version=s.reports.length===0?1:2
  const draft=labLines[version]
  return <>
    <h2><FlaskConical/>Befundausgabe</h2>
    {!s.order?<p>Noch keine Anforderung eingegangen.</p>:<>
      <h3>Auftrag {s.order.order}</h3>
      {s.reports.map(r=><div className="line" key={r.reference}>
        <b>{r.reference} · {date(r.date)}</b><span>{r.field} · {r.value} {r.unit}</span>
      </div>)}
      {s.reports.length<2&&<div className="personal">
        <h3>{version===1?'Erste Fassung':'Berichtigung zu '+draft.corrects}</h3>
        <p>{draft.reference} · Testfeld H · {draft.value} Testeinheiten</p>
        <small>Labor West · L. Muster · {date(draft.date)}</small>
        {version===2&&<p>Für die Probe zunächst die erste Rückmeldung und den Schichtwechsel in der Praxis abwarten.</p>}
        <Button variant="plain" type="button" onPress={()=>act({kind:'issueLab',version})}><Send/>
          {version===1?'Befund vorbereiten':'Berichtigung vorbereiten'}</Button>
      </div>}
    </>}
  </>
}

function Findings({s,team,act}:{s:Practice}&Work){
  const active=s.findings[0]
  return <>
    <div className="row"><h2><FlaskConical/>Befund nachverfolgen</h2>
      <span className="pill">Auftrag TEST-H9-41</span></div>
    {!s.order?<><p>Beim Labor West nur mit der Auftragskennung nachfragen.</p>
      <Button variant="plain" type="button" onPress={()=>act({kind:'orderLab'})}><Send/>Befund anfordern</Button></>:
      !active&&<p className="pending">Befund vom Labor West ausstehend</p>}
    {s.findings.map(f=>{
      const r=f.report
      const version=r.version
      return <article className="personal" key={r.reference}>
        <div className="row"><h3>{r.reference} · Fassung {version}</h3>
          <span className="pill">{f!==active?'Frühere Fassung':f.informed?'Abgeschlossen':r.corrects?'Erneut prüfen':'Eingegangen'}</span>
        </div>
        {r.corrects&&<p className="pending">Berichtigung zu {r.corrects}. Prüfung und Rückmeldung gelten nur für die jeweilige Fassung.</p>}
        <div className="note"><b>{r.field} · {r.value} {r.unit}</b>
          <small>{r.source} · {r.author} · {date(r.date)}</small></div>
        <ol className="evidence-stages">{[
          ['Eingang',r.order],['Zuordnung',f.assigned&&'H9-41 · '+f.assigned],
          ['Kenntnisnahme',f.reviewed],['Rückmeldung',f.informed&&channel[f.informed.channel]+' · '+f.informed.team],
        ].map(([label,detail])=><li key={label} className={detail?'ok':''}>
          {detail?<CheckCircle2/>:<Circle/>}<div><b>{label}</b>
            <small>{detail??(f===active?'Offen':'Durch Berichtigung ersetzt')}</small></div></li>)}</ol>
        {f.signoff&&<small>Fachliche Prüfung · {f.signoff.reviewer} · {date(f.signoff.checked)} · {r.reference}</small>}
        {f===active&&!f.assigned&&<Form onSubmit={e=>{
          e.preventDefault()
          const record=new FormData(e.currentTarget).get('record') as 'H9-14'|'H9-41'
          act({kind:'assignLab',version,record})
        }}>
          <p>Die Namen stimmen überein. Kennung und Geburtsdatum mit dem Auftrag vergleichen.</p>
          <Label>Lokaler Datensatz<NativeSelect name="record" required defaultValue="">
            <option value="">Person auswählen</option>
            <option value="H9-14">Lea Testfall Hafen · 16.08.1992 · H9-14</option>
            <option value="H9-41">Lea Testfall Hafen · 18.06.1992 · H9-41</option>
          </NativeSelect></Label>
          <Button variant="plain" type="submit">Befund zuordnen</Button>
        </Form>}
        {f===active&&f.assigned&&!f.reviewed&&<Form key="review" onSubmit={e=>{
          e.preventDefault()
          act({kind:'reviewLab',version})
        }}>
          <Check>Ich habe diese Fassung fachlich geprüft · {r.reference} · {reviewer(team)} · {team}</Check>
          <Button variant="plain" type="submit">Kenntnisnahme dokumentieren</Button>
        </Form>}
        {f===active&&f.reviewed&&!f.informed&&<Form key="inform" onSubmit={e=>{
          e.preventDefault()
          const channel=new FormData(e.currentTarget).get('channel') as 'phone'|'personal'
          act({kind:'informLab',version,channel})
        }}>
          <Label>Weg der Rückmeldung<NativeSelect name="channel" required defaultValue="">
            <option value="">Weg auswählen</option>
            <option value="phone">Telefonisch</option><option value="personal">Persönlich</option>
          </NativeSelect></Label>
          <Check>Rückmeldung zu dieser Fassung erfolgt · {r.reference} · {team}</Check>
          <Button variant="plain" type="submit" className="primary">Rückmeldung dokumentieren</Button>
        </Form>}
      </article>
    })}
  </>
}

export function EvidencePanel({state,topic,team,act}:Work&{state:EvidenceState,topic:'plan'|'lab'}){
  const props={act,team}
  const panel=state.station==='practice'?topic==='plan'?<Plan s={state} {...props}/>:<Findings s={state} {...props}/>:
    state.station==='pharmacy'&&topic==='plan'?<Questions s={state} {...props}/>:
    state.station==='lab'&&topic==='lab'?<Lab s={state} {...props}/>:null
  return panel?<section className="sheet evidence" key={team+state.station+topic} aria-label={topic==='plan'?'Planabgleich':'Laborvorgang'}>{panel}</section>:null
}

function Olga(){
  const [picked,pick]=useState('')
  return <section className="sheet evidence">
    <h3><FileSearch/>{samplePlan.name}</h3>
    <p>Welche Quelle ist jünger? Beide Angaben zum gleichen Testpräparat bleiben sichtbar.</p>
    {samplePlan.entries.map(row=><div className="note" key={row.key}>
      <b>{row.product} · {row.status}</b><small>{row.source}</small>
      <Toggle variant="plain" isSelected={picked===row.key} onPress={()=>pick(row.key)}>
        {row.source.split(' · ')[1]} prüfen</Toggle>
    </div>)}
    <p role="status">{!picked?'Quelle für den Vergleich auswählen.':picked===samplePlan.entries[1].key?
      'A2 ist die jüngere Quelle. Die Datierung allein klärt den Widerspruch nicht.':'A1 ist die frühere Fassung. Am 6. März wurde eine Änderung vermerkt.'}</p>
  </section>
}

function Nelli(){
  const [n,set]=useState(0)
  return <section className="sheet evidence">
    <h3><FlaskConical/>{sampleLab.name}</h3>
    <p>{sampleLab.origin} · {sampleLab.number}</p>
    <small>Eingang {date(sampleLab.date)} · Prüfziel {date(sampleLab.due)}</small>
    <p>Welche Schritte liegen zwischen dem Eingang und dem Abschluss der Wiedervorlage?</p>
    <div role="status">
      {sampleLab.steps.slice(0,n).map(item=><div key={item.key} className="line"><small>{date(item.date)}</small><b>{item.state}</b></div>)}
      {n===2&&<p>Die Rückmeldung steht noch aus.</p>}
      {n===3&&<p>Kenntnisnahme und Rückmeldung im Testteam abgeglichen.</p>}
    </div>
    <Button variant="plain" type="button" onPress={()=>set(n<3?n+1:0)}>{n<3?'Nächsten Schritt zeigen':'Noch einmal ansehen'}</Button>
  </section>
}

export function EvidenceExamples(){
  return <section className="sheet evidence" aria-label="Vorproben">
    <h2>Vorproben aus der Hausarztpraxis</h2>
    <p>Zwei getrennte Beispiele aus „Hausarzt · Verlauf“. Die Auswahl hier ändert den Entlassungsfall nicht.</p>
    <div className="evidence-grid"><Olga/><Nelli/></div>
  </section>
}
