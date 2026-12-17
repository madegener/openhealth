import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SectionHeader } from '@/components/ui/card'
import { Item, ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { SearchInput } from '@/components/ui/search-input'
import { useState } from 'react'
import {
  CalendarCheck, ChartNoAxesCombined, ChevronRight, ClipboardList, Clock3, FileText, History,
  Inbox, ListChecks, Mail, Puzzle, ReceiptText, Search, Settings2,
} from 'lucide-react'
import type { ModuleInfo } from '../../shared/modules'
import type { Practice } from '../../shared/practice'
import type { User } from '../../shared/types'
import { euro, type LedgerRow } from '../../shared/billing'
import { asDate, calendarDate, plusDays } from '../../shared/dates'
import { Audit, Modules } from './Management'
import { OverviewReport } from './PracticeOverview'
import { Ledger } from './Ledger'
import { QuotaBoard } from './QuotaBoard'
import { SeriesWorklist } from './SeriesWorklist'
import { Avatar, Empty, formatTimestamp, fullName, Loading, Modal, padDate, useQuery } from './common'
import { specialty } from './demo'
import type { DemoCase } from './demo-admin'
import { DemoSettings } from './DemoSettings'
import { DemoDmp } from './DemoDmp'

type Props = {
  users: User[], me: User, modules: ModuleInfo[], practice: Practice,
  openPatient: (id:string)=>void, openDocument: (patientId:string,documentId:string)=>void,
}

const lists = {
  documents: ['Dokumenteneingang','Zugeordnete Unterlagen aus den Patientenakten'],
  portal: ['Terminanfragen','Anfragen aus dem Patientenportal · inklusive Videosprechstunde'],
  mail: ['KIM-Postfach','Laboransicht · Fiktive Korrespondenz ohne Versand'],
  controls: ['Verlaufskontrollen','Hausärztliche Wiedervorlagen und Befunde'],
} as const

type List = keyof typeof lists
type Row = Pick<DemoCase,'patient'|'topic'|'practitioner'> & {
  title:string, detail:string, stamp:string, status:string, description:string,
  attachment?:DemoCase['documents'][number],
}

function examples(data:DemoCase[], list:List) {
  return data.flatMap<Row>(({patient,documents,progress,topic,practitioner,visit},i) => {
    const base = {patient,topic,practitioner}
    if (list==='documents') return documents.map(d=>({
      ...base, title:d.title, detail:d.source, stamp:formatTimestamp(d.createdAt),
      status:'Zugeordnet', description:d.filename, attachment:d,
    }))
    if (list==='controls') return [{
      ...base, title:topic, detail:visit.type+' · '+practitioner, stamp:padDate(visit.date)+' · '+visit.start+' Uhr',
      status:'Kontrolle', description:progress, attachment:documents[0],
    }]
    if (list==='portal') {
      let day = plusDays(calendarDate(), 7+i)
      while ([0,6].includes(asDate(day).getUTCDay())) day = plusDays(day,1)
      const video = i%3===0
      return [{
        ...base, title: video ? 'Videosprechstunde' : 'Folgetermin vor Ort',
        detail:topic, stamp:padDate(day)+' · '+visit.start+' Uhr', status:['Angefragt','In Prüfung','Rückfrage'][i%3],
        description:video ? 'Kann die nächste Verlaufskontrolle per Video stattfinden? Am besten passt mir die gleiche Uhrzeit wie zuletzt.'
          : i%2 ? 'Der Termin in der vergangenen Woche hat gut gepasst. Ich würde gerne wieder zur gleichen Uhrzeit kommen.'
          : 'Ich bringe die Unterlagen zum Termin mit. Bitte bestätigen Sie mir den Termin im Portal.',
        attachment:undefined,
      }]
    }
    const source = ['Gemeinschaftspraxis Sonnenweg','Praxis am Stadtgarten','Ärztehaus Nord'][i%3]
    const attachment = documents[i%2]
    return [{
      ...base, title:['Rückfrage','Verlauf','Unterlagen'][i%3]+' · '+topic,
      detail:source, stamp:formatTimestamp(attachment.createdAt), status:'Eingang',
      description:[
        'Vielen Dank für das Telefonat. Liegt Ihnen „'+attachment.title+'“ bereits vor? Zur Sicherheit senden wir Ihnen eine Kopie für die Akte.',
        'Wie vereinbart hier die Rückmeldung zum letzten Termin. '+progress,
        'Anbei die fehlende Unterlage zum Thema „'+topic+'“. Bitte berücksichtigen Sie diese beim vereinbarten Folgetermin.',
      ][i%3],
      attachment,
    }]
  })
}

function CaseList({list,openDocument,openPatient}:Props & {list:List}) {
  const {data,error} = useQuery<DemoCase[]>('/demo/cases')
  const [query,search] = useState('')
  const [filter,choose] = useState('')
  const [current,show] = useState<Row>()
  if (!data) return <Loading error={error}/>
  const rows = examples(data,list)
  const category = (row:Row) => list==='documents' ? row.title : list==='portal' ? row.status : row.practitioner
  const filtered = rows.filter(row => (!filter || category(row)===filter) &&
    [fullName(row.patient),row.title,row.topic,row.detail,row.practitioner,row.attachment?.filename].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const [title,subtitle] = lists[list]
  return <div className="page"><div className="settings-inner">
    <SectionHeader><div><h2>{title}</h2><small>{subtitle}</small></div></SectionHeader>
    <div className="settings-tools">
      <SearchInput aria-label={title+' durchsuchen'}
        placeholder="Name oder Betreff" value={query} onChange={e=>search(e.target.value)}/>
      <NativeSelect aria-label={title+' filtern'} value={filter} onChange={e=>choose(e.target.value)}>
        <option value="">{list==='portal'?'Alle Anfragen':list==='documents'?'Alle Dokumenttypen':'Alle Behandelnden'}</option>
        {[...new Set(rows.map(category))].map(value=><option key={value}>{value}</option>)}
      </NativeSelect>
    </div>
    {filtered.length ? <ItemGroup>{filtered.map(row=>
      <Item key={row.patient.id+row.title} className="demo-row" onPress={()=>
        list==='documents' && row.attachment ? openDocument(row.patient.id,row.attachment.id) : show(row)}>
        <span className="name"><Avatar name={fullName(row.patient)}/><b>{fullName(row.patient)}</b></span>
        <span><b>{row.title}</b><small>{row.detail}</small></span>
        <span>{row.stamp}</span>
        <span><Badge className={row.status==='Zugeordnet'?'green':'blue'}>{row.status}</Badge></span>
        <ChevronRight size={17}/>
      </Item>)}</ItemGroup> : <Empty icon={Search}>Keine passenden Einträge</Empty>}
    {current && <Modal title={current.title} onClose={()=>show(undefined)}>
      <div className="demo-message">
        <b>{fullName(current.patient)} · {padDate(current.patient.birthDate)}</b>
        <small>{current.stamp} · {current.detail}</small>
        <p>{current.description}</p>
        <small>Behandlung · {current.practitioner}</small>
        {current.attachment && <Button variant="outline" onPress={()=>openDocument(current.patient.id,current.attachment!.id)}>
          <FileText/>{current.attachment.filename}</Button>}
        <Button onPress={()=>openPatient(current.patient.id)}>Patientenakte öffnen</Button>
      </div>
    </Modal>}
  </div></div>
}

const specialtyPages = {
  physiotherapie: {page:'Serienübersicht', icon:ClipboardList, view:({modules,openPatient}:Props)=>
    <SeriesWorklist module={modules.find(m=>m.id==='physiotherapy')!} open={openPatient}/>},
  psychotherapie: {page:'Kontingente', icon:Clock3, view:({modules,openPatient}:Props)=>
    <QuotaBoard modules={modules.filter(m=>m.id==='psychotherapy')} open={(_,id)=>openPatient(id)}/>},
  hausarztpraxis: {page:'Verlaufskontrollen', icon:ListChecks, view:(props:Props)=><CaseList {...props} list="controls"/>},
} as const

const billing = (modules:ModuleInfo[])=>modules.filter(m=>m.active && m.invoicing)

function DemoLedger({me,modules,openPatient}:Props) {
  const [id,select] = useState<string>()
  const {data,error} = useQuery<LedgerRow[]>(id ? '/modules/billing/billing' : null)
  const invoice = data?.find(row=>row.id===id)
  return <>
    <Ledger me={me} modules={billing(modules)} open={(_,__,bill)=>select(bill)}/>
    {id && <Modal title="Privatrechnung" onClose={()=>select(undefined)}>
      {!invoice ? <Loading error={error}/> : <div className="demo-message">
        <b>{invoice.number} · {fullName(invoice.patient)}</b>
        <small>Fiktiver Beleg · {invoice.status}</small>
        <ItemGroup as="dl" className="demo-info">
          <div><dt>Ausgestellt</dt><dd>{padDate(invoice.date)}</dd></div>
          <div><dt>Zahlungsziel</dt><dd>{padDate(invoice.due)}</dd></div>
          <div><dt>Gesamtbetrag</dt><dd>{euro(invoice.total)}</dd></div>
          <div><dt>Bezahlt</dt><dd>{euro(invoice.paid)}</dd></div>
          <div><dt>Offen</dt><dd><b>{euro(invoice.balance)}</b></dd></div>
        </ItemGroup>
        <Button onPress={()=>openPatient(invoice.patient.id)}>Patientenakte öffnen</Button>
      </div>}
    </Modal>}
  </>
}

export const demoPages = [
  specialtyPages[specialty],
  {page:'DMP & eHKS', icon:ClipboardList, view:DemoDmp},
  {page:'Rechnungen', icon:ReceiptText, view:DemoLedger},
  {page:'Dokumenteneingang', icon:Inbox, view:(props:Props)=><CaseList {...props} list="documents"/>},
  {page:'Praxisübersicht', icon:ChartNoAxesCombined, view:({modules}:Props)=><OverviewReport allowed={billing(modules)}/>},
  {page:'Terminportal', icon:CalendarCheck, view:(props:Props)=><CaseList {...props} list="portal"/>},
  {page:'KIM-Postfach', icon:Mail, view:(props:Props)=><CaseList {...props} list="mail"/>},
  {page:'Einstellungen', icon:Settings2, view:DemoSettings},
  {page:'Erweiterungen', icon:Puzzle, view:({modules}:Props)=>
    <Modules modules={modules} isAdmin={false} owner={false} done={()=>{}}/>},
  {page:'Änderungsprotokoll', icon:History, view:()=><Audit directory demo/>},
] as const
