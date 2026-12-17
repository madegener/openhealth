// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput,NativeCheckbox} from '@/components/ui/input'
import {Navigation} from '@/components/ui/navigation'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {flushSync} from 'react-dom'
import {ArrowLeft,CheckCircle2,Clock3,Download,FileHeart,FileText,FolderLock,House,Info,Languages,
  LockKeyhole,Mail,MessageSquare,NotebookPen,Printer,TestTube2,Type} from 'lucide-react'
import {availableFacts,canReplace,contacts,countryProfile,factId,localNote,openPersonalFile,overviewLimit,
  postboxes,prepareEmergency,sealEmergency,translationVersions,
  type Emergency,type Fact,type Locale,type Overview,type OverviewTask,type PersonalFile} from '../../shared/discharge-personal'
import {download,read,lockAfterInactivity} from './parts'

type T=(de:string,en:string)=>string
const berlin=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',
  hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'})
const when=(iso:string)=>berlin.format(new Date(iso))
const day=(date:string)=>date.split('-').reverse().join('.')
const version=(t:T,v:number)=>t('Fassung ','Version ')+v
const owner=(t:T,o:OverviewTask['owner'])=><><b lang="de">{contacts[o]}</b>
  <small>{t('Testpostfach','Test mailbox')} · {postboxes[o]}</small></>
function Source({t,s}:{t:T,s:PersonalFile}){
  return <>
    <b>{t('Stand ','Revision ')}{s.revision} · {when(s.issuedAt)}</b>
    <small>{t('Entlassungsbericht','Discharge report')} · {s.report.id} · {version(t,s.report.version)}
      {' · '}{s.report.version===1?t('vorläufig','preliminary'):t('endgültig','final')} · {day(s.report.date)}</small>
  </>
}

function useLive(){
  const live=useRef(true)
  useLayoutEffect(()=>{live.current=true;return ()=>{live.current=false}},[])
  return live
}
function Unlock({t,previous,onOpen}:{t:T,previous?:Overview,onOpen:(value:PersonalFile)=>void}){
  const [busy,wait]=useState(false)
  const [error,warn]=useState<'file'|'old'>()
  const [candidate,review]=useState<Overview>()
  const live=useLive()
  return <section className="sheet narrow">
    <span className="pill"><FolderLock/>{t('Nur auf diesem Gerät','Only on this device')}</span>
    <h1>{previous?t('Neuen Stand laden','Load an update'):t('Meine Entlassung','My discharge')}</h1>
    {previous?<><Source t={t} s={previous}/>
      <p>{t('Nur neuere Ausgaben desselben Falls sind zulässig. Prüfen Sie Person, Stand und Quelle. Die Auswahl für den Notfall beginnt erneut.',
        'Only newer copies for this case are accepted. Check the person, revision and source. Emergency selections will reset.')}</p>
    </>:<p>{t('Öffnen Sie Ihre persönliche Übersicht oder einen ausgewählten Notfallauszug mit dem getrennt erhaltenen Kennwort.',
      'Open your personal overview or a selected emergency summary using the password you received separately.')}</p>}
    {candidate?<Form onSubmit={e=>{e.preventDefault();onOpen(candidate)}}>
      <div className="note">
        <h2>{candidate.person.name} · {day(candidate.person.birthDate)}</h2>
        <Source t={t} s={candidate}/>
      </div>
      <Label className="check"><NativeCheckbox required/>{t('Person, Quelle und neuen Stand geprüft.','I checked the person, source and new revision.')}</Label>
      <div className="row"><Button variant="plain" type="submit" className="primary">{t('Stand übernehmen','Use this revision')}</Button>
        <Button variant="plain" type="button" onPress={()=>review(undefined)}>{t('Verwerfen','Discard')}</Button></div>
    </Form>:<Form inert={busy} autoComplete="off" onSubmit={async e=>{
      e.preventDefault()
      const fields=new FormData(e.currentTarget)
      e.currentTarget.reset()
      wait(true);warn(undefined)
      try{
        const file=await openPersonalFile(await read(fields.get('file') as File,overviewLimit),String(fields.get('pass')))
        if(!live.current||document.hidden)return
        if(!previous)onOpen(file)
        else if(file.format==='openhealth-overview-v1'&&canReplace(previous,file))review(file)
        else warn('old')
      }catch{if(live.current)warn('file')}finally{if(live.current)wait(false)}
    }}>
      <Label>{t('Verschlüsselte Datei','Encrypted file')}
        <FileInput name="file" required accept={previous?'.ohsicht':'.ohsicht,.ohhilfe'}/></Label>
      <Label>{t('Kennwort','Password')}<Input type="password" name="pass" maxLength={256} autoComplete="off" required/></Label>
      <Button variant="plain" type="submit" className="primary" isDisabled={busy}>{t('Datei öffnen','Open file')}</Button>
    </Form>}
    {error&&<p role="alert">{error==='old'?t('Bitte eine neuere Übersicht desselben Falls auswählen.','Choose a newer overview for this case.'):
      t('Datei oder Kennwort prüfen.','Check your file or password.')}</p>}
    <small>{t('Nur erfundene Daten. Beim Verlassen der Ansicht oder nach fünf Minuten ohne Eingabe wird der Inhalt gesperrt. Bewahren Sie die neueste Ausgabe auf.',
      'Fictional data only. Leaving the page or five minutes of inactivity locks the view. Keep the latest copy.')}</small>
  </section>
}

