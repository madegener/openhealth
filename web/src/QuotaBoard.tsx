import { Badge } from '@/components/ui/badge'
import { Button, Toggle } from '@/components/ui/button'
import { Label } from '@/components/ui/field'
import { ItemGroup } from '@/components/ui/item'
import { NativeSelect } from '@/components/ui/native-select'
import { Pagination } from '@/components/ui/navigation'
import { SearchInput } from '@/components/ui/search-input'
import {useEffect,useState} from 'react'
import { CalendarClock, ChevronLeft, ChevronRight, ClipboardList, LockKeyhole, RefreshCw } from 'lucide-react'
import type {ModuleInfo} from '../../shared/modules'
import {quotaAdminFilters,quotaClinicalFilters,quotaLowThreshold,type QuotaBoard as Board,type QuotaBoardItem,type QuotaBoardFilter} from '../../shared/quota-board'
import {api,Avatar,Empty,err,fullName,Loading,padDate} from './common'
import './quota-board.css'

const filters:Record<QuotaBoardFilter,string>={
  all:'Alle',due:'Fällig',today:'Heute',pending:'Antrag offen',approved:import.meta.env?.MODE==='public-demo'?'Bewilligt ohne Serie':'Serie anlegen',rejected:'Abgelehnt',
  low:'Wenig Rest',open:'Laufend',closed:'Beendet',report:'Bericht fehlt',
}
const limit=30
type Props={modules:ModuleInfo[],open:(moduleId:string,id:string,rootId:string)=>void}

export function QuotaBoard({modules,open}:Props) {
  const [picked,select]=useState('')
  const module=modules.find(m=>m.id===picked) ?? modules[0]
  return <section className="page qb-page">
    <div className="qb-wrap">
      {modules.length>1 && <Label className="qb-select">Fachmodul
        <NativeSelect value={module.id} onChange={e=>select(e.target.value)}>
          {modules.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
        </NativeSelect></Label>}
      <Cases module={module} key={module.id+'@'+module.version} open={open}/>
    </div>
  </section>
}

function Cases({module,open}:{module:ModuleInfo,open:Props['open']}) {
  const [filter,choose]=useState<QuotaBoardFilter>('all')
  const [q,search]=useState('')
  const [offset,move]=useState(0)
  const [revision,reload]=useState(0)
  const [response,set]=useState<{key:string,board?:Board,error?:string}>()
  const key=JSON.stringify([q,filter,offset,revision])
  useEffect(()=>{
    const request=new AbortController()
    const timer=setTimeout(()=>{
      api<Board>('/modules/'+module.id+'/quota-board/search','POST',{filter,offset,limit,q},request.signal)
        .then(board=>{if(!request.signal.aborted) set({key,board})})
        .catch(e=>{if(!request.signal.aborted) set({key,error:err(e)})})
    },q?240:0)
    return ()=>{clearTimeout(timer);request.abort()}
  },[module.id,filter,offset,q,key])
  const data=response?.key===key ? response.board:undefined
  const allowed=response?.board?.clinical?[...quotaAdminFilters,...quotaClinicalFilters]:quotaAdminFilters
  return <>
    <div className="qb-bar">
      <div><h2>{module.name}</h2><p>Anträge, Kontingente und Wiedervorlagen</p></div>
      <SearchInput aria-label="Kontingente durchsuchen" autoComplete="off" maxLength={100}
          placeholder="Name oder Verfahren …" value={q} onChange={event=>{move(0);search(event.target.value)}}/>
      <Button variant="outline" onPress={()=>reload(n=>n+1)}><RefreshCw/>Aktualisieren</Button>
    </div>
    <div className="qb-filters" role="group" aria-label="Kontingente filtern">
      {allowed.map(code=><Toggle variant="plain" key={code} isSelected={filter===code} onPress={()=>{choose(code);move(0)}}>
        {filters[code]} <span>{data?.counts[code] ?? '…'}</span></Toggle>)}
    </div>
    {!data ? <Loading error={response?.key===key?response.error:undefined}/> : <>
      <div className="qb-caption">
        <span role="status">{data.total===1?'1 Vorgang':data.total+' Vorgänge'} · {padDate(data.today)}</span>
        {data.clinical ? <span>Wenig Rest · höchstens {quotaLowThreshold} Einheiten in offenen Serien</span> :
          <span><LockKeyhole size={14}/>Verwaltungsansicht · Prüftermine laut Bewilligung, unabhängig vom Verlauf</span>}
      </div>
      {data.items.length ? <ItemGroup>
        <div className="qb-row qb-header" aria-hidden="true">
          <span>Person</span><span>Verfahren</span><span>Stand</span><span>Einheiten</span><span>Nächste Prüfung</span>
        </div>
        {data.items.map(item=><Row key={item.rootId} item={item} today={data.today} open={()=>open(module.id,item.patient.id,item.rootId)}/>)}
      </ItemGroup> : <Empty icon={ClipboardList}>{filter==='all' && !q && !offset ?
        'Noch keine Anträge oder Serien. Zum Anlegen die Patientenakte öffnen und „'+module.name+'“ wählen.' :
        'Keine Vorgänge für diese Auswahl.'}</Empty>}
      {(offset>0 || data.total>limit) && <Pagination aria-label="Kontingentliste">
        <Button variant="outline" isDisabled={!offset} onPress={()=>move(Math.max(0,offset-limit))}><ChevronLeft/>Zurück</Button>
        <span>Seite {1+offset/limit} von {Math.max(1,Math.ceil(data.total/limit))}</span>
        <Button variant="outline" isDisabled={offset+limit>=data.total} onPress={()=>move(offset+limit)}>Weiter<ChevronRight/></Button>
      </Pagination>}
    </>}
  </>
}

function Row({item:x,today,open}:{item:QuotaBoardItem,today:string,open:()=>void}) {
  const day=x.followUp ?? x.reviewOn
  const low=x.status==='Offen' && x.remaining!==undefined && x.remaining<=quotaLowThreshold
  return <Button variant="plain" className="qb-row qb-entry" onPress={open}>
    <span className="name"><Avatar name={fullName(x.patient)}/><span><b>{fullName(x.patient)}</b><small>{padDate(x.patient.birthDate)}</small></span></span>
    <span>{x.name}<small>{x.rootId.slice(0,8)} · {padDate(x.date)}</small></span>
    <span><Badge className={x.stage==='Abgelehnt' || x.status==='Abgebrochen'?'orange':x.status==='Offen'?'green':'blue'}>
      {x.status==='Offen'?'Laufend':x.status ?? x.stage}
    </Badge>{x.reportDue && <small className="qb-notice">Bericht fehlt</small>}
      {x.stage==='Bewilligt' && !x.quotaId && <small>Serie anlegen</small>}</span>
    <span>{x.approved===undefined?'–':x.used===undefined?x.approved+' bewilligt':<>
      <b>{x.used} von {x.approved}</b><small className={low?'qb-notice':''}>{x.remaining} übrig · {x.sessions===1?'1 Sitzung':x.sessions+' Sitzungen'}</small>
    </>}</span>
    <span className={day && day<=today?'qb-notice':''}>{day?<><CalendarClock size={15}/>{padDate(day)}
      <small>{day<today?'Überfällig':day===today?'Heute':x.followUp?'Wiedervorlage':'Kontingent prüfen'}</small></>:'–'}</span>
    <ChevronRight className="qb-chevron" size={16}/>
  </Button>
}
