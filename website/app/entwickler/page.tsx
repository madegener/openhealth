import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { ArrowRight, ArrowUpRight, BookOpen, Braces, Download } from 'lucide-react'
import Link from 'next/link'
import Code from '@/components/code'
import { Intro, RepoLink } from '@/components/shared'
import { demoUrl } from '@/content/demo'
import { edition } from '@/content/release'
import { pageMetadata } from '@/content/social'
import roadmap from '@/content/roadmap.json'
import example from '@/public/beispiele/manifest.json'

export const metadata = pageMetadata('entwickler', {
  title: 'Für Entwickler',
  description: 'OpenHealth lokal testen, den Aufbau der REST-API kennenlernen und die Beispieldateien für ein eigenes Modul herunterladen.',
})

const configuredDocs = process.env.OPENHEALTH_DOCS_URL?.trim()
const docs = configuredDocs?.startsWith('https://')
  ? configuredDocs.replace(/\/+$/, '') + '/'
  : 'https://docs.openhealth.whatifthis.works/'

function GuideLinks({ links }: { links: [string, string][] }) {
  return (
    <ul className="mt-6 grid gap-2">
      {links.map(([path, label]) => (
        <li key={path}>
          <a className="inline-flex items-center gap-2 font-medium text-[#184dbd] underline-offset-4 hover:underline"
            href={docs + path} hrefLang="en">
            <BookOpen size={17} aria-hidden="true" />
            <span>{label} <span className="text-sm">(EN)</span></span>
          </a>
        </li>
      ))}
    </ul>
  )
}

function Digest({ path }: { path: string }) {
  const hash = createHash('sha256').update(readFileSync('public' + path)).digest('hex')
  return <p>SHA-256<br /><code>{hash}</code></p>
}

function ExerciseDownload({ path, title }: { path: string; title: string }) {
  if (!existsSync('public' + path)) return null
  return (
    <>
      <div className="downloads">
        <a href={path} download><Download size={18} /> {title} · ZIP</a>
      </div>
      <Digest path={path} />
    </>
  )
}

