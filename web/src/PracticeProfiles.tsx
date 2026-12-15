import {useState} from 'react'
import {Download,FileUp} from 'lucide-react'
import {triggers} from '../../shared/practice'
import {profileKinds,profileLabel,profileLimit,profileText,type PracticeProfile,type ProfileItem,
  type ProfileMapping,type ProfilePreview,type ProfileSource} from '../../shared/profiles'
import {api,ErrorBox,Loading,saveFile,useAction,useQuery} from './common'
import './profiles.css'

type Props={saved:(message:string)=>void}
export function PracticeProfiles({saved}:Props) {
  const [receive,choose]=useState(false)
  return <section className="profiles">
    <div className="settings-title">
      <div><h2>Praxisprofile</h2><p>Leere Bausteine für eine zweite Praxis zusammenstellen oder einlesen.</p></div>
      <div className="settings-inline">
        <button className="btn" aria-pressed={!receive} onClick={()=>choose(false)}><Download/>Profil erstellen</button>
        <button className="btn" aria-pressed={receive} onClick={()=>choose(true)}><FileUp/>Profil einlesen</button>
      </div>
    </div>
    {receive?<Receive saved={saved}/>:<Send/>}
  </section>
}

function Content({item}:{item:ProfileItem}) {
  if(item.kind==='module') return <small>Lokales Modul erforderlich · SHA-256 {item.sha256}</small>
  if(item.kind==='form') return <details>
    <summary>{item.manifest.forms.length} {item.manifest.forms.length===1?'Formular':'Formulare'} · Aufbau und vollständiges Manifest</summary>
    <pre>{JSON.stringify(item.manifest,null,2)}</pre>
  </details>
  return <div>{item.kind==='rule' && <small>{triggers[item.event]} · nach {item.delay} Tagen</small>}
    <p className="pre">{profileText(item)}</p></div>
}

function Send() {
  const [version,refresh]=useState(0)
  const {data,error}=useQuery<ProfileSource[]>('/profiles',version)
  const [selected,select]=useState<string[]>([])
  const [notice,show]=useState('')
  const action=useAction()
  const clear=()=>{show('');action.clear();select([]);refresh(v=>v+1)}
  if(!data) return <Loading error={error}/>
  return <div className="profile-stack" inert={action.busy}>
    <p className="settings-note">Die Datei ist unverschlüsselt. Jeden ausgewählten Text und jedes Formular vorher auf persönliche Angaben, Adressen und Geheimnisse prüfen.</p>
    <p>Nur angekreuzte Inhalte werden weitergegeben. Module enthalten Kennung, Version und Prüfsumme. Regeln bleiben pausiert und verlieren Kontozuweisung, Personenfilter und Benachrichtigung.</p>
    <small>In Vorlagentexten und Regeltiteln stehen <code>{'{{Raum}}'}</code> und <code>{'{{Rolle}}'}</code> für die spätere lokale Zuordnung. Akten, Antworten, Konten, Standorte und Schlüssel sind keine Profilbestandteile.</small>
    {data.map(({id,item})=><article key={id} className="card profile-item">
      <div><small>{profileKinds[item.kind]}</small><h3>{profileLabel(item)}</h3></div>
      <Content item={item}/>
      <label className="practice-check"><input type="checkbox" checked={selected.includes(id)} onChange={e=>{
        action.clear();show('')
        select(e.target.checked?[...selected,id]:selected.filter(x=>x!==id))
      }}/>Geprüft und aufnehmen · {profileLabel(item)}</label>
    </article>)}
    <ErrorBox message={action.error}/>
    <div role="status">{notice}</div>
    <div className="settings-inline">
      <button className="btn" onClick={clear}>Auswahl zurücksetzen</button>
      <button className="btn primary" disabled={!selected.length || selected.length>100} onClick={()=>action.run(async()=>{
        const result=await api<PracticeProfile>('/profiles/export','POST',{reviewed:selected})
        saveFile(new Blob([JSON.stringify(result)],{type:'application/json'}),'openhealth-praxisprofil.json')
        show('Profil erstellt · '+result.items.length+(result.items.length===1?' Baustein':' Bausteine'))
      })}>Profil herunterladen ({selected.length})</button>
    </div>
  </div>
}

