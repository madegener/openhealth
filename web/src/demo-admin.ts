import type { AccessOverview } from '../../shared/access'
import type { LedgerRow } from '../../shared/billing'
import { asDate, calendarDate, minutes, plusDays } from '../../shared/dates'
import type { ModuleInfo } from '../../shared/modules'
import { maxOverviewDays, type CalendarTotals, type PracticeReport } from '../../shared/practice-overview'
import type { QuotaBoard, QuotaBoardFilter, QuotaBoardItem } from '../../shared/quota-board'
import type { WorkItem } from '../../shared/series'
import type { Patient, User } from '../../shared/types'
import type { practiceData } from './demo-data'
import { practices, type Specialty } from './demo-cases'
import billing from '../../modules/billing/manifest.json'
import family from '../../modules/family-care/manifest.json'
import general from '../../modules/general-practice/manifest.json'
import conversation from '../../modules/gespraech/manifest.json'
import kim from '../../modules/kim/manifest.json'
import naturopathy from '../../modules/naturopathy/manifest.json'
import occupational from '../../modules/occupational-therapy/manifest.json'
import ophthalmology from '../../modules/ophthalmology/manifest.json'
import physio from '../../modules/physiotherapy/manifest.json'
import psycho from '../../modules/psychotherapy/manifest.json'
import remedies from '../../modules/remedies/manifest.json'
import speech from '../../modules/speech-therapy/manifest.json'

type PracticeData = ReturnType<typeof practiceData>
const patientInfo = ({ id, firstName, lastName, birthDate }: Patient) => ({ id, firstName, lastName, birthDate })

export function catalog(specialty: Specialty): ModuleInfo[] {
  const installed = {
    physiotherapie: [physio, remedies],
    psychotherapie: [psycho, conversation],
    hausarztpraxis: [general, family],
  }
  const enabled = new Set([billing.id, kim.id, ...installed[specialty].map(m => m.id)])
  // Use only bundled releases, never imported third-party packages or older version snapshots.
  return [billing, family, general, conversation, kim, naturopathy, occupational, ophthalmology, physio, psycho, remedies, speech]
    .map(manifest => ({ ...manifest, installed: enabled.has(manifest.id), active: enabled.has(manifest.id) } as ModuleInfo))
    .sort((a,b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'de'))
}

export function demoAccess(users: User[]): AccessOverview {
  const rights = [
    ['patients.read', 'Patienten', 'Stammdaten lesen', 'reception'],
    ['patients.write', 'Patienten', 'Stammdaten anlegen und bearbeiten', 'reception'],
    ['calendar.read', 'Kalender', 'Termine lesen', 'reception'],
    ['calendar.manage', 'Kalender', 'Termine verwalten', 'reception'],
    ['records.read', 'Patientenakte', 'Akte lesen', 'practitioner'],
    ['records.write', 'Patientenakte', 'Einträge verfassen', 'practitioner'],
    ['documents.read', 'Patientenakte', 'Dokumente lesen', 'practitioner'],
    ['documents.write', 'Patientenakte', 'Dokumente hinzufügen', 'practitioner'],
    ['users.manage', 'Zugänge', 'Team und Konten verwalten', 'admin'],
    ['roles.manage', 'Zugänge', 'Rollen und Rechte verwalten', 'admin'],
    ['sessions.manage', 'Zugänge', 'Sitzungen des Teams verwalten', 'admin'],
    ['practice.manage', 'Praxis', 'Praxisdaten verwalten', 'admin'],
    ['modules.install', 'Praxis', 'Module installieren und aktivieren', 'admin'],
    ['workflows.manage', 'Praxis', 'Workflows verwalten', 'admin'],
    ['audit.read', 'Praxis', 'Änderungsprotokoll lesen', 'admin'],
  ]
  return {
    managementEnabled: true,
    permissions: rights.map(([key,group,name]) => ({id:'core.'+key, group, name, requires:[]})),
    roles: [['admin','Praxisleitung'], ['practitioner','Behandlung'], ['reception','Empfang']].map(([id,name]) => ({
      id, name, builtIn:true, userCount:users.filter(u => u.roles?.includes(id)).length,
      permissions:rights.filter(([, , ,level]) => id === 'admin' || level === id || (id === 'practitioner' && level === 'reception'))
        .map(([key]) => 'core.' + key),
    })),
  }
}

