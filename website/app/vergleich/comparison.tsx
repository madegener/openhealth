'use client'

import Image from 'next/image'
import { useState } from 'react'
import {
  ArrowDown, ArrowRight, CalendarDays, Check, ChevronDown, Clock3, Files, FlaskConical,
  LayoutGrid, Minus, Puzzle, ReceiptText, Server, SlidersHorizontal,
} from 'lucide-react'
import { areas, features, productIds, products, type Area, type Product, type Status } from '@/content/comparison'
import styles from './comparison.module.css'

const filters = [
  ['all', 'Alle Bereiche', LayoutGrid],
  ['setup', areas.setup, Server],
  ['planning', areas.planning, CalendarDays],
  ['therapy', areas.therapy, Files],
  ['billing', areas.billing, ReceiptText],
] as const

const marks = {
  available: [Check, 'Verfügbar'],
  extra: [Puzzle, 'Zusatz oder Tarif'],
  test: [FlaskConical, 'Im Test'],
  planned: [Clock3, 'Angekündigt'],
  unknown: [Minus, 'Keine Angabe'],
} as const

function Mark({ status }: { status: Status }) {
  const [Icon, label] = marks[status]
  return (
    <span aria-hidden className={styles.mark} data-status={status} title={label}>
      <Icon size={16} />
    </span>
  )
}

export default function Comparison() {
  const [area, setArea] = useState<Area | 'all'>('all')
  const [choosing, setChoosing] = useState(false)
  const [hidden, setHidden] = useState<Product[]>([])
  const columns = productIds.filter(id => !hidden.includes(id))
  const rows = features.filter(row => area === 'all' || row.area === area)
  const statuses = new Set(rows.flatMap(row => columns.map(id => row[id].status)))

  return (
    <section className={`wrap ${styles.comparison}`} aria-label="Funktionsvergleich">
      <div className={styles.controls}>
        <div className={styles.toolbar}>
          <div className={styles.filters} role="group" aria-label="Bereich auswählen">
            {filters.map(([id, label, Icon]) => (
              <button type="button" key={id} aria-pressed={id === area} onClick={() => setArea(id)}>
                <Icon size={17} aria-hidden />{label}
              </button>
            ))}
          </div>
          <label className={styles.areaSelect}>
            <select aria-label="Bereich auswählen" value={area}
              onChange={event => setArea(event.target.value as Area | 'all')}>
              {filters.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden />
          </label>
          <button type="button" className={styles.choose} aria-expanded={choosing}
            aria-controls="produkte" onClick={() => setChoosing(!choosing)}>
            <SlidersHorizontal size={17} aria-hidden />{columns.length} Produkte<ChevronDown size={16} aria-hidden />
          </button>
        </div>
        <fieldset hidden={!choosing} id="produkte" className={styles.options}>
          <legend className="sr-only">Mindestens ein Vergleichsprodukt auswählen</legend>
          <div>
            <strong>OpenHealth vergleichen mit</strong>
            {productIds.filter(id => id !== 'openhealth').map(id => (
              <label key={id}>
                <input type="checkbox" checked={!hidden.includes(id)}
                  disabled={columns.length === 2 && !hidden.includes(id)}
                  onChange={event => setHidden(event.target.checked ? hidden.filter(item => item !== id) : [...hidden, id])} />
                {products[id].name}
              </label>
            ))}
            <button type="button" onClick={() => setHidden([])} disabled={hidden.length === 0}>Alle anzeigen</button>
          </div>
        </fieldset>
      </div>
      <div className={styles.info}>
        <ul className={styles.legend} aria-label="Zeichenerklärung">
          {(Object.keys(marks) as Status[]).filter(status => statuses.has(status)).map(status => (
            <li key={status}><Mark status={status} />{marks[status][1]}</li>
          ))}
        </ul>
        <a href="#quellen">Quellen und Stand <ArrowDown size={15} aria-hidden /></a>
      </div>
      <span role="status" className="sr-only">{rows.length} Merkmale für {columns.length} Produkte</span>
      <table className={styles.matrix}>
        <caption className="sr-only">OpenHealth und Praxissoftware für Psychotherapie im Vergleich</caption>
        <thead>
          <tr>
            <th scope="col">{rows.length} Merkmale</th>
            {columns.map(id => (
              <th scope="col" key={id}>
                <span>{id === 'openhealth' && <Image src="/openhealth.svg" width={23} height={23} alt="" />}
                  {products[id].name}
                </span>
                <small>{products[id].edition}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.label}>
              <th scope="row">
                {row.label}
                {row.proposal && (
                  <a className={styles.proposal} href={'/roadmap/#v' + row.proposal.replace('.', '-')}
                    aria-label={`Roadmap für ${row.label}, Vorschlag ${row.proposal}`}>
                    Plan {row.proposal} <ArrowRight size={14} aria-hidden />
                  </a>
                )}
              </th>
              {columns.map(id => {
                const { status, text } = row[id]
                return (
                  <td key={id}>
                    <span className={styles.mobileName} aria-hidden>{products[id].name}</span>
                    <span className={styles.value}>
                      {status && <Mark status={status} />}
                      <span>
                        {status && status !== 'unknown' && <span className="sr-only">{marks[status][1]} </span>}
                        {text}
                      </span>
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
