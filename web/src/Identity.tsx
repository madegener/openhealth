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
        <button className="link" type="button" onClick={()=>pick(undefined)}>Zurück</button>
        <button className="link danger" type="button" onClick={()=>open(p.id)}>Eingaben verwerfen und öffnen</button>
      </> : <button className="link" type="button" onClick={()=>pick({id:p.id,review})}>Bestehende Person öffnen</button>)}
    </div>)}
    <label className="practice-check"><input type="checkbox" required/>Geprüft, es handelt sich um eine andere Person</label>
  </section>
}

type Props={patient:Patient,open:(id:string)=>void}
export function LinkedRecords({patient,open}:Props) {
  const [revision,bump]=useState(0)
  const [show,set]=useState<'new'|PatientLink>()
  const {data,error}=useQuery<PatientLink[]>('/patients/'+patient.id+'/links',revision)
  return <>
    <div className="section-head">
      <h2>Aktenzuordnung</h2>
      <button className="btn" onClick={()=>set('new')}><Link2/>Akte verknüpfen</button>
    </div>
    <p className="hint">Nur für die Praxisleitung. Eine Zuordnung hilft beim Wechsel zwischen doppelt angelegten Akten. Beide Akten, Zugriffsrechte und Kopien bleiben getrennt.</p>
    {!data ? <Loading error={error}/> : !data.length ? <small>Keine Verknüpfungen vorhanden.</small> : data.map(l=>
      <article key={l.id} className="card">
        <div className="identity-row">
          <button className="link" onClick={()=>open(l.other.id)}>{fullName(l.other)} · {padDate(l.other.birthDate)}</button>
          <span className="chip">{l.removedAt?'Aufgehoben':l.primaryId===patient.id?'Weitere Akte':'Führende Akte'}</span>
        </div>
        <p className="pre">{l.reason}</p>
        <small>{l.createdBy} · {formatTimestamp(l.createdAt)}</small>
        {l.removedAt ? <p className="pre">Aufgehoben von {l.removedBy} am {formatTimestamp(l.removedAt)} · {l.removalReason}</p> :
          <div className="actions"><button className="btn" onClick={()=>set(l)}>Verknüpfung aufheben</button></div>}
      </article>)}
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
    <form className="form-grid" onSubmit={action.submit(async form=>{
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
            <button type="button" className="link" onClick={()=>choose(undefined)}>Auswahl ändern</button>
          </> : <>
            <label>Weitere Akte suchen<input data-focus type="search" autoComplete="off" value={q} maxLength={120} onChange={e=>setQ(e.target.value)}/></label>
            <ErrorBox message={directory.error}/>
            {directory.data?.items.filter(p=>p.id!==patient.id).map(p=>
              <button type="button" key={p.id} className="identity-result" onClick={()=>choose(p.id)}>{fullName(p)} · {padDate(p.birthDate)}</button>)}
            {directory.data && !directory.data.items.some(p=>p.id!==patient.id) && <small>Keine weitere Person gefunden.</small>}
          </>}
        </div>}
      {(link || other.data) && <>
        <label className="wide">Begründung<textarea required name="reason" minLength={8} maxLength={500} rows={2}/></label>
        {!link && <label className="wide practice-check"><input required type="checkbox"/>Beide Akten geprüft, dieselbe Person bestätigt</label>}
        <Actions action={action} onClose={cancel} label={title}/>
      </>}
    </form>
  </Modal>
}

function Summary({person:p,title}:{person:Patient,title:string}) {
  return <div className="amendment-source identity-summary">
    <small>{title} · {p.id.slice(0,8)}</small>
    <b>{fullName(p)} · {padDate(p.birthDate)}</b>
    <span>{p.address} {p.phone}</span>
  </div>
}
