import { Intro, Invitation } from '@/components/shared'
import roadmap from '@/content/roadmap.json'
import { edition, labSteps } from '@/content/release'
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
        In OpenHealth {edition} kannst du {labSteps.length} Schritte mit erfundenen Daten testen.
        Neu sind die <a className="font-semibold underline underline-offset-4" href="#v10-0">Landesmodule (9.1 bis 9.6)</a>.
        Der nächste Vorschlag betrifft den <a className="font-semibold underline underline-offset-4" href="#v11-0">Wechsel aus einem Fremdsystem (ab 10.1)</a>.
      </Intro>
      <noscript><style>{'.rm-search { display: none }'}</style></noscript>
      <Timeline />
      <Invitation />
    </>
  )
}
