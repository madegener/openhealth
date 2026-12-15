'use client'

import { useState } from 'react'
import { CalendarDays, CalendarRange, ClipboardList, Files, Layers3, ReceiptText } from 'lucide-react'
import Screen from './screen'

const previews = [
  { name: 'kalender', title: 'Kalender', icon: CalendarDays, alt: 'Wochenkalender mit farblich getrennten Terminarten für fünf Praxistage' },
  { name: 'wochenvergleich', title: 'Wochenvergleich', icon: CalendarRange, alt: 'Raumausfall und kürzere Arbeitszeit im Wochenvergleich' },
  { name: 'verlauf', title: 'Patientenakte', icon: Files, alt: 'Physiotherapie in einer Testakte mit Terminen und Zwischenbefund' },
  { name: 'aufgaben', title: 'Aufgaben', icon: ClipboardList, alt: 'Aufgaben des Empfangs mit Übergaben und heutigen Terminen' },
  { name: 'rechnungen', title: 'Abrechnung', icon: ReceiptText, alt: 'Entwurf einer Privatrechnung mit Positionen aus einem Testfall' },
  { name: 'module', title: 'Module', icon: Layers3, alt: 'Lokaler Modulkatalog mit Einträgen für verschiedene Fachrichtungen' },
]

export default function Preview() {
  const [index, setIndex] = useState(0)
  const feature = previews[index]
  return (
    <div className="preview">
      <div className="frame">
        <Screen name={feature.name} alt={feature.alt} priority />
      </div>
      <div role="group" aria-label="Ansicht auswählen" className="preview-controls">
        {previews.map(({name, title, icon: Icon}, i) => (
          <button key={name} onClick={() => setIndex(i)} aria-pressed={i === index}>
            <Icon size={18} /> {title}
          </button>
        ))}
      </div>
    </div>
  )
}
