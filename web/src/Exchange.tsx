import { DuplicateNotice, useIdentityCheck } from './Identity'
import { useState } from 'react'
import { ArrowDownToLine, FileInput, FileOutput } from 'lucide-react'
import type { NewPatient, Patient } from '../../shared/types'
import { Actions, api, ErrorBox, fullName, Modal, padDate, saveFile, useAction } from './common'

export function ImportPatient({saved,close,open}:{open:(id:string)=>void,saved:(p:Patient)=>void,close:()=>void}) {
  const identity=useIdentityCheck()
  const [patient,setPatient] = useState<NewPatient>()
  const action = useAction()
  const cancel = ()=>{if (!action.busy) close()}
  return <Modal title="Stammdaten importieren" onClose={cancel}>
    <form className="form-grid" inert={action.busy} onSubmit={action.submit(async fields=>{
      if (patient) {
        try { saved(await api<Patient>('/patients','POST',{...patient,duplicateToken:identity.review?.token})) }
        catch(e) { if (!identity.check(e)) throw e }
        return
      }
      const file=fields.get('file')
      const format=fields.get('format')
      if (!(file instanceof File) || !file.size || file.size>120000) throw new Error('Bitte Datei bis 120 KB auswählen.')
      let data=''
      if (format==='fhir') data=await file.text()
      else {
        for (const byte of new Uint8Array(await file.arrayBuffer())) data+=String.fromCharCode(byte)
        data=btoa(data)
      }
      setPatient(await api<NewPatient>('/patients/import/preview','POST',{format,data}))
    })}>
      {!patient?<><label className="wide">Datenformat<select name="format"><option value="fhir">FHIR R4 · Patient (JSON)</option><option value="gdt">GDT 2.1 · Stammdaten (6301)</option></select></label>
        <label className="wide">Datei<input type="file" accept=".json,.gdt,.GDT" name="file" required/></label>
        <small className="wide">Der Import umfasst die unterstützten Stammdaten einer einzelnen Person. Die Vorschau verändert keine Daten.</small></>:
        <><section className="wide card"><h3>{patient.firstName} {patient.lastName}</h3><p>Geboren am {padDate(patient.birthDate)}</p>
          <p>{patient.address}</p><p>{patient.phone} {patient.email}</p><p>{patient.insurance}</p></section>
          <p className="wide">Bitte prüfen Sie, ob diese Person bereits angelegt ist. Beim Import entsteht ein neuer Datensatz.</p></>}
      <DuplicateNotice review={identity.review} open={open}/>
      <Actions action={action} onClose={cancel} label={patient?'Patient anlegen':'Vorschau anzeigen'}><FileInput size={19}/></Actions>
    </form>
  </Modal>
}

export function Exchange({patient}: {patient:Patient}) {
  const [show,set] = useState(false)
  const action = useAction()
  const path = '/patients/'+patient.id+'/export/'
  function run(format:'gdt'|'fhir') {
    void action.run(async()=>{
      if (format==='gdt') {
        const {base64}=await api<{base64:string}>(path+'gdt')
        saveFile(new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))]),'stammdaten.gdt')
      } else {
        const data = await api(path+'fhir')
        saveFile(new Blob([JSON.stringify(data,null,2)],{type:'application/fhir+json'}),'patient.fhir.json')
      }
      set(false)
    })
  }
  return <><button className="btn" onClick={()=>set(true)}><FileOutput/>Export</button>
    {show && <Modal title="Stammdaten exportieren" onClose={()=>set(false)}>
      <h3>{fullName(patient)} · {padDate(patient.birthDate)}</h3>
      <p className="hint">Nur für lokale Tests. Die heruntergeladene Datei enthält unverschlüsselte Stammdaten.</p>
      <div className="record-buttons">
        <button className="btn" disabled={action.busy} onClick={()=>run('fhir')}><ArrowDownToLine/>FHIR R4 · JSON</button>
        <button className="btn" disabled={action.busy} onClick={()=>run('gdt')}><ArrowDownToLine/>GDT 2.1 · 6301</button>
      </div>
      <ErrorBox message={action.error}/>
    </Modal>}
  </>
}
