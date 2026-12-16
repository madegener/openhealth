import { walkthroughs } from '@/content/documentation'
import { Intro, Invitation } from '@/components/shared'
import Link from 'next/link'
import roadmap from '@/content/roadmap.json'
import { edition, labSteps } from '@/content/release'
import { pageMetadata } from '@/content/social'
import Timeline from './timeline'
import './roadmap.css'

export const metadata = pageMetadata('roadmap', {
  title: 'Roadmap bis Version 20.0',
  description: `OpenHealth ${edition} im Labor. Die nächsten Ziele für Psychotherapiepraxen reichen von Anträgen und KV-Abrechnung bis zu KIM, Videosprechstunden und lokaler KI.`,
})

export default function Roadmap() {
  return (
    <>
      <Intro kicker={`Planungsstand · ${roadmap.date}`} title="Roadmap bis Version 20.0">
        In OpenHealth <a className="font-semibold underline underline-offset-4" href="#v10-0">{edition}</a> kannst du {labSteps.length} Schritte mit erfundenen Daten testen.
        Ab <a className="font-semibold underline underline-offset-4" href="#v11-0">10.1</a> stehen die Lücken aus dem{' '}
        <Link className="font-semibold underline underline-offset-4" href="/vergleich/">Vergleich mit vier Praxisprogrammen</Link> im Mittelpunkt.
      </Intro>
      <noscript><style>{'.rm-search { display: none }'}</style></noscript>
      <Timeline walkthroughs={walkthroughs} />
      <Invitation />
    </>
  )
}