export default function Entwickler() {
  const kit = '/openhealth-sdk-' + roadmap.version + '.zip'
  const field = example.forms.find(form => form.id === 'runde')?.fields.find(field => field.id === 'satz')
  return (
    <>
      <Intro kicker="Für Entwickler" title="Entwickle an OpenHealth mit" actions={
        <div className="mt-7 flex flex-wrap gap-3 max-sm:flex-col">
          <a className="btn btn-blue" href={docs} hrefLang="en">
            <BookOpen size={20} aria-hidden="true" /> Dokumentation (EN) <ArrowUpRight size={17} aria-hidden="true" />
          </a>
          <a className="btn btn-white" href={docs + 'api/reference/'} hrefLang="en">
            <Braces size={20} aria-hidden="true" /> API-Referenz (EN) <ArrowUpRight size={17} aria-hidden="true" />
          </a>
        </div>
      }>
        Erprobe die Anwendung lokal oder beginne mit einem kleinen Formular. Die Beispieldateien kannst du direkt im Texteditor öffnen.
        {' '}Die <a className="underline underline-offset-4" href={demoUrl}>Online-Demo</a> öffnet sich ohne Anmeldung im Lesemodus.
        {' '}<Link className="underline underline-offset-4" href="/datenschutz/#demo">Datenschutz in der Demo</Link>
      </Intro>
      <div className="wrap guides">
        <section className="guide" id="installation">
          <div>
            <div className="eyebrow">01 &nbsp; Lokale Demo · {edition}</div>
            <h2>Testumgebung starten</h2>
            <p>Du brauchst eine Arbeitskopie der OpenHealth-Anwendung, Node.js 24, Docker Compose v2, OpenSSL und eine POSIX-Shell. Starte die Demo im Hauptordner der Anwendung.</p>
            <p>Falls schon eine Demo läuft, sichere zuerst Daten und Konfiguration. Prüfe den Wiederanlauf in einer leeren Testumgebung. Die Schritte für den Wechsel stehen in <code>docs/wartung.md</code>.</p>
            <RepoLink />
            <GuideLinks links={[
              ['start/demo/', 'Lokale Demo einrichten'],
              ['start/development/', 'Entwicklungsumgebung aufsetzen'],
            ]} />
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
            <GuideLinks links={[
              ['architecture/', 'Eine Anfrage durch den Code verfolgen'],
              ['api/sessions/', 'Sitzungen und Berechtigungen'],
              ['api/writes/', 'Änderungen und Fehler behandeln'],
            ]} />
          </div>
          <div>
            <Code name="Projektstruktur">{'web/       Oberfläche mit React und Vite\nserver/    Express und REST-API v1\nshared/    Typen und Prüfregeln\nmodules/   Fachmodule und Formulare'}</Code>
            <p>Der Endpunkt <code>GET /api/v1/health</code> prüft die Verbindung zur Datenbank. Die Verträge für Terminserien findest du in der <a className="underline underline-offset-4" href={docs + 'api/reference/#series'} hrefLang="en">API-Referenz für Terminserien (EN)</a> und in <code>server/openapi-series.json</code>.</p>
          </div>
        </section>
        <section className="guide" id="module">
          <div>
            <div className="eyebrow">03 &nbsp; Modul-SDK</div>
            <h2>Eine Spielrunde mit Karten</h2>
            <p>Das Logopädie-Beispiel „Sprachwerkstatt“ verbindet zwei Formulare. Zuerst wird ein Kartensatz angelegt. Jede Spielrunde verweist über das Feld „Kartensatz“ darauf.</p>
            <div className="downloads">
              <a href={kit} download><Download size={18} /> Offline-SDK {edition} · ZIP</a>
              <a href="/beispiele/manifest.json" download><Download size={18} /> manifest.json</a>
              <a href="/beispiele/probe.json" download><Download size={18} /> probe.json</a>
            </div>
            <Digest path={kit} />
            <GuideLinks links={[
              ['modules/quickstart/', 'Das erste Modul entwickeln'],
              ['modules/manifest/', 'Manifest und Prüffälle nachschlagen'],
              ['modules/lifecycle/', 'Module installieren und Zugriffe prüfen'],
            ]} />
          </div>
          <div>
            <Code name="manifest.json · Feld im Formular „Spielrunde“">{JSON.stringify(field, null, 2)}</Code>
            <p>Im selben SDK kannst du auch ein <Link href="#landesmodul-sdk" className="underline underline-offset-4">Landesprofil und seine Folgefassung</Link> prüfen.</p>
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
            <GuideLinks links={[['modules/reservations/', 'Gruppenbuchungen und Warteliste testen']]} />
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
            <GuideLinks links={[['api/portfolio/', 'Dokumente übergeben und den Empfang prüfen']]} />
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
            <ExerciseDownload path="/openhealth-home-7.0.0-alpha.1.zip" title="OpenHealth Home 7.0 Alpha" />
            <GuideLinks links={[['api/network/#rehearse-with-two-offline-practices', 'Terminfragen mit zwei Testpraxen erproben']]} />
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
            <GuideLinks links={[
              ['api/network/#choose-a-transfer-method', 'Terminfragen übermitteln'],
              ['api/reference/#network', 'API-Endpunkte für Terminfragen'],
            ]} />
          </div>
          <div>
            <h3>Vom Eingang zum Akteneintrag</h3>
            <p>Lege einen Termin für die Testperson an. Wähle in der Testakte <strong>Terminfragen → Einladung ausstellen</strong>. Gib den Termincode getrennt von der Einladung weiter. Prüfe Praxis und Termin in der Mappe und speichere die ausgewählte Frage verschlüsselt.</p>
            <p>Öffne die Patienten-App in einem eigenen Browserprofil und wähle <strong>Terminfrage übermitteln</strong>. Übergib nur <code>Terminfrage.json</code>. Für die persönliche Übergabe gibt es in der Praxis <strong>Frage aus Datei</strong>.</p>
            <p>Nach der Antwort kannst du dieselbe Datei erneut vorlegen und den aktualisierten Beleg in <strong>Meine Terminfragen</strong> öffnen. Prüfe, dass die Praxisakte bis zur gesonderten Dokumentation unverändert bleibt.</p>
          </div>
        </section>
        <section className="guide" id="haushalt">
          <div>
            <div className="eyebrow">08 &nbsp; OpenHealth Home · Haushalt</div>
            <h2>Wer holt Maja um 11 Uhr ab?</h2>
            <p>Probiere die <Link href="/funktionen/#haushalt" className="underline underline-offset-4">Umbuchung</Link> mit erfundenen Daten offline aus. Entpacke die Dateien und öffne <code>unterlagen.html</code>. Lade <code>Maja.ohmappe</code> mit dem öffentlichen Beispielkennwort <code className="whitespace-nowrap">Maja-Testmappe-8</code>.</p>
            <p>Die Anleitung in <code>Zuerst lesen.txt</code> führt durch die Übung. Für die Fahrt und die Anzeige reichen zwei weitere Browserfenster.</p>
            <ExerciseDownload path="/openhealth-haushalt-8.0.0-alpha.1.zip" title="Haushalt 8.0 Alpha" />
            <p>Die Termindateien sind lesbar und unsigniert. Prüfe Quelle, Kennung und Uhrzeit. Gib der Begleitperson nur die Anfrage und den getrennten Übergabecode. Die Mappe bleibt bei Maja.</p>
          </div>
          <div>
            <h3>Vorschlag und Bestätigung unterscheiden</h3>
            <p>Lies unter <strong>Haushalt → Tagesplan</strong> die Datei <code>01-Vorschlag.json</code> ein. Vergleiche die Zeiten vor der Übernahme. Der Termin um 10:30 Uhr bleibt bestehen. Erst mit <code>02-Umbuchung.json</code> verschiebt er sich auf 11:30 Uhr.</p>
            <p>Unter <strong>Begleitung</strong> siehst du die frühere Zusage für 10 Uhr. Informiere den Bruder über die Änderung und frage ihn für 11 Uhr neu an. Öffne die Anfrage in <code>begleitung.html</code> mit dem getrennten Übergabecode. Speichere die Antwort und lies sie in der Mappe ein.</p>
            <p>Ordne unter <strong>Geräte</strong> die Testlampe und die Taste zu. Wähle die Abfahrt aus, prüfe den Signalplan und speichere ihn. Starte in <code>anzeige.html</code> die Übungsuhr, wähle 10:15 Uhr und übernimm <code>Signalplan.json</code> für Kanal A. Erst um 11 Uhr soll das Licht angehen.</p>
            <p>Schalte die Teststeuerung aus. Prüfe zum Schluss mit <code>03-Absage.json</code>, was mit der Abholung und dem Hinweis passiert. Übergib der Anzeige den leeren Ersatzplan. Informiere die Begleitung selbst und sichere die Mappe nach jeder Änderung.</p>
          </div>
        </section>
        <section className="guide" id="regel">
          <div>
            <div className="eyebrow">09 &nbsp; Modul-SDK · Haushalt</div>
            <h2>Wann erscheint der Hinweis?</h2>
            <p>Unter <strong>Haushalt → Regeln</strong> kannst du die Wegezeit ändern und die Regel mit drei Testterminen prüfen. Für dieselbe Probe im <Link href="#module" className="underline underline-offset-4">Offline-SDK</Link> genügt das mitgelieferte Beispiel.</p>
            <p>Die persönliche Liste funktioniert auch ohne angeschlossene Geräte. Ein Wechsel der Haussteuerung erfordert eine neue Zuordnung von Lampe und Taste.</p>
          </div>
          <div>
            <Code>{'node sdk.cjs rule beispiele/abfahrtsregel.json'}</Code>
            <p>Eine Umbuchung, eine Absage und eine Ruhezeit lassen genau den Hinweis um 11 Uhr übrig. Für eine eigene Probe speichere die exportierte <code>Abfahrtsregel.json</code> neben <code>sdk.cjs</code>.</p>
            <Code>{'node sdk.cjs rule Abfahrtsregel.json'}</Code>
            <p>Die Prüfung steuert keine Geräte an. Für den separaten Test der Home-Assistant-Schnittstelle haben wir eine isolierte Installation mit virtuellen Geräten verwendet. Die Erprobung mit echter Hardware steht aus.</p>
            <p>Im Quellprojekt findest du die Anleitungen unter <code>docs/haushalt.md</code>, <code>docs/terminabgleich.md</code>, <code>docs/begleitung.md</code>, <code>docs/haussteuerung.md</code> und <code>docs/sdk-werkstatt.md</code>.</p>
          </div>
        </section>
        <section className="guide" id="entlassung">
          <div>
            <div className="eyebrow">10 &nbsp; Entlassung · 9.0 Alpha</div>
            <h2>Wer kümmert sich nach der Klinik um Lea?</h2>
            <p>Bei <Link href="/funktionen/#entlassung" className="underline underline-offset-4">Leas Entlassung</Link> arbeiten sechs Testeinrichtungen mit getrennten Beständen. Entpacke die ZIP-Datei. Öffne <code>entlassung.html</code> und wähle <strong>Probe beginnen</strong>. Du kannst Nachrichten im Browser weitergeben oder die Übergabe per Datei erproben.</p>
            <ExerciseDownload path="/openhealth-entlassung-9.0.0-alpha.1.zip" title="Entlassung 9.0 Alpha" />
            <p>Verwende nur die erfundenen Testdaten. Die Nachrichten sind lesbar und unsigniert. Die Übung simuliert die Abstimmung zwischen Einrichtungen. Es werden keine echten Aufträge vergeben oder medizinischen Entscheidungen getroffen.</p>
            <p>Um einen Ausfall zu testen, wähle <strong>Verbindung unterbrechen</strong>. Bereite eine Nachricht vor und prüfe unter <strong>Postfach → Ausgang → Ausgabe prüfen</strong> den Empfänger. Wähle <strong>Ersatzweg simulieren</strong> und anschließend <strong>Wieder verbinden</strong>. Die Nachricht darf nur einmal im Eingang stehen.</p>
            <p>Für getrennte Geräte öffnest du unter <strong>Bestand wieder öffnen</strong> je eine Beispieldatei aus dem Ordner <code>Stellen</code>. Verwende das <Link href="#uebersicht" className="underline underline-offset-4">Übungskennwort</Link> aus dem nächsten Abschnitt. In der Praxis wartet die Berichtigung auf Prüfung.</p>
          </div>
          <div>
            <h3>Drei offene Punkte bis zum Abschluss verfolgen</h3>
            <p>Wähle in der Klinik <strong>Drei Aufträge vorbereiten</strong>. Prüfe vor dem Bestätigen, wer welche Nachricht erhält. Nach den Empfangsbelegen bleiben alle drei Punkte offen.</p>
            <p>Pflege Nord gibt die Anfrage zurück. Frage Pflege Süd an. Bestätige nach der Zusage in der Klinik den vereinbarten Besuch. In der Praxis prüfst du, auf welche Planfassung sich die Antwort der Apotheke bezieht. Dokumentiere die Klärung.</p>
            <p>Übergib denselben Befund zweimal. Ordne ihn einmal zu, prüfe die Fassung und halte die Rückmeldung an Lea fest. Alle drei Punkte sind abgeschlossen. Nach dem Schichtwechsel folgt eine Berichtigung. Prüfe, dass nur der Laborvorgang wieder offen ist und die frühere Rückmeldung erhalten bleibt.</p>
            <p>Wähle vor dem Schließen bei jeder Stelle, die du behalten möchtest, <strong>Bestand sichern</strong>. Den Ablauf findest du unter <code>docs/entlassung.md</code> und <code>docs/plan-und-befund.md</code>. In der lokalen Testinstallation führt der Weg über <strong>Module → OpenHealth Studio → Connect &amp; Research</strong>.</p>
          </div>
        </section>
        <section className="guide" id="uebersicht">
          <div>
            <div className="eyebrow">11 &nbsp; Persönliche Übersicht</div>
            <h2>Was sieht Lea auf ihrem Gerät?</h2>
            <p>Öffne aus der <Link href="#entlassung" className="underline underline-offset-4">Entlassungsübung</Link> die Seite <code>uebersicht.html</code>. Wähle die Beispieldatei <code>Lea.ohsicht</code> und gib das öffentliche Übungskennwort <code>Lea-Testuebersicht-9</code> ein. Die Seite funktioniert offline.</p>
            <p>Pflege Süd hat den ersten Besuch zugesagt. Plan und Laborbefund sind noch offen. Vergleiche über <strong>Neuen Stand laden</strong> die Dateien <code>Lea-Abschluss.ohsicht</code>, <code>Lea-Berichtigung.ohsicht</code> und <code>Lea-Neupruefung.ohsicht</code> nacheinander. Nur die Berichtigung öffnet den Laborvorgang erneut.</p>
            <p>Eine eigene Probe hat eine andere Fallkennung. Wähle dafür in der Klinik <strong>Für Lea ausgeben</strong> und vergib ein eigenes Kennwort.</p>
            <p>Bewahre beide HTML-Dateien der Übung auf. Auch bei einem Rückwechsel brauchst du sie zum Öffnen der gesicherten Bestände und persönlichen Ausgaben. Version 8.0 kann diese Dateien nicht lesen.</p>
          </div>
          <div>
            <h3>Sprache, Auswahl und Sperre prüfen</h3>
            <p>Wechsle die Sprache von Deutsch auf Englisch. Vergleiche die Fristen, Uhrzeiten, Einheiten und Dokumentbezüge. Prüfe, ob erkennbar ist, wo eine Übersetzung fehlt.</p>
            <p>Wähle für die freiwillige Notfallübersicht einzelne Kontakte und Angaben. Vergleiche in der Vorschau die Quelle und das Prüfdatum. Solange ein Widerspruch offen ist, darf eine Planangabe nicht als bestätigt erscheinen.</p>
            <p>Speichere die Auswahl mit einem eigenen Kennwort. Öffne <code>Auszug.ohhilfe</code> in derselben Ansicht und prüfe, welche Angaben enthalten sind. Wähle <strong>Sperren</strong>. Alle persönlichen Inhalte sollen verschwinden. Papier und PDF bleiben lesbar und können veraltet sein. Die Anleitung steht in <code>docs/notfalluebersicht.md</code>.</p>
          </div>
        </section>
        <section className="guide" id="landesmodule">
          <div>
            <div className="eyebrow">12 &nbsp; Landesmodule · {edition}</div>
            <h2>Sechs Sitzungen und zwei Testbelege</h2>
            <p>Wie unterscheiden sich die Belege für <Link href="/funktionen/#landesmodule" className="underline underline-offset-4">Noras Physiotherapie</Link>? Entpacke die ZIP-Datei und öffne <code>landesmodule.html</code> im Browser. Für diese Übung brauchst du keinen Praxisserver.</p>
            <ExerciseDownload path={'/openhealth-landesmodule-' + roadmap.version + '.zip'} title={'Landesmodule ' + edition} />
            <p>Die Insel Auen ist erfunden. Beide Profile verwenden Testregeln. Die Belege dienen ausschließlich der Übung. Für ein reales Landesprofil fehlen ein zuständiges Fachteam und eine örtliche Prüfung.</p>
            <GuideLinks links={[
              ['germany/physiotherapy/', 'Physiotherapie in Deutschland erproben'],
              ['germany/billing/', 'Heilmittelabrechnung in Deutschland'],
            ]} />
          </div>
          <div>
            <h3>Den Stichtag im Beleg finden</h3>
            <ol>
              <li>Wähle <strong>Deutschland</strong> oder <strong>Insel Auen</strong> und dann <strong>Serie planen</strong>. Wechsle zwischen Deutsch und Englisch. Das gewählte Landesprofil bleibt gleich.</li>
              <li>Wähle <strong>Termin absagen</strong> für den 13. Januar und <strong>Ersatz einplanen</strong> für den 14. Januar 2027. Bestätige die ersten drei Sitzungen.</li>
              <li>Wähle <strong>Regelwechsel prüfen</strong>. Kontrolliere die neuen Testcodes und die Pflegefrist. Bestätige die Prüfung, wähle <strong>Freigeben</strong> und bestätige die nächsten drei Sitzungen.</li>
              <li>Wähle <strong>Beleg erstellen</strong>. Am 15. Januar wechselt der Code in Deutschland von DE-A zu DE-B, auf der Insel von XZ-1 zu XZ-2. Beide Belege müssen sechs Sitzungen und 180 Minuten ergeben.</li>
              <li>Öffne nach dem ersten Beleg <strong>Vergleich → Prüfergebnis einlesen</strong>. Wähle im Ordner <code>Ergebnisse</code> immer das andere Profil. In Deutschland lädst du <code>XZ.ohvergleich</code>, auf der Insel <code>DE.ohvergleich</code>.</li>
              <li>Wähle vor dem Schließen <strong>Stand sichern</strong>. Die Datei mit der Endung <code>.ohserie</code> lässt sich auf der Startseite der Übung wieder öffnen.</li>
            </ol>
          </div>
        </section>
        <section className="guide" id="landesmodul-sdk">
          <div>
            <div className="eyebrow">13 &nbsp; Pflegewechsel</div>
            <h2>Landesprofil und Korrektur prüfen</h2>
            <p>Team C übernimmt von Team B das Profil der Insel Auen. Es korrigiert die Beschriftung der Kennung. Prüfe, welche Version gilt, wer Rückfragen beantwortet und wie lange das Team die Fassung betreut.</p>
            <p>Wähle nach dem Inselbeleg <strong>Pflegewechsel → Korrektur prüfen</strong>. Du kannst die eingebaute Fassung verwenden oder <code>Module/XZ-1.1.1.ohland</code> einlesen. Prüfe auch das Team und den Testschlüssel. Vergleiche nach der Freigabe den Originalbeleg mit der Vorschau.</p>
            <p>Wähle unter <strong>Pflegewechsel</strong> nun <strong>Rückwechsel prüfen</strong> und nach deiner Prüfung <strong>Vorversion wiederherstellen</strong>. Der frühere Beleg bleibt erhalten.</p>
          </div>
          <div>
            <h3>Beide Fassungen offline prüfen</h3>
            <p>Öffne im entpackten <Link href="#module" className="underline underline-offset-4">Modul-SDK</Link> ein Terminal und führe diese Befehle mit Node.js 24 aus. Beim Vergleich gibst du zuerst die bisherige Fassung an.</p>
            <Code>{'node sdk.cjs diagnose\nnode sdk.cjs country beispiele/country/xz-1.1.0.json\nnode sdk.cjs country beispiele/country/xz-1.1.0.json beispiele/country/xz-1.1.1.json'}</Code>
            <p>Die Korrektur behält beide Regeln und alle fünf Prüffälle bei. Das SDK meldet den Teamwechsel unter <code>previous.teamChanged</code>. Das Schema findest du in <code>modules/country.schema.json</code>.</p>
            <p>Im vollständigen Projekt vergleicht <code>npm run test:country-build</code> zwei getrennte Paketbauten. Den Ablauf beschreibt <code>docs/landesmodule-paketbau.md</code>.</p>
          </div>
        </section>
      </div>
      <section className="strip">
        <div className="wrap flex flex-wrap items-center justify-between gap-6">
          <h2>Du hast eine Idee für ein Modul?</h2>
          <div className="flex flex-wrap gap-3">
            <Link className="btn btn-ink" href="/projekt/#mitmachen">Beitrag vorbereiten <ArrowRight size={18} /></Link>
            <a className="btn btn-white" href={docs + 'contributing/'} hrefLang="en">Änderungen einreichen (EN) <ArrowUpRight size={17} aria-hidden="true" /></a>
          </div>
        </div>
      </section>
    </>
  )
}
