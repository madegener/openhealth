import { Badge } from '@/components/ui/badge'
import { Button, Toggle } from '@/components/ui/button'
import { cardStyles, SectionHeader } from '@/components/ui/card'
import { Label } from '@/components/ui/field'
import { ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { SearchInput } from '@/components/ui/search-input'
import {useState} from 'react'
import { ChevronRight, Download, ReceiptText, RefreshCw } from 'lucide-react'
import {can} from '../../shared/access'
import {euro,type LedgerRow} from '../../shared/billing'
import type {ModuleInfo} from '../../shared/modules'
import type {User} from '../../shared/types'
import {Empty,ErrorBox,fileApi,fullName,Loading,padDate,saveFile,useAction,useQuery} from './common'
import './ledger.css'

type Props={me:User,modules:ModuleInfo[],open:(moduleId:string,id:string,billId:string)=>void}
const filters=['Alle','Offene Posten','Überfällig','Teilbezahlt','Bezahlt','Erstattung offen','Storniert','Entwurf']
function accept(row:LedgerRow,filter:string) {
  return filter==='Alle' || (filter==='Offene Posten' && row.balance>0) ||
    (filter==='Überfällig' && row.overdue) || row.status===filter
}
export function Ledger({me,modules,open}:Props) {
  const [selected,select]=useState('')
  const module=modules.find(m=>m.id===selected) ?? modules[0]
  return <div className="page ledger">
    {modules.length>1 && <Label>Abrechnungsmodul<NativeSelect value={module.id} onChange={e=>select(e.target.value)}>
      {modules.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
    </NativeSelect></Label>}
    <Overview key={module.id} module={module} me={me} open={open}/>
  </div>
}

function Overview({module,me,open}:Omit<Props,'modules'> & {module:ModuleInfo}) {
  const [search,find]=useState('')
  const [filter,choose]=useState('Alle')
  const [revision,load]=useState(0)
  const [page,go]=useState(0)
  const url='/modules/'+module.id+'/billing'
  const result=useQuery<LedgerRow[]>(url,revision)
  const output=useAction()
  if(!result.data) return <Loading error={result.error}/>
  const rows=result.data
  const matching=rows.filter(r=>accept(r,filter) && [r.number,r.cancellation,fullName(r.patient),padDate(r.patient.birthDate)]
    .join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const limit=40
  const offset=Math.min(page*limit,Math.floor(Math.max(matching.length-1,0)/limit)*limit)
  const totals=[
    {label:'Offene Posten',value:rows.reduce((n,r)=>n+Math.max(0,r.balance),0)},
    {label:'Überfällig',value:rows.reduce((n,r)=>n+(r.overdue?r.balance:0),0)},
    {label:'Erstattung offen',value:rows.reduce((n,r)=>n+Math.max(0,-r.balance),0)},
  ]
  function count(label:string) {
    const n=rows.filter(r=>accept(r,label)).length
    return n===1?'1 Beleg':n+' Belege'
  }
  function pick(value:string){choose(value);go(0)}
  return <>
    <SectionHeader>
      <div><h2>Rechnungsausgang</h2><small>{module.name} · EUR · Für alle zugänglichen Akten</small></div>
      <div className="record-buttons">
        <Button variant="outline" className="square" title="Aktualisieren" aria-label="Rechnungen aktualisieren" onPress={()=>load(n=>n+1)}><RefreshCw/></Button>
        {can(me,'core.export.run') && rows.some(r=>r.status!=='Entwurf') &&
          <Button variant="outline" isDisabled={output.busy} onPress={()=>output.run(async()=>{
            const response=await fileApi(url+'/export')
            saveFile(await response.blob(),'Rechnungsausgang.csv')
          })}><Download/>Alle Rechnungen als CSV</Button>}
      </div>
    </SectionHeader>
    <ErrorBox message={output.error}/>
    <div className="ledger-numbers">{totals.map(t=><Toggle variant="plain" key={t.label} className={cardStyles}
      isSelected={filter===t.label} onPress={()=>pick(filter===t.label?'Alle':t.label)}>
      <span>{t.label}</span><b>{euro(t.value)}</b><small>{count(t.label)}</small>
    </Toggle>)}</div>
    <div className="ledger-search">
      <SearchInput placeholder="Nummer, Name oder Geburtsdatum" aria-label="Rechnungen suchen"
        value={search} onChange={e=>{find(e.target.value);go(0)}}/>
      <NativeSelect value={filter} aria-label="Rechnungsstatus" onChange={e=>pick(e.target.value)}>
        {filters.map(f=><option key={f}>{f}</option>)}
      </NativeSelect>
    </div>
    {matching.length>0 ? <ItemGroup>
      {matching.slice(offset,offset+limit).map(r=><Button variant="plain" key={r.id} className="ledger-row" onPress={()=>open(module.id,r.patient.id,r.id)}>
        <span><b>{r.number}</b><small>{r.cancellation || padDate(r.date)}</small></span>
        <span><b>{fullName(r.patient)}</b><small>{padDate(r.patient.birthDate)}</small></span>
        <span><Badge className={r.overdue || r.balance<0?'orange':r.status==='Bezahlt'?'green':'blue'}>{r.status}</Badge>
          {r.balance>0 && <small className={r.overdue?'ledger-late':''}>{r.overdue?'Überfällig seit ':'Zahlungsziel '}{padDate(r.due)}</small>}</span>
        <span className="ledger-amount"><b>{euro(r.total)}</b><small>{r.balance>0?'Offen '+euro(r.balance):
          r.balance<0?'Erstatten '+euro(-r.balance):r.status==='Entwurf'?'In Prüfung':'Ausgeglichen'}</small></span>
        <ChevronRight size={17}/>
      </Button>)}
    </ItemGroup> : <Empty icon={ReceiptText}>{rows.length?'Keine passenden Rechnungen.':
      'Noch keine Rechnungen. Öffnen Sie eine Patientenakte und wählen Sie „'+module.name+'“.'}</Empty>}
    {matching.length>limit && <div className="ledger-pages"><Button variant="outline" isDisabled={!offset} onPress={()=>go(offset/limit-1)}>Zurück</Button>
      {offset+1} – {Math.min(offset+limit,matching.length)} von {matching.length}
      <Button variant="outline" isDisabled={offset+limit>=matching.length} onPress={()=>go(offset/limit+1)}>Weiter</Button></div>}
    {can(me,'core.export.run') && <p className="hint">Der CSV-Export enthält alle zugänglichen Rechnungen mit Stornos und Salden in Cent. Entwürfe und Filter bleiben unberücksichtigt. Datei geschützt ablegen.</p>}
  </>
}
