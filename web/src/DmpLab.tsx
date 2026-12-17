import { Button, Toggle } from '@/components/ui/button'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Progress } from '@/components/ui/feedback'
import { Label } from '@/components/ui/field'
import { FileInput, Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Navigation } from '@/components/ui/navigation'
import {useId,useMemo,useRef,useState} from 'react'
import {ArrowRight,CheckCircle,Download,FileUp,FlaskConical} from 'lucide-react'
import {fieldsFor,initialValues,issues,omitted,readDraft,readProfiles,saveDraft,schemaExample,variant,
  screeningExercises,type DmpProfile,type DmpField} from '../../shared/dmp'
import {padDate,saveFile} from './local-file'
import './dmp.css'

function ImportFile({label,read,limit}:{label:string,read:(bytes:ArrayBuffer)=>Promise<void>,limit:number}) {
  const ref=useRef<HTMLInputElement>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  return <>
    <FileInput hidden ref={ref} accept=".json,application/json" aria-label={label} onChange={async event=>{
      const file=event.target.files?.[0]
      event.target.value=''
      if(!file) return
      setBusy(true)
      setError('')
      try {
        if(file.size>limit) throw Error('Datei ist zu groß.')
        await read(await file.arrayBuffer())
      } catch(e) {
        setError(e instanceof Error && !(e instanceof SyntaxError) ? e.message : 'Bitte eine gültige JSON-Datei wählen.')
      } finally {setBusy(false)}
    }}/>
    <Button variant="outline" type="button" isDisabled={busy} onPress={()=>ref.current?.click()}><FileUp/>{label}</Button>
    {error && <span className="dmp-error" role="alert">{error}</span>}
  </>
}

export default function DmpLab({initial}:{initial?:DmpProfile[]}) {
  const [docs,load]=useState(initial)
  return <section className="dmp-lab" aria-label="Dokumentationslabor">
    <div className="dmp-banner">
      <FlaskConical aria-hidden/>
      <div><h3>DMP &amp; eHKS · Prüflabor</h3>
        <p>Nur erfundene Angaben. Keine Verbindung zur Akte und kein Versand. Vor dem Schließen Entwürfe als Datei sichern.</p>
      </div>
    </div>
    {docs ? <Editor docs={docs}/> : <>
      <h3>13 DMPs und Hautkrebsscreening</h3>
      <p>Für die 30 Übungsbögen einmal pro Sitzung die lokale Datei <strong>laborprofile.json</strong> öffnen.
        Sie enthält die Beispieldaten der KBV. Die Prüfung der Datei erfolgt auf diesem Gerät.</p>
      <div className="dmp-row">
        <ImportFile label="Laborprofile öffnen" limit={500000} read={async bytes=>load(await readProfiles(bytes))}/>
      </div>
      <Disclosure><DisclosureTrigger>Wo finde ich die Datei?</DisclosureTrigger>
        <p>Im OpenHealth-Projekt mit <code>npm run dmp:data</code> vorbereiten. Im Ordner <code>output/dmp</code> liegen
          anschließend die Profile und das eigenständig nutzbare Prüflabor. Für die Vorbereitung sind Python mit lxml und
          die geprüften KBV-Schnittstellen erforderlich.</p>
      </Disclosure>
    </>}
  </section>
}

