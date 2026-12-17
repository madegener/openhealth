// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Label} from '@/components/ui/field'
import {FileInput,NativeCheckbox} from '@/components/ui/input'
import {useState} from 'react'
import {ArrowRight,Check,Download,FileCheck2,FileUp,Printer,RotateCcw,ShieldCheck} from 'lucide-react'
import {compareReceipts,receiptDifferences,referenceSeries,requireLab,resultFor,validateResult,
  type CountryReceipt} from '../../shared/country-lab'
import {countryFile,verifyRelease,type VerifiedRelease} from '../../shared/country-release'
import {practiceReceipt,series,type Book,type Catalogue,type Step} from '../../shared/country-practice'
import {roots} from '../country-data'

export type Text=(de:string,en:string)=>string
export type Props={book:Book,all:Catalogue,t:Text,lang:'de'|'en',act:(s:Step)=>void}
export function save(name:string,value:unknown){
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),20000)
}
export function Input({title,extension,accept,reset}:{title:string,extension:string,reset?:()=>void,accept:(value:unknown)=>Promise<void>|void}){
  const [busy,wait]=useState(false),[error,warn]=useState('')
  return <div><Label className="upload"><FileUp/>{title}
    <FileInput accept={extension} disabled={busy} onChange={async event=>{
      const file=event.target.files?.[0]
      event.target.value=''
      if(!file)return
      reset?.();wait(true);warn('')
      try{
        requireLab(file.size>0&&file.size<=65536,'Dateigröße prüfen · Check file size')
        await accept(countryFile(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())))
      }catch(e){warn(e instanceof Error?e.message:'Datei prüfen · Check file')}
      finally{wait(false)}
    }}/>
  </Label>{error&&<p role="alert">{error}</p>}</div>
}
export function Review({book,all,t,lang,act,close,rollback}:{close:()=>void,rollback:boolean}&Props){
  const chain=all[book.country]
  const before=chain[book.index],after=chain[book.index+(rollback?-1:1)]
  const a=before.profile,b=after.profile
  const [checked,check]=useState(false)
  const [approval,set]=useState(false)
  const [imported,select]=useState<boolean|null>(null)
  const labels=[['Team','Team',a.maintenance.team,b.maintenance.team],
    ['Meldeweg','Report to',a.maintenance.contact,b.maintenance.contact],
    ['Pflege bis','Maintenance until',a.maintenance.until,b.maintenance.until],
    ['Beschriftung','Label',a.labels[lang].regionalId,b.labels[lang].regionalId],
    ['Regeln','Rules',a.rules.map(r=>r.code).join(' · '),b.rules.map(r=>r.code).join(' · ')],
    ['Schlüssel','Key',before.signer.slice(0,14),after.signer.slice(0,14)]]
  const change=a.maintenance.team!==b.maintenance.team
  return <section className="paper review" aria-label={t('Freigabe','Approval')}>
    <div className="eyebrow"><ShieldCheck/>{t('Vorschau · Noch keine Änderung','Preview · No change yet')}</div>
    <h2>{a.name} · {a.version} <ArrowRight/> {b.version}</h2>
    <p>{rollback?t('Die vorige Fassung wird wieder aktiv. Bestätigte Sitzungen und der Originalbeleg bleiben erhalten.',
      'Restore the previous release. Confirmed sessions and the original receipt stay intact.'):
      b.version==='1.1.0'?t('Ab 15. Januar gilt ein neuer Testcode. Die ersten drei Leistungen behalten ihre bisherige Regel.',
      'A new test code applies from 15 January. The first three sessions retain their original rule.'):
      t('Die regionale Kennung wird genauer beschriftet. Die Codes und bestätigten Zeiten bleiben gleich.',
      'The regional ID gets a more precise label. Codes and confirmed times stay the same.')}</p>
    <div className="matrix"><b>{t('Feld','Field')}</b><b>{t('Aktiv','Active')}</b><b>{t('Vorgesehen','Proposed')}</b></div>
    {labels.map(([de,en,x,y])=><div className="matrix" key={en}><span>{t(de,en)}</span><span>{x}</span><b className={x!==y?'accent':''}>{y}</b></div>)}
    <div className="notice"><Check/>{t('Testsignaturen gültig','Test signatures verified')} · {b.tests.length} {t('Regeltests bestanden','rule tests passed')} · {t('Keine Rechte','No permissions')}</div>
    {change&&<p>{t('Die Übergabe ist vom bisherigen Team bestätigt. Die Nachfolgefassung trägt den neuen Schlüssel.',
      'The previous team signed the handover. The successor release uses the new key.')}</p>}
    <Disclosure><DisclosureTrigger>{t('Quellen und Prüfsummen','Sources and checksums')}</DisclosureTrigger>
      <p>SHA-256 · {after.digest}</p><p>{t('Testschlüssel','Test key')} · {after.signer}</p>
      {b.tests.map(r=><p key={r.day}>{r.day} · {r.version} · {r.code}</p>)}
    </Disclosure>
    {!rollback&&<Disclosure><DisclosureTrigger>{t('Statt der eingebauten Fassung eine Paketdatei prüfen','Check a package file instead of the built-in release')}</DisclosureTrigger>
      <Input title={t('Landespaket auswählen','Choose country package')} extension=".ohland" reset={()=>{select(false);check(false);set(false)}} accept={async input=>{
        const candidate=await verifyRelease(input,roots[book.country],book.country,before)
        requireLab(candidate.digest===after.digest,'Andere Fassung · Different release')
        select(true)
      }}/>
      {imported&&<p role="status">{t('Datei entspricht der geprüften Fassung','File matches verified release')}</p>}
    </Disclosure>}
    <Label className="check"><NativeCheckbox checked={checked} onChange={e=>check(e.target.checked)}/>{t('Regeln, Kontakt, Pflegefrist und Rückweg geprüft.','I checked rules, contact, maintenance period and recovery.')}</Label>
    {change&&<Label className="check"><NativeCheckbox checked={approval} onChange={e=>set(e.target.checked)}/>{t('Zuständiges Team und Testschlüssel abgeglichen.','I checked the team and its test key.')}</Label>}
    <div className="actions"><Button variant="plain" className="primary" isDisabled={imported===false||!checked||change&&!approval} onPress={()=>{
      act(rollback?'restore':'upgrade');close()
    }}>{rollback?t('Vorversion wiederherstellen','Restore previous version'):t('Freigeben','Approve')}</Button>
      <Button variant="plain" onPress={close}>{t('Abbrechen','Cancel')}</Button></div>
  </section>
}

