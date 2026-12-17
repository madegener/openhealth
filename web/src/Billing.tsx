import { Badge } from '@/components/ui/badge'
import { Button, Toggle } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { useState } from 'react'
import { Check, ClipboardList, Download, Plus, ReceiptText, RefreshCw } from 'lucide-react'
import { can } from '../../shared/access'
import { euro, type BillingState } from '../../shared/billing'
import type { ModuleEntry, ModuleInfo } from '../../shared/modules'
import { formPermission } from '../../shared/permissions'
import type { Practice } from '../../shared/practice'
import type { Patient, User } from '../../shared/types'
import { api, downloadFile, Empty, ErrorBox, formatTimestamp, Loading, padDate, saveFile, useAction, useQuery } from './common'
import { RecordHistory, useAmendments } from './RecordHistory'
import { BillStatus, BookingDialog, RecordDetails, type Booking } from './BillingDetails'
import { BillingEditor, ServiceDialog, type EditSource } from './BillingEditor'
import { canBill } from './invoice-form'
import './billing.css'

type Props={me:User,module:ModuleInfo,patient:Patient,practice:Practice,initialId?:string}
type Dialog={kind:'service'} | {kind:'editor',source:EditSource} | {kind:'booking',booking:Booking}
const messages={
  issue:'Rechnung ausgestellt',discard:'Entwurf verworfen',pay:'Zahlung gebucht',
  correct:'Korrektur gebucht',cancel:'Rechnung storniert',refund:'Erstattung gebucht',
}

export function Billing(props:Props) {
  const {me,module,patient,initialId}=props
  return <Workspace key={[patient.id,module.id,module.version,initialId,me.id,...(me.permissions ?? [])].join('/')} {...props}/>
}

function Workspace(props:Props) {
  const [picked,select]=useState(props.initialId)
  const [services,tab]=useState(false)
  const [revision,reload]=useState(0)
  const [notice,notify]=useState('')
  function choose(id?:string,list=false,message='') {
    select(id)
    notify(message)
    tab(list)
  }
  // Drop the previous balances and actions while a new ledger is loading.
  return <Snapshot key={revision} {...props} picked={picked} services={services} notice={notice}
    choose={choose} refresh={(id,message,list=false)=>{choose(id,list,message);reload(n=>n+1)}}/>
}

