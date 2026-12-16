'use client'

import Link from 'next/link'
import type { walkthroughs as guideLinks } from '@/content/documentation'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, Download, Search, X } from 'lucide-react'
import roadmap from '@/content/roadmap.json'
import { current, edition, labSteps } from '@/content/release'

const { groups, history, version, schema } = roadmap

const chapters = [
  ['stand', '0.1–1.5', 'Entwicklungsstand'],
  ['v1-6', '1.6–4.0', 'Praxisalltag und Einrichtung'],
  ['v5-0', '4.1–9.0', 'Module und Zusammenarbeit'],
  ['v10-0', '9.1–10.0', 'Landesmodule'],
  ['v11-0', '10.1–13.0', 'Anträge, Abrechnung und KIM'],
  ['v14-0', '13.1–16.0', 'Video, lokale KI und Zugang'],
  ['v17-0', '16.1–19.0', 'Betrieb und Qualität'],
  ['v20-0', '19.1–20.0', 'Praxisübergabe und Archiv'],
]

const anchor = (label: string) => 'v' + label.replace('.', '-')
const priorities = groups.filter(group => ['11.0', '12.0', '13.0', '14.0', '15.0'].includes(group.id))
const prototypes = new Set(['13.0', '14.0', '15.0'])

function search(query: string) {
  // Versions are identifiers. A query for 1.1 must not include 1.10 or 11.1.
  const number = query === version || query === 'schema ' + schema
    ? current : query.match(/^(?:v(?:ersion)?\s*)?(\d+\.\d+)(?:\s+alpha)?$/)?.[1]
  function matches(id: string, ...text: string[]) {
    if (number) return id === number
    return [id, ...text].join(' ').toLowerCase().includes(query)
  }

  const past = history.filter(({ label, description }) =>
    matches(label.match(/^\d+\.\d+/)![0], label, description))
  const future = groups.flatMap(group => {
    const { id, title, summary, goal, steps } = group
    const whole = matches(id, title, summary) && !(number && id === steps[0].version)
    const trial = matches(id, ...goal)
    const visible = whole ? steps : steps.filter(s => matches(s.version, s.title, s.action, s.test, s.lab ?? ''))
    if (!trial && !visible.length) return []
    const labEnd = steps.every(step => step.lab) ? steps[steps.length - 1].version : null
    return [{ ...group, start: steps[0].version, labEnd, steps: visible, trial: !!query && trial && !whole && !number }]
  })
  return { past, future }
}

function ChapterLinks() {
  const links = chapters.map(([id, range, label]) => (
    <a key={id} href={'#' + id} onClick={event => {
      const menu = event.currentTarget.closest('details')
      if (menu) menu.open = false
      document.getElementById(id)?.setAttribute('open', '')
    }}>
      <span>{range}</span> {label}
    </a>
  ))
  return (
    <nav aria-label="Etappen der Roadmap">
      <div className="rm-chapters">{links}</div>
      <details className="rm-jump">
        <summary>Alle Etappen <ChevronDown size={18} aria-hidden="true" /></summary>
        <div className="rm-chapters">{links}</div>
      </details>
    </nav>
  )
}

