import { cookies } from 'next/headers'
import { ArrowRight, BarChart3, Download, LockKeyhole, LogOut, MessagesSquare, Users } from 'lucide-react'
import { adminPath, configured, cookieName, readEntries, type Entry } from '@/server/survey-admin'
import { contactList, distribution, featureCounts, groups, practiceResponses, selectionCounts } from '@/server/survey-report'
import { questions } from '@/content/survey'
import styles from './admin.module.css'

export const metadata = { title: 'Projektumfrage · OpenHealth Admin', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

const tabs = [
  ['statistik', 'Statistik', BarChart3],
  ['kontakte', 'Kontakte', Users],
  ['antworten', 'Antworten', MessagesSquare],
] as const
const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' })
const session = adminPath + 'session/'

function Login({ error }: { error: string | string[] | undefined }) {
  return <section className={styles.login}>
    <div className={styles.panel}>
      <LockKeyhole size={32} color="var(--blue)" />
      <div className="eyebrow">OpenHealth · Administration</div>
      <h1>Projektumfrage</h1>
      {configured() ? <>
        <p>Melde dich an, um die Antworten und Kontakte einzusehen.</p>
        <form action={session} method="post">
          <label htmlFor="password">Adminpasswort</label>
          <input id="password" type="password" autoComplete="current-password" name="password" required />
          {error && <p role="alert">{error === 'pause' ? 'Zu viele Versuche. Bitte warte eine Minute.' : 'Anmeldung fehlgeschlagen. Prüfe dein Passwort.'}</p>}
          <button className="btn btn-blue">Anmelden <ArrowRight size={18} /></button>
        </form>
      </> : <p>Der Adminzugang ist noch nicht eingerichtet.</p>}
    </div>
  </section>
}

function Chart({ title, items, total, note }: {
  title: string; items: { label: string; count: number }[]; total: number; note?: string
}) {
  return <section className={styles.panel}>
    <h2>{title}</h2>
    {note && <p>{note}</p>}
    <ul className={styles.bars}>
      {items.map(({ label, count }) => {
        const percent = total ? count * 100 / total : 0
        return <li key={label}>
          <div><span>{label}</span><strong>{count} <small>({Math.round(percent)} %)</small></strong></div>
          <div aria-hidden className={styles.track}><span style={{ width: percent + '%' }} /></div>
        </li>
      })}
    </ul>
  </section>
}

function Stats({ entries, contacts }: { entries: Entry[]; contacts: number }) {
  const total = entries.length
  const practice = practiceResponses(entries)
  const current = entries.filter(row => row.perspectives !== undefined)
  const cooperative = distribution(entries, 'cooperative')
  const tests = distribution(entries, 'testing')
  const stats = [
    ['Antworten', total, '?ansicht=antworten'],
    ['Kontakte', contacts, '?ansicht=kontakte'],
    ['Testinteresse (Ja)', tests[0].count, '#test'],
    ['Gründung oder Beitritt', cooperative[0].count + cooperative[1].count, '#genossenschaft'],
  ] as const
  return <>
    <div className={styles.kpis}>{stats.map(([label, count, url]) =>
      <a key={label} href={url}><span>{label}</span><strong>{count}</strong></a>)}</div>
    {total === 0 ? <div className={styles.panel}>
      <h2>Noch keine Antworten</h2><p>Die Auswertung erscheint hier nach der ersten Teilnahme.</p>
      <a className="text-link" href="/umfrage/">Zur Umfrage <ArrowRight /></a>
    </div> : <>
      <p className={styles.note}>Die Prozentwerte beziehen sich jeweils auf die Personen, denen die Frage gestellt wurde. Kontakte werden pro E-Mail-Adresse einmal gezählt.</p>
      <div className={styles.grid}>
        <div className={styles.column}>
          {current.length > 0 && <Chart title="Perspektiven" items={selectionCounts(current, 'perspectives')} total={current.length}
            note={`Mehrfachauswahl · ${current.length} Teilnahmen seit Einführung der Frage.`} />}
          <div id="genossenschaft">
            <Chart title="Interesse an der Genossenschaft" items={cooperative} total={total} />
          </div>
          <div id="test"><Chart title="Testinstallation begleiten" items={tests} total={total} /></div>
          <Chart title="Nutzen von OpenHealth" items={distribution(entries, 'need')} total={total} />
        </div>
        <div className={styles.column}>
          {current.length > 0 && <Chart title="Interesse an Mitarbeit" items={selectionCounts(current, 'contributions')} total={current.length}
            note={`Mehrfachauswahl · ${current.length} Teilnahmen seit Einführung der Frage.`} />}
          {practice.length > 0 && <>
            <Chart title="Unverzichtbare Funktionen" items={featureCounts(practice)} total={practice.length} note={`Praxisfragen · n = ${practice.length} · Bis zu fünf Nennungen pro Antwort.`} />
            <Chart title="Monatliche Softwarekosten" items={distribution(practice, 'cost')} total={practice.length} note={`Praxisfragen · n = ${practice.length}`} />
            <Chart title="Hosting, Wartung oder Support bezahlen" items={distribution(practice, 'services')} total={practice.length} note={`Praxisfragen · n = ${practice.length}`} />
          </>}
        </div>
      </div>
    </>}
  </>
}

function Contacts({ rows }: { rows: Entry[] }) {
  return <div className={styles.table}>
    <table><thead><tr><th>Kontakt und Hintergrund</th><th>Mitarbeit</th><th>Test</th><th>Genossenschaft</th><th>Eingang</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.email}>
        <td><a href={'mailto:' + encodeURIComponent(row.email).replace('%40', '@')}>{row.email}</a>
          {!!row.perspectives?.length && <p>{row.perspectives.join(', ')}</p>}
          {row.role && <p>{row.role}</p>}</td>
        <td>{row.contributions?.join(', ') || '–'}</td>
        <td>{row.testing || '–'}</td>
        <td>{row.cooperative || '–'}</td>
        <td>{date.format(row.created)}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

function Feedback({ rows }: { rows: Entry[] }) {
  return rows.map((row, i) => <details key={i} className={styles.entry}>
    <summary><span>{[row.perspectives?.join(', '), row.role, row.software].filter(Boolean).join(' · ') || 'Rückmeldung'}</span>
      <time dateTime={new Date(row.created).toISOString()}>{date.format(row.created)}</time>
    </summary>
    <dl>{(Object.keys(questions) as (keyof typeof questions)[]).map(key => {
      const value = row[key]
      return !!value?.length && <div key={key}>
        <dt>{questions[key]}</dt><dd>{Array.isArray(value) ? value.join(', ') : value}</dd>
      </div>
    })}</dl>
  </details>)
}

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const entries = readEntries((await cookies()).get(cookieName)?.value)
  if (!entries) return <Login error={params.fehler} />

  const tab = tabs.find(([key]) => params.ansicht === key)?.[0] ?? 'statistik'
  const isContacts = tab === 'kontakte'
  const group = groups.find(([id]) => params.gruppe === id)?.[0] ?? 'alle'
  const contacts = contactList(entries, isContacts ? group : 'alle')
  const rows = isContacts ? contacts : entries
  const pages = Math.ceil(rows.length / 25)
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.seite)) || 1))
  const visible = rows.slice((page - 1) * 25, page * 25)
  const link = '?ansicht=' + tab + '&gruppe=' + group + '&seite='
  const download = adminPath + 'export/?typ=' + (isContacts ? 'kontakte&gruppe=' + group : 'antworten')

  return <div className={styles.admin}>
    <div className="wrap">
      <div className={styles.head}>
        <div><div className="eyebrow">Administration</div><h1>Projektumfrage</h1></div>
        <form action={session} method="post">
          <button name="action" value="logout" className="btn btn-white"><LogOut size={17} /> Abmelden</button>
        </form>
      </div>
      <div className={styles.toolbar}>
        <nav aria-label="Auswertung">{tabs.map(([key, label, Icon]) =>
          <a key={key} href={'?ansicht=' + key} aria-current={key === tab ? 'page' : undefined}><Icon size={18} />{label}</a>)}</nav>
        <a className="btn btn-blue" href={download}><Download size={18} />{isContacts ? 'Kontakte' : 'Antworten'} als CSV</a>
      </div>
      {tab === 'statistik' ? <Stats entries={entries} contacts={contacts.length} /> :
        <section className={styles.panel}>
          <h2>{isContacts ? 'Kontakte' : 'Antworten'} ({rows.length})</h2>
          {isContacts ? <>
            <p>Nur mit Einwilligung. Bei mehrfacher Teilnahme zählt die jüngste Freigabe je Adresse. Der CSV-Export übernimmt den Filter.</p>
            <nav aria-label="Kontakte filtern" className={styles.filters}>
              {groups.map(([id, label]) => <a key={id} href={'?ansicht=kontakte&gruppe=' + id}
                aria-current={group === id ? 'true' : undefined}>{label}</a>)}
            </nav>
          </> : <p>Neueste zuerst. Die Antworten und ihr CSV-Export enthalten kein separates E-Mail-Feld. Freitexte können persönliche Angaben enthalten.</p>}
          {!rows.length ? <p>Keine Einträge vorhanden.</p> :
            isContacts ? <Contacts rows={visible} /> : <Feedback rows={visible} />}
          {pages > 1 && <nav aria-label="Seiten" className={styles.pager}>
            {page > 1 && <a href={link + (page - 1)}>Zurück</a>}
            <span>Seite {page} von {pages}</span>
            {page < pages && <a href={link + (page + 1)}>Weiter</a>}
          </nav>}
        </section>}
    </div>
  </div>
}
