// SPDX-License-Identifier: AGPL-3.0-only
import {Button,Toggle} from '@/components/ui/button'
import {Disclosure,DisclosureTrigger} from '@/components/ui/disclosure'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput} from '@/components/ui/input'
import {Navigation} from '@/components/ui/navigation'
import {createRoot} from 'react-dom/client'
import {useEffect,useRef,useState} from 'react'
import {House,NotebookPen,MessagesSquare,ArrowDownToLine,ArrowUpRight,BookOpenCheck,FolderLock,History,LockKeyhole,Plus,Type} from 'lucide-react'
import {demand,emptyFolder,type Folder} from '../../shared/portfolio'
import {checkSize,createLock,openFolder,seal,type Lock} from '../../shared/portfolio-lock'
import {Diary,DiaryReminder} from './Diary'
import {Conversation} from './Conversation'
import {HouseholdPanel,PersonalAlert} from './Household'
import {Timeline} from './Timeline'
import {Receipts,Transfer} from './Delivery'
import {Check,Import,date,download,read,task,lockAfterInactivity} from './parts'
import type {Props} from './parts'

type Session={folder:Folder,lock:Lock,dirty:boolean}
type Enter=(s:Session,code?:string)=>void
function Entrance({unlock,buffer,renew}:{unlock:Enter,buffer:string,renew?:Folder}) {
  const [mode,set]=useState<'new'|'open'|'recover'>(renew?'new':'open')
  const {run,error,busy}=task()
  return <section className="sheet narrow">
    <span className="pill"><LockKeyhole/> Nur auf diesem Gerät</span>
    <h1>{renew?'Zugang erneuern':buffer?'Mappe gesperrt':'Meine Unterlagen'}</h1>
    <p>{renew?'Die neue Datei erhält ein eigenes Kennwort und einen neuen Wiederherstellungsschlüssel. Frühere Dateien behalten ihren bisherigen Zugang.':
      buffer?'Die verschlüsselte Mappe bleibt bis zum Schließen in diesem Fenster. Danach benötigen Sie die gesicherte Datei.':
      'Ein privates Tagebuch führen, Kopien verwahren und Fragen für den Termin auswählen. Der Leser arbeitet ohne Verbindung zur Praxis.'}</p>
    {!renew&&<div className="row">{(['open','recover','new'] as const).map(m=>
      (m!=='new'||!buffer)&&<Toggle variant="plain" key={m} isSelected={mode===m} onPress={()=>set(m)}>{
        m==='new'?'Neue Mappe':m==='open'?'Mit Kennwort':'Wiederherstellen'}</Toggle>)}</div>}
    <Form key={mode} autoComplete="off" onSubmit={e=>{
      e.preventDefault()
      const fields=new FormData(e.currentTarget)
      run(async()=>{
        const pass=String(fields.get('pass'))
        if(mode==='new'){
          demand(pass===fields.get('repeat'),'Die Kennwörter stimmen nicht überein.')
          const {lock,code}=await createLock(pass)
          unlock({lock,folder:renew??emptyFolder(),dirty:true},code)
        } else {
          const file=fields.get('file') as File
          demand(buffer||file?.size,'Eine gesicherte Mappe auswählen.')
          const session=await openFolder(buffer||await read(file,41*1024*1024),pass,mode==='recover')
          unlock({...session,dirty:!!buffer})
        }
      })
    }}>
      {!buffer&&mode!=='new'&&<Label>Verschlüsselte Mappe<FileInput name="file" required accept=".ohmappe,.json"/></Label>}
      <Label>{mode==='recover'?'Wiederherstellungsschlüssel':'Kennwort'}
        <Input type="password" autoComplete="new-password" name="pass" maxLength={256} required/></Label>
      {mode==='new'&&<>
        <small>Mindestens 14 Zeichen. Zum Wiederherstellen benötigen Sie die Datei und entweder Kennwort oder Schlüssel.</small>
        <Label>Kennwort wiederholen<Input type="password" name="repeat" autoComplete="new-password" required/></Label>
      </>}
      <Button variant="plain" type="submit" className="primary" isDisabled={busy}>{mode==='new'?'Verschlüsselung einrichten':'Mappe öffnen'}</Button>
    </Form>
    {error}<p>Nach fünf Minuten ohne Eingabe wird die Mappe gesperrt. Sichern Sie Änderungen vor dem Schließen als Datei.</p>
  </section>
}

