import type { Metadata } from 'next'
import Link from 'next/link'
import { TriangleAlert } from 'lucide-react'
import Header, { Brand } from '@/components/header'
import { pages } from '@/content/navigation'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'OpenHealth – Offene Praxissoftware', template: '%s · OpenHealth' },
  description: 'OpenHealth ist ein gemeinschaftliches Open-Source-Projekt für lokal betriebene Praxissoftware. Erkunde einen Praxisablauf mit Testdaten und bring deine Erfahrung ein.',
  icons: { icon: '/openhealth.svg' },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <a className="skip" href="#inhalt">Zum Inhalt</a>
        <aside className="experiment-warning" aria-label="Warnung">
          <TriangleAlert size={38} aria-hidden="true" />
          <p>
            <strong>Dies ist ein Experiment. Nicht für produktive Nutzung geeignet.</strong>{' '}
            Ziel ist es herauszufinden, wie KI &amp; Open Source auch in der Health-Software alles aufmischt.
          </p>
        </aside>
        <Header />
        <main id="inhalt">{children}</main>
        <footer>
          <div className="wrap">
            <div className="foot-top flex flex-wrap items-center justify-between gap-6">
              <Brand />
              <nav className="flex flex-wrap gap-x-6 gap-y-3" aria-label="Fußnavigation">
                {pages.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
              </nav>
            </div>
            <div className="foot-note flex flex-wrap justify-between gap-4">
              <p>OpenHealth ist in der Alpha-Phase. Bitte ausschließlich mit erfundenen Daten testen.</p>
              <a href="/lizenz.txt">Open Source · AGPL-3.0</a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  )
}