function invoices(data: PracticeData, specialty: Specialty): LedgerRow[] {
  const price = {physiotherapie: 3850, psychotherapie: 10500, hausarztpraxis: 4620}[specialty]
  return data.patients.slice(0,10).filter(p => p.insurance === 'Privat').map((patient,i) => {
    const visits = data.entries.filter(e => e.patientId === patient.id)
    const date = calendarDate(new Date(visits[i === 0 ? 1 : 0].createdAt))
    const total = price * (i === 0 ? 1 : visits.length)
    const due = plusDays(date, i === 0 ? 10 : 14)
    const paid = [0, Math.round(total / 2), total][i]
    return {
      id: 'invoice-' + i, patient: patientInfo(patient), number: 'RE-' + date.slice(0,4) + '-0' + (182+i),
      date, due, total, paid, balance: total-paid, overdue: paid < total && due < calendarDate(),
      status: !paid ? 'Offen' : paid === total ? 'Bezahlt' : 'Teilbezahlt',
    }
  })
}

function practiceReport(data: PracticeData, ledger: LedgerRow[], query: URLSearchParams): PracticeReport {
  const from = query.get('from')!, to = query.get('to')!
  const count = (asDate(to).getTime() - asDate(from).getTime()) / 86400000 + 1
  if (!(count >= 1 && count <= maxOverviewDays)) throw new Error('Bitte einen gültigen Zeitraum bis 92 Tage wählen.')
  const empty = (): CalendarTotals => ({
    windows:0, occupied:0, bookings:0, cancellations:0, shortNotice:0, refilled:0, partial:0, gaps:0, moved:0,
    releasedMinutes:0, refilledMinutes:0, gapMinutes:0, capacityMinutes:0, occupiedMinutes:0, freeMinutes:0,
  })
  const totals = empty()
  const days = Array.from({length:count}, (_,i) => {
    const date = plusDays(from,i)
    const hours = data.practice.hours[(asDate(date).getUTCDay()+6)%7]
    const bookings = data.appointments.filter(a => a.date === date)
    const daily = empty()
    daily.bookings = daily.occupied = daily.windows = bookings.length
    if (hours.open) {
      daily.capacityMinutes = (minutes(hours.end)-minutes(hours.start)) * data.users.filter(u => u.canTreat).length
      for (const slot of bookings) {
        daily.occupiedMinutes += Math.max(0, Math.min(minutes(slot.end),minutes(hours.end))-Math.max(minutes(slot.start),minutes(hours.start)))
      }
      daily.freeMinutes = daily.capacityMinutes - daily.occupiedMinutes
    }
    for (const key of Object.keys(totals) as (keyof CalendarTotals)[]) totals[key] += daily[key]
    return { date, ...daily }
  })
  const pending = ledger.filter(r => r.balance > 0)
  const late = pending.filter(r => r.overdue)
  const sum = (rows: LedgerRow[]) => rows.reduce((amount,row) => amount + row.balance,0)
  return {
    from, to, generatedAt: new Date().toISOString(), defaults:true, totals, days,
    outstanding: query.get('billing') === billing.id ? {
      moduleId: billing.id, asOf: calendarDate(), count: pending.length, cents: sum(pending),
      overdue: late.length, overdueCents: sum(late), refunds:0, refundCents:0,
    } : undefined,
  }
}

function series(data: PracticeData): WorkItem[] {
  return practices.physiotherapie.cases.map((record,i) => {
    const patient = data.patients[i]
    const visits = data.appointments.filter(a=>a.patientId===patient.id)
    const missing = i % 4 === 1 ? 1 : 0
    return {
      patient: patientInfo(patient), seriesId:visits[0].id, title:'Krankengymnastik · '+record.topic,
      prescribed:visits[0].date, units:6, confirmed:2-missing, missing, planned:visits.length-2,
      undocumented:0, extra:0, status:'Offen',
    }
  })
}

