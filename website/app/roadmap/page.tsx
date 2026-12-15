import Link from 'next/link'
import { Intro, Invitation } from '@/components/shared'
import roadmap from '@/content/roadmap.json'
import { edition } from '@/content/release'
import { pageMetadata } from '@/content/social'
import Timeline from './timeline'
import './roadmap.css'

export const metadata = pageMetadata('roadmap', {
  title: 'Roadmap bis Version 20.0',
  description: `OpenHealth ${edition} im Labor. Welche Funktionen du mit Beispieldaten testen kannst und welche Schritte bis 20.0 zur Diskussion stehen.`,
})

export default function Roadmap() {
  return (
    <>
      <Intro kicker={`Planungsstand · ${roadmap.date}`} title="Roadmap bis Version 20.0">
        Wer kümmert sich nach der <Link className="font-semibold underline underline-offset-4" href="/funktionen/#entlassung">Entlassung aus der Klinik</Link> um Lea? In {edition} kannst du die Schritte 8.1 bis 8.6 mit erfundenen Daten durchspielen. Ab 9.1 findest du weitere Vorschläge.
      </Intro>
      <noscript><style>{'.rm-search { display: none }'}</style></noscript>
      <Timeline />
      <Invitation />
    </>
  )
}
