import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/field'
import { FileInput } from '@/components/ui/input'
import {useEffect,useRef,useState} from 'react'
import {FileVolume2,Mic,Square} from 'lucide-react'
import {ErrorBox,err,fileApi} from './common'
import workletUrl from './dictation-worklet.js?url&no-inline'

const rate=16000
const limit=60
type Phase='requesting'|'recording'|'ready'|'sending'
interface Capture {
  phase:Phase
  context?:AudioContext
  stream?:MediaStream
  node?:AudioWorkletNode
  timer?:number
  samples?:Int16Array
  size:number
  controller:AbortController
}

// Uncompressed mono PCM, little endian. Build the file only on explicit
// approval. The browser does not need a recording codec or speech service.
function wave(samples:Int16Array,count:number) {
  const size=count*2
  const buffer=new ArrayBuffer(44+size)
  const data=new DataView(buffer)
  const word=(index:number,name:string)=>new Uint8Array(buffer,index,4).set(new TextEncoder().encode(name))
  word(0,'RIFF')
  data.setUint32(4,size+36,true)
  word(8,'WAVE')
  word(12,'fmt ')
  data.setUint32(16,16,true)
  data.setUint16(20,1,true)
  data.setUint16(22,1,true)
  data.setUint32(24,rate,true)
  data.setUint32(28,rate*2,true)
  data.setUint16(32,2,true)
  data.setUint16(34,16,true)
  word(36,'data')
  data.setUint32(40,size,true)
  for (let i=0;i<count;i++) data.setInt16(44+2*i,samples[i],true)
  const file=new File([buffer],'diktat.wav',{type:'audio/wav'})
  new Uint8Array(buffer).fill(0)
  return file
}

function stopDevice(job:Capture) {
  window.clearTimeout(job.timer)
  for (const track of job.stream?.getTracks()??[]) {
    track.onended=null
    track.stop()
  }
  if (job.node) {
    job.node.port.onmessage=null
    job.node.port.close()
    job.node.disconnect()
    job.node=undefined
  }
  if (job.context) {
    void job.context.close().catch(()=>{})
    job.context=undefined
  }
  job.stream=undefined
}

interface Props {
  patient:string
  disabled:boolean
  lock:(busy:boolean)=>void
  reset:()=>void
  accept:(text:string)=>void
}