function quotas(data: PracticeData, query: {q?:string, filter?:QuotaBoardFilter, offset?:number, limit?:number}): QuotaBoard {
  const today = calendarDate()
  const items = practices.psychotherapie.cases.map((record,i): QuotaBoardItem => {
    const patient = data.patients[i]
    const date = plusDays(today,-21-i)
    const rootId = patient.id
    const base = {patient:patientInfo(patient), rootId, name:record.topic, date}
    if (i%4 === 3) return {...base, stage:'Beantragt', followUp:plusDays(today,i-3)}
    const approved = i%3 === 0 ? 4 : 12
    return {...base, stage:'Bewilligt', approved, used:2, sessions:2, remaining:approved-2,
      status:'Offen', quotaId:rootId, reviewOn:plusDays(today,5+i), reportDue:false}
  }).filter(x => [x.patient.firstName,x.patient.lastName,x.name].join(' ').toLowerCase().includes(query.q?.trim().toLowerCase() ?? ''))
  const groups = {
    all:items, due:items.filter(i=>i.followUp && i.followUp<=today), today:items.filter(i=>i.followUp===today),
    pending:items.filter(i=>!i.approved), approved:items.filter(i=>i.approved && !i.quotaId), rejected:[],
    low:items.filter(i=>i.remaining!==undefined && i.remaining<=2), open:items.filter(i=>i.status==='Offen'), closed:[], report:[],
  }
  const counts = Object.fromEntries(Object.entries(groups).map(([name,list])=>[name,list.length]))
  const selected = groups[query.filter ?? 'all']
  const offset = query.offset ?? 0
  return { today, clinical:true, items:selected.slice(offset,offset+(query.limit ?? 40)), counts, offset, total:selected.length }
}

type AuditSearch = { patientId?:string, userId?:string, action?:string, from?:string, to?:string, before?:string, limit?:number }

export function demoAdmin(data: PracticeData, specialty: Specialty) {
  const ledger = invoices(data,specialty)
  const cases = practices[specialty].cases.map((record,i) => {
    const patient = patientInfo(data.patients[i])
    const visits = data.appointments.filter(slot => slot.patientId === patient.id)
    const docs = data.documents.filter(doc => doc.patient.id === patient.id)
    return {
      patient, topic:record.topic, progress:record.progress, practitioner:docs[0].author.name,
      documents:docs.map(doc=>({id:doc.id, title:doc.title, source:doc.source, createdAt:doc.createdAt, filename:doc.filename})),
      visit: visits[2],
    }
  })
  const events = data.entries.flatMap((entry,i) => ['chart.entry.created','document.created'].map((action,j) => ({
    action, id: 'demo-' + (i*2+j), patientId:entry.patientId, userId:entry.authorId, userName:entry.authorName,
    createdAt:entry.createdAt, entityId:j ? data.documents[i].id : entry.id,
  }))).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).map((event,i)=>({...event,position:String(i+1)})).reverse()
  return {
    ledger, cases,
    report: (params:URLSearchParams) => practiceReport(data, ledger, params),
    series: () => series(data),
    quotas: (params:object) => quotas(data,params),
    audit(query:AuditSearch) {
      const filtered = events.filter(e => (!query.before || +e.position < +query.before) &&
        (!query.patientId || query.patientId === e.patientId) && (!query.userId || query.userId === e.userId) &&
        (!query.action || query.action === e.action) && (!query.from || query.from <= calendarDate(new Date(e.createdAt))) &&
        (!query.to || query.to >= calendarDate(new Date(e.createdAt))))
      const items = filtered.slice(0,query.limit ?? 50)
      return {items, next:items.length < filtered.length ? items.at(-1)?.position : null}
    },
  }
}

export type DemoCase = ReturnType<typeof demoAdmin>['cases'][number]