export function Maintenance({book,all,t,review}:{review:(rollback:boolean)=>void}&Props){
  const release=all[book.country][book.index],p=release.profile
  return <section className="paper">
    <div className="eyebrow"><ShieldCheck/>{t('Aktive Betreuung','Current maintainer')}</div>
    <h2>{p.maintenance.team} · {p.name} {p.version}</h2>
    <p>{p.maintenance.contact} · {t('Pflege bis','Maintenance until')} {p.maintenance.until}</p>
    <p>{t('Schlüssel','Key')} · {release.signer}</p>
    {book.country==='XZ'?<p>{t('Team B gibt die Betreuung der Insel an Team C weiter. Die Praxis prüft die Übergabe, bevor die neue Fassung aktiv wird.',
      'Team B hands the island profile to Team C. The practice reviews the transfer before activation.')}</p>:
      <p>{t('Team A bleibt zuständig. Die Übergabe an Team C betrifft nur das Inselprofil.',
        'Team A remains responsible. The transfer to Team C affects only the island.')}</p>}
    {book.receipts.length===0?<p className="notice">{t('Zuerst die Serie abschließen und den Beleg erstellen.','Complete the series and issue a receipt first.')}</p>:
      <div className="actions">{book.index===1?<Button variant="plain" className="primary" onPress={()=>review(false)}>{t('Korrektur prüfen','Review correction')}</Button>:
        <Button variant="plain" onPress={()=>review(true)}><RotateCcw/>{t('Rückwechsel prüfen','Review rollback')}</Button>}</div>}
    <h3>{t('Geprüfte Fassungen','Verified releases')}</h3>
    {all[book.country].map(r=><div className="release" key={r.digest}>
      <div><b>{r.profile.version} · {r.profile.maintenance.team}</b>
        <small>{r.profile.tests.length} {t('Prüffälle','test cases')} · SHA-256 {r.digest.slice(0,16)}…</small></div>
      <Button variant="plain" onPress={()=>save(book.country+'-'+r.profile.version+'.ohland',r.data)}><Download/>{r.profile.version}</Button>
    </div>)}
    <small>{t('Die Signaturen gelten nur in diesem Übungspaket. Die Schlüssel stehen für simulierte Teams.',
      'Signatures apply only to this exercise. Keys represent simulated teams.')}</small>
  </section>
}

