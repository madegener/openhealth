// SPDX-License-Identifier: AGPL-3.0-only
import {useCallback, useEffect, useRef, useState} from 'react'
import {Camera, Clipboard, Mic, MicOff, Pause, Video, VideoOff} from 'lucide-react'
import {videoBilling,type VideoStatus} from '../../shared/video'
import type {Appointment} from '../../shared/types'
import {api, err, ErrorBox, formatTimestamp, Loading} from './common'
import './video.css'

type Props = {guest:string, slot?:never, reschedule?:never, refresh?:never} |
  {slot:Appointment, guest?:never, reschedule:()=>void, refresh:()=>void}
type Command = {action:string, [field:string]:unknown}

async function visitor(body:object,signal:AbortSignal):Promise<VideoStatus> {
  const response=await fetch('/api/v1/video/guest',{method:'POST',credentials:'omit',
    signal,headers:{'Content-Type':'application/json'},cache:'no-store',redirect:'error',body:JSON.stringify(body)})
  const result=await response.json()
  if(!response.ok) throw new Error(result.error||'Einladung ungültig.')
  return result
}

function stop(stream?:MediaStream) {
  stream?.getTracks().forEach(track=>track.stop())
}

function useVideoRoom({guest,slot}:Props) {
  const [client]=useState(()=>crypto.randomUUID())
  const [state,show]=useState<VideoStatus>()
  const [error,warn]=useState('')
  const [busy,block]=useState(false)
  const [camera,setCamera]=useState<MediaStream>()
  const [remote,setRemote]=useState<MediaStream>()
  const [issue,issueText]=useState('')
  const current=useRef<VideoStatus>(undefined)
  const pending=useRef(false)
  const live=useRef(false)
  const stream=useRef<MediaStream>(undefined)
  const connection=useRef<RTCPeerConnection>(undefined)
  const last=useRef(0)
  const previewId=useRef(0)
  const close=useCallback(()=>{
    previewId.current++
    const pc=connection.current
    connection.current=undefined
    pc?.close()
    stop(stream.current)
    stream.current=undefined
    setCamera(undefined)
    setRemote(undefined)
  },[])
  const send=useCallback(async(command:Command)=>{
    const poll=command.action==='status'
    if(!live.current || (poll && pending.current)) return
    if(!poll) block(true)
    pending.current=true
    const serial=++last.current
    const old=current.current
    const request=poll || command.action==='invite' ? command :
      {...command,room:old?.room,generation:old?.generation}
    try {
      const timeout=AbortSignal.timeout(6000)
      const result=slot
        ? await api<VideoStatus>('/video/rooms/'+slot.id,'POST',{client,revision:slot.revision,command:request},timeout)
        : await visitor({client,token:guest,command:request},timeout)
      if(!live.current || serial!==last.current) return
      if(result.phase==='empty' || result.phase==='completed' || result.phase==='paused' && old?.phase!=='paused' ||
          old?.admitted && !result.admitted || old?.room && old.room!==result.room) close()
      if(!result.invitation && old?.room && result.room===old.room) result.invitation=old.invitation
      // The signaling server discards SDP shortly after negotiation. Keep a
      // stable description for the lifetime of this admission only.
      if(!result.peer && old?.peer && result.generation===old.generation) result.peer=old.peer
      current.current=result
      show(result)
      warn('')
      return result
    } catch(e) {
      if(serial!==last.current || !live.current) return
      // A revoked room, lost gate or expired login must also terminate media.
      close()
      warn(err(e))
    } finally {
      if(serial===last.current) {
        pending.current=false
        block(false)
      }
    }
  },[client,slot?.id,slot?.revision,guest,close])
  useEffect(()=>{
    live.current=true
    void send({action:'status'})
    const cleanup=()=>{live.current=false;close()}
    window.addEventListener('pagehide',cleanup)
    return ()=>{window.removeEventListener('pagehide',cleanup);cleanup()}
  },[send,close])
  useEffect(()=>{
    if(error || !state?.room) return
    const timer=setInterval(()=>void send({action:'status'}),1200)
    return ()=>clearInterval(timer)
  },[send,error,state?.room])
  async function preview() {
    const request=++previewId.current
    issueText('')
    try {
      if(!navigator.mediaDevices || !window.RTCPeerConnection)
        throw new Error('Für Bild und Ton bitte einen aktuellen Browser mit HTTPS oder localhost verwenden.')
      const media=await navigator.mediaDevices.getUserMedia({video:true,audio:true})
      if(!live.current || request!==previewId.current || !current.current?.room) return stop(media)
      stop(stream.current)
      stream.current=media
      setCamera(media)
    } catch(e) {if(request===previewId.current) issueText('Kamera oder Mikrofon nicht verfügbar. '+err(e))}
  }
  const admission=state?.admitted ? state.generation : undefined
  const offer=guest ? state?.peer : undefined
  const answer=slot ? state?.peer : undefined
  const interrupted=useCallback(()=>{
    close()
    issueText('Verbindung unterbrochen. Bitte Bild und Ton erneut prüfen.')
    if(current.current?.admitted) void send({action:'pause'})
  },[close,send])
  useEffect(()=>{
    if(!camera) return
    camera.getTracks().forEach(track=>track.onended=interrupted)
    return ()=>camera.getTracks().forEach(track=>track.onended=null)
  },[camera,interrupted])
  useEffect(()=>{
    if(!camera || !admission || guest && !offer) return
    const pc=new RTCPeerConnection({iceServers:[]})
    connection.current=pc
    const active=()=>connection.current===pc
    const timeout=setTimeout(()=>{if(active() && pc.connectionState!=='connected') interrupted()},30000)
    pc.ontrack=event=>{if(active()) setRemote(event.streams[0])}
    pc.onconnectionstatechange=()=>{
      if(!active()) return
      if(pc.connectionState==='connected') void send({action:'connected'})
      if(pc.connectionState==='failed' || pc.connectionState==='disconnected') interrupted()
    }
    // Exchange one self-contained description per peer, including all ICE
    // candidates. No media or descriptions enter the patient record.
    let published=false
    const publish=()=>{
      if(active() && !published && pc.iceGatheringState==='complete' && pc.localDescription) {
        published=true
        void send({action:pc.localDescription.type,sdp:pc.localDescription.sdp})
      }
    }
    pc.onicegatheringstatechange=publish
    async function negotiate() {
      camera!.getTracks().forEach(track=>pc.addTrack(track,camera!))
      if(offer) await pc.setRemoteDescription({type:'offer',sdp:offer})
      await pc.setLocalDescription(offer ? await pc.createAnswer() : await pc.createOffer())
      publish()
    }
    void negotiate().catch(()=>{if(active()) interrupted()})
    return ()=>{
      clearTimeout(timeout)
      if(active()) connection.current=undefined
      pc.close()
    }
  },[camera,admission,offer,guest,send,interrupted])
  useEffect(()=>{
    const pc=connection.current
    if(pc && answer && !pc.remoteDescription) {
      void pc.setRemoteDescription({type:'answer',sdp:answer})
        .catch(()=>{if(connection.current===pc) interrupted()})
    }
  },[answer,admission,interrupted])
  return {state,error,busy,send,preview,camera,remote,issue}
}

