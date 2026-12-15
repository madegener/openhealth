import Link from 'next/link'
import { Intro, Invitation } from '@/components/shared'
import roadmap from '@/content/roadmap.json'
import { edition } from '@/content/release'
import Timeline from './timeline'
import './roadmap.css'

export const metadata = {
  title: 'Roadmap bis Version 20.0',
  description: `OpenHealth ${edition} im Labor. Welche Funktionen du mit Beispieldaten testen kannst und welche Schritte bis 20.0 zur Diskussion stehen.`,
}

export default function Roadmap() {
  return (
    <>
      <Intro kicker={`Planungsstand · ${roadmap.date}`} title="Roadmap bis Version 20.0">
        Mit <Link className="font-semibold underline underline-offset-4" href="/funktionen/#home">OpenHealth Home</Link> bereitet Maja Testfall ihren nächsten Termin vor. In {edition} zeigen die Schritte 6.1 bis 6.6, wie sie von drei Fragen nur eine weitergibt und die Antwort der Praxis erhält. Ab 7.1 findest du weitere Vorschläge.
      </Intro>
      <noscript><style>{'.rm-search { display: none }'}</style></noscript>
      <Timeline />
      <Invitation />
    </>
  )
}
