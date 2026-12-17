import { Button } from '@/components/ui/button'
import { Form, Label } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useEffect,useRef,useState} from 'react'
import {OctagonPause} from 'lucide-react'
import {incidentKinds,type PilotStatus} from '../../shared/pilot'
import {Actions,api,Modal,useAction,useQuery} from './common'
import './pilotBanner.css'

export function PilotBanner({revision,updated}:{revision:number,updated:()=>void}) {
  const [poll,tick]=useState(0)
  const [open,edit]=useState('')
  const action=useAction()
  const {data,error}=useQuery<PilotStatus>('/pilots/status',revision+'/'+poll)
  const previous=useRef<PilotStatus>(null)
  const channel=useRef<BroadcastChannel|null>(null)
  useEffect(()=>{
    if(typeof BroadcastChannel==='undefined') return
    const events=new BroadcastChannel('openhealth-pilot')
    channel.current=events
    events.onmessage=()=>tick(n=>n+1)
    return ()=>{channel.current=null;events.close()}
  },[])
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden) tick(n=>n+1)}
    const timer=setInterval(refresh,10_000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  useEffect(()=>{
    if(data===undefined) return
    const old=previous.current
    previous.current=data
    if(old?.revision!==data?.revision || old?.id!==data?.id) {
      // Only a refresh signal crosses tabs. The server checks each session.
      channel.current?.postMessage('refresh')
      updated()
    }
  },[data,updated])
  const run=data===undefined?previous.current:data
  if(!run) return null
  const close=()=>{if(!action.busy) edit('')}
  const paused=run.phase==='paused'
  return <div className={'pilot-banner'+(paused||error?' stop':'')}>
    <span role="status">{error?'Pilotstatus unklar · Ersatzverfahren prüfen':paused?
      'Pilot angehalten · Ersatzverfahren verwenden':'Pilotsimulation · Nur Testdaten'}</span>
    <Button variant="outline" onPress={()=>{action.clear();edit(run.id)}}><OctagonPause/>
      {paused?'Vorfall melden':'Pilot anhalten'}</Button>
    {open && <Modal title="Sofort anhalten" onClose={close}>
      <Form autoComplete="off" onSubmit={action.submit(async f=>{
        await api('/pilots/'+open+'/stop','POST',{reason:f.get('reason'),note:f.get('note')})
        edit('');tick(n=>n+1)
      })}>
        <p>Die Simulation wird für das gesamte Team angehalten. Ersatzverfahren verwenden und Praxisleitung informieren.</p>
        <Label>Anlass<NativeSelect name="reason" data-focus required defaultValue="">
          <option value="" disabled>Bitte wählen</option>
          {Object.entries(incidentKinds).filter(([id])=>id!=='recovery').map(([id,title])=><option key={id} value={id}>{title}</option>)}
        </NativeSelect></Label>
        <Label>Hinweis ohne Patientenangaben<Textarea name="note" maxLength={1000} required/></Label>
        <Actions action={action} onClose={close} label="Jetzt anhalten"/>
      </Form>
    </Modal>}
  </div>
}