function Stream({media,local=false}:{media:MediaStream,local?:boolean}) {
  const ref=useRef<HTMLVideoElement>(null)
  useEffect(()=>{
    const node=ref.current!
    node.srcObject=media
    return ()=>{node.srcObject=null}
  },[media])
  return <video ref={ref} aria-label={local?'Eigene Vorschau':'Gegenüber'} autoPlay playsInline muted={local}/>
}

function Controls({camera,remote}:{camera:MediaStream,remote?:MediaStream}) {
  const [silent,mute]=useState(false)
  const [hidden,hide]=useState(false)
  return <>
    <div className="video-streams">
      {remote && <Stream media={remote}/>}
      <Stream media={camera} local/>
    </div>
    <div className="video-actions">
      <button className="btn" aria-pressed={silent} onClick={()=>{
        camera.getAudioTracks().forEach(t=>t.enabled=silent);mute(!silent)
      }}>{silent?<MicOff/>:<Mic/>}Mikrofon {silent?'ein':'aus'}</button>
      <button className="btn" aria-pressed={hidden} onClick={()=>{
        camera.getVideoTracks().forEach(t=>t.enabled=hidden);hide(!hidden)
      }}>{hidden?<VideoOff/>:<Video/>}Kamera {hidden?'ein':'aus'}</button>
    </div>
  </>
}

function Invitation({token}:{token:string}) {
  const url=location.origin+'/#video='+token
  const [result,set]=useState('')
  return <section className="video-copy">
    <label>Einladungslink<input readOnly value={url} onFocus={e=>e.target.select()}/></label>
    <button className="btn" onClick={async()=>{
      try {await navigator.clipboard.writeText(url);set('Kopiert')}
      catch {set('Manuell kopieren')}
    }}><Clipboard/>{result||'Kopieren'}</button>
    <small>Nur jetzt sichtbar. Persönlich an die Testperson weitergeben. Bei Änderungen am Termin erlischt der Link.</small>
  </section>
}

export function VideoRoom(props:Props) {
  if(!window.isSecureContext) return <ErrorBox message="Für den Videotest bitte HTTPS oder localhost verwenden."/>
  return <Conference {...props}/>
}