function Task({s,item,t}:{s:Overview,item:OverviewTask,t:T}){
  const {topic,version:v,done}=item
  const Icon={visit:House,plan:NotebookPen,lab:TestTube2}[topic]
  const title={visit:t('Erster Pflegebesuch','First care visit'),plan:t('Medikationsplan','Medication plan'),lab:t('Laborbefund','Lab result')}[topic]
  const status=topic==='visit'?done?t('Vereinbart','Arranged'):t('Angefragt','Requested'):
    topic==='plan'?done?t('Geklärt','Clarified'):t('Widerspruch offen','Unresolved discrepancy'):
      done?t('Rückmeldung erfolgt','Feedback recorded'):v===2?t('Berichtigung offen','Correction pending'):
        v===1?t('In Bearbeitung','In progress'):t('Ausstehend','Pending')
  return <article className="sheet dx-task" aria-label={title}>
    <div className="row"><span className="dx-icon"><Icon/></span>
      <span className={done?'pill':'pill dx-open'}>{done?<CheckCircle2/>:<Clock3/>}{status}</span></div>
    <h2>{title}</h2>
    <small>{item.ref}{v>0&&' · '+version(t,v)}</small>
    <div className="dx-action">
      {topic==='visit'&&(s.visitAt?<><strong>{when(s.visitAt)}</strong><p>{t('Die Durchführung ist noch offen.','The visit has yet to take place.')}</p></>:
        <p>{t('Warten Sie auf die Bestätigung des ersten Besuchs.','Wait for confirmation of the first visit.')}</p>)}
      {!done&&topic==='plan'&&<p>{t('Zwei Angaben weichen voneinander ab. Die Klärung steht aus.',
        'Two entries disagree. Clarification is pending.')}</p>}
      {!done&&topic==='lab'&&<p>{v===2?t('Die neue Fassung muss erneut geprüft und mitgeteilt werden.',
        'The new version requires a fresh review and feedback.'):t('Die angegebene Stelle verfolgt den Auftrag und meldet sich bei Ihnen.',
          'The team below will follow up on the order and contact you.')}</p>}
      {done&&item.value&&<><strong lang="de">{[item.value,item.unit].filter(Boolean).join(' ')}</strong>
        <small>{t('Quelle','Source')} · <span lang="de">{item.source}</span></small>
        <small>{t('Prüfstand','Review date')} · {day(item.checked!)}</small></>}
      {!done&&<strong>{t('Antwort bis','Reply by')} {when(item.due)}</strong>}
    </div>
    <div className="dx-contact">
      <small><MessageSquare/>{t('Rückfragen','Questions')} · {item.team==='late'?t('Spätdienst','Late shift'):t('Tagdienst','Day shift')}</small>
      {owner(t,item.owner)}
    </div>
  </article>
}
function Steps({s,t,lang}:{s:Overview,t:T,lang:Locale}){
  return <section aria-label={t('Persönliche Übersicht','Personal overview')}>
    <div className="dx-heading">
      <div><h1>{t('Nach der Entlassung','After discharge')}</h1><p>{s.person.name} · {day(s.person.birthDate)}</p></div>
      <div><Source t={t} s={s}/></div>
    </div>
    <div className="row dx-between">
      <h2>{t('Meine nächsten Schritte','My next steps')}</h2>
      <span className="pill">{s.tasks.filter(v=>!v.done).length} {t('von 3 offen','of 3 open')}</span>
    </div>
    <div className="dx-tasks">
      {s.tasks.map(item=><Task s={s} t={t} key={item.topic} item={item}/>)}
    </div>
    <div className="dx-callout">
      <Info/><div>
        {(['refresh','reference'] as const).map(id=>{
          const note=localNote(id,lang)
          return <p key={id}>{note.missing&&<b className="pending">Translation unavailable · German original</b>}
            <span lang={note.lang}>{note.text}</span></p>
        })}
      </div>
    </div>
  </section>
}

