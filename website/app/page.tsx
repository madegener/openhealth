import Link from 'next/link'
import { ArrowRight, ChevronRight, CodeXml, GitPullRequest, Monitor, Puzzle, Server } from 'lucide-react'
import Preview from '@/components/preview'
import { TourLink, Invitation } from '@/components/shared'
import { edition } from '@/content/release'

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="landscape" />
        <div className="hero-copy">
          <Link className="badge" href="/projekt/#stand">
            <span className="dot" /> Open Source <span className="divider" /> {edition} <ChevronRight size={14} />
          </Link>
          <h1>Offene Praxissoftware.<br /><span>Gemeinsam entwickelt.</span></h1>
          <p>OpenHealth verbindet Terminplanung, Patientenakten und Dokumentation. Lokal betrieben und von der Community gestaltet.</p>
          <div className="actions">
            <TourLink />
            <Link href="/entwickler/" className="btn btn-white"><CodeXml size={21} /> Für Entwickler</Link>
          </div>
        </div>
        <Preview />
      </section>
      <section className="wrap principles">
        <div>
          <Server />
          <h3>Lokal betreiben</h3>
          <p>Die Kernfunktionen laufen nach der Installation im eigenen Praxisnetz, auch ohne Internetverbindung.</p>
        </div>
        <div>
          <Puzzle />
          <h3>Fachlich erweitern</h3>
          <p>Ein gemeinsamer Kalender, unterschiedliche Formulare. Jede Praxis wählt die Module aus, die sie erproben möchte.</p>
        </div>
        <div>
          <GitPullRequest />
          <h3>Offen entwickeln</h3>
          <p>Der Code steht unter der AGPL-3.0. Praxisteams und Entwickler können gemeinsam Abläufe prüfen und verbessern.</p>
        </div>
      </section>
      <section className="paths">
        <div className="wrap">
          <div className="eyebrow">Das Projekt kennenlernen</div>
          <h2>Zwei Wege zu OpenHealth</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <article>
              <Monitor className="mb-6" />
              <h3>Für Praxisteams</h3>
              <p>Sechs Termine sind geplant, einer fällt aus. Wie behält der Empfang die Serie im Blick? Begleite einen erfundenen Fall durch die Physiotherapie.</p>
              <Link href="/rundgang/" className="text-link">Beispielfall ansehen <ArrowRight /></Link>
            </article>
            <article>
              <CodeXml className="mb-6" />
              <h3>Für Entwickler</h3>
              <p>Welche Felder braucht ein Übungsplan? Entdecke die Architektur und probiere am Beispiel der Logopädie aus, wie sich Formulare verknüpfen lassen.</p>
              <Link href="/entwickler/#module" className="text-link">Modulbeispiel öffnen <ArrowRight /></Link>
            </article>
          </div>
          <div className="paths-roadmap">
            <div>
              <h3>Was steckt in {edition}?</h3>
              <p>Maja wechselt die Praxis. Wie nimmt sie ihren Bericht und den aktuellen Übungsplan mit? Verfolge den Testfall bis zur Empfangsbestätigung.</p>
            </div>
            <Link href="/roadmap/" className="text-link">Roadmap ansehen <ArrowRight /></Link>
          </div>
        </div>
      </section>
      <Invitation />
    </>
  )
}