function Editor({docs}:{docs:DmpProfile[]}) {
  const [code,select]=useState(docs[0].code)
  const [drafts,set]=useState<Record<string,string[]>>({})
  const [tab,go]=useState(0)
  const [review,showReview]=useState(false)
  const [pending,replace]=useState<{code:string,values:string[],stay?:boolean}>()
  const confirm=useRef<HTMLButtonElement>(null)
  const [reveal,mark]=useState(false)
  const profile=docs.find(doc=>doc.code===code)!
  const fields=useMemo(()=>fieldsFor(profile),[profile])
  const values=drafts[code] ?? initialValues(fields)
  const errors=issues(fields,values,profile.date)
  const skip=omitted(fields,values)
  const active=fields.filter(f=>!skip.has(f.index) || values[f.index])
  const count=errors.filter(Boolean).length
  const master=docs.filter((d,i)=>docs.findIndex(doc=>doc.id===d.id)===i)
  const variants=docs.filter(d=>d.id===profile.id)
  const fieldId=useId()
  const top=useRef<HTMLDivElement>(null)
  const filename='SCHEMATEST-'+profile.code
  function switchTo(next:string) {
    select(next)
    go(0)
    mark(false)
    showReview(false)
    replace(undefined)
  }
  function apply(next:{code:string,values:string[],stay?:boolean}) {
    if(next.stay) replace(undefined)
    else switchTo(next.code)
    set(prev=>({...prev,[next.code]:next.values}))
  }
  function propose(next:{code:string,values:string[]}) {
    if(drafts[next.code] && JSON.stringify(drafts[next.code])!==JSON.stringify(next.values)) {
      replace(next)
      requestAnimationFrame(()=>confirm.current?.focus())
    }
    else apply(next)
  }
  function navigate(group:number,index?:number) {
    go(group)
    showReview(false)
    requestAnimationFrame(()=>{
      if(index!==undefined) document.getElementById(fieldId+index)?.focus()
      else top.current?.scrollIntoView({block:'nearest'})
    })
  }
  function jump() {
    const field=fields[errors.findIndex(Boolean)]
    mark(true)
    navigate(field.group,field.index)
  }
  const inGroup=(group:number)=>active.filter(f=>f.group===group)
  const last=active[active.length-1].group
  function change(index:number,v:string) {
    const updated=values.map((old,i)=>i===index?v:old)
    const hidden=omitted(fields,updated)
    const next=updated.map((value,i)=>hidden.has(i)?'':value)
    if([...hidden].some(i=>updated[i])) {
      replace({code,values:next,stay:true})
      requestAnimationFrame(()=>confirm.current?.focus())
      return
    }
    set({...drafts,[code]:next})
    replace(undefined)
  }
  const status=(group:number)=>inGroup(group).filter(f=>!errors[f.index]).length+' / '+inGroup(group).length
  return <>
    <div className="dmp-pair">
      <Label>Programm<NativeSelect value={profile.id} onChange={e=>switchTo(docs.find(d=>d.id===e.target.value)!.code)}>
        {master.map(d=><option key={d.id} value={d.id}>{d.id} · {d.name}</option>)}
      </NativeSelect></Label>
      <Label>Dokumentart<NativeSelect value={code} onChange={e=>switchTo(e.target.value)}>
        {variants.map(d=><option key={d.code} value={d.code}>{variant(d.code)}</option>)}
      </NativeSelect></Label>
    </div>
    <div className="dmp-row">
      <small>{profile.code} · Schnittstelle {profile.version} · Beispieldatum {padDate(profile.date)}</small>
      {profile.id==='E7' && <small>XSD-Verweis der Prüfkopie von 1.03 auf 1.04 berichtigt.</small>}
    </div>
    <div className="dmp-row">
      <Button variant="outline" type="button" onPress={()=>propose({code,values:initialValues(fields,true)})}>Beispiel einsetzen</Button>
      <Button variant="outline" type="button" onPress={()=>propose({code,values:initialValues(fields)})}>Leeren</Button>
      <Button variant="outline" type="button" onPress={()=>saveFile(new Blob([saveDraft(profile,values)],{type:'application/json'}),filename+'.json')}>
        <Download/>Entwurf sichern
      </Button>
      <ImportFile label="Entwurf öffnen" limit={32000} read={async bytes=>propose(readDraft(docs,new TextDecoder().decode(bytes)))}/>
    </div>
    {profile.id==='E14' && screeningExercises(profile).length>0 && <div className="dmp-row">
      <small>Nur Befundwerte üben. Testkopf und Alter bleiben aus dem Schnittstellenbeispiel.</small>
      {screeningExercises(profile).map(ex=><Button variant="outline" type="button" key={ex.no}
        onPress={()=>propose({code,values:ex.values})}>Befunde {ex.no}</Button>)}
    </div>}
    {pending && <div role="alert" className="dmp-row dmp-confirm">
      <strong>Entwurf für {pending.code} ersetzen? Nicht mehr benötigte Angaben werden gelöscht.</strong>
      <Button variant="outline" type="button" ref={confirm} onPress={()=>replace(undefined)}>Behalten</Button>
      <Button variant="outline" type="button" onPress={()=>apply(pending)}>Ersetzen</Button>
    </div>}
    <div className="dmp-row" ref={top}>
      <Progress aria-label="Ausgefüllte Angaben" value={active.length-count} max={active.length}/>
      <strong role="status">{active.length-count} von {active.length} Angaben</strong>
      {count>0 ? <Button variant="outline" type="button" onPress={jump}>Zur offenen Angabe<ArrowRight/></Button> :
        <span className="dmp-ok"><CheckCircle size={16}/>Basisprüfung bestanden</span>}
    </div>
    <div className="dmp-main">
      <Navigation aria-label="Abschnitte">
        {profile.groups.map(({name},i)=>inGroup(i).length>0 && <Toggle variant="plain" key={i} isSelected={!review && tab===i} onPress={()=>navigate(i)}>
          <span>{name==='ohne Name'?'Allgemeine Angaben':name}</span><small>{status(i)}</small>
        </Toggle>)}
        <Toggle variant="plain" isSelected={review} onPress={()=>showReview(true)}>Übersicht &amp; XML</Toggle>
      </Navigation>
      {review ? <div className="dmp-review">
        <h3>Dokumentation prüfen</h3>
        <p>Der XML-Kopf enthält die Testperson sowie Software- und Prüfkennungen des KBV-Beispiels.
          Nur für lokale Schematests. Fachliche Prüfung, XSD-Lauf und KBV-Prüfmodul stehen für diese Eingaben aus.</p>
        <div className="dmp-row">
          <Button type="button" isDisabled={count>0}
            onPress={()=>saveFile(new Blob([schemaExample(profile,values)],{type:'application/xml'}),filename+'.xml')}>
            <Download/>Test-XML laden
          </Button>
          {count>0 && <Button variant="outline" type="button" onPress={jump}>{count} Angaben prüfen</Button>}
        </div>
        {profile.groups.map(({name},i)=>inGroup(i).length>0 && <section key={i}>
          <Button variant="plain" type="button" onPress={()=>navigate(i)}>{name==='ohne Name'?'Allgemeine Angaben':name} · Bearbeiten</Button>
          <dl>{inGroup(i).map(f=><div key={f.index}>
            <dt>{f.name}</dt>
            <dd>{errors[f.index] ? <span className="dmp-error">{errors[f.index]}</span> :
              values[f.index]+(f.tag==='Ergebniswert'?' '+f.unit:'')}</dd>
          </div>)}</dl>
        </section>)}
      </div> : <div className="dmp-fields" key={code+':'+tab}>
        {inGroup(tab).map(f=><Field key={f.index} f={f} value={values[f.index]} id={fieldId+f.index} date={profile.date}
          error={reveal || values[f.index] ? errors[f.index] : ''} change={v=>change(f.index,v)}/>)}
        <div className="dmp-row">
          {tab>0 && <Button variant="outline" type="button" onPress={()=>navigate(tab-1)}>Zurück</Button>}
          {tab===last ? <Button type="button" onPress={()=>showReview(true)}>Zur Übersicht</Button> :
            <Button type="button" onPress={()=>navigate(tab+1)}>Weiter<ArrowRight/></Button>}
        </div>
      </div>}
    </div>
  </>
}

function Field({f,value,id,error,date,change}:{f:DmpField,value:string,id:string,error:string,date:string,change:(v:string)=>void}) {
  const props={id,value,'aria-invalid':!!error,'aria-describedby':error?id+'-error':undefined}
  return <div>
    <Label htmlFor={id}>{f.name}{f.tag==='Ergebniswert'?' ('+f.unit+')':''}</Label>
    {f.fixed ? <div className="dmp-fixed"><output id={id}>{value}</output><small>Im Beispiel fest</small></div> :
      f.tag==='Ergebnistext' ? <NativeSelect {...props} onChange={e=>change(e.target.value)}>
        <option value="">Bitte wählen</option>{f.options.map(v=><option key={v}>{v}</option>)}
      </NativeSelect> : f.tag==='Zeitpunkt_dttm' ? <Input {...props} type="date" max={date} onChange={e=>change(e.target.value)}/> :
        <Input {...props} inputMode="decimal" maxLength={12} placeholder={'z. B. '+f.example.replace('.',',')}
          onChange={e=>{if(/^[0-9.,-]*$/.test(e.target.value)) change(e.target.value)}}/>}
    {error && <span className="dmp-error" id={id+'-error'}>{error}</span>}
  </div>
}