function Field({f,t}:{f:Fact,t:T}){
  if(f.kind==='contact')return <div>{owner(t,f.owner)}</div>
  if(f.kind==='identity')return <div><b>{f.person.name}</b><small>{t('Geboren','Date of birth')} · {day(f.person.birthDate)}</small></div>
  const name={visit:t('Erster Pflegebesuch','First care visit'),plan:t('Geprüfter Testplan','Reviewed test plan'),lab:t('Testbefund','Test result')}[f.kind]
  return <div><b>{name} · {f.kind==='visit'?when(f.at):<span lang="de">{[f.value,f.unit].filter(Boolean).join(' ')}</span>}</b>
    {f.kind==='visit'?<small>{t('Vereinbart. Durchführung offen.','Arranged. Visit pending.')}</small>:<>
      <small>{t('Quelle','Source')} · <span lang="de">{f.source}</span> · {t('Prüfstand','Review date')} {day(f.checked)}</small>
    </>}
    <small>{f.ref} · {version(t,f.version)}</small>
  </div>
}
function Warnings({t,plan,lab}:{t:T,plan?:number,lab?:number}){
  return <>
    {plan!==undefined&&<p className="dx-warning"><b>{t('Widerspruch im Plan','Plan discrepancy')} · PLAN-H9 · {version(t,plan)}</b>
      <br/>{t('Klärung offen. Keine bestätigte Angabe aus dem Plan.','Clarification pending. No confirmed information from the plan.')}</p>}
    {lab===2&&<p className="dx-warning"><b>{t('Laborberichtigung','Lab correction')} · TEST-H9-41 · {version(t,lab)}</b>
      <br/>{t('Neue Prüfung und Rückmeldung ausstehend. Frühere Ausgabe prüfen.',
        'Review and feedback pending. Check previous copies.')}</p>}
  </>
}
function Card({t,s}:{t:T,s:Emergency}){
  return <article className="sheet dx-card">
    <div className="row dx-between"><h1><FileHeart/>{t('Notfallübersicht','Emergency summary')}</h1>
      <span className="pill">{t('Nur Testdaten','Test data only')}</span></div>
    <div><Source t={t} s={s}/></div>
    <Warnings t={t} plan={s.planConflict} lab={s.labCorrection}/>
    <div className="dx-facts">
      {s.rows.map(f=><Field key={factId(f)} t={t} f={f}/>)}
    </div>
    <div className="dx-stamp">
      <b>{t('Auswahl persönlich geprüft','Personally reviewed selection')} · {when(s.reviewedAt)}</b>
      <small>{t('Ausgabe','Copy')} · {s.copyId}</small>
      <small>{t('Zeit in Deutschland. Stand vor Gebrauch abgleichen. Nur eine Auswahl, kein Behandlungsplan.',
        'Time in Germany. Verify this revision before use. Selected information only. This is not a treatment plan.')}</small>
    </div>
  </article>
}

