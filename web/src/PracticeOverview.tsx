import { Button } from '@/components/ui/button'
import { Card, SectionHeader } from '@/components/ui/card'
import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'
import { Progress } from '@/components/ui/feedback'
import { Form, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table'
import {useState} from 'react'
import {CalendarRange,Clock3,RefreshCw,Repeat2,Timer} from 'lucide-react'
import {can} from '../../shared/access'
import {canBill,euro} from '../../shared/billing'
import {calendarDate,monday,plusDays} from '../../shared/dates'
import type {ModuleInfo} from '../../shared/modules'
import {maxOverviewDays,type PracticeReport} from '../../shared/practice-overview'
import type {User} from '../../shared/types'
import {ErrorBox,formatTimestamp,Loading,padDate,useQuery} from './common'
import './practice-overview.css'

interface Filter {from:string,to:string,billing:string}
function initial():Filter {
  const from=monday(calendarDate())
  return {from,to:plusDays(from,6),billing:''}
}
function duration(n:number) {
  const h=Math.floor(n/60),m=n%60
  return h ? h+' Std.'+(m?' '+m+' Min.':'') : m+' Min.'
}

export function PracticeOverview({me,modules}:{me:User,modules:ModuleInfo[]}) {
  if(!me.roles?.includes('admin') || me.coverageOnly || me.teamOnly || !can(me,'core.calendar.read') || !can(me,'core.patients.read')) {
    return <ErrorBox message="Nur für die Praxisleitung verfügbar."/>
  }
  const allowed=modules.filter(m=>m.active && m.invoicing && m.permissions.includes('entries:read') && canBill(me,m.id))
  return <OverviewReport allowed={allowed}/>
}

export function OverviewReport({allowed}:{allowed:ModuleInfo[]}) {
  const [values,set]=useState(initial)
  const [applied,show]=useState({filter:values,revision:0})
  const {filter}=applied
  const bill=allowed.find(m=>m.id===filter.billing)
  const changed=values.from!==filter.from || values.to!==filter.to || values.billing!==filter.billing
  return <section className="page practice-overview">
    <div className="overview-wrap">
      <Form className="overview-filters" onSubmit={event=>{
        event.preventDefault()
        show({filter:values,revision:applied.revision+1})
      }}>
        <Label>Von<Input type="date" required value={values.from} onChange={e=>set({...values,from:e.target.value})}/></Label>
        <Label>Bis<Input type="date" required min={values.from} value={values.to} onChange={e=>set({...values,to:e.target.value})}/></Label>
        {allowed.length>0 && <Label>Offene Posten
          <NativeSelect value={values.billing} onChange={e=>set({...values,billing:e.target.value})}>
            <option value="">Ohne Finanzdaten</option>
            {allowed.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
          </NativeSelect>
        </Label>}
        <Button type="submit"><RefreshCw/>{changed?'Anzeigen':'Aktualisieren'}</Button>
        <small>Bis zu {maxOverviewDays} Kalendertage</small>
      </Form>
      {changed ? <p role="status">Bitte Auswahl mit „Anzeigen“ übernehmen.</p> :
        filter.billing && !bill ? <ErrorBox message="Dieser Bereich ist nicht mehr verfügbar."/> :
          <Report key={applied.revision+'-'+bill?.version} filter={filter} name={bill?.name}/>}
    </div>
  </section>
}

function Report({filter,name}:{filter:Filter,name?:string}) {
  const {from,to,billing}=filter
  const params=new URLSearchParams({from,to})
  if(billing) params.set('billing',billing)
  const {data,error}=useQuery<PracticeReport>('/practice/overview?'+params)
  if(!data) return <Loading error={error}/>
  const {totals:t,outstanding:f}=data
  return <>
    <SectionHeader>
      <h2>{padDate(data.from)} – {padDate(data.to)}</h2>
      <small>Berechnet am {formatTimestamp(data.generatedAt)}</small>
    </SectionHeader>
    <div className="overview-metrics">
      <Card as="article">
        <h3><CalendarRange/>Belegte Zeitfenster</h3>
        <b>{t.occupied} von {t.windows}</b>
        <small>{t.bookings} {t.bookings===1?'aktueller Termin':'aktuelle Termine'} · {t.moved} {t.moved===1?'Ersatztermin an einem anderen Tag':'Ersatztermine an anderen Tagen'}</small>
      </Card>
      <Card as="article">
        <h3><Timer/>Absagen</h3>
        <b>{t.cancellations}</b>
        <small>{t.shortNotice} kurzfristig · bis 24 Stunden vor Beginn</small>
      </Card>
      <Card as="article">
        <h3><Repeat2/>Wiederbelegt</h3>
        <b>{t.refilled} vollständig</b>
        <small>{t.partial} teilweise · {t.gaps} ganz frei</small>
      </Card>
      <Card as="article">
        <h3><Clock3/>Freie Behandlungszeit</h3>
        <b>{duration(t.freeMinutes)}</b>
        <small>Rechnerisch frei von insgesamt {duration(t.capacityMinutes)} Öffnungszeit im Team</small>
      </Card>
    </div>
    <Card as="section" className="overview-time">
      <SectionHeader>
        <h3>Zeit aus Absagen</h3>
        <b>{duration(t.gapMinutes)} offen</b>
      </SectionHeader>
      {t.releasedMinutes>0 && <Progress aria-label="Wiederbelegte Minuten" value={t.refilledMinutes} max={t.releasedMinutes}/>}
      <p>{duration(t.refilledMinutes)} von {duration(t.releasedMinutes)} wiederbelegt</p>
    </Card>
    {f && name && <Card as="section" className="overview-finance">
      <h3>Offene Posten · {name}</h3>
      <small>Gesamtbestand am {padDate(f.asOf)}, unabhängig vom Terminzeitraum</small>
      <dl>
        <div><dt>Forderungen ({f.count})</dt><dd>{euro(f.cents)}</dd></div>
        <div><dt>Davon überfällig ({f.overdue})</dt><dd>{euro(f.overdueCents)}</dd></div>
        <div><dt>Erstattungen ({f.refunds})</dt><dd>{euro(f.refundCents)}</dd></div>
      </dl>
      <small>Restbeträge ausgestellter Rechnungen nach Zahlungen. Überfällig ab dem Tag nach dem Zahlungsziel. Erstattungen nach Storno bleiben getrennt.</small>
    </Card>}
    <Disclosure card className="overview-explanation">
      <DisclosureTrigger>Wie werden die Zahlen berechnet?</DisclosureTrigger>
      <p>Der Zeitraum umfasst beide gewählten Tage. Maßgeblich ist der Termintag in Berlin. Kurzfristige Absagen liegen in den letzten 24 Stunden bis einschließlich Terminbeginn. Mehrere Absagen zählen einzeln.</p>
      <p>Je Behandlungsperson und Tag bilden überlappende Absagen ein Zeitfenster. Dazu kommen aktive Termine ohne Ersatzverweis außerhalb dieser Fenster. Vollständig wiederbelegte Fenster und diese zusätzlichen Termine zählen als belegt. Der Raum ist dabei unerheblich.</p>
      <p>Jede belegte Minute im Absagefenster zählt einmal. Ein Teil der Zeit kann frei bleiben. Ein verknüpfter aktiver Ersatz an einem anderen Tag zählt bei der ursprünglichen Absage separat. Aktuelle Termine zählen alle Buchungen ohne Absage am jeweiligen Buchungstag.</p>
      <p>Freie Behandlungszeit ergibt sich aus den aktuell hinterlegten Öffnungszeiten für den jeweiligen Wochentag und allen aktuell einplanbaren Konten ohne Abwesenheit, abzüglich gebuchter Minuten innerhalb dieser Zeiten. Die Rechnung umfasst auch einplanbare Leitungskonten. Sie berücksichtigt weder individuelle Schichten noch Raumkonflikte. Eine Lücke außerhalb der Öffnungszeiten kann deshalb nur unter „Zeit aus Absagen“ erscheinen.</p>
      {data.defaults && <p>Die Praxis verwendet die voreingestellten Öffnungszeiten.</p>}
    </Disclosure>
    <Card className="overview-days" tabIndex={0} role="region" aria-label="Tageswerte">
      <Table>
        <caption>Tageswerte</caption>
        <thead><TableRow>{['Datum','Belegt','Absagen','Kurzfristig','Wiederbelegt','Teilweise','Ganz frei','Anderer Tag','Freie Zeit'].map(n=><TableHead key={n} scope="col">{n}</TableHead>)}</TableRow></thead>
        <tbody>{data.days.map(d=><TableRow key={d.date}>
          <TableHead scope="row">{padDate(d.date)}</TableHead>
          <TableCell>{d.occupied} / {d.windows}</TableCell><TableCell>{d.cancellations}</TableCell><TableCell>{d.shortNotice}</TableCell>
          <TableCell>{d.refilled}</TableCell><TableCell>{d.partial}</TableCell><TableCell>{d.gaps}</TableCell><TableCell>{d.moved}</TableCell><TableCell>{duration(d.freeMinutes)}</TableCell>
        </TableRow>)}</tbody>
      </Table>
    </Card>
  </>
}