const sections=['Zeitleiste','Tagebuch','Gespräch','Haushalt','Weitergeben','Empfang'] as const
function Workspace({folder,update,renew}:{renew:()=>void}&Props) {
  const [tab,go]=useState<typeof sections[number]>(folder.household.appointments.length?'Haushalt':!folder.copies.length||folder.diary.entries.length?'Tagebuch':'Zeitleiste')
  const [selected,select]=useState<string>(),[adding,open]=useState(false)
  const person=folder.copies[0]?.item.subject
  return <>
    <div className="screen">
      <div className="row heading">
        <div><h1>Meine Unterlagen</h1>{person&&<p>{person.name} · geb. {date(person.birthDate)}</p>}</div>
        {!adding&&<Button variant="plain" className="primary" onPress={()=>open(true)}><Plus/>Kopie hinzufügen</Button>}
      </div>
      {!adding&&<Navigation aria-label="Mappe">{sections.map((s,i)=>{
        if(!person&&s!=='Tagebuch'&&s!=='Gespräch'&&s!=='Haushalt')return null
        const Icon=[History,NotebookPen,MessagesSquare,House,ArrowUpRight,BookOpenCheck][i]
        return <Button variant="plain" aria-current={s===tab?'page':undefined} key={s} onPress={()=>go(s)}><Icon/>{s}</Button>
      })}</Navigation>}
    </div>
    <DiaryReminder diary={folder.diary}/>
    <PersonalAlert {...{folder,update}}/>
    {adding?<Import folder={folder} update={update} close={id=>{
      open(false);if(id){select(id);go('Zeitleiste')}
    }}/>:tab==='Tagebuch'?<Diary {...{folder,update}} select={id=>{select(id);go('Zeitleiste')}}/>:
      tab==='Haushalt'?<HouseholdPanel {...{folder,update}}/>:
      tab==='Gespräch'?<Conversation {...{folder,update}}/>:
      tab==='Zeitleiste'?<Timeline {...{folder,update,selected,select}}/>:
      tab==='Weitergeben'?<Transfer {...{folder,update}}/>:<Receipts {...{folder,update}}/>}
    <Disclosure className="screen settings"><DisclosureTrigger>Gerätewechsel und Wiederzugang</DisclosureTrigger>
      <p>Sichern Sie die aktuelle Mappe und übertragen Sie die verschlüsselte Datei mit dem Leser auf Ihr neues Gerät.
        Halten Sie den Schlüssel getrennt. Er ersetzt das Kennwort, aber keine verlorene Datei.
        Eine alte Kopie bleibt auch nach einer Änderung mit dem früheren Zugang lesbar.</p>
      <Button variant="plain" onPress={renew}>Kennwort und Schlüssel erneuern</Button>
    </Disclosure>
  </>
}

function App(){
  const [large,zoom]=useState(false),[session,set]=useState<Session>(),[message,notify]=useState('')
  const [code,recovery]=useState(''),[renew,reset]=useState(false),[buffer,store]=useState('')
  const {run,busy,error}=task()
  const ref=useRef(session)
  const unsaved=useRef(false)
  ref.current=session
  const save=async(s:Session)=>{
    const text=await seal(s.folder,s.lock)
    if(ref.current!==s)return
    download('Meine-Unterlagen.ohmappe',text,'application/octet-stream')
    set({...s,dirty:false})
    notify('Download angefordert. Prüfen Sie die gesicherte Datei vor dem Schließen.')
  }
  function lock(){
    const s=ref.current
    if(!s)return
    run(async()=>{
      const v=await seal(s.folder,s.lock)
      if(ref.current===s){unsaved.current=s.dirty;ref.current=undefined;store(v);set(undefined);notify('');reset(false);recovery('')}
    })
  }
  useEffect(()=>{
    if(!session&&!buffer)return
    const stopTimer=lockAfterInactivity(lock)
    const warn=(e:BeforeUnloadEvent)=>{if(ref.current?.dirty??unsaved.current){e.preventDefault();e.returnValue=true}}
    const page=(e:PageTransitionEvent)=>{if(e.persisted)window.location.reload()}
    window.addEventListener('beforeunload',warn)
    window.addEventListener('pageshow',page)
    return ()=>{
      stopTimer()
      window.removeEventListener('beforeunload',warn)
      window.removeEventListener('pageshow',page)
    }
  },[!!session,!!buffer])
  function enter(next:Session,key?:string){
    set({...next,dirty:buffer?unsaved.current:next.dirty});store('');recovery(key??'');reset(false);notify('')
  }
  const active=session&&!code&&!renew
  return <div className={large?'app large':'app'}>
    <header className="screen">
      <div className="brand"><FolderLock/>OpenHealth <span>Offline</span></div>
      <div className="row">
        <Toggle variant="plain" isSelected={large} onPress={()=>zoom(!large)}><Type/>Große Schrift</Toggle>
        {active&&<>
          <Button variant="plain" onPress={()=>run(()=>save(session))} isDisabled={busy}><ArrowDownToLine/>Mappe sichern</Button>
          <Button variant="plain" onPress={lock} isDisabled={busy}><LockKeyhole/>Sperren</Button>
        </>}
      </div>
    </header>
    <div className="wrap">
      {error}
      {session&&<div className="screen status" role="status">{message} {session.dirty&&'Änderungen noch nicht als Datei gesichert.'}</div>}
      {!crypto.subtle||typeof crypto.randomUUID!=='function'?<p role="alert">Dieser Browser unterstützt die lokale Verschlüsselung nicht.</p>:
        !session||renew?<><Entrance unlock={enter} buffer={buffer} renew={renew?session?.folder:undefined}/>
        {renew&&<Button variant="plain" onPress={()=>reset(false)}>Abbrechen</Button>}</>:code?
        <section className="sheet narrow"><h2>Wiederherstellungsschlüssel</h2>
          <p>Einmalige Anzeige. Mit diesem Schlüssel und der gespeicherten Datei kann die Mappe ohne Kennwort geöffnet werden.</p>
          <code className="key">{code}</code>
          <Form onSubmit={e=>{e.preventDefault();recovery('')}}>
            <Check>Ich habe den Schlüssel getrennt von meiner Datei aufbewahrt.</Check>
            <Button variant="plain" type="submit" className="primary">Zur Mappe</Button>
          </Form>
        </section>:
        <Workspace folder={session.folder} renew={()=>reset(true)} update={(folder,msg)=>{
          if(ref.current!==session)return false
          try{checkSize(folder)} catch(e){notify(e instanceof Error?e.message:'Die Änderung konnte nicht gespeichert werden.');return false}
          set({...session,folder,dirty:session.dirty||folder!==session.folder});notify(msg)
          return true
        }}/>}
    </div>
    <footer className="screen">OpenHealth · Labor 9.0 · Nur erfundene Daten · Keine Verbindung zu einem Portal</footer>
  </div>
}
createRoot(document.getElementById('reader')!).render(<App/>)