function Snapshot({me,module,patient,practice,picked,services,notice,choose,refresh}:Props & {
  picked?:string,services:boolean,notice:string,choose:(id?:string,list?:boolean)=>void,
  refresh:(id?:string,message?:string,list?:boolean)=>void,
}) {
  const base='/modules/'+module.id+'/patients/'+patient.id
  const url=base+'/billing'
  const {data,error}=useQuery<BillingState>(url)
  const [dialog,show]=useState<Dialog>()
  const close=()=>show(undefined)
  const output=useAction()
  const exporting=can(me,'core.export.run')
  const download=(id:string,name:string)=>void output.run(async()=>{
    saveFile(await downloadFile(url+'/'+id+'/print'),name.replace(/[^\w-]/g,'-')+'.pdf')
  })
  const exportServices=()=>void output.run(async()=>{
    const {text}=await api<{text:string}>(base+'/forms/service/export')
    saveFile(new Blob([text],{type:'text/csv;charset=utf-8'}),'Leistungen.csv')
  })
  const write=(form:string)=>can(me,'core.records.write') && module.permissions.includes('entries:write') &&
    can(me,formPermission(module.id,form,'write'))
  const edit=(source:EditSource)=>show({kind:'editor',source})
  const records=data ? [...data.drafts.filter(d=>d.status==='Entwurf'),...data.invoices,...data.drafts.filter(d=>d.status==='Verworfen')] : []
  const selected=picked ? records.find(r=>r.id===picked) : records[0]
  return <section className="bill-workspace">
    <SectionHeader>
      <h2>{module.name}</h2>
      <div className="record-buttons">
        {notice && <small className="bill-success" role="status"><Check size={16}/>{notice}</small>}
        <Button variant="outline" className="square" title="Aktualisieren" aria-label="Abrechnung aktualisieren"
          onPress={()=>refresh(picked,'',services)}><RefreshCw/></Button>
        {data && write('service') && <Button variant="outline" onPress={()=>show({kind:'service'})}><Plus/>Leistung erfassen</Button>}
        {data && write('draft') && <Button onPress={()=>edit({})}><Plus/>Rechnung anlegen</Button>}
      </div>
    </SectionHeader>
    {!data ? <Loading error={error}/> : <>
      <div className="bill-row bill-nav">
        <div className="bill-switch" role="group" aria-label="Abrechnungsbereich">
          <Toggle variant="plain" isSelected={!services} onPress={()=>choose(picked)}>Rechnungen <span aria-hidden>{records.length}</span></Toggle>
          <Toggle variant="plain" isSelected={services} onPress={()=>choose(picked,true)}>Leistungen <span aria-hidden>{data.services.length}</span></Toggle>
        </div>
        <span className="grow"/>
        {services && exporting && data.services.length>0 && <Button variant="outline" isDisabled={output.busy} onPress={exportServices}>
          <Download/>Leistungen als CSV
        </Button>}
      </div>
      <ErrorBox message={output.error}/>
      {services ? <Services module={module} patient={patient} data={data} choose={choose} writable={write('service')}
        edit={write('draft')?edit:undefined} saved={()=>refresh(picked,'Änderung gespeichert',true)}/> :
        !records.length ? <Empty icon={ReceiptText}>Noch keine Rechnungen oder Entwürfe.
          {write('draft') && ' Beim Anlegen können Sie Positionen direkt eingeben oder erfasste Leistungen übernehmen.'}
        </Empty> : <div className="bill-layout">
          <div className="bill-list" role="group" aria-label="Rechnungen und Entwürfe">
            {records.map(record=><Toggle variant="plain" key={record.id} isSelected={selected===record} onPress={()=>choose(record.id)}>
              <div className="bill-row">
                <b>{'number' in record ? record.number : 'Version '+record.revision}</b>
                <span className="grow"/><b>{euro(record.data.total)}</b>
              </div>
              <small>{'number' in record ? padDate(record.date) : formatTimestamp(record.createdAt)+' · '+record.root.slice(0,8)}</small>
              <div className="bill-row">
                <BillStatus record={record}/>
                {'overdue' in record && record.overdue && <Badge variant="orange">Überfällig</Badge>}
              </div>
            </Toggle>)}
          </div>
          {selected ? <RecordDetails key={selected.id} record={selected} write={write} busy={output.busy}
            download={exporting?download:undefined} book={booking=>show({kind:'booking',booking})}
            edit={()=>edit('number' in selected?{original:selected}:{draft:selected})}/> :
            <Empty icon={ReceiptText}>Der ausgewählte Eintrag ist nicht mehr aktuell. Bitte erneut auswählen.</Empty>}
        </div>}
      {dialog?.kind==='service' && <ServiceDialog patient={patient} close={close} save={async values=>{
        await api(base+'/entries','POST',{formId:'service',values})
        refresh(picked,'Leistung gespeichert',true)
      }}/>}
      {dialog?.kind==='editor' && <BillingEditor patient={patient} practice={practice} state={data} source={dialog.source}
        close={close} save={async input=>{
          const {id}=await api<{id:string}>(url,'POST',{action:'draft',previous:dialog.source.draft?.id,input})
          refresh(id,'Entwurf gespeichert')
        }}/>}
      {dialog?.kind==='booking' && <BookingDialog patient={patient} booking={dialog.booking} close={close} save={async command=>{
        const {id}=await api<{id:string}>(url,'POST',command)
        const {booking}=dialog
        refresh('invoice' in booking ? booking.invoice.id : id,messages[booking.action])
      }}/>}
    </>}
  </section>
}

function Services({patient,module,data,choose,writable,edit,saved}:{
  patient:Patient,module:ModuleInfo,data:BillingState,choose:(id:string)=>void,writable:boolean,
  edit?:(source:{service:ModuleEntry})=>void,saved:()=>void,
}) {
  const changes=useAmendments(patient,0,module.id)
  if (!data.services.length) return <Empty icon={ClipboardList}>Noch keine Leistungen für eine spätere Abrechnung erfasst.</Empty>
  if (!changes.data) return <Loading error={changes.error}/>
  return <div className="bill-services">
    <small>Interne Notizen stehen in der CSV-Datei. Auf Rechnungen werden sie nicht übernommen.</small>
    {data.services.map(entry=>{
      const {scheme,date,code,quantity,amount,notes}=entry.values
      const assigned=data.reserved[entry.id]
      const name=(scheme==='Sonstige'?'Privat':scheme)+' '+code
      return <Card as="article" key={entry.id}>
        <div className="bill-row">
          <b>{name}</b>
          <span>{padDate(String(date))} · {quantity} × {euro(Number(amount))}</span>
          <span className="grow"/>
          {assigned ? <Button variant="link" onPress={()=>choose(assigned)}>Zum Beleg</Button> :
            !canBill(entry) ? <small>Nicht privat abrechenbar</small> :
              edit && <Button variant="outline" onPress={()=>edit({service:entry})}>In Rechnung übernehmen</Button>}
        </div>
        <small>{entry.id.slice(0,8)} · {entry.authorName} · {formatTimestamp(entry.createdAt)}</small>
        {!!notes && <p className="pre">{notes}</p>}
        <RecordHistory patient={patient} moduleId={module.id} entry={entry} label={name}
          changes={changes.forEntry(entry.id)} writable={writable} saved={saved}/>
      </Card>
    })}
  </div>
}
