import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Form, FormActions, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {Link2, TriangleAlert} from 'lucide-react'
import type {Patient} from '../../shared/types'
import type {DuplicateReview,PatientLink} from '../../shared/records'
import {Actions,api,ApiError,ErrorBox,formatTimestamp,fullName,Loading,Modal,padDate,useAction,useQuery} from './common'
import {useDirectory} from './directory'
import './history.css'

export function useIdentityCheck() {
  const [review,set]=useState<DuplicateReview>()
  const reset=()=>set(undefined)
  function check(error:unknown) {
    if (error instanceof ApiError && error.status===409 && (error.current as DuplicateReview)?.kind==='duplicates') {
      set(error.current as DuplicateReview)
      return true
    }
    return false
  }
  return {review,reset,check}
}

export function DuplicateNotice({review,open}:{review?:DuplicateReview,open?:(id:string)=>void}) {
  const [target,pick]=useState<{id:string,review:DuplicateReview}>()
  if(!review) return null
  return <section key={review.token} className="wide duplicate-notice">
    <strong role="alert"><TriangleAlert size={17}/> Mögliche Verwechslung</strong>
    <p>{review.total===1?'Eine ähnliche Person ist bereits erfasst.':
      review.total+' ähnliche Personen gefunden. Die ersten '+review.matches.length+' werden angezeigt.'} Bitte die Identität prüfen.</p>
    {review.matches.map(p=><div key={p.id} className="identity-row">
      <span>{fullName(p)} · {padDate(p.birthDate)}</span>
      {open && (target?.review===review && target.id===p.id ? <>
        <Button variant="link" type="button" onPress={()=>pick(undefined)}>Zurück</Button>
        <Button variant="link" className="danger" type="button" onPress={()=>open(p.id)}>Eingaben verwerfen und öffnen</Button>
      </> : <Button variant="link" type="button" onPress={()=>pick({id:p.id,review})}>Bestehende Person öffnen</Button>)}
    </div>)}
    <Label className="practice-check"><NativeCheckbox required/>Geprüft, es handelt sich um eine andere Person</Label>
  </section>
}

type Props={patient:Patient,open:(id:string)=>void}
export function LinkedRecords({patient,open}:Props) {
  const [revision,bump]=useState(0)
  const [show,set]=useState<'new'|PatientLink>()
  const {data,error}=useQuery<PatientLink[]>('/patients/'+patient.id+'/links',revision)
  return <>
    <SectionHeader>
      <h2>Aktenzuordnung</h2>
      <Button variant="outline" onPress={()=>set('new')}><Link2/>Akte verknüpfen</Button>
    </SectionHeader>
    <p className="hint">Nur für die Praxisleitung. Eine Zuordnung hilft beim Wechsel zwischen doppelt angelegten Akten. Beide Akten, Zugriffsrechte und Kopien bleiben getrennt.</p>
    {!data ? <Loading error={error}/> : !data.length ? <small>Keine Verknüpfungen vorhanden.</small> : data.map(l=>
      <Card as="article" key={l.id}>
        <div className="identity-row">
          <Button variant="link" onPress={()=>open(l.other.id)}>{fullName(l.other)} · {padDate(l.other.birthDate)}</Button>
          <Badge>{l.removedAt?'Aufgehoben':l.primaryId===patient.id?'Weitere Akte':'Führende Akte'}</Badge>
        </div>
        <p className="pre">{l.reason}</p>
        <small>{l.createdBy} · {formatTimestamp(l.createdAt)}</small>
        {l.removedAt ? <p className="pre">Aufgehoben von {l.removedBy} am {formatTimestamp(l.removedAt)} · {l.removalReason}</p> :
          <FormActions as="div"><Button variant="outline" onPress={()=>set(l)}>Verknüpfung aufheben</Button></FormActions>}
      </Card>)}
    {show && <LinkEditor patient={patient} link={show==='new'?undefined:show} close={()=>set(undefined)}
      done={()=>{set(undefined);bump(n=>n+1)}}/>}
  </>
}

function LinkEditor({patient,link,close,done}:{patient:Patient,link?:PatientLink,close:()=>void,done:()=>void}) {
  const [q,setQ]=useState('')
  const [id,choose]=useState<string>()
  const action=useAction()
  const directory=useDirectory(q,0,8,!link && !id && q.trim().length>0)
  const other=useQuery<Patient>(id?'/patients/'+id:null)
  const path='/patients/'+patient.id+'/links'
  const cancel=()=>{if(!action.busy)close()}
  const title=link?'Verknüpfung aufheben':'Akte verknüpfen'
  return <Modal title={title} onClose={cancel}>
    <Form layout="grid" onSubmit={action.submit(async form=>{
      const reason=form.get('reason')
      if(link) await api(path+'/'+link.id,'DELETE',{reason})
      else {
        if(!other.data) throw new Error('Zweite Akte auswählen.')
        await api(path,'POST',{relatedId:other.data.id,relatedRevision:other.data.revision,revision:patient.revision,reason,confirmed:true})
      }
      done()
    })}>
      {link ? <p className="wide">{fullName(patient)} · {padDate(patient.birthDate)} und {fullName(link.other)} · {padDate(link.other.birthDate)}</p> :
        <div className="wide">
          <Summary person={patient} title="Führende Akte"/>
          {id ? <>
            {other.data?<Summary person={other.data} title="Weitere Akte"/>:<Loading error={other.error}/>}
            <Button variant="link" type="button" onPress={()=>choose(undefined)}>Auswahl ändern</Button>
          </> : <>
            <Label>Weitere Akte suchen<Input data-focus type="search" autoComplete="off" value={q} maxLength={120} onChange={e=>setQ(e.target.value)}/></Label>
            <ErrorBox message={directory.error}/>
            {directory.data?.items.filter(p=>p.id!==patient.id).map(p=>
              <Button variant="plain" type="button" key={p.id} className="identity-result" onPress={()=>choose(p.id)}>{fullName(p)} · {padDate(p.birthDate)}</Button>)}
            {directory.data && !directory.data.items.some(p=>p.id!==patient.id) && <small>Keine weitere Person gefunden.</small>}
          </>}
        </div>}
      {(link || other.data) && <>
        <Label className="wide">Begründung<Textarea required name="reason" minLength={8} maxLength={500} rows={2}/></Label>
        {!link && <Label className="wide practice-check"><NativeCheckbox required/>Beide Akten geprüft, dieselbe Person bestätigt</Label>}
        <Actions action={action} onClose={cancel} label={title}/>
      </>}
    </Form>
  </Modal>
}

function Summary({person:p,title}:{person:Patient,title:string}) {
  return <div className="amendment-source identity-summary">
    <small>{title} · {p.id.slice(0,8)}</small>
    <b>{fullName(p)} · {padDate(p.birthDate)}</b>
    <span>{p.address} {p.phone}</span>
  </div>
}
