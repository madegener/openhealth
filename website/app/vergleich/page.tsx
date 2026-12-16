import Link from 'next/link'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { Intro, TourLink } from '@/components/shared'
import { type Product, productIds, products } from '@/content/comparison'
import { pageMetadata } from '@/content/social'
import Comparison from './comparison'
import styles from './comparison.module.css'

export const metadata = pageMetadata('vergleich', {
  title: 'Praxissoftware im Vergleich',
  description: 'Vergleiche OpenHealth mit Elefant, EPIKUR e-therapie, psyprax und RED medical für die Psychotherapie. Von der Terminplanung über KI-Schreibhilfen bis zur KV-Abrechnung.',
})

const sources: Record<Product, [string, string][]> = {
  openhealth: [
    ['Funktionen', '/funktionen/'],
    ['Psychotherapie', '/fachrichtungen/'],
    ['Lizenz', '/lizenz.txt'],
    ['Lokale KI', 'https://github.com/whatifthisworks/openhealth/blob/main/docs/ai.md'],
    ['Abrechnung und TI im Labor', 'https://github.com/whatifthisworks/openhealth/blob/main/docs/partnerlabor.md'],
  ],
  elefant: [
    ['Funktionsumfang', 'https://hasomed.de/produkte/elefant/'],
    ['Systemvoraussetzungen', 'https://www.elefant-praxissoftware.de/systemvoraussetzungen'],
    ['KI-Doku-Assistent', 'https://www.elefant-praxissoftware.de/praxissoftware/ki-doku-assistent'],
    ['KIM', 'https://www.elefant-praxissoftware.de/praxissoftware/kim'],
  ],
  epikur: [
    ['Varianten und Funktionen', 'https://www.epikur.de/fachrichtungen/psychotherapeutische-praxis/'],
    ['e-therapie ONLINE', 'https://www.epikur.de/fachrichtungen/psychotherapeutische-praxis/e-therapie-online/'],
    ['KI-Testphase', 'https://hilfe.epikur.de/a/ki-funktionen-verfuegbarkeit'],
    ['KIM', 'https://hilfe.epikur.de/a/earztbrief'],
  ],
  psyprax: [
    ['Funktionen', 'https://www.psyprax.de/praxisverwaltung/funktionen/'],
    ['Systemvoraussetzungen', 'https://www.psyprax.de/praxisverwaltung/systemvoraussetzungen/'],
    ['Lizenzen', 'https://www.psyprax.de/preise/'],
    ['Videosprechstunde', 'https://www.psyprax.de/pvs/webprax/'],
    ['Privatrechnung', 'https://hilfe.psyprax.de/hilfe/abrechnung-privatpatienten/'],
  ],
  red: [
    ['RED medical für Psychotherapie', 'https://software-psychotherapie.de/'],
    ['Ankündigung zur KI-Dokumentation', 'https://redmedical.de/2026/11/03/psychotherapie-software-red-medical-knackt-marke-von-1-000-kunden/'],
  ],
}

export default function Vergleich() {
  return (
    <>
      <div className={styles.hero}>
        <Intro kicker="Praxissoftware für Psychotherapie" title="OpenHealth im Vergleich">
          OpenHealth ist quelloffen und läuft im Praxisnetz. In der Alpha testest du mit
          erfundenen Daten. Die KV-Abrechnung ist simuliert.
        </Intro>
      </div>
      <Comparison />
      <section id="quellen" className={`wrap ${styles.sources}`} aria-labelledby="quellen-titel">
        <div>
          <div className="eyebrow">Stand 16. Dezember 2026</div>
          <h2 id="quellen-titel">Quellen und Hinweise</h2>
          <p>Der Vergleich beruht auf der Projektdokumentation und den Angaben der Anbieter.
            „Keine Angabe“ bedeutet, dass die verlinkten Quellen die Funktion offenlassen.</p>
          <p>Der Umfang hängt vom Tarif und den gebuchten Modulen ab. Für KIM, die Kommunikation
            im Medizinwesen, brauchst du einen Zugang zur Telematikinfrastruktur (TI).
            Das OpenHealth-Labor nutzt eigene Testpostfächer und verschlüsselte Dateien.
            Die lokale Videoverbindung läuft ohne zertifizierten Videodienst.</p>
          <p>Die Angaben zu OpenHealth umfassen die Basisversion 10.0 Alpha und die neuen
            Versuche im Quellstand mit Schema 18. Die <a href="/roadmap/#v13-0">Roadmap</a> zeigt,
            welche Prüfungen noch ausstehen.</p>
        </div>
        <dl>
          {productIds.map(id => (
            <div key={id}>
              <dt>{products[id].name}</dt>
              <dd>
                {sources[id].map(([label, url]) => (
                  <a key={url} href={url}>{label}
                    {url.startsWith('https:') ? <ArrowUpRight aria-hidden size={15} /> : <ArrowRight aria-hidden size={15} />}
                  </a>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="strip">
        <div className="wrap flex flex-wrap items-center justify-between gap-6">
          <div>
            <h2>OpenHealth ausprobieren</h2>
            <p>Begleite Maja durch sechs Physiotherapietermine bis zum Abschlussbericht.</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/funktionen/" className="text-link mb-auto">Alle Funktionen <ArrowRight aria-hidden /></Link>
            <TourLink />
          </div>
        </div>
      </section>
    </>
  )
}
