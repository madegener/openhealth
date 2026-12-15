import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { Download, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import Code from '@/components/code'
import { Intro, RepoLink } from '@/components/shared'
import { edition } from '@/content/release'
import roadmap from '@/content/roadmap.json'
import example from '@/public/beispiele/manifest.json'

export const metadata = { title: 'Für Entwickler', description: 'OpenHealth lokal testen, den Aufbau der REST-API kennenlernen und die Beispieldateien für ein eigenes Modul herunterladen.' }

function ExerciseDownload({ path, title }: { path: string; title: string }) {
  if (!existsSync('public' + path)) return null
  const hash = createHash('sha256').update(readFileSync('public' + path)).digest('hex')
  return (
    <>
      <div className="downloads">
        <a href={path} download><Download size={18} /> {title} · ZIP</a>
      </div>
      <p>SHA-256<br /><code>{hash}</code></p>
    </>
  )
}

export default function Entwickler() {
  const docs = process.env.OPENHEALTH_DOCS_URL
  const demo = process.env.OPENHEALTH_DEMO_URL
  const field = example.forms.find(form => form.id === 'runde')?.fields.find(field => field.id === 'satz')
  return (
    <>
      <Intro kicker="Für Entwickler" title="Entwickle an OpenHealth mit">
        Erprobe die Anwendung lokal oder beginne mit einem kleinen Formular. Die Beispieldateien kannst du direkt im Texteditor öffnen.
        {demo?.startsWith('https://') && <> <a className="underline underline-offset-4" href={demo}>Zur Online-Demo mit Testzugang</a></>}
        {docs?.startsWith('https://') && <> <a className="underline underline-offset-4" href={docs} hrefLang="en">Zur englischen Entwicklerdokumentation</a></>}
      </Intro>
      <div className="wrap guides">
        <section className="guide" id="installation">
          <div>
            <div className="eyebrow">01 &nbsp; Lokale Demo · {edition}</div>
            <h2>Testumgebung starten</h2>
            <p>Du brauchst eine Arbeitskopie der OpenHealth-Anwendung, Node.js 24, Docker Compose v2, OpenSSL und eine POSIX-Shell. Starte die Demo im Hauptordner der Anwendung.</p>
            <RepoLink />
          </div>
          <div>
            <Code>{'npm run demo'}</Code>
            <p>Öffne nach dem Start <code>http://127.0.0.1:5174</code> und wähle „Mit Keycloak anmelden“. Das Startkennwort für <code>admin@openhealth.local</code> findest du lokal in <code>.env.demo</code> unter <code>ADMIN_PASSWORD</code>.</p>
            <p>Öffne den <Link className="underline underline-offset-4" href="/funktionen/#planung">Wochenvergleich</Link> und wähle „Woche vergleichen“. Die Vorschau lässt die Termine unverändert. Die Patienten-App erreichst du unter <code>http://127.0.0.1:5174/patienten-app/</code>.</p>
            <p>Mit <code>npm run demo:stop</code> beendest du die Dienste. Testdaten bleiben beim Neustart erhalten. Verwende nur erfundene Angaben.</p>
          </div>
        </section>
        <section className="guide">
          <div>
            <div className="eyebrow">02 &nbsp; Architektur</div>
            <h2>Wie die Anwendung aufgebaut ist</h2>
            <p>React und TypeScript bilden die Oberfläche. Der Node.js-Server bündelt die Fachlogik hinter einer REST-API. PostgreSQL speichert die Daten, Keycloak übernimmt die Anmeldung.</p>
          </div>
          <div>
            <Code name="Projektstruktur">{'web/       Oberfläche mit React und Vite\nserver/    Express und REST-API v1\nshared/    Typen und Prüfregeln\nmodules/   Fachmodule und Formulare'}</Code>
            <p>Der Endpunkt <code>GET /api/v1/health</code> prüft die Verbindung zur Datenbank. Die Verträge für Terminserien findest du in <code>server/openapi-series.json</code>.</p>
          </div>
        </section>
        <section className="guide" id="module">
          <div>
            <div className="eyebrow">03 &nbsp; Modul-SDK</div>
            <h2>Eine Spielrunde mit Karten</h2>
            <p>Das Logopädie-Beispiel „Sprachwerkstatt“ verbindet zwei Formulare. Zuerst wird ein Kartensatz angelegt. Jede Spielrunde verweist über das Feld „Kartensatz“ darauf.</p>
            <div className="downloads">
              <a href={'/openhealth-sdk-' + roadmap.version + '.zip'} download><Download size={18} /> Offline-SDK {edition} · ZIP</a>
              <a href="/beispiele/manifest.json" download><Download size={18} /> manifest.json</a>
              <a href="/beispiele/probe.json" download><Download size={18} /> probe.json</a>
            </div>
          </div>
          <div>
            <Code name="manifest.json · Feld im Formular „Spielrunde“">{JSON.stringify(field, null, 2)}</Code>
            <p>Speichere beide Dateien in einem Ordner namens <code>sprachwerkstatt</code>. Das Manifest beschreibt die Felder, die Probe enthält drei gültige und drei ungültige Fälle.</p>
            <p>Entpacke das SDK und lege den Ordner <code>sprachwerkstatt</code> neben <code>sdk.cjs</code>. Mit Node.js 24 kannst du das Beispiel dort offline prüfen.</p>
            <Code>{'node sdk.cjs diagnose\nnode sdk.cjs check sprachwerkstatt\nnode sdk.cjs probe sprachwerkstatt'}</Code>
          </div>
        </section>
        <section className="guide" id="gruppenangebot">
          <div>
            <div className="eyebrow">04 &nbsp; OpenHealth Studio</div>
            <h2>Wer erhält den letzten Platz?</h2>
            <p>Das zweite Beispiel im SDK prüft, wie zwei Empfangskräfte gleichzeitig den letzten Platz vergeben. Beide möglichen Reihenfolgen werden getestet.</p>
            <div className="downloads">
              <a href="/beispiele/studio.json" download><Download size={18} /> Projekt Sprachgruppe · JSON</a>
            </div>
          </div>
          <div>
            <Code>{'node sdk.cjs check beispiele/gruppenangebot\nnode sdk.cjs probe beispiele/gruppenangebot'}</Code>
            <p>Öffne in der Demo als Praxisleitung unter <strong>Module → OpenHealth Studio → Projekt öffnen</strong> die Datei <code>studio.json</code>. Wähle vier Plätze, vergleiche die Rollen und teste den Schulungsfall. Installation und Aktivierung erfolgen getrennt.</p>
            <p>Verwende nur erfundene Angaben. Das Projekt ist unverschlüsselt. Die Datenbankprobe mit getrennten Konten und Wiederherstellung ist in <code>docs/studio.md</code> beschrieben.</p>
          </div>
        </section>
        <section className="guide" id="praxiswechsel">
          <div>
            <div className="eyebrow">05 &nbsp; Persönliche Mappe</div>
            <h2>Welche Unterlagen kommen an?</h2>
            <p>Im <Link href="/funktionen/#praxiswechsel" className="underline underline-offset-4">Testfall mit Maja</Link> öffnest du die Mappe offline im Browser. Ein eigenes Python-Programm übernimmt die Rolle der neuen Praxis. Verwende ausschließlich erfundene Daten.</p>
            <ExerciseDownload path="/openhealth-praxiswechsel-6.0.0-alpha.1.zip" title="Praxiswechsel 6.0 Alpha" />
          </div>
          <div>
            <h3>Den Empfang nachspielen</h3>
            <p>Wähle den Abschlussbericht und den aktuellen Übungsplan aus. Kontrolliere die Vorschau und speichere die Übergabe als <code>lieferung.json</code>. Die Mappe ist verschlüsselt, die separate Übergabedatei ist lesbar. Die private Notiz muss fehlen.</p>
            <p>Im Hauptordner des Quellprojekts prüfst du die Datei mit Python 3 und OpenSSL.</p>
            <Code>{'python3 -B scripts/portfolio_reader.py preview lieferung.json'}</Code>
            <p>Gleiche Herkunft und Person ab. Übernimm zuerst nur den Bericht und lies den Beleg in der Mappe ein. Der Plan bleibt offen. Probiere danach die Berichtigung und den Papierweg aus.</p>
            <p>Details findest du in <code>docs/unterlagenmappe.md</code>, <code>docs/empfangsprogramm.md</code> und <code>docs/mappenformat.md</code>. Die Erprobung mit einem anderen Softwareanbieter steht aus.</p>
          </div>
        </section>
        <section className="guide" id="home">
          <div>
            <div className="eyebrow">06 &nbsp; OpenHealth Home</div>
            <h2>Welche Frage bekommt die Praxis?</h2>
            <p>Bereite mit Maja Testfall <Link href="/funktionen/#home" className="underline underline-offset-4">ihren nächsten Termin</Link> vor. Entpacke die Übung, öffne <code>unterlagen.html</code> offline und lade <code>Maja.ohmappe</code>. Das öffentliche Beispielkennwort lautet <code className="whitespace-nowrap">Maja-Testmappe-7</code>. Verwende ausschließlich erfundene Daten.</p>
            <p>Mit den drei Fragekarten aus <code>Papierprobe.pdf</code> kannst du die Auswahl auch am Tisch durchspielen.</p>
            <ExerciseDownload path={'/openhealth-home-' + roadmap.version + '.zip'} title={'OpenHealth Home ' + edition} />
          </div>
          <div>
            <h3>Von drei Fragen zu einer</h3>
            <p>Im <strong>Tagebuch</strong> stehen vier Übungstage und eine Pause. An zwei Tagen fehlt ein Eintrag. Wähle unter <strong>Gespräch</strong> nur die Frage zum Arbeitstag aus. Kontrolliere in der <strong>Druckvorschau</strong>, dass die zwei anderen Fragen und die Messwerte fehlen.</p>
            <p>Gehe über <strong>Auswahl ändern</strong> zurück. Öffne <code className="whitespace-nowrap">Einladung-West.json</code> mit dem Code für West aus <code>Termincodes.txt</code>. Kreuze die Frage erneut an und prüfe Praxis und Termin. Speichere <code>Terminfrage.json</code> und sichere auch die geänderte Mappe.</p>
            <p>Öffne <code>testpraxis.html</code> in einem zweiten Fenster. Versuche, die Frage zuerst bei Nord abzugeben. Wechsle zu West und gib dieselbe Datei zweimal ab. Nur West darf die Frage lesen. Die Anzeige bleibt bei einem Eingang.</p>
            <p>Speichere Eingangsbeleg und Antwort getrennt. Öffne beide nacheinander unter <strong>Gespräch → Meine Terminfragen</strong>. Die simulierten Praxen laufen vollständig offline. Beim Neuladen beginnt die Übung dort von vorn.</p>
          </div>
        </section>
        <section className="guide" id="terminfragen">
          <div>
            <div className="eyebrow">07 &nbsp; OpenHealth Network</div>
            <h2>Übergabe über die Patienten-App</h2>
            <p>Mit einer <Link href="#installation" className="underline underline-offset-4">lokalen Testinstallation</Link> kannst du auch die Praxisseite prüfen. Aktiviere die Patienten-App außerhalb der Pilotsimulation. Erstelle für diese Probe eine eigene Einladung. Die öffentlichen Codes aus der Offline-Übung gelten nur dort.</p>
            <p>Den Ablauf beschreiben <code>docs/home.md</code>, <code>docs/tagebuch.md</code> und <code>docs/praxisfragen.md</code>. Die Schnittstelle steht in <code>server/openapi-network.json</code>.</p>
          </div>
          <div>
            <h3>Vom Eingang zum Akteneintrag</h3>
            <p>Lege einen Termin für die Testperson an. Wähle in der Testakte <strong>Terminfragen → Einladung ausstellen</strong>. Gib den Termincode getrennt von der Einladung weiter. Prüfe Praxis und Termin in der Mappe und speichere die ausgewählte Frage verschlüsselt.</p>
            <p>Öffne die Patienten-App in einem eigenen Browserprofil und wähle <strong>Terminfrage übermitteln</strong>. Übergib nur <code>Terminfrage.json</code>. Für die persönliche Übergabe gibt es in der Praxis <strong>Frage aus Datei</strong>.</p>
            <p>Nach der Antwort kannst du dieselbe Datei erneut vorlegen und den aktualisierten Beleg in <strong>Meine Terminfragen</strong> öffnen. Prüfe, dass die Praxisakte bis zur gesonderten Dokumentation unverändert bleibt.</p>
          </div>
        </section>
      </div>
      <section className="strip">
        <div className="wrap flex flex-wrap items-center justify-between gap-6">
          <h2>Du hast eine Idee für ein Modul?</h2>
          <Link className="btn btn-ink" href="/projekt/#mitmachen">Beitrag vorbereiten <ArrowRight size={18} /></Link>
        </div>
      </section>
    </>
  )
}
