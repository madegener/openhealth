import type { Metadata } from 'next'
import Link from 'next/link'
import { TriangleAlert } from 'lucide-react'
import Header, { Brand } from '@/components/header'
import DemoPicker from '@/components/demo-picker'
import { demoUrl } from '@/content/demo'
import { pages } from '@/content/navigation'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.OPENHEALTH_SITE_URL?.trim() || 'https://openhealth.whatifthis.works'),
  applicationName: 'OpenHealth',
  icons: { icon: '/openhealth.svg' },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const repository = process.env.OPENHEALTH_REPOSITORY_URL
  const githubUrl = repository?.startsWith('https://github.com/')
    ? repository
    : 'https://github.com/whatifthisworks/openhealth'

  return (
    <html lang="de">
      <body>
        <a className="skip" href="#inhalt">Zum Inhalt</a>
        <aside className="experiment-warning" aria-label="Warnung">
          <TriangleAlert size={56} aria-hidden="true" />
          <p>
            <strong>Dies ist ein Experiment. Nicht für produktive Nutzung geeignet.</strong>{' '}
            Ziel ist es herauszufinden, wie KI &amp; Open Source auch in der Health-Software alles aufmischt.
          </p>
        </aside>
        <Header githubUrl={githubUrl} />
        <main id="inhalt">{children}</main>
        <footer>
          <div className="wrap">
            <div className="foot-top flex flex-wrap items-center justify-between gap-6">
              <Brand />
              <nav className="flex flex-wrap gap-x-6 gap-y-3" aria-label="Fußnavigation">
                {pages.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
                <Link href="/umfrage/">Umfrage</Link>
                <DemoPicker url={demoUrl} />
              </nav>
            </div>
            <div className="foot-note flex flex-wrap justify-between gap-4">
              <p>OpenHealth ist in der Alpha-Phase. Bitte ausschließlich mit erfundenen Daten testen.</p>
              <div className="flex flex-wrap gap-x-6 gap-y-3">
                <Link href="/impressum/">Impressum</Link>
                <Link href="/datenschutz/">Datenschutz</Link>
                <a href="/lizenz.txt">Open Source · AGPL-3.0</a>
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  )
}
