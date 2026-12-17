import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Form, Label } from '@/components/ui/field'
import { Input, NativeCheckbox } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import {useState} from 'react'
import type {ChartDocument} from '../../shared/documents'
import {suggestions,type PageText} from '../../shared/search'
import {api,ErrorBox,Loading,Modal,useAction,useQuery} from './common'
import './search.css'

export function PageReader({patientId,doc,close}:{patientId:string,doc:ChartDocument,close:()=>void}) {
  const {data,error}=useQuery<{enabled:boolean}>('/ai/ocr')
  const [result,show]=useState<PageText>()
  const [query,search]=useState('')
  const action=useAction()
  const labels=result?suggestions(result.text):[]
  const lines=result?.text.split('\n').map((text,index)=>({number:index+1,text}))
  const visible=lines?.filter(line=>line.text.toLowerCase().includes(query.trim().toLowerCase()))
  return <Modal title="Lokale Texterkennung" onClose={close}>
    <p>{doc.filename} · Version {doc.version}</p>
    {!data ? <Loading error={error}/> : !data.enabled ?
      <p>Der lokale OCR-Dienst ist nicht eingerichtet. Das freigegebene Original steht unter „Dokumente“ bereit.</p> :
      <Form layout="grid" className="search-reader" onSubmit={action.submit(async form=>{
        show(undefined);search('')
        const page=Number(form.get('page') ?? 1)
        const recognized=await api<PageText>('/patients/'+patientId+'/ai/ocr','POST',{
          id:doc.id,revision:doc.revision,page,confirmed:true,
        })
        show(recognized)
      })}>
        <small className="wide">Die gesamte Datei geht für die ausgewählte Seite an den lokalen OCR-Dienst.
          Erkennungsfehler sind möglich. Angaben am Original prüfen. Es wird nichts in die Akte übernommen.</small>
        {doc.mime==='application/pdf' && <Label>Seite<Input type="number" min={1} max={999} required name="page"
          defaultValue={1} disabled={action.busy} onChange={()=>show(undefined)}/></Label>}
        <Label className="wide practice-check"><NativeCheckbox required disabled={action.busy}/>Datei lokal auswerten</Label>
        <ErrorBox message={action.error}/>
        <div className="record-buttons wide">
          <Button variant="outline" type="button" onPress={close}>Schließen</Button>
          <Button type="submit" isDisabled={action.busy}>{action.busy && <Spinner/>}Seite erkennen</Button>
        </div>
      </Form>}
    {result && <div className="search-reader">
      <h3>Erkennung · Seite {result.page}</h3>
      {labels.length>0 && <Card>
        <b>Feldvorschläge prüfen</b>
        {labels.map(label=><p key={label.line}>{label.field} · {label.value} <small>Zeile {label.line}</small></p>)}
      </Card>}
      {result.text?<><Input aria-label="Erkannten Text durchsuchen" type="search" autoComplete="off"
        placeholder="In dieser Seite suchen …" value={query} onChange={e=>search(e.target.value)}/>
        {visible?.length ? visible.map(line=><div key={line.number} className="search-line">
          <small>{line.number}</small><span>{line.text}</span>
        </div>) : <p>Keine Fundstelle auf dieser Seite.</p>}
      </>:<p>Kein Text erkannt. Original bitte manuell prüfen.</p>}
    </div>}
  </Modal>
}
