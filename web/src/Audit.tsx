import { useEffect, useState } from 'react'
import { History, RefreshCw, ShieldCheck, UserRoundSearch, X } from 'lucide-react'
import type { PatientSummary, User } from '../../shared/types'
import { api, Empty, err, ErrorBox, formatTimestamp, fullName, Loading, Modal, padDate, useAction, useQuery } from './common'
import { useDirectory, useLookup } from './directory'
import './audit.css'

type Log = {
  id:string, position:string, createdAt:string, userName:string, action:string, patientId:string|null, entityId:string|null
}
type Result = {items:Log[], next:string|null}
type Check = {ok:true,checked:string,digest:string} | {ok:false,checked:string,at:string}
type Filter = {userId?:string,action?:string,from?:string,to?:string,patientId?:string}
type Page = {filter:Filter, before?:string, back:string[]}

const labels: Record<string,string> = {
  'module.waiting.viewed':'Nachrücken geprüft','module.reservations.viewed':'Belegung geöffnet',
  'confidential.received':'Vertrauliches Dokument in Quarantäne','confidential.blocked':'Vertrauliche Datei gesperrt',
  'confidential.created':'Vertrauliches Dokument freigegeben','confidential.rejected':'Vertrauliche Datei zurückgewiesen',
  'confidential.previewed':'Vertrauliche Vorschau geöffnet','confidential.downloaded':'Vertrauliches Dokument heruntergeladen',
  'confidential.history.viewed':'Vertraulichen Prüfverlauf geöffnet','confidential.matched':'Vertraulichen Suchtreffer angezeigt',
  'confidential.reassigned.from':'Vertrauliches Dokument aus Akte entfernt','confidential.reassigned.to':'Vertrauliches Dokument neu zugeordnet',
  'confidential.ocr.requested':'Vertrauliche Texterkennung angefordert','confidential.ocr.viewed':'Vertrauliche Seite eingesehen',
  'search.viewed':'Aktensuche ausgeführt','search.matched':'Suchtreffer angezeigt',
  'document.ocr.requested':'Texterkennung angefordert','document.ocr.viewed':'Erkannte Seite eingesehen',
  'pilot.create':'Pilotplan erstellt','pilot.plan':'Pilotumfang bearbeitet','pilot.register':'Pilotnachweis erfasst',
  'pilot.viewed':'Pilotplan geöffnet','pilot.report':'Pilotbericht ausgegeben','pilot.start':'Pilotsimulation begonnen',
  'pilot.daily':'Tagesabgleich erfasst','pilot.backup':'Sicherungsstand erfasst','pilot.stop':'Pilotsimulation angehalten',
  'pilot.attest':'Abschlussprüfung dokumentiert','pilot.resume':'Pilotsimulation fortgesetzt','pilot.close':'Pilotsimulation beendet',
  'import.previewed':'Datenübernahme geprüft','import.committed':'Daten übernommen','import.repeated':'Wiederholungsimport geprüft',
  'desk.updated':'Arbeitsbereich gespeichert','task.handed_over':'Aufgabe übergeben',
  'exit.started':'Datenexport begonnen','exit.inventory':'Bestand für Ausstieg geprüft','exit.exported':'Vollständigen Datenbestand ausgegeben',
  'rehearsal.created':'Generalprobe begonnen','rehearsal.updated':'Generalprobe bearbeitet',
  'rehearsal.report':'Prüfprotokoll ausgegeben','rehearsal.viewed':'Generalprobe geöffnet',
  'audit.viewed':'Protokoll eingesehen','audit.verified':'Protokoll geprüft','audit.mismatch':'Abweichung im Protokoll festgestellt',
  'team.restricted':'Auf Behandlungsteam beschränkt','team.unrestricted':'Praxisweit freigegeben',
  'team.assigned':'Behandlung zugeordnet','team.removed':'Zuordnung entfernt','team.viewed':'Zuordnungen eingesehen',
  'exception.granted':'Ausnahmezugriff gewährt','exception.revoked':'Ausnahmezugriff entzogen',
  'exception.reviewed':'Ausnahmezugriff nachgeprüft','patient.duplicate.confirmed':'Mögliche Dublette bestätigt',
  'patient.linked':'Patientenakten verknüpft','patient.unlinked':'Aktenverknüpfung aufgehoben',
  'patient.links.viewed':'Aktenverknüpfungen angesehen',
  'chart.export.reviewed':'Aktenausgabe geprüft','chart.export.partial':'Gekürzte Kopie erstellt',
  'document.intake.checked':'Dokumenteneingang geprüft', 'confidential.intake.checked':'Vertraulichen Eingang geprüft',
  'document.received':'Dokument in Quarantäne','document.blocked':'Dateiprüfung gescheitert',
  'document.rejected':'Dokument zurückgewiesen','document.previewed':'Dokumentvorschau geöffnet',
  'document.history.viewed':'Dokumentverlauf geöffnet','document.reassigned.from':'Dokument aus Akte entfernt',
  'document.reassigned.to':'Dokument neu zugeordnet',
  'coverage.restricted':'Vertretungszugang eingerichtet','coverage.unrestricted':'Vertretungsbeschränkung aufgehoben',
  'coverage.granted':'Vertretung freigegeben','coverage.revoked':'Vertretung entzogen',
  'role.created':'Rolle erstellt', 'role.updated':'Rolle geändert', 'role.deleted':'Rolle gelöscht',
  'user.provisioned':'Keycloak-Konto erstellt', 'user.sync_failed':'Kontoabgleich fehlgeschlagen',
  'user.password_reset':'Startkennwort erneuert', 'user.logout':'Alle Sitzungen beendet',
  'session.terminated':'Sitzung beendet', 'practice.updated':'Praxisdaten geändert',
  'rule.created':'Regel erstellt','rule.updated':'Regel geändert','rule.deleted':'Regel gelöscht',
  'task.completed':'Aufgabe erledigt','task.reopened':'Aufgabe wieder geöffnet',
  'ai.report.requested':'Berichtspassage angefordert', 'ai.report.viewed':'Berichtspassage angezeigt',
  'ai.session.requested':'Sitzungsprotokoll angefordert', 'ai.session.viewed':'Protokollvorschlag eingesehen',
  'ai.session.accepted':'Protokollabschnitt zur Übernahme geprüft',
  'kim.viewed':'KIM-Testpostfach geöffnet', 'kim.sources':'Berichtsquellen eingesehen', 'kim.reviewed':'Testbrief geprüft',
  'kim.approved':'Testbrief freigegeben', 'kim.sent':'Testbrief ausgegeben oder lokal zugestellt', 'kim.received':'Testbrief empfangen',
  'kim.duplicate':'Doppelten Testbrief erkannt', 'kim.conflict':'Abweichenden Testbrief erkannt',
  'kim.receipt':'Technische Quittung erstellt', 'kim.reconciled':'Zustellung abgeglichen', 'kim.filed':'Testbrief abgelegt',
  'video.enabled':'Videotest aktiviert', 'video.disabled':'Videotest abgeschaltet', 'video.invited':'Videoeinladung erstellt',
  'video.admitted':'Videogast zugelassen', 'video.paused':'Videoverbindung unterbrochen', 'video.revoked':'Videoeinladung gesperrt',
  'video.callback':'Rückruf vereinbart', 'video.reschedule':'Ersatztermin vorgesehen', 'video.completed':'Videotermin abgeschlossen',
  'ai.report.accepted':'Berichtspassage in Entwurf übernommen', 'speech.exercises.withdrawn':'Übungsauskunft zurückgezogen',
  'ai.draft.requested':'KI-Entwurf angefordert','ai.transcription.requested':'Transkription angefordert',
  'document.created':'Dokument freigegeben', 'document.downloaded':'Dokument heruntergeladen','documents.viewed':'Dokumente geöffnet',
  'patient.exported.fhir':'FHIR-Export', 'patient.exported.gdt':'GDT-Export', 'module.exported':'Formular exportiert',
  'recovery.reviewed':'Wiederanlauf geprüft', 'recovery.blocked':'Konto beim Wiederanlauf gesperrt',
  'user.created':'Konto angelegt', 'user.updated':'Konto geändert', 'user.linked':'Keycloak-Konto verknüpft',
  'session.login':'Anmeldung', 'session.logout':'Abmeldung',
  'session.locked':'Arbeitsplatz gesperrt', 'session.revoked':'Sitzung durch Keycloak beendet',
  'patient.created':'Patient angelegt', 'patient.updated':'Stammdaten geändert',
  'chart.viewed':'Akte geöffnet', 'chart.entry.created':'Akteneintrag erstellt',
  'amendments.viewed':'Änderungen geöffnet', 'amendment.correction':'Berichtigung erfasst',
  'amendment.addendum':'Nachtrag erfasst', 'chart.exported':'Aktenkopie erstellt',
  'appointment.created':'Termin erstellt', 'appointment.updated':'Termin geändert', 'appointment.deleted':'Termin gelöscht',
  'appointment.cancelled':'Termin abgesagt', 'absence.created':'Abwesenheit eingetragen','absence.removed':'Abwesenheit entfernt',
  'waitlist.call.later':'Warteliste · Erneuter Rückruf','waitlist.call.missed':'Warteliste · Nicht erreicht',
  'waitlist.call.declined':'Warteliste · Platz abgelehnt','waitlist.call.accepted':'Warteliste · Platz zugesagt',
  'waitlist.added':'Terminwunsch erfasst','waitlist.removed':'Terminwunsch entfernt','waitlist.booked':'Terminwunsch gebucht',
  'series.viewed':'Behandlungsserien geöffnet','series.schedule.viewed':'Serienplanung geöffnet',
  'series.worklist.viewed':'Serienübersicht geöffnet','module.upgraded':'Modul aktualisiert',
  'appointment.documented':'Termin dokumentiert',
  'module.installed':'Modul installiert', 'module.activated':'Modul aktiviert', 'module.deactivated':'Modul deaktiviert',
  'module.archive.viewed':'Modularchiv geöffnet','module.imported':'Modul offline importiert',
  'speech.exercises.released':'Übungsauskunft freigegeben', 'speech.exercises.printed':'Freigegebene Übungen ausgegeben',
  'practice.overview.viewed':'Praxisübersicht gelesen','billing.overview.viewed':'Offene Posten in Praxisübersicht gelesen',
  'portal.move.offer':'Umbuchung vorgeschlagen','portal.move.withdraw':'Umbuchungsvorschlag zurückgezogen',
  'portal.move.agreed':'Zustimmung zur Umbuchung eingegangen','portal.move.rejected':'Umbuchung abgelehnt',
  'portal.move.commit':'Bestätigten Termin umgebucht',
  'portal.published':'Zeitfenster freigegeben','portal.closed':'Zeitfenster geschlossen','portal.phone':'Telefonanfrage erfasst',
  'portal.counter':'Gegenvorschlag erstellt','portal.declined':'Terminanfrage abgelehnt','portal.responded':'Terminvorschlag beantwortet','portal.booked':'Terminanfrage bestätigt',
  'exercises.viewed':'Planfreigaben eingesehen','exercises.released':'Übungsplan freigegeben','exercises.printed':'Übungsplan zum Druck abgerufen',
  'exercises.withdrawn':'Planfreigabe zurückgenommen','exercises.feedback':'Rückmeldung erfasst','exercises.answered':'Frage zum Plan beantwortet',
  'exercises.portal.viewed':'Freigegebenen Plan abgerufen','exercises.portal.feedback':'Rückmeldung zum Übungsplan eingegangen',
  'voice.previewed':'Sprachaktion geprüft','voice.cancelled':'Sprachaktion verworfen','voice.task.created':'Aufgabe per Sprache erstellt',
  'voice.plan.viewed':'Plan per Sprache abgerufen','voice.tasks.viewed':'Sprachaufgaben eingesehen',
  'proxy.created':'Freigabe für Bezugsperson erstellt','proxy.withdrawn':'Freigabe für Bezugsperson beendet',
  'proxy.viewed':'Bezugsperson hat Freigabe abgerufen','proxy.denied':'Zugriff der Bezugsperson verweigert',
  'planning.compared':'Wochenpläne verglichen','planning.prepared':'Arbeitsvorschlag erstellt','planning.callback':'Rückrufaufgabe bestätigt',
  'marketplace.synced':'Verzeichnis aktualisiert','marketplace.paused':'Verzeichnis pausiert',
  'marketplace.reconciled':'Sperrliste abgeglichen','marketplace.installed':'Marktplatzmodul installiert',
  'marketplace.downloaded':'Paket vom Marktplatz übernommen',
  'maintenance.saved':'Wartungsstand festgehalten','maintenance.exported':'Diagnosepaket freigegeben',
  'devices.received':'Messung eingestellt','devices.reviewed':'Geräteeingang geöffnet','devices.approved':'Messung bestätigt',
  'visits.listed':'Tagesroute eingesehen','visits.travel':'Wegezeit geändert','visits.prepared':'Hausbesuch vorbereitet',
  'visits.reviewed':'Hausbesuch abgeglichen','visits.rebased':'Hausbesuch erneut geprüft','visits.applied':'Hausbesuch übernommen','visits.discarded':'Besuchsentwurf verworfen',
  'handover.viewed':'Berichtsübergaben eingesehen','handover.reviewed':'Berichtsübergabe geprüft','handover.exported':'Übergabedatei erstellt',
  'handover.received':'Berichtsnachricht übernommen','handover.repeated':'Doppelte Übergabe erkannt',
  'portfolio.viewed':'Unterlagen für die Mappe eingesehen','portfolio.reviewed':'Mappenkopie geprüft',
  'portfolio.issued':'Signierte Mappenkopie erstellt',
  'network.viewed':'Terminfragen eingesehen','network.invited':'Einladung zur Terminfrage erstellt',
  'network.withdrawn':'Einladung zur Terminfrage widerrufen','network.imported':'Terminfrage aus Datei empfangen',
  'network.received':'Terminfrage im Portal empfangen','network.retrieved':'Beleg zur Terminfrage erneut abgerufen',
  'network.answered':'Terminfrage beantwortet','network.downloaded':'Beleg zur Terminfrage ausgegeben',
  'network.recorded':'Gesprächsnotiz zur Terminfrage dokumentiert',
  'tablet.issued':'Aufnahmebogen übergeben','tablet.reviewed':'Aufnahmebogen geprüft','tablet.applied':'Kontaktdaten vom Tablet übernommen',
  'profile.exported':'Praxisprofil exportiert', 'profile.imported':'Praxisprofil übernommen',
  'module.community':'Community-Signatur geprüft',
  'today.viewed':'Tagesübersicht geöffnet', 'today.opened':'Vorgang aus Tagesübersicht geöffnet',
  'module.draft.viewed':'Modulentwurf geprüft', 'module.draft.saved':'Modulentwurf gespeichert',
  'module.draft.discarded':'Modulentwurf verworfen', 'module.draft.completed':'Modulentwurf übernommen',
  'quota.board.viewed':'Kontingentliste geöffnet', 'quota.board.clinical.viewed':'Klinische Kontingentliste geöffnet',
  'module.entry.created':'Moduleintrag erstellt', 'module.entries.viewed':'Moduleinträge geöffnet',
  'blueprint.requested':'Formular- oder Regelentwurf angefordert',
  'remedies.viewed':'Heilmittelprüfung geöffnet','remedies.release':'Prüffassung freigegeben',
  'remedies.download':'Heilmittel-Testdatei ausgegeben','remedies.withdraw':'Prüffassung zurückgezogen',
  'remedies.feedback':'Testrückmeldung erfasst',
  'billing.viewed':'Privatabrechnung geöffnet','billing.drafted':'Rechnungsentwurf gespeichert',
  'billing.discarded':'Rechnungsentwurf verworfen','billing.issued':'Rechnung ausgestellt',
  'billing.cancelled':'Stornorechnung erstellt','billing.paid':'Zahlung gebucht',
  'billing.refunded':'Erstattung gebucht','billing.corrected':'Buchung korrigiert',
  'billing.printed':'Abrechnungsbeleg abgerufen','billing.exported':'Rechnungsausgang exportiert',
  'billing.listed':'Rechnungsübersicht geöffnet',
}

