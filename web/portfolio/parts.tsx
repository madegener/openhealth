// SPDX-License-Identifier: AGPL-3.0-only
import {Button} from '@/components/ui/button'
import {Form,Label} from '@/components/ui/field'
import {Input,FileInput,NativeCheckbox} from '@/components/ui/input'
import {useState,type ReactNode} from 'react'
import {CheckCircle2,FilePlus2} from 'lucide-react'
import type {Issued} from '../../shared/portfolio-format'
import {addCopy,demand,parseFile,verifyCopy,type Folder,type Verified} from '../../shared/portfolio'

// React Aria handles presses before they bubble to window. Count activity during capture.
export function lockAfterInactivity(lock:()=>void){
  const events=['keydown','pointerdown','wheel','input']
  let timer:number
  function activity(){clearTimeout(timer);timer=window.setTimeout(lock,300000)}
  events.forEach(name=>window.addEventListener(name,activity,true))
  activity()
  return ()=>{
    clearTimeout(timer)
    events.forEach(name=>window.removeEventListener(name,activity,true))
  }
}

export const kinds={report:'Bericht',plan:'Übungsplan',appointment:'Termin',correction:'Berichtigung'}
export type Props={folder:Folder,update:(value:Folder,message:string)=>boolean}
export function date(day:string|null){return day?day.slice(0,10).split('-').reverse().join('.'):'Datum unklar'}
export function person(d:Issued){return d.subject.name+' · '+date(d.subject.birthDate)}
export function original(c:Verified){
  const d=c.item
  return [d.title+' · Fassung '+d.version,person(d),d.source+' · '+d.author,
    'Erstellt '+d.createdAt+' · Ereignis '+date(d.eventDate),d.reason?'Änderung · '+d.reason:'',
    d.body,'Kennung '+d.id,'Reihe '+d.series,d.corrects?'Berichtigt '+d.corrects:'',
    'SHA-256 des Praxisschlüssels '+c.fingerprint].filter(Boolean).join('\n')
}
export function download(name:string,value:string,mime='application/json') {
  const url=URL.createObjectURL(new Blob([value],{type:mime+';charset=utf-8'}))
  const link=document.createElement('a')
  link.download=name
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),20000)
}
export async function read(file:File,max=160000){
  demand(file.size>0 && file.size<=max,'Dateigröße prüfen.')
  return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
}
export function task() {
  const [busy,wait]=useState(false),[error,warn]=useState('')
  function run(fn:()=>unknown) {
    warn(''); wait(true)
    void Promise.resolve().then(fn).catch(e=>warn(e instanceof Error?e.message:'Datei prüfen.')).finally(()=>wait(false))
  }
  return {run,busy,error:error&&<p role="alert">{error}</p>}
}
export function Check({children}:{children:ReactNode}) {
  return <Label className="check"><NativeCheckbox required/><span>{children}</span></Label>
}
export function Import({folder,update,close}:{close:(id?:string)=>void}&Props) {
  const [c,show]=useState<Verified>()
  const {run,busy,error}=task()
  const pin=folder.copies.find(p=>p.item.source===c?.item.source)?.fingerprint
  return <section className="sheet narrow">
    <h2><FilePlus2/> Kopie aufnehmen</h2>
    <p>Wählen Sie eine einzelne signierte Datei. Eine Aktenkopie im ZIP-Format kann hier nicht eingelesen werden.</p>
    <Label>Kopie der Praxis<FileInput accept=".json" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0]
      show(undefined)
      if(file) run(async()=>show(await verifyCopy(parseFile(await read(file)))))
    }}/></Label>
    {c&&<Form key={c.item.id} onSubmit={e=>{
      e.preventDefault()
      const pinValue=pin??String(new FormData(e.currentTarget).get('pin'))
      run(()=>{
        const next=addCopy(folder,c,pinValue)
        if(update(next,next===folder?'Diese Kopie liegt schon vor.':'Kopie aufgenommen.'))close(c.item.id)
      })
    }}>
      <p className="ok"><CheckCircle2/> Signatur technisch geprüft</p>
      <h3>{c.item.title} · Fassung {c.item.version}</h3>
      <p>{person(c.item)}<br/>{c.item.source} · {c.item.author} · {date(c.item.createdAt)}</p>
      <p className="text">{c.item.body}</p>
      {c.item.reason&&<p>Grund der Änderung · {c.item.reason}</p>}
      {pin?<p>Die gespeicherte Quelle wird abgeglichen.<br/><code>{pin}</code></p>:
        <Label>Fingerabdruck der Praxis<Input name="pin" autoComplete="off" spellCheck={false} required pattern="[0-9a-fA-F]{64}"/>
          <small>Den 64-stelligen Prüfwert getrennt von der Praxis erhalten und hier einfügen. Die Signatur allein belegt keine Identität.</small></Label>}
      <Check>Person, Praxis und Inhalt stimmen.</Check>
      <Button variant="plain" type="submit" className="primary" isDisabled={busy}>In die Mappe aufnehmen</Button>
    </Form>}
    {error}<Button variant="plain" onPress={()=>close()}>Abbrechen</Button>
  </section>
}
