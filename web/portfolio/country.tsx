// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Navigation} from '@/components/ui/navigation'
import {createRoot} from 'react-dom/client'
import {useEffect,useState} from 'react'
import {ArrowRight,CalendarDays,Check,Clock3,Download,FileText,
  GitCompareArrows,Globe2,History,Waves as IslandIcon,Landmark,ShieldCheck,Users} from 'lucide-react'
import {formatAddress,formatNumber,regionalId,regionAt,responsibilities} from '../../shared/country-profile'
import {labPerson,requireLab} from '../../shared/country-lab'
import {advance,completed,emptyBook,journal,nextStep,reopen,type Book,type Catalogue,type Step} from '../../shared/country-practice'
import {catalogue} from '../country-data'
import {chainName,Compare,Input,Maintenance,Receipt,Review,save,type Props,type Text} from './CountryDetails'

const actions:Record<Step,[string,string]>={
  plan:['Serie planen','Plan series'],cancel:['Termin absagen','Cancel appointment'],replace:['Ersatz einplanen','Schedule replacement'],
  confirm:['Sitzung bestätigen','Confirm session'],issue:['Beleg erstellen','Issue receipt'],
  upgrade:['Regelwechsel prüfen','Review rule change'],restore:['Vorversion wiederherstellen','Restore previous version'],
}
const tabs=[
  ['Serie','Series',CalendarDays],['Beleg','Receipt',FileText],['Vergleich','Compare',GitCompareArrows],
  ['Pflegewechsel','Maintenance',Users],['Verlauf','History',History],
] as const
const steps:Record<Step,[string,string]>={
  plan:['Sechs Termine ab dem 11. Januar vormerken.','Plan six appointments starting on 11 January.'],
  cancel:['Am 13. Januar fällt die dritte Sitzung aus.','The third session on 13 January is cancelled.'],
  replace:['Den 14. Januar als Ersatz für den 13. eintragen.','Replace the cancelled 13 January with 14 January.'],
  confirm:['Die nächste erbrachte Sitzung einzeln bestätigen.','Confirm the next completed session.'],
  upgrade:['Für den 15. Januar fehlt die neue Regelfassung.','The new rule is needed for 15 January.'],
  issue:['Die Serie ist vollständig. Den lokalen Testbeleg ausstellen.','Series complete. Create the local test receipt.'],
  restore:['Vorherige Fassung prüfen.','Review previous release.'],
}
const codeList=['DE','XZ'] as const
function Start({all,t,start}:{all:Catalogue,t:Text,start:(book:Book)=>void}){
  return <>
    <div className="intro">
      <div className="eyebrow">{t('Physiotherapie · Januar 2027','Physiotherapy · January 2027')}</div>
      <h1>{t('Eine Serie, zwei Landesprofile','One series, two country profiles')}</h1>
      <p>{t('Planen Sie sechs Sitzungen für Nora Testfall Ufer. Ersetzen Sie einen Termin und vergleichen Sie danach die beiden Belege.',
        'Plan six sessions for Nora Testfall Ufer. Replace one appointment and compare the two receipts.')}</p>
    </div>
    <div className="choices">{codeList.map(c=>{
      const p=all[c][0].profile,Icon=c==='DE'?Landmark:IslandIcon
      return <Button variant="plain" key={c} aria-label={p.name} onPress={()=>start(emptyBook(c))}>
        <span className="symbol"><Icon/></span><b>{p.name} <ArrowRight/></b>
        <span>{c} · {p.maintenance.team} · {p.timeZone}</span>
        <small>{c==='DE'?t('Deutsches Testprofil','German test profile'):t('Erfundenes zweites Profil','Fictional second profile')}</small>
      </Button>
    })}</div>
    <section className="paper">
      <h2>{t('Was gehört wohin?','Who owns each decision?')}</h2>
      {responsibilities.map((r,i)=><div className="matrix" key={r.owner}>
        <b>{t(r.topic,['Appointment','Service receipt','Regional ID'][i])}</b>
        <span className="accent">{t(r.owner,['Core','Specialty module','Country module'][i])}</span>
        <span>{t(r.scope,['Time, replacement and confirmed count','Sessions, duration and receipt layout','ID, formats, local time and code'][i])}</span>
      </div>)}
      <p>{t('Für die zweite Praxis ein eigenes Fenster öffnen. Jeder Stand bleibt im aktuellen Tab, bis Sie ihn speichern.',
        'Open a separate window for the second practice. Each session stays in its own tab until saved.')}</p>
      <Input title={t('Gespeicherten Stand öffnen','Open saved session')} extension=".ohserie" accept={input=>start(reopen(input,all))}/>
    </section>
  </>
}
function Series({book,all,t,lang,act,review,show}:{review:()=>void,show:()=>void}&Props){
  const profile=all[book.country][book.index].profile
  const next=nextStep(book),confirmed=completed(book),first=book.rows.find(r=>r.status==='planned')
  const labels=profile.labels[lang]
  return <div className="layout">
    <section className="paper schedule">
      <div className="spread"><h2><CalendarDays/>{t('Behandlungsserie','Treatment series')}</h2>
        <span className="muted">{t('Januar 2027','January 2027')}</span></div>
      {!book.rows.length?<div className="empty"><CalendarDays/>
        <h3>{t('Sechs Termine zu je 30 Minuten','Six appointments of 30 minutes each')}</h3>
        <p>{t('Die Übung beginnt am 11. Januar. Alle Termine sind vorgegeben.','The exercise starts on 11 January. All appointments are predefined.')}</p></div>:
        <div className="rows">{book.rows.map(row=>{
          const when=regionAt(profile,row.start),cancelled=row.status==='cancelled'
          return <div className={'line '+row.status+(first===row&&next==='confirm'?' current':'')} key={row.start}>
            <span className="dot">{cancelled?'×':row.rule?<Check/>:<Clock3/>}</span>
            <div><b>{when.date}</b><small>{when.time} · {row.minutes} min</small></div>
            <div>{cancelled?t('Abgesagt','Cancelled'):row.rule?t('Bestätigt','Confirmed'):t('Geplant','Planned')}
              {row.replaces&&<small className="accent">{t('Ersatz für 13. Jan.','Replaces 13 Jan')}</small>}</div>
            <div>{row.rule?<><b>{row.rule.code}</b><small>{t('Regel','Rule')} {row.rule.version}</small></>:<span>—</span>}</div>
          </div>
        })}</div>}
      <div className="next">
        <p role="status">{next?t(...steps[next]):t('Der Originalbeleg liegt vor. Sie können ihn nun vergleichen.','Original receipt issued. You can compare the results now.')}</p>
        <Button variant="plain" className="primary" onPress={()=>!next?show():next==='upgrade'?review():act(next)}>
          {next?t(...actions[next]):t('Beleg ansehen','Open receipt')}<ArrowRight/></Button>
      </div>
    </section>
    <aside>
      <div className="paper metric"><span>{t('Bestätigte Sitzungen','Confirmed sessions')}</span>
        <div><strong>{confirmed}</strong> / 6</div>
        <div className="meter">{Array.from({length:6},(_,i)=><i key={i} className={i<confirmed?'on':''}/>)}</div>
        <b>{confirmed*30} min · {formatNumber(profile,confirmed/2)} h</b></div>
      <section className="paper local"><div className="eyebrow"><Globe2/>{profile.name}</div>
        <small>{labels.regionalId}</small><b>{regionalId(profile,labPerson.number)}</b>
        <small>{t('Anschrift','Address')}</small><span>{formatAddress(profile,labPerson.address)}</span>
        <small>{t('Zeitzone','Time zone')}</small><span>{profile.timeZone}</span>
        <small>{t('Testbeleg','Receipt')}</small><b>{labels.receipt}</b>
      </section>
      <section className="paper local"><div className="eyebrow"><ShieldCheck/>{t('Regelstand','Rules')}</div>
        {profile.rules.map(r=><div key={r.version}><b>{r.code} · {r.version}</b>
          <small>{r.from} – {r.until?t('vor ','before ')+r.until:t('offen','open')}</small><small>{r.source}</small></div>)}
      </section>
    </aside>
  </div>
}
function Desk({initial,all,lang,t,end}:{initial:Book,all:Catalogue,lang:'de'|'en',t:Text,end:()=>void}){
  const [book,setBook]=useState(initial),[page,go]=useState(0),[mode,review]=useState<boolean>()
  const [error,warn]=useState(''),[closing,close]=useState(false)
  const current=all[book.country][book.index]
  useEffect(()=>{
    function leave(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    if(book.steps.length)window.addEventListener('beforeunload',leave)
    return ()=>window.removeEventListener('beforeunload',leave)
  },[book])
  function act(step:Step){
    warn('')
    try{
      const changed=advance(book,step,all)
      setBook(changed)
      if(step==='issue')go(1)
    }catch(e){warn(e instanceof Error?e.message:'Fehler')}
  }
  const props={book,all,lang,t,act}
  return <>
    <section className="identity">
      <div><div className="eyebrow">{chainName(current)} · {current.profile.maintenance.team}</div>
        <h1>{labPerson.name}</h1><p>{t('Physiotherapie','Physiotherapy')} · SERIE-10 · 05.03.1998</p></div>
      <div className="actions">
        <Button variant="plain" onPress={()=>save(book.country+'.ohserie',journal(book,all))}><Download/>{t('Stand sichern','Save session')}</Button>
        <Button variant="plain" onPress={()=>close(!closing)}>{t('Schließen','Close')}</Button>
      </div>
    </section>
    {closing&&<div className="paper"><p>{t('Nicht gesicherte Schritte gehen verloren.','Unsaved steps will be lost.')}</p>
      <div className="actions"><Button variant="plain" onPress={end}>{t('Übung schließen','Exit exercise')}</Button>
        <Button variant="plain" onPress={()=>close(false)}>{t('Weiterarbeiten','Continue')}</Button></div></div>}
    <Navigation>{tabs.map(([de,en,Icon],index)=><Button variant="plain" key={de} isDisabled={index===1&&!book.receipts.length}
      aria-current={page===index?'page':undefined} onPress={()=>{review(undefined);go(index);warn('')}}>
      <Icon/>{t(de,en)}</Button>)}</Navigation>
    {error&&<p role="alert">{error}</p>}
    <div className="board">
      {mode!==undefined?<Review {...props} rollback={mode} close={()=>review(undefined)}/>:
        page===0?<Series {...props} review={()=>review(false)} show={()=>go(1)}/>:
        page===1?<Receipt {...props}/>:page===2?<Compare {...props}/>:page===3?<Maintenance {...props} review={review}/>:
        <section className="paper"><h2>{t('Lokaler Verlauf','Local history')}</h2>
          {book.steps.length===0&&<p>{t('Bisher keine Schritte.','No steps yet.')}</p>}
          {book.steps.map((s,i)=>{
            const state=reopen({...journal(book,all),steps:book.steps.slice(0,i+1)},all)
            return <div key={i} className="release"><span>{i+1}. {s==='upgrade'?t('Fassung übernommen','Release approved'):t(...actions[s])}</span>
              <span>{chainName(all[book.country][state.index])} · {completed(state)}/6</span></div>
          })}
        </section>}
    </div>
  </>
}
function CountryApp({all}:{all:Catalogue}){
  const [lang,setLang]=useState<'de'|'en'>('de'),[book,open]=useState<Book>()
  const t:Text=(de,en)=>lang==='en'?en:de
  useEffect(()=>{document.documentElement.lang=lang;document.title=t('Landesmodule','Country modules')+' · OpenHealth'},[lang])
  return <>
    <header><div className="wrap">
      <span className="brand"><Globe2/>OpenHealth</span><span className="sub">{t('Landesmodule','Country modules')}</span>
      <div className="languages">{(['de','en'] as const).map(l=><Toggle variant="plain" key={l} isSelected={lang===l}
        onPress={()=>setLang(l)}>{l==='de'?'Deutsch':'English'}</Toggle>)}</div>
    </div></header>
    <div className="wrap content">{!book?<Start {...{all,t,start:open}}/>:<Desk {...{initial:book,all,t,lang,end:()=>open(undefined)}}/>}</div>
    <footer className="wrap">{t('Lokale Übung 10.0 · Nur erfundene Daten · Keine Abrechnung oder Übermittlung','Local exercise 10.0 · Synthetic data only · No billing or transmission')}</footer>
  </>
}
const root=createRoot(document.getElementById('reader')!)
catalogue().then(all=>{requireLab(all.DE.length===3&&all.XZ.length===3,'Module prüfen');root.render(<CountryApp all={all}/>)})
  .catch(()=>root.render(<p role="alert">Testsignaturen nicht prüfbar. Aktuellen Browser und Originalpaket verwenden. / Unable to verify test signatures.</p>))