const actions = Object.entries(labels).sort((a,b)=>a[1].localeCompare(b[1],'de'))
const first = (filter:Filter):Page => ({filter,back:[]})
const person = (p:PatientSummary)=>fullName(p)+' · '+padDate(p.birthDate)

function PickPatient({select,close}:{select:(p:PatientSummary)=>void,close:()=>void}) {
  const [query,search] = useState('')
  const {data,error} = useDirectory(query,0,10)
  return <Modal title="Protokoll nach Patient filtern" onClose={close}>
    <input type="search" data-focus autoComplete="off" placeholder="Name oder Geburtsdatum"
      aria-label="Patient suchen" value={query} onChange={event=>search(event.target.value)}/>
    {!data ? <Loading error={error}/> : <div className="audit-choices">
      {data.items.map(p=><button type="button" className="btn" key={p.id} onClick={()=>select(p)}>{person(p)}</button>)}
      <small>{data.total>10 ? 'Die ersten 10 Treffer. Suche verfeinern.' : !data.total ? 'Keine Treffer' : ''}</small>
    </div>}
  </Modal>
}

function CheckLog() {
  const check = useAction()
  const [result,display] = useState<Check>()
  return <>
    <button className="btn" disabled={check.busy} onClick={()=>check.run(async()=>{
      display(undefined)
      display(await api<Check>('/audit/check','POST',{}))
    })}><ShieldCheck/>{check.busy ? 'Prüfung läuft …' : 'Integrität prüfen'}</button>
    <ErrorBox message={check.error}/>
    {result && (result.ok ?
      <details className="audit-result">
        <summary>Prüfung ohne Abweichung · {result.checked} Ereignisse</summary>
        <small>Prüfwert bis Position {result.checked} · <code>{result.digest}</code></small>
      </details> :
      <p className="error" role="alert">Abweichung ab Position {result.at}. Bitte die Praxisleitung informieren und das Protokoll mit einer gesicherten Kopie vergleichen.</p>)}
  </>
}