export default function Timeline({ walkthroughs }: { walkthroughs: typeof guideLinks }) {
  const [value, setValue] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const query = value.trim().toLowerCase()
  const { past, future } = search(query)
  const count = Number(past.length > 0) + future.length

  function update(text: string) {
    // The search stays visible even when the visitor is near the end of the timeline.
    const layout = input.current?.closest('section')
    if (layout && layout.getBoundingClientRect().top < 0) layout.scrollIntoView()
    if (location.hash) window.history.replaceState(window.history.state, '', location.pathname + location.search)
    setValue(text)
    if (!text) input.current?.focus()
  }

  useEffect(() => {
    function reveal() {
      const id = window.location.hash.slice(1)
      if (!/^(stand|v\d+-\d+)$/.test(id)) return
      setValue('')
      requestAnimationFrame(() => {
        const target = document.getElementById(id)
        if (!(target instanceof HTMLDetailsElement)) return
        const parent = target.parentElement?.closest('details')
        if (parent) parent.open = true
        target.open = true
        target.scrollIntoView({ block: 'start' })
      })
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [])

  return (
    <section className="wrap rm-layout" aria-label="Entwicklungsstand und Vorschläge">
      <div className="rm-tools">
        <div role="search" className="rm-search">
          <Search size={19} aria-hidden="true" />
          <input ref={input} type="search" aria-label="Roadmap durchsuchen" placeholder="Thema oder Version"
            value={value} onChange={event => update(event.target.value)}
            onKeyDown={event => { if (event.key === 'Escape') update('') }} />
          {value && <button aria-label="Suche löschen" onClick={() => update('')}><X size={18} /></button>}
        </div>
        <p role="status" className="rm-count">
          {query && (count === 0 ? 'Keine Treffer' : count === 1 ? '1 passende Etappe' : count + ' passende Etappen')}
        </p>
        {!query && <ChapterLinks />}
        <a className="rm-download" href="/openhealth-roadmap-9.1-20.0.pdf" download>
          <Download size={18} aria-hidden="true" /> 9.1–20.0 als PDF
        </a>
      </div>

      <div className="rm-timeline" key={query}>
        {!query && (
          <section className="rm-priorities" aria-labelledby="prioritaeten">
            <h2 id="prioritaeten">Was nach {current} Vorrang hat</h2>
            <p>Für die Psychotherapie stehen Anträge und Abrechnung an erster Stelle.
              Drei weitere Abläufe kannst du im neuen Quellstand mit Schema 18 bereits mit erfundenen Daten testen.</p>
            <ol>
              {priorities.map(({ id, title, steps }) => (
                <li key={id}>
                  <a href={'#' + anchor(id)}>
                    <span>{steps[0].version}–{steps.at(-1)?.version}</span>
                    <strong>{title}{prototypes.has(id) && <small>Im Test</small>}</strong>
                    <ArrowRight size={17} aria-hidden />
                  </a>
                </li>
              ))}
            </ol>
            <p>Die Versionsnummern sind Planungsziele. Der erste Pilot bleibt auf Physiotherapie begrenzt.</p>
          </section>
        )}
        {past.length > 0 && (
          <details className="rm-card rm-status" id="stand" open={!!query}>
            <summary>
              <h2>
                <span className="rm-label"><b>{edition}</b> Aktueller Stand</span>
                {query ? 'Bisherige Meilensteine' : 'Was du heute testen kannst'}
                <ChevronDown aria-hidden="true" />
              </h2>
              {!query && <span className="rm-overview">Noras Physiotherapie umfasst sechs Sitzungen und 180 Minuten. Was unterscheidet den deutschen Beleg von dem der erfundenen Insel Auen?</span>}
            </summary>
            <div className="rm-history">
              <p>Im Quellstand {version} mit Schema {schema} kannst du {labSteps.length} Schritte bis {labSteps.at(-1)?.version} im Labor erproben. Die Freigabe für echte Patientendaten steht aus.</p>
              {!query && <Link className="text-link" href="/funktionen/#landesmodule">Noras Testbelege vergleichen <ArrowRight /></Link>}
              {!query && <h3 className="mt-6 font-semibold">Meilensteine bis 1.5</h3>}
              <dl>
                {past.map(item => (
                  <div key={item.label}>
                    <dt>{item.label}</dt>
                    <dd>{item.description}</dd>
                  </div>
                ))}
              </dl>
              <Link className="text-link" href="/projekt/#stand">Mehr zum Entwicklungsstand <ArrowRight /></Link>
            </div>
          </details>
        )}
        {future.map(({ id, title, summary, start, labEnd, steps, goal, trial }) => {
          const first = id === '1.6'
          return (
            <details className="rm-card" key={id} id={anchor(id)} open={id === current || !!query}>
              <summary>
                <h2>
                  <span className="rm-label">
                    <b>{first ? start + '–' + labEnd : 'Ziel ' + id}</b> {first ? 'Im Labor' : labEnd ? start + '–' + labEnd + ' im Labor' : prototypes.has(id) ? 'Im Test · Schema 18' : 'Vorschlag ab ' + start}
                  </span>
                  {title}
                  <ChevronDown aria-hidden="true" />
                </h2>
                <span className="rm-overview">{summary}</span>
              </summary>
              <div className="rm-steps">
                {steps.map(step => (
                  <details key={step.version} id={step.version === id ? undefined : anchor(step.version)}
                    open={(first && step.version === id) || (id === current && step.version === start) || (!!query && steps.length === 1)}>
                    <summary>
                      <span className="rm-version">{step.version}</span>
                      <span>{step.title}</span>
                      <ChevronDown size={18} aria-hidden="true" />
                    </summary>
                    <div className="rm-copy">
                      <p>{step.action}</p>
                      {step.lab && <p><strong>In {edition} erproben</strong>{step.lab}</p>}
                      {step.version === '5.1' && <a className="text-link" href={walkthroughs.praxiswechsel} hrefLang="en">Praxiswechsel ausprobieren (EN) <ArrowRight /></a>}
                      {step.version === '6.1' && <a className="text-link" href={walkthroughs.home} hrefLang="en">Majas Termin vorbereiten (EN) <ArrowRight /></a>}
                      {step.version === '7.1' && <a className="text-link" href={walkthroughs.haushalt} hrefLang="en">Majas Abholung neu planen (EN) <ArrowRight /></a>}
                      {step.version === '7.6' && <a className="text-link" href={walkthroughs.regel} hrefLang="en">Abfahrtsregel im SDK prüfen (EN) <ArrowRight /></a>}
                      {step.version === '8.1' && <a className="text-link" href={walkthroughs.entlassung} hrefLang="en">Leas Entlassung offline durchspielen (EN) <ArrowRight /></a>}
                      {step.version === '8.5' && <a className="text-link" href={walkthroughs.uebersicht} hrefLang="en">Die persönliche Übersicht prüfen (EN) <ArrowRight /></a>}
                      {step.version === '9.1' && <a className="text-link" href={walkthroughs.landesmodule} hrefLang="en">Noras Fall offline durchspielen (EN) <ArrowRight /></a>}
                      {step.version === '9.4' && <a className="text-link" href={walkthroughs['landesmodul-sdk']} hrefLang="en">Landesprofil mit dem SDK prüfen (EN) <ArrowRight /></a>}
                      <p><strong>So prüfen wir den Nutzen</strong>{step.test}</p>
                    </div>
                  </details>
                ))}
                <details className="rm-trial" open={trial}>
                  <summary>
                    {first ? 'Warum wir mit „Heute“ begonnen haben' : 'Prüffall für ' + id}
                    <ChevronDown size={18} aria-hidden="true" />
                  </summary>
                  <div className="rm-copy">
                    {goal.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
                  </div>
                </details>
              </div>
            </details>
          )
        })}
        {!count && (
          <section className="rm-empty">
            <h2>Keine passende Etappe gefunden</h2>
            <p>Versuche es mit „Warteliste“, „Abrechnung“ oder einer Versionsnummer wie „1.8“.</p>
            <button type="button" className="text-link" onClick={() => update('')}>Alle Etappen anzeigen <ArrowRight /></button>
          </section>
        )}
        {!!count && <a className="text-link rm-top" href="#inhalt">Zurück zum Seitenanfang ↑</a>}
      </div>
    </section>
  )
}
