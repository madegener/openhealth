import { Button, Toggle } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Form, Label } from '@/components/ui/field'
import { FileInput, Input, NativeCheckbox } from '@/components/ui/input'
import { ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { SearchInput } from '@/components/ui/search-input'
import {useEffect,useRef,useState} from 'react'
import { FileUp, Files } from 'lucide-react'
import {can} from '../../shared/access'
import {documentExtensions,type DocumentIntake,type IntakeResult} from '../../shared/documents'
import type {PatientSummary,User} from '../../shared/types'
import {api,Empty,err,ErrorBox,fileApi,fullName,Loading,padDate} from './common'
import {useDirectory} from './directory'
import {inspectBatch,maxBatch,type LocalScan} from './document-intake'
import './documents.css'

type Decision={state:'Unklar'|'Unleserlich'} |
  {state:'Quarantäne'|'Gesperrt'|'Doppelt in Akte',person:PatientSummary}
type Item=LocalScan & {decision?:Decision}
type Props={me:User,open:(patientId:string)=>void}
const person=(p:PatientSummary)=>fullName(p)+' · '+padDate(p.birthDate)
const status=(item:Item)=>item.decision?.state ?? (item.duplicateOf!==undefined?'Doppelt im Stapel':item.problem?'Nicht lesbar':'Offen')

export function DocumentInbox({me,open}:Props) {
  const [items,setItems]=useState<Item[]>([])
  const [selected,select]=useState(0)
  const [busy,lock]=useState(false)
  const [error,setError]=useState('')
  const item=items[selected]
  const decision=item?.decision
  const pending=items.filter(i=>status(i)==='Offen').length
  async function load(files:File[]) {
    lock(true)
    setError('')
    try { setItems(await inspectBatch(files));select(0) }
    catch(e){setError(err(e))}
    finally{lock(false)}
  }
  function decide(decision?:Decision) {
    setItems(rows=>rows.map((entry,i)=>i===selected?{...entry,decision}:entry))
  }
  if(!can(me,'core.documents.write')) return <ErrorBox message="Kein Zugriff auf den Dokumenteneingang."/>
  return <section className="page doc-inbox">
    <SectionHeader as="header">
      <div><h2>Dokumenteneingang</h2><small>PDF, JPEG oder PNG · bis {maxBatch} Dateien · je 10 MiB</small></div>
      {items.length ? <Button variant="outline" isDisabled={busy} onPress={()=>{setItems([]);select(0)}}>Lokale Liste leeren</Button> :
        <Label button="default" className="file-button"><FileUp/>Dateien auswählen
          <FileInput multiple disabled={busy} accept={documentExtensions} onChange={event=>{
            const files=Array.from(event.currentTarget.files??[])
            event.currentTarget.value=''
            if(files.length) void load(files)
          }}/>
        </Label>}
    </SectionHeader>
    <ErrorBox message={error}/>
    {!item ? busy ? <Loading/> : <Empty icon={Files}>Dateien zuerst lokal sichten. Jede Zuordnung einzeln bestätigen.</Empty> :
      <>
        <p className="doc-notice" role="status">{pending} von {items.length} offen. Beim Verlassen entfällt die lokale Liste. Bereits hochgeladene Dokumente bleiben in der Akte.</p>
        <div className="intake-layout">
          <ItemGroup className="intake-list" aria-label="Lokaler Stapel">
            {items.map((entry,i)=><Toggle variant="plain" key={i} isSelected={i===selected}
              isDisabled={busy} onPress={()=>select(i)}>
              <b>{i+1}. {entry.file.name}</b>
              <small>{status(entry)} · {Math.ceil(entry.file.size/1024)} KiB</small>
            </Toggle>)}
          </ItemGroup>
          <Card as="article" key={selected}>
            <h3>{selected+1}. {item.file.name}</h3>
            {item.problem ? <ErrorBox message={item.problem}/> :
              item.duplicateOf!==undefined ? <p>Doppelt im Stapel. Der Inhalt ist identisch mit Datei {item.duplicateOf+1}. Nur die erste Datei kann zugeordnet werden.</p> :
              decision ? <div role="status">
                <p><b>{decision.state}</b>{'person' in decision && ' · '+person(decision.person)}</p>
                {'person' in decision ? <>
                  <p>{decision.state==='Doppelt in Akte'?'Diese Datei ist dort bereits vorhanden. Es wurde nichts hochgeladen.':
                    'Die Datei bleibt bis zur gesonderten Prüfung gesperrt.'}</p>
                  <Button variant="outline" onPress={()=>open(decision.person.id)}>Zur Prüfung</Button>
                </> : <p>Nur lokal zurückgestellt. Es wurde nichts hochgeladen.</p>}
                {(!('person' in decision) || decision.state==='Doppelt in Akte') &&
                  <Button variant="outline" onPress={()=>decide()}>Erneut prüfen</Button>}
              </div> :
              <Assign item={item} me={me} busy={busy} lock={lock} decide={decide}/>}
          </Card>
        </div>
      </>}
  </section>
}

function Raster({item}:{item:Item}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let current=true
    async function draw(){
      if(!item.image) return
      const bitmap=await createImageBitmap(new Blob([item.file],{type:item.image}))
      try {
        const node=canvas.current
        if(!current || !node) return
        const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height))
        node.width=Math.max(1,Math.round(bitmap.width*scale))
        node.height=Math.max(1,Math.round(bitmap.height*scale))
        const context=node.getContext('2d')
        if(!context) throw Error()
        context.drawImage(bitmap,0,0,node.width,node.height)
      } finally {bitmap.close()}
    }
    void draw().catch(()=>{if(current)setFailed(true)})
    return ()=>{current=false}
  },[item])
  return failed ? <p>Kein Vorschaubild verfügbar. Bitte Original prüfen.</p> :
    <canvas ref={canvas} aria-label="Lokale Bildvorschau"/>
}