export function Dictation({patient,disabled,lock,reset,accept}:Props) {
  const [phase,setPhase]=useState<Phase>()
  const [seconds,elapsed]=useState(0)
  const [error,warn]=useState('')
  const current=useRef<Capture>(undefined)
  const supported=window.isSecureContext && !!navigator.mediaDevices?.getUserMedia &&
    typeof AudioContext==='function' && typeof AudioWorkletNode==='function'

  function discard(message='') {
    const job=current.current
    if (!job) return
    current.current=undefined
    job.controller.abort()
    stopDevice(job)
    job.samples?.fill(0)
    job.samples=undefined
    setPhase(undefined)
    lock(false)
    warn(message)
  }
  useEffect(()=>{
    const cancel=()=>discard()
    const hide=()=>{if (document.hidden) cancel()}
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',cancel)
    window.addEventListener('sessionexpired',cancel)
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',cancel)
      window.removeEventListener('sessionexpired',cancel)
      cancel()
    }
  },[patient])

  function begin(stage:Phase) {
    const job:Capture={phase:stage,controller:new AbortController(),size:0}
    current.current=job
    lock(true)
    reset()
    warn('')
    elapsed(0)
    setPhase(stage)
    return job
  }
  function stop(job:Capture) {
    if (current.current!==job || job.phase!=='recording') return
    if (!job.size) return discard('Es wurde kein Ton empfangen. Bitte das Mikrofon prüfen.')
    job.phase='ready'
    stopDevice(job)
    elapsed(Math.ceil(job.size/rate))
    setPhase('ready')
  }
  async function record() {
    if (disabled || phase || document.hidden) return
    const job=begin('requesting')
    const failed=()=>{
      if (current.current===job && job.phase!=='ready') discard('Mikrofon nicht verfügbar. Bitte eine WAV-Datei wählen oder tippen.')
    }
    try {
      const context=job.context=new AudioContext({sampleRate:rate})
      await context.resume()
      if (current.current!==job) return
      if (context.sampleRate!==rate) return failed()
      await context.audioWorklet.addModule(workletUrl)
      if (current.current!==job) return
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false})
      // An unresolved permission prompt cannot be dismissed by the app.
      // Even if approved later, its stream must never reach another chart.
      if (current.current!==job) {
        stream.getTracks().forEach(track=>track.stop())
        return
      }
      job.stream=stream
      if (document.hidden || !stream.getAudioTracks().some(track=>track.readyState==='live')) return failed()
      for (const track of stream.getTracks()) track.onended=failed
      const source=context.createMediaStreamSource(stream)
      const node=job.node=new AudioWorkletNode(context,'local-dictation',{channelCount:1,channelCountMode:'explicit'})
      node.onprocessorerror=failed
      job.samples=new Int16Array(rate*limit)
      node.port.onmessage=({data}:MessageEvent<Float32Array>)=>{
        if (current.current!==job || job.phase!=='recording' || !job.samples) return
        const n=Math.min(data.length,job.samples.length-job.size)
        const last=Math.floor(job.size/rate)
        for(let i=0;i<n;i++) job.samples[job.size++]=Math.round(Math.max(-1,Math.min(1,data[i]))*32767)
        if (last!==Math.floor(job.size/rate)) elapsed(last+1)
        if (job.size===job.samples.length) stop(job)
      }
      job.phase='recording'
      setPhase(job.phase)
      job.timer=window.setTimeout(()=>stop(job),limit*1000)
      // The worklet leaves the destination silent.
      source.connect(node).connect(context.destination)
    } catch {failed()}
  }

  async function transcribe(file:File,job:Capture) {
    job.phase='sending'
    setPhase(job.phase)
    try {
      if (file.size>10*1024*1024) throw new Error('Das Diktat darf höchstens 10 MB umfassen.')
      const response=await fileApi('/patients/'+patient+'/ai/transcribe',file,undefined,job.controller.signal)
      const {text}=await response.json()
      if (current.current!==job) return
      if (text.length>2000) throw new Error('Bitte ein kürzeres Diktat verwenden.')
      discard()
      accept(text)
    } catch (e) {
      if (current.current===job) discard(err(e))
    }
  }
  return <>
    <ErrorBox message={error}/>
    {!phase?<>
      {supported && <Button variant="outline" type="button" isDisabled={disabled} onPress={record}><Mic/>Diktat aufnehmen</Button>}
      <Label button="outline" className="file-button"><FileVolume2/>WAV lokal transkribieren
        <FileInput accept=".wav" disabled={disabled} onChange={e=>{
          const file=e.target.files?.[0]
          e.target.value=''
          if (file && !current.current && !disabled) void transcribe(file,begin('sending'))
        }}/>
      </Label>
    </>:<div className="dictation-controls">
      <strong role="status" className={phase==='recording'?'recording':''}>
        {phase==='requesting'?'Warten auf Mikrofonfreigabe …':phase==='sending'?'Lokale Transkription läuft …':
          phase==='recording'?'Mikrofon aktiv · '+seconds+' von '+limit+' s':'Mikrofon aus · '+seconds+' s aufgenommen'}
      </strong>
      {phase==='recording' && <Button variant="outline" onPress={()=>{if(current.current) stop(current.current)}}><Square/>Stoppen</Button>}
      {phase==='ready' && <Button onPress={()=>{
        const job=current.current
        if (!job?.samples || job.phase!=='ready') return
        const file=wave(job.samples,job.size)
        job.samples.fill(0)
        job.samples=undefined
        void transcribe(file,job)
      }}>Lokal transkribieren</Button>}
      <Button variant="outline" onPress={()=>discard()}>{phase==='sending'?'Transkription abbrechen':'Aufnahme verwerfen'}</Button>
    </div>}
  </>
}