const labels={new:'Neu',same:'Identisch',conflict:'Konflikt'}
function Receive({saved}:Props) {
  const [review,set]=useState<ProfilePreview>()
  const [mapping,map]=useState<ProfileMapping>({})
  const [confirmed,confirm]=useState(false)
  const [notice,show]=useState('')
  const [dirty,mark]=useState(false)
  const action=useAction()
  function reset() {
    show('')
    set(undefined)
    map({})
    mark(false)
    confirm(false)
    action.clear()
  }
  async function check(profile:unknown,local:ProfileMapping) {
    const data=await api<ProfilePreview>('/profiles/preview','POST',{profile,mapping:local})
    set(data)
    confirm(false)
    mark(false)
  }
  function change(local:ProfileMapping) {
    map(local)
    mark(true)
    confirm(false)
    action.clear()
  }
  const texts=review?.profile.items.map(profileText)??[]
  const count=review?.rows.filter(r=>r.status==='new').length
  return <div className="profile-stack" inert={action.busy}>
    <p>Nur ein geprüftes Profil aus bekannter Quelle öffnen. Die Vorschau speichert keine Änderungen. Abweichende Inhalte bleiben geschützt.</p>
    <label className="profile-file">Profildatei · JSON bis 192 KiB
      <input type="file" accept=".json,application/json" onChange={e=>{
        const file=e.target.files?.[0]
        if(!file) return
        e.target.value=''
        reset()
        void action.run(async()=>{
          if(file.size>profileLimit) throw new Error('Das Profil ist größer als 192 KiB.')
          let data:unknown
          try {data=JSON.parse(await file.text())} catch {throw new Error('Bitte eine gültige JSON-Datei wählen.')}
          await check(data,{})
        })
      }}/>
    </label>
    {review && <>
      <small>Inhaltsliste · {review.profile.items.length} {review.profile.items.length===1?'Baustein':'Bausteine'} · SHA-256 der Auswahl {review.sha256}</small>
      {(texts.some(t=>t.includes('{{Raum}}') || t.includes('{{Rolle}}'))) && <div className="card profile-item form-grid">
        <h3 className="wide">Lokal zuordnen</h3>
        <small className="wide">Diese Bezeichnungen ersetzen Platzhalter in Texten. Sie vergeben keine Rechte und reservieren keine Räume.</small>
        {texts.some(t=>t.includes('{{Raum}}')) && <label>Raum<select value={mapping.room||''} onChange={e=>change({...mapping,room:e.target.value||undefined})}>
          <option value="">Raum auswählen</option>{review.rooms.map(r=><option key={r}>{r}</option>)}
        </select></label>}
        {texts.some(t=>t.includes('{{Rolle}}')) && <label>Rolle<select value={mapping.role||''} onChange={e=>change({...mapping,role:e.target.value||undefined})}>
          <option value="">Rolle auswählen</option>{review.roles.map(r=><option value={r.id} key={r.id}>{r.name}</option>)}
        </select></label>}
      </div>}
      <div className="settings-inline">
        <button className="btn" onClick={()=>action.run(()=>check(review.profile,mapping))}>Vorschau aktualisieren</button>
        {dirty && <span role="status">Bitte Zuordnung neu prüfen.</span>}
      </div>
      {review.profile.items.map((item,i)=>{
        const row=review.rows[i]
        return <article className="card profile-item" key={review.sha256+i}>
          <div><small>{profileKinds[item.kind]}</small><h3>{profileLabel(item)}</h3></div>
          <Content item={item}/>
          {!dirty && <div className={'profile-result '+row.status}><b>{labels[row.status]}</b><p className="pre">{row.detail}</p></div>}
          {review.rows.length>1 && <button className="link" onClick={()=>action.run(()=>check({
            ...review.profile,items:review.profile.items.filter((_,index)=>i!==index),
          },mapping))}>Aus Auswahl entfernen · {profileLabel(item)}</button>}
        </article>
      })}
      <small>Neue Module und Regeln bleiben inaktiv. Zuständigkeiten, Bedingungen und Rechte separat prüfen. Identische Inhalte werden übersprungen.</small>
      {!dirty && review.token && !count && <p role="status">Alle Inhalte sind bereits vorhanden.</p>}
      {!dirty && review.token && !!count && <label className="practice-check"><input type="checkbox" checked={confirmed}
        onChange={e=>confirm(e.target.checked)}/>Herkunft, Inhalte und lokale Zuordnung geprüft</label>}
      <div className="settings-inline">
        <button className="btn" onClick={reset}>Abbrechen</button>
        <button className="btn primary" disabled={!review.token || dirty || !count || !confirmed}
          onClick={()=>action.run(async()=>{
            const result=await api<{added:number,unchanged:number}>('/profiles/commit','POST',{
              profile:review.profile,mapping,token:review.token,confirmed:true,
            })
            reset()
            show(result.added+' neu übernommen · '+result.unchanged+' bereits vorhanden')
            saved('Praxisprofil übernommen')
          })}>Auswahl übernehmen</button>
      </div>
    </>}
    <ErrorBox message={action.error}/>
    <div role="status">{notice}</div>
  </div>
}
