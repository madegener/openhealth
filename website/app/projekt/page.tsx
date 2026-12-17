import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import Link from 'next/link'
import Markdown from 'react-markdown'
import { ArrowRight, BookOpen, Download, GitPullRequest, UsersRound } from 'lucide-react'
import { Intro, RepoLink } from '@/components/shared'
import { edition } from '@/content/release'
import { pageMetadata } from '@/content/social'
import roadmap from '@/content/roadmap.json'

export const metadata = pageMetadata('projekt', {
  title: 'Projekt und Mitmachen',
  description: 'So kannst du OpenHealth mit Praxiserfahrung, Dokumentation oder Code unterstützen. Projektstand, nächste Schritte und Feedbackvorlage.',
})

export default function Projekt() {
  const status = readFileSync(join(process.cwd(), 'content/stand.md'), 'utf8')
  return (
    <>
      <Intro kicker="Das Projekt" title="Gemeinsam für offene Praxissoftware">
        OpenHealth ist freie Software unter der AGPL-3.0. Wir wollen eine Praxisverwaltung entwickeln, die Praxen selbst betreiben und gemeinsam weiterentwickeln können.
      </Intro>
      <section id="mitmachen" className="wrap contribute">
        <h2>Wie möchtest du mitmachen?</h2>
        <Link className="btn btn-blue mt-5" href="/umfrage/">An der Praxisumfrage teilnehmen <ArrowRight size={18} /></Link>
        <div className="grid gap-8 md:grid-cols-3">
          <article>
            <UsersRound />
            <h3>Abläufe prüfen</h3>
            <p>Gehe den <Link href="/rundgang/">Praxisrundgang</Link> aus Sicht deines Teams durch. An welchem Schritt fehlt dir eine Information? Halte ein Beispiel mit erfundenen Angaben fest.</p>
            <a className="text-link" download href="/praxisfeedback.md">Feedbackvorlage <Download /></a>
          </article>
          <article>
            <BookOpen />
            <h3>Anleitungen verbessern</h3>
            <p>Probiere die Anleitung zur lokalen Demo aus. Beschreibe bei einer Unklarheit, an welcher Stelle du hängen bleibst und welche Formulierung dir helfen würde.</p>
            <Link className="text-link" href="/entwickler/#installation">Zur Anleitung <ArrowRight /></Link>
          </article>
          <article>
            <GitPullRequest />
            <h3>Code beitragen</h3>
            <p>Starte mit dem Logopädie-Beispiel. Ergänze einen Fall, der gerade noch erlaubt ist, und einen, den das Formular ablehnen soll. Prüfe beides mit dem SDK.</p>
            <Link className="text-link" href="/entwickler/#module">Zum Modulbeispiel <ArrowRight /></Link>
          </article>
        </div>
        <div className="contribute-note">
          <p>Wenn du Zugang zum Projekt hast, kannst du deine Rückmeldung als Issue oder deine Änderung als Pull Request einreichen. Die Beitragsregeln stehen in <code>CONTRIBUTING.md</code>. Für Sicherheitsmeldungen gilt der vertrauliche Weg in <code>SECURITY.md</code>.</p>
          <RepoLink />
        </div>
      </section>
      <section className="strip" id="stand">
        <div className="wrap guide">
          <div>
            <div className="eyebrow">Entwicklungsstand · {edition}</div>
            <h2>Wo steht OpenHealth?</h2>
            <p className="mt-4">Quellstand {roadmap.version} · Schema {roadmap.schema}</p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
              <Link className="text-link" href="/roadmap/">Zur Roadmap <ArrowRight /></Link>
              <a className="text-link" href="/lizenz.txt">Lizenz lesen <ArrowRight /></a>
            </div>
          </div>
          <div className="prose"><Markdown>{status}</Markdown></div>
        </div>
      </section>
    </>
  )
}