function Conference(props:Props) {
  const {slot,guest}=props
  const {state,error,busy,send,preview,camera,remote,issue}=useVideoRoom(props)
  const [notice,notify]=useState('')
  const [note,update]=useState('')
  const [duration,setDuration]=useState('')
  if(error) return <div className="video-stack"><ErrorBox message={error}/>
    <p>Bild und Ton sind aus. Bei einem Ausfall den Rückruf oder einen Ersatztermin außerhalb des Videodienstes vereinbaren.</p>
    <button className="btn" onClick={()=>void send({action:'status'})}>Erneut prüfen</button></div>
  if(!state) return <Loading/>
  const {phase,admitted,connected}=state
  if(phase==='completed') return <p className="video-info" role="status">Protokoll in der Akte gespeichert. Termin abgeschlossen. Keine Leistung gebucht.</p>
  if(phase==='empty') return <div className="video-stack">
    <p>{notice||'Der Link enthält nur einen zufälligen Zugangscode. Er gilt für 24 Stunden oder bis zur nächsten Terminänderung.'}</p>
    <button className="btn primary" disabled={busy} onClick={()=>void send({action:'invite'})}>Einladung erstellen</button>
  </div>
  const wait=phase==='waiting', active=phase==='admitted'
  return <section className="video-stack">
    <div className="video-status" role="status">
      <b>{active ? admitted ? connected ? 'Verbunden' : 'Verbindung wird aufgebaut …' : 'In einem anderen Fenster geöffnet' :
        wait ? slot ? 'Ein Gast wartet' : 'Sie sind im Wartezimmer' : phase==='paused' ? 'Unterbrochen' : 'Einladung gültig'}</b>
      {state.expires && <small>Gültig bis {formatTimestamp(state.expires)}</small>}
    </div>
    {slot && state.invitation && phase==='invited' && <Invitation token={state.invitation}/>}
    {slot && phase==='invited' && !state.invitation && <small>Link bereits ausgegeben. Für einen neuen Zugang die bisherige Einladung zurückziehen.</small>}
    {issue && <p className="video-info" role="alert">{issue}</p>}
    {camera ? <Controls camera={camera} remote={remote}/> : !active &&
      <button className="btn" onClick={()=>void preview()}><Camera/>Bild und Ton prüfen</button>}
    {guest && wait && <p className="video-info">Prüfcode <output>{state.code}</output> Diesen Code der Fachkraft über den vereinbarten Weg mitteilen.</p>}
    {guest && !wait && !active && <button className="btn primary" disabled={busy || !camera}
      onClick={()=>void send({action:'wait'})}>Im Wartezimmer anmelden</button>}
    {slot && wait && <form className="video-stack" onSubmit={e=>{
      e.preventDefault()
      const fields=new FormData(e.currentTarget)
      void send({action:'admit',checked:true,code:String(fields.get('code')).trim().toLowerCase()})
    }}>
      <label>Prüfcode des Gasts<input name="code" required autoComplete="off" maxLength={6} pattern="[0-9a-fA-F]{6}"/></label>
      <label className="video-check"><input type="checkbox" required/>Identität und Termin geprüft</label>
      <button className="btn primary" disabled={busy || !camera}>Gast einlassen</button>
    </form>}
    {(active || wait) && <button className="btn" disabled={busy} onClick={()=>void send({action:'pause'})}>
      <Pause/>{active?'Verbindung unterbrechen':'Wartezimmer verlassen'}</button>}
    {slot && connected && camera && <form className="video-stack" onSubmit={async e=>{
      e.preventDefault()
      const fields=new FormData(e.currentTarget)
      const result=await send({action:'complete',confirmed:true,note,minutes:Number(duration),billing:fields.get('billing')})
      if(result?.phase==='completed') props.refresh()
    }}>
      <h3>Sitzungsprotokoll</h3>
      <label>Tatsächliche Dauer in Minuten<input type="number" min={1} max={480} required value={duration} onChange={e=>setDuration(e.target.value)}/></label>
      <label>Abrechnungsweg zur Prüfung<select name="billing" defaultValue="Noch offen">{videoBilling.map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Verlauf<textarea required rows={3} maxLength={4000} value={note} onChange={e=>update(e.target.value)}/></label>
      <label className="video-check"><input type="checkbox" required/>Videosprechstunde und Dauer bestätigt</label>
      <button className="btn primary" disabled={busy || !note.trim()}>Protokoll bestätigen</button>
      <small>Beendet die Verbindung und schließt den Termin ab. Die Abrechnung erfolgt getrennt.</small>
    </form>}
    {slot && <div className="video-actions">
      <button className="btn danger" disabled={busy} onClick={async()=>{
        if(await send({action:'revoke'})) notify('Die Einladung ist gesperrt. Der Kalendereintrag bleibt bestehen.')
      }}>Einladung zurückziehen</button>
      <button className="btn" disabled={busy} onClick={async()=>{
        if(await send({action:'callback'})) notify('Rückruf als Ersatzweg vermerkt. Bitte per Telefon Kontakt aufnehmen. Keine Leistung gebucht.')
      }}>Rückruf vereinbaren</button>
      <button className="btn" disabled={busy} onClick={async()=>{
        if(await send({action:'reschedule'})) props.reschedule()
      }}>Ersatztermin planen</button>
    </div>}
  </section>
}
