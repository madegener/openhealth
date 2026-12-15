'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { ArrowLeft, ArrowRight, Check, RotateCcw } from 'lucide-react'
import { tour } from '@/content/tour'
import Screen from './screen'

export default function Tour() {
  const [index, setIndex] = useState(0)
  const step = tour[index]
  const last = index === tour.length - 1
  useEffect(() => {
    function fromHash() {
      const current = tour.findIndex(step => '#' + step.id === location.hash)
      setIndex(Math.max(current, 0))
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [])

  function select(next: number) {
    if (next < 0 || next >= tour.length) return
    setIndex(next)
    window.history.replaceState(null, '', '#' + tour[next].id)
  }

  return (
    <section className="wrap tour" aria-label="Praxisrundgang" onKeyDown={e => {
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      if (e.key === 'ArrowLeft') select(index - 1)
      if (e.key === 'ArrowRight') select(index + 1)
    }}>
      <div className="steps" role="group" aria-label="Schritte">
        {tour.map((item, i) => <button key={item.id} aria-label={'Schritt ' + (i + 1) + ' – ' + item.short}
          aria-current={index === i ? 'step' : undefined} onClick={() => select(i)}>
          <span>{i < index ? <Check size={17} /> : i + 1}</span> <b>{item.short}</b>
        </button>)}
      </div>
      <div className="tour-layout">
        <div className="tour-copy" aria-live="polite" aria-atomic="true">
          <div className="eyebrow">Schritt {index + 1} von {tour.length}</div>
          <h2>{step.title}</h2>
          <p>{step.text}</p>
        </div>
        <div className="frame">
          <Screen name={step.id} alt={step.alt} focus={step.focus} note={step.note} priority />
        </div>
        <div className="tour-note"><span className="spot" /><p>{step.note}</p></div>
        <div className="tour-nav">
          <button className="btn btn-white" disabled={index === 0} onClick={() => select(index - 1)}
            aria-label="Vorheriger Schritt"><ArrowLeft size={20} /></button>
          {last ?
            <Link href="/projekt/#mitmachen" className="btn btn-blue">Mitmachen <ArrowRight size={18} /></Link>
            : <button className="btn btn-blue" onClick={() => select(index + 1)}>Weiter <ArrowRight size={18} /></button>}
          {last && <button className="restart" onClick={() => select(0)} aria-label="Von vorn beginnen" title="Von vorn beginnen"><RotateCcw size={19} /></button>}
        </div>
      </div>
    </section>
  )
}