function Release({t,card,change}:{t:T,card:Emergency,change?:()=>void}){
  const [approved,allow]=useState(false)
  const [busy,wait]=useState(false)
  const [status,set]=useState<'stored'|'error'>()
  const live=useLive()
  useEffect(()=>{
    function clear(){allow(false)}
    window.addEventListener('afterprint',clear)
    return ()=>window.removeEventListener('afterprint',clear)
  },[])
  return <>
    <div className="screen wrap">
      <div className="dx-heading">
        <h2>{change?t('Vorschau der Ausgabe','Preview of the copy'):t('Erhaltener Auszug','Received copy')}</h2>
        {change&&<Button variant="plain" onPress={change}><ArrowLeft/>{t('Auswahl ändern','Change selection')}</Button>}
      </div>
      <div className="dx-release">
        <Card t={t} s={card}/>
        <section className="sheet" inert={busy}>
          <h2><Printer/>{t('Ausgabe prüfen','Check the copy')}</h2>
          <p>{t('Den Stand mit der neuesten Übersicht vergleichen. Papier und PDF sind unverschlüsselt. Frühere Kopien bleiben lesbar.',
            'Compare this revision with the latest overview. Paper and PDF copies are unencrypted. Older copies remain readable.')}</p>
          <Label className="check"><NativeCheckbox checked={approved} onChange={e=>{allow(e.target.checked);set(undefined)}}/>
            {t('Ich habe alle Angaben, Empfänger und Ausgabestand geprüft.','I checked all entries, the recipient and the revision.')}</Label>
          <Button variant="plain" className="primary" isDisabled={!approved} onPress={()=>window.print()}><Printer/>{t('Drucken oder PDF sichern','Print or save PDF')}</Button>
          {change&&approved&&<Form autoComplete="off" className="personal" onSubmit={async e=>{
            e.preventDefault()
            const data=new FormData(e.currentTarget)
            e.currentTarget.reset()
            const pass=String(data.get('pass'))
            if(pass!==data.get('repeat')||pass.trim().length<14){set('error');return}
            wait(true)
            try{
              const output=await sealEmergency(card,pass)
              if(!live.current||document.hidden)return
              download('Auszug.ohhilfe',output,'application/octet-stream')
              set('stored')
            }catch{if(live.current)set('error')}finally{if(live.current)wait(false)}
          }}>
            <h3><LockKeyhole/>{t('Verschlüsselte Kopie','Encrypted copy')}</h3>
            <small>{t('Eigenes Kennwort mit mindestens 14 Zeichen wählen. Nur den Auszug und den Leser weitergeben. Kennwort getrennt mitteilen.',
              'Choose a separate password of at least 14 characters. Share only the summary and reader. Give the password separately.')}</small>
            <Label>{t('Kennwort für den Auszug','Summary password')}<Input type="password" autoComplete="new-password" name="pass" required minLength={14} maxLength={256}/></Label>
            <Label>{t('Kennwort wiederholen','Repeat password')}<Input type="password" autoComplete="new-password" name="repeat" required minLength={14} maxLength={256}/></Label>
            <Button variant="plain" type="submit" isDisabled={busy}><Download/>{t('Auszug speichern','Save summary')}</Button>
          </Form>}
          {status==='stored'&&<p role="status">{t('Download angefordert. Datei prüfen. Kein Versand.','Download requested. Check the file. Nothing was sent.')}</p>}
          {status==='error'&&<p role="alert">{t('Kennwort und Wiederholung prüfen.','Check both password fields.')}</p>}
        </section>
      </div>
    </div>
    {approved&&<div className="print dx-print"><Card t={t} s={card}/></div>}
  </>
}
function Select({t,s}:{t:T,s:Overview}){
  const [selected,choose]=useState<string[]>([])
  const [card,preview]=useState<Emergency>()
  if(card)return <Release t={t} card={card} change={()=>{preview(undefined);choose([])}}/>
  const facts=availableFacts(s)
  const plan=s.tasks.find(v=>v.topic==='plan'&&!v.done)
  const lab=s.tasks.find(v=>v.topic==='lab'&&!v.done)
  function select(contact:boolean){
    return <section className="sheet">
      <h2>{contact?<Mail/>:<FileText/>}{contact?t('Kontakte','Contacts'):t('Angaben','Details')}</h2>
      {facts.filter(f=>(f.kind==='contact')===contact).map(f=>{
        const key=factId(f)
        return <Label className="choice" key={key}>
          <NativeCheckbox checked={selected.includes(key)} onChange={e=>{
            choose(e.target.checked?[...selected,key]:selected.filter(k=>k!==key))
          }}/>
          <Field f={f} t={t}/>
        </Label>
      })}
    </section>
  }
  return <section className="screen wrap">
    <div className="dx-heading">
      <h1>{t('Meine Notfallübersicht','My emergency summary')}</h1>
      <div><Source t={t} s={s}/></div>
    </div>
    <p>{t('Freiwillig. Nur einzeln geprüfte Einträge auswählen. Quelle, Ausgabestand, persönliches Prüfdatum und offene Warnhinweise sind in jeder Ausgabe enthalten.',
      'Optional. Select only entries you have checked individually. Every copy includes the source, revision, personal review date and unresolved warnings.')}</p>
    <Warnings t={t} plan={plan?.version} lab={lab?.version}/>
    <div className="pair dx-options">{select(true)}{select(false)}</div>
    <div className="row dx-between">
      <b role="status">{selected.length} {t('Einträge geprüft','entries reviewed')}</b>
      <Button variant="plain" className="primary" isDisabled={!selected.length} onPress={()=>preview(prepareEmergency(s,selected))}>{t('Vorschau anzeigen','Show preview')}</Button>
    </div>
  </section>
}
function OverviewPanel({s,t,lang,open}:{s:Overview,t:T,lang:Locale,open:(value:PersonalFile)=>void}){
  const [tab,go]=useState<'steps'|'select'|'update'>('steps')
  return <>
    <Navigation className="wrap screen" aria-label={t('Bereiche','Sections')}>
      <Button variant="plain" aria-current={tab==='steps'?'page':undefined} onPress={()=>go('steps')}><House/>{t('Übersicht','Overview')}</Button>
      <Button variant="plain" aria-current={tab==='select'?'page':undefined} onPress={()=>go('select')}><FileHeart/>{t('Notfallübersicht','Emergency summary')}</Button>
      <Button variant="plain" aria-current={tab==='update'?'page':undefined} onPress={()=>go('update')}><Download/>{t('Neuen Stand laden','Load an update')}</Button>
    </Navigation>
    {tab==='steps'?<div className="wrap screen"><Steps s={s} t={t} lang={lang}/></div>:
      tab==='select'?<Select key={lang} s={s} t={t}/>:<div className="wrap screen"><Unlock t={t} previous={s} onOpen={open}/></div>}
  </>
}
export function DischargePersonal(){
  const [value,open]=useState<PersonalFile>()
  const [lang,change]=useState<Locale>('de')
  const [large,zoom]=useState(false)
  const [epoch,reset]=useState(0)
  const t:T=(de,en)=>lang==='en'?en:de
  function lock(){open(undefined);reset(n=>n+1)}
  useEffect(()=>{
    document.documentElement.lang=lang
    document.title=(lang==='de'?'Meine Entlassung':'My discharge')+' · OpenHealth'
  },[lang])
  useEffect(()=>{
    const stopTimer=lockAfterInactivity(lock)
    function discard(){flushSync(lock)}
    function hide(){if(document.hidden)discard()}
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',discard)
    return ()=>{
      stopTimer()
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',discard)
    }
  },[value])
  return <div className={'app dx'+(large?' large':'')}>
    <header className="screen">
      <div className="brand"><FileHeart/>OpenHealth <span>Offline</span></div>
      <div className="row">
        <Toggle variant="plain" isSelected={large} onPress={()=>zoom(!large)}><Type/>{t('Große Schrift','Large text')}</Toggle>
        <Button variant="plain" onPress={()=>change(lang==='de'?'en':'de')} lang={lang==='de'?'en':'de'}><Languages/>{t('English','Deutsch')}</Button>
        {value&&<Button variant="plain" onPress={lock}><LockKeyhole/>{t('Sperren','Lock')}</Button>}
      </div>
    </header>
    {!value?<div className="wrap screen"><Unlock key={epoch} t={t} onOpen={open}/></div>:
      value.format==='openhealth-overview-v1'?<OverviewPanel key={value.revision} s={value} t={t} lang={lang} open={open}/>:
      <Release key={lang} t={t} card={value}/>}
    <footer className="screen">
      {t('Nur erfundene Daten · Zeit in Deutschland · Originalangaben bleiben auf Deutsch',
        'Fictional data only · Time in Germany · Original entries remain in German')}
      <br/>{t('Sprachpaket','Language pack')} {translationVersions[lang]} · {t('Länderprofil','Country profile')} {countryProfile}
    </footer>
  </div>
}
