import { existsSync } from 'node:fs'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import Screen from '@/components/screen'
import { Intro, TourLink } from '@/components/shared'
import { groups } from '@/content/features'
import { edition } from '@/content/release'
import { pageMetadata } from '@/content/social'
import FeatureNav, { FeatureSummary } from './navigation'
import './features.css'

export const metadata = pageMetadata('funktionen', {
  title: 'Funktionen',
  description: `Erkunde OpenHealth ${edition} mit Testdaten. Vergleiche zwei Landesmodule am selben Physiotherapiefall, begleite eine Entlassung aus der Klinik und entdecke die Funktionen für das Praxisteam.`,
})

export default function Funktionen() {
  return (
    <>
      <Intro kicker={`Funktionen · ${edition}`} title="OpenHealth im Praxisalltag">
        Vergleiche <Link href="#landesmodule" className="font-semibold underline underline-offset-4">Noras Physiotherapie in zwei Landesprofilen</Link>. Bei <Link href="#entlassung" className="font-semibold underline underline-offset-4">Leas Entlassung</Link> siehst du, wie Klinik, Praxis und Pflegedienst offene Fragen klären.
      </Intro>
      <FeatureNav>
        {groups.map(({ id, label, icon: Icon }) => (
          <a key={id} href={'#' + id}><Icon size={18} aria-hidden />{label}</a>
        ))}
      </FeatureNav>
      <div className="wrap feature-groups">
        {groups.map(({ id, heading, items }) => (
          <section className="feature-group" id={id} key={id} aria-labelledby={id + '-title'}>
            <h2 id={id + '-title'}>{heading}</h2>
            {items.map(({ title, text, screen, companion, steps, more, example }, index) => (
              <div className="feature-item" key={screen.name}>
                <details name={id} open={index === 0}>
                  <FeatureSummary title={title} />
                  <p>{text}</p>
                  {(steps || more) && <div className="feature-links">
                    {steps?.map(step => (
                      <Link key={step} href={'/roadmap/#v' + step.replace('.', '-')}>Roadmap {step}<ArrowRight size={15} aria-hidden /></Link>
                    ))}
                    {more && <Link href={more.href}>{more.label}<ArrowRight size={15} aria-hidden /></Link>}
                  </div>}
                </details>
                <div className={companion ? 'feature-image phones' : 'feature-image'}>
                  {example && !existsSync('public/screens/' + screen.name + '.png') ? (
                    <figure className="feature-example">
                      <figcaption>{example.heading}</figcaption>
                      <dl>
                        {example.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                      </dl>
                    </figure>
                  ) : <div className="frame"><Screen {...screen} priority={id === 'planung' && index === 0} /></div>}
                  {companion && <div className="frame"><Screen {...companion} /></div>}
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
      <section className="strip">
        <div className="wrap flex flex-wrap items-center justify-between gap-6">
          <div><h2>Wie greift das ineinander?</h2><p>Ein Beispiel aus der Physiotherapie in sechs Schritten.</p></div>
          <TourLink />
        </div>
      </section>
    </>
  )
}