function Assign({item,me,busy,lock,decide}:{item:Item,me:User,busy:boolean,lock:(value:boolean)=>void,decide:(d:Decision)=>void}) {
  const [q,query]=useState('')
  const [target,choose]=useState<PatientSummary>()
  const [birthday,enter]=useState('')
  const [scope,setScope]=useState('')
  const [confirmed,confirm]=useState(false)
  const [error,setError]=useState('')
  const {data,error:searchError}=useDirectory(q,0,20,!target && q.trim().length>0)
  const privateWrite=can(me,'core.documents.confidential.read') && can(me,'core.documents.confidential.write')
  const mismatch=target && birthday && birthday!==target.birthDate
  const ready=!!target && birthday===target.birthDate && !!scope
  function reset(){
    choose(undefined);enter('');setScope('');confirm(false);setError('')
  }
  async function submit(){
    if(!ready || !confirmed || busy || !item.hash || (scope!=='general' && scope!=='confidential')) return
    const input:DocumentIntake={scope,filename:item.file.name,sha256:item.hash,confirmed,
      birthDate:birthday,firstName:target.firstName,lastName:target.lastName}
    const path='/patients/'+target.id+'/documents'
    lock(true)
    setError('')
    try{
      const check=await api<IntakeResult>(path+'/intake','POST',input)
      if(check.duplicate) return decide({state:'Doppelt in Akte',person:target})
      const response=await fileApi(path+'?scope='+scope+'&intake='+check.token,item.file)
      const result=await response.json()
      decide({state:result.state==='blocked'?'Gesperrt':'Quarantäne',person:target})
    }catch(e){confirm(false);setError(err(e))}
    finally{lock(false)}
  }
  return <>
    <div className="intake-preview">
      {item.image ? <Raster item={item}/> : item.text ? <><small>Lokaler PDF-Textauszug · kann unvollständig sein</small>
        <p>{item.text}</p></> : 'Kein einfacher PDF-Text verfügbar. Bitte das vollständige Original am Eingang prüfen.'}
    </div>
    <div className="intake-hold">
      <b>Lokal zurückstellen</b>
      <Button variant="outline" isDisabled={busy} onPress={()=>decide({state:'Unklar'})}>Unklar</Button>
      <Button variant="outline" isDisabled={busy} onPress={()=>decide({state:'Unleserlich'})}>Unleserlich</Button>
    </div>
    {!target ? <>
      <SearchInput aria-label="Akte suchen" autoComplete="off"
        placeholder="Akte suchen" value={q} maxLength={120} onChange={e=>query(e.target.value)}/>
      {q.trim() && (!data ? <Loading error={searchError}/> : <>
        <div className="coverage-results">{data.items.map(p=>
          <Button variant="plain" type="button" key={p.id} onPress={()=>choose(p)}>{person(p)}</Button>)}</div>
        {!data.total && <small>Keine passende Akte gefunden.</small>}
        {data.total>data.items.length && <small>Weitere Treffer vorhanden. Bitte die Suche eingrenzen.</small>}
      </>)}
    </> : <Form layout="grid" autoComplete="off" onSubmit={event=>{event.preventDefault();void submit()}}>
      <div className="wide intake-hold"><b>{person(target)}</b>
        <Button variant="outline" type="button" isDisabled={busy} onPress={reset}>Akte ändern</Button></div>
      <Label>Geburtsdatum laut Original
        <Input required disabled={busy} type="date" value={birthday} onChange={e=>{enter(e.target.value);confirm(false)}}/></Label>
      <Label>Dokumentbereich
        <NativeSelect required disabled={busy} value={scope} onChange={e=>{setScope(e.target.value);confirm(false)}}>
          <option value="">Bitte auswählen</option><option value="general">Allgemeine Dokumente</option>
          {privateWrite && <option value="confidential">Vertraulich</option>}
        </NativeSelect></Label>
      {!privateWrite && <small className="wide">Vertrauliche Unterlagen zurückstellen. Dafür fehlen die gesonderten Rechte.</small>}
      {mismatch && <div className="wide" role="alert">Das Geburtsdatum passt nicht zur Akte.</div>}
      <Label className="wide practice-check"><NativeCheckbox checked={confirmed} disabled={!ready || busy}
        onChange={e=>confirm(e.target.checked)}/>Alle Seiten sind lesbar. Name, Geburtsdatum und Bereich stimmen mit dem Original überein.</Label>
      {error && <div className="wide"><ErrorBox message={error}/></div>}
      <Button type="submit" className="wide" isDisabled={!ready || !confirmed || busy}>In Quarantäne aufnehmen</Button>
    </Form>}
  </>
}