export function Receipt(props:Props){
  const {book,all,t,lang}=props
  const [original,choose]=useState(true)
  const r=original?book.receipts[0]:practiceReceipt(book,all[book.country][book.index])
  const p=all[book.country].find(v=>v.profile.version===r.module.version)!.profile
  return <section className="paper print">
    {book.index===2&&<div className="actions hide"><Toggle variant="plain" isSelected={original} onPress={()=>choose(true)}>{t('Original','Original')} 1.1.0</Toggle>
      <Toggle variant="plain" isSelected={!original} onPress={()=>choose(false)}>{t('Vorschau','Preview')} 1.1.1</Toggle></div>}
    <div className="eyebrow"><FileCheck2/>{t('Testbeleg · Keine Abrechnung','Test receipt · Not for billing')}</div>
    <h2>{p.labels[lang].receipt} · {r.series}</h2>
    <p>{p.labels[lang].regionalId} {r.regionalId} · {r.address}</p>
    <p>{p.name} {r.module.version} · {r.timeZone}</p>
    {r.sessions.map(row=><div key={row.start} className="release">
      <div><b>{row.date} · {row.time}</b><small>{row.rule.source} · {row.rule.version}</small></div>
      <b>{row.rule.code} · {row.minutes} min</b>
    </div>)}
    <h3>{r.sessions.length} {t('Sitzungen','sessions')} · {r.totalMinutes} min · {r.hours} h</h3>
    <p>{t('Der Ersatztermin am 14. Januar zählt einmal. Der 13. Januar entfällt.',
      'The replacement on 14 January counts once. The cancelled 13 January is excluded.')}</p>
    <div className="actions hide"><Button variant="plain" onPress={()=>save(r.module.country+'-'+p.version+'.json',r)}><Download/>{t('Testbeleg speichern','Save receipt')}</Button>
      <Button variant="plain" onPress={()=>window.print()}><Printer/>{t('Drucken','Print')}</Button></div>
    <small>{t('Die JSON-Datei enthält die Originaltitel des Landesmoduls.','The JSON file keeps the original module titles.')}</small>
  </section>
}
const fields:Record<typeof receiptDifferences[number],[string,string]>={
  module:['Modul','Module'],title:['Bezeichnung','Title'],regionalId:['Kennung','ID'],address:['Adresse','Address'],
  timeZone:['Zeitzone','Time zone'],hours:['Stunden','Hours'],'sessions.date':['Datum','Date'],'sessions.time':['Ortszeit','Local time'],
  'sessions.rule.id':['Regel','Rule'],'sessions.rule.source':['Quelle','Source'],'sessions.rule.code':['Codes','Codes'],
}
function columns(r:CountryReceipt){
  return [r.module.id+' · '+r.module.version,r.title,r.regionalId,r.address,r.timeZone,r.hours,r.sessions[0].date,r.sessions[0].time,
    r.sessions[0].rule.id,[...new Set(r.sessions.map(x=>x.rule.source))].join(' / '),[...new Set(r.sessions.map(x=>x.rule.code))].join(' · ')]
}
export function Compare({book,all,t}:Props){
  const [other,show]=useState<CountryReceipt>()
  const peer=book.country==='DE'?'XZ':'DE'
  if(!book.receipts.length)return <section className="paper"><h2>{t('Belegvergleich','Receipt comparison')}</h2>
    <p>{t('Erst die sechs Sitzungen bestätigen und den eigenen Beleg erstellen.','Confirm all six sessions and issue your own receipt first.')}</p></section>
  const own=book.receipts[0],local=all[book.country][1].profile
  const sample=all[peer][1].profile
  const read=(input:unknown)=>{
    show(undefined)
    const result=validateResult(input,sample)
    if(book.country==='DE')compareReceipts(own,result)
    else compareReceipts(result,own)
    show(result)
  }
  return <section className="paper compare">
    <div className="eyebrow"><FileCheck2/>{t('Zwei getrennte Praxen','Two independent practices')}</div>
    <h2>{t('Belegvergleich','Receipt comparison')} · {book.country} / {peer}</h2>
    <p>{t('Nur Prüfdaten weitergeben. Die andere Praxis rekonstruiert den Musterbeleg mit ihrem geprüften Profil. Die Dateien sind lesbar und unsigniert.',
      'Share only the test result. The peer rebuilds the reference using its verified profile. Files are readable and unsigned.')}</p>
    <div className="actions">
      <Button variant="plain" onPress={()=>save(book.country+'.ohvergleich',resultFor(local,series(book)))}><Download/>{t('Prüfergebnis speichern','Save test result')}</Button>
      <Button variant="plain" onPress={()=>read(resultFor(sample,referenceSeries()))}>{t('Beispiel vergleichen','Compare sample')}</Button>
    </div>
    <Input title={t('Prüfergebnis einlesen','Load test result')+' · '+peer} extension=".ohvergleich" reset={()=>show(undefined)} accept={read}/>
    {other&&<>
      <div className="notice" role="status"><Check/>{t('6 Sitzungen · 180 Minuten · Nur erwartete Unterschiede','6 sessions · 180 minutes · Only expected differences')}</div>
      <p>{t('Datum und Uhrzeit zeigen die erste Sitzung. Alle sechs Zeitpunkte, Dauern und Regelzeiträume wurden verglichen.',
        'Date and time show session one. All six instants, durations and rule periods were compared.')}</p>
      <div className="matrix"><b>{t('Feld','Field')}</b><b>{local.name}</b><b>{sample.name}</b></div>
      {receiptDifferences.map((key,i)=><div className="matrix" key={key}><span>{t(...fields[key])}</span>
        <b>{columns(own)[i]}</b><b>{columns(other)[i]}</b></div>)}
    </>}
  </section>
}
export function chainName(r:VerifiedRelease){return r.profile.name+' · '+r.profile.version}
