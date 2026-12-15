import Tour from '@/components/tour'
import { pageMetadata } from '@/content/social'

export const metadata = pageMetadata('rundgang', {
  title: 'Praxisrundgang',
  description: 'Folge einer Physiotherapie-Serie vom ersten Kontakt über die Terminplanung bis zum Abschluss. Ein Rundgang in sechs interaktiven Schritten.',
})

export default function Rundgang() {
  return (
    <div className="tour-page">
      <div className="wrap tour-title">
        <h1>Ein Fall aus der Physiotherapie</h1>
        <p>Eine Behandlungsserie mit Testdaten in sechs Schritten.</p>
      </div>
      <Tour />
    </div>
  )
}