export function Audit({directory, demo = false}:{directory:boolean, demo?:boolean}) {
  const {data:team,error:teamError} = useQuery<User[]>('/users')
  const [page,go] = useState<Page>(()=>first({}))
  const [patient,pick] = useState<PatientSummary>()
  const [choosing,open] = useState(false)
  const [response,show] = useState<{page:Page,data?:Result,error?:string}>()
  useEffect(()=>{
    const controller = new AbortController()
    const {signal} = controller
    api<Result>('/audit/search','POST',{...page.filter,limit:50,before:page.before},signal)
      .then(data=>{if (!signal.aborted) show({page,data})})
      .catch(e=>{if (!signal.aborted) show({page,error:err(e)})})
    return ()=>controller.abort()
  },[page])
  const result = response?.page===page ? response : undefined
  const data = result?.data
  const {data:patients,error} = useLookup(directory && data ? data.items.flatMap(e=>e.patientId?[e.patientId]:[]) : [])
  function select(p?:PatientSummary) {
    pick(p)
    open(false)
    go(first({...page.filter,patientId:p?.id}))
  }
  function filter(key:keyof Filter,value:string) {
    go(first({...page.filter,[key]:value || undefined}))
  }
  return <div className="page audit-page">
    <div className="section-head">
      <div className="grow"><h2>Änderungen und Zugriffe</h2><small>Alle Zeiten in Berlin · {demo ? 'Fiktive Ereignisse' : 'Jede Einsicht wird protokolliert.'}</small></div>
      <button className="btn square" title="Aktualisieren" aria-label="Aktualisieren" onClick={()=>go(first(page.filter))}><RefreshCw/></button>
      {!demo && <CheckLog/>}
    </div>
    <div className="audit-filters">
      <label>Ereignis<select value={page.filter.action ?? ''} onChange={e=>filter('action',e.target.value)}>
        <option value="">Alle Ereignisse</option>
        {actions.map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Teammitglied<select value={page.filter.userId ?? ''} onChange={e=>filter('userId',e.target.value)}>
        <option value="">Alle Personen</option>
        {team?.map(u=><option key={u.id} value={u.id}>{u.name}{u.active?'':' (inaktiv)'}</option>)}
      </select></label>
      <label>Von<input type="date" min="0001-01-01" max="9999-12-31" value={page.filter.from ?? ''} onChange={e=>filter('from',e.target.value)}/></label>
      <label>Bis<input type="date" min="0001-01-01" max="9999-12-31" value={page.filter.to ?? ''} onChange={e=>filter('to',e.target.value)}/></label>
    </div>
    <div className="audit-tools">
      {directory && <button className={'btn'+(patient?' filtered':'')} onClick={()=>open(true)}>
        <UserRoundSearch/>{patient ? person(patient) : 'Patient auswählen'}
      </button>}
      {patient && <button className="icon" aria-label="Patientenfilter entfernen" onClick={()=>select()}><X/></button>}
      {Object.values(page.filter).some(Boolean) && <button className="link" onClick={()=>{pick(undefined);go(first({}))}}>Filter zurücksetzen</button>}
    </div>
    <ErrorBox message={teamError || error}/>
    {choosing && <PickPatient select={select} close={()=>open(false)}/>}
    {!data ? <Loading error={result?.error}/> : !data.items.length ? <Empty icon={History}>Keine passenden Ereignisse</Empty> : <>
      <div className="list">
        <div className="table-row log heading"><span>Zeitpunkt</span><span>Teammitglied</span><span>Ereignis</span><span>Bezug</span></div>
        {data.items.map(entry=>{
          const p = patients?.find(p=>p.id===entry.patientId)
          return <details key={entry.id} className="audit-item">
            <summary className="table-row log"><small>{formatTimestamp(entry.createdAt)}</small><span>{entry.userName}</span>
              <b>{labels[entry.action] ?? entry.action}</b>
              <span>{entry.patientId ? p ? person(p) : 'Patient' : entry.action.startsWith('module.') ? entry.entityId : '–'}</span>
            </summary>
            <small>Position {entry.position} · Ereignis {entry.id} · {entry.action}{entry.entityId ? ' · Objekt '+entry.entityId : ''}</small>
          </details>
        })}
      </div>
      <nav className="directory-pages" aria-label="Protokollseiten">
        <button className="btn" disabled={!page.back.length} onClick={()=>go({...page,before:page.back.at(-1),back:page.back.slice(0,-1)})}>Zurück</button>
        <small aria-live="polite">Seite {page.back.length+1} · {data.items.length} Ereignisse</small>
        <button className="btn" disabled={!data.next} onClick={()=>{
          const anchor = page.before ?? String(BigInt(data.items[0].position)+1n)
          if (data.next) go({...page,before:data.next,back:[...page.back,anchor]})
        }}>Weiter</button>
      </nav>
    </>}
  </div>
}
