import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { ArrowRight, ArrowUpRight, BookOpen, Braces, ChevronDown, Download } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import Code from '@/components/code'
import { Intro, RepoLink } from '@/components/shared'
import { demoUrl } from '@/content/demo'
import { edition } from '@/content/release'
import { pageMetadata } from '@/content/social'
import roadmap from '@/content/roadmap.json'
import ExampleList from './example-list'
import styles from './entwickler.module.css'

export const metadata = pageMetadata('entwickler', {
  title: 'Für Entwickler',
  description: 'OpenHealth lokal starten, die REST-API erkunden und eigene Module mit dem Offline-SDK testen.',
})

const configuredDocs = process.env.OPENHEALTH_DOCS_URL?.trim()
const docs = configuredDocs?.startsWith('https://')
  ? configuredDocs.replace(/\/+$/, '') + '/'
  : 'https://docs.openhealth.whatifthis.works/'
const kit = '/openhealth-sdk-' + roadmap.version + '.zip'

function GuideLinks({ links }: { links: [string, string][] }) {
  return (
    <ul className={styles.links} aria-label="Englische Dokumentation">
      {links.map(([path, label]) => (
        <li key={path}>
          <a href={docs + path} hrefLang="en">{label} <ArrowUpRight size={15} aria-hidden="true" /></a>
        </li>
      ))}
    </ul>
  )
}

function DownloadLink({ path, title }: { path: string; title: string }) {
  return <a className={styles.download} href={path} download><Download size={16} aria-hidden="true" />{title}</a>
}

function Archive({ path, title }: { path: string; title: string }) {
  if (!existsSync('public' + path)) return null
  const hash = createHash('sha256').update(readFileSync('public' + path)).digest('hex')
  return (
    <div className={styles.archive}>
      <DownloadLink path={path} title={title + ' · ZIP'} />
      <details>
        <summary>SHA-256</summary>
        <code>{hash}</code>
      </details>
    </div>
  )
}

function Example({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <details className={styles.example}>
      <summary>{title}<ChevronDown size={20} aria-hidden="true" /></summary>
      <div id={id} className={styles.instructions}>{children}</div>
    </details>
  )
}

export default function Entwickler() {
  return (
    <>
      <div className={styles.hero}>
        <Image className={styles.art} src="/medikamentendrohne.webp" alt="" width={1672} height={941} preload />
        <Intro kicker="Für Entwickler" title="Entwickle an OpenHealth mit" actions={
          <div className={styles.actions}>
            <a className="btn btn-blue" href={docs} hrefLang="en">
              <BookOpen size={20} aria-hidden="true" /> Dokumentation (EN) <ArrowUpRight size={17} aria-hidden="true" />
            </a>
            <a className="btn btn-white" href={docs + 'api/reference/'} hrefLang="en">
              <Braces size={20} aria-hidden="true" /> API-Referenz (EN) <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </div>
        }>
          Erkunde die <a className="underline underline-offset-4" href={demoUrl}>Online-Demo</a> oder entwickle dein erstes Modul mit dem Offline-SDK.
        </Intro>
      </div>

      <div className={'wrap ' + styles.content}>
        <div className={styles.start}>
          <section id="installation">
            <h2>Lokal starten</h2>
            <p>Installiere Node.js 24, Docker Compose v2 und OpenSSL. Starte die Demo im Projektordner mit einer POSIX-Shell.</p>
            <Code>{'npm run demo'}</Code>
            <p>Öffne <code>127.0.0.1:5174</code> und melde dich über Keycloak als <code>admin@openhealth.local</code> an. Das Kennwort steht in <code>.env.demo</code> unter <code>ADMIN_PASSWORD</code>.</p>
            <p>Nutze nur Testdaten. Mit <code>npm run demo:stop</code> beendest du die Dienste.</p>
            <RepoLink />
            <GuideLinks links={[
              ['start/demo/', 'Lokale Demo'],
              ['start/development/', 'Entwicklungsumgebung'],
            ]} />
          </section>
          <section id="module">
            <h2>Ein Modul testen</h2>
            <p>Entpacke das SDK und teste die „Sprachwerkstatt“. Das Beispiel verknüpft einen Kartensatz mit einer Spielrunde.</p>
            <Code>{'node sdk.cjs check beispiele/sprachwerkstatt\nnode sdk.cjs probe beispiele/sprachwerkstatt'}</Code>
            <p>Das Manifest legt die Felder fest. Die Probe prüft drei gültige und drei ungültige Fälle.</p>
            <Archive path={kit} title={'Offline-SDK ' + edition} />
            <div className={styles.files}>
              <DownloadLink path="/beispiele/manifest.json" title="manifest.json" />
              <DownloadLink path="/beispiele/probe.json" title="probe.json" />
            </div>
            <GuideLinks links={[
              ['modules/quickstart/', 'Erstes Modul'],
              ['modules/manifest/', 'Manifest und Prüffälle'],
              ['modules/lifecycle/', 'Installation und Rechte'],
            ]} />
          </section>
        </div>

        <section className={styles.reference}>
          <h2>Architektur und API <span>(EN)</span></h2>
          <GuideLinks links={[
            ['architecture/', 'Aufbau der Anwendung'],
            ['api/sessions/', 'Sitzungen und Rechte'],
            ['api/writes/', 'Änderungen und Fehler'],
            ['api/reference/#series', 'Terminserien'],
          ]} />
        </section>

        <ExampleList>
          <h2>Beispiele zum Ausprobieren</h2>
          <Example id="gruppenangebot" title="Den letzten Platz in einer Gruppe vergeben">
            <p>Teste mit dem SDK, was passiert, wenn zwei Empfangskräfte gleichzeitig den letzten Platz buchen.</p>
            <Code>{'node sdk.cjs check beispiele/gruppenangebot\nnode sdk.cjs probe beispiele/gruppenangebot'}</Code>
            <DownloadLink path="/beispiele/studio.json" title="Projekt Sprachgruppe · JSON" />
            <GuideLinks links={[['modules/reservations/', 'Gruppenbuchungen und Warteliste']]} />
          </Example>
          <Example id="praxiswechsel" title="Dokumente an eine neue Praxis übergeben">
            <p>Wähle in <Link href="/funktionen/#praxiswechsel">Majas Mappe</Link> den Bericht und den Übungsplan. Speichere die Übergabe als <code>lieferung.json</code>. Die Datei ist unverschlüsselt.</p>
            <p>Prüfe im Projektordner mit Python 3 und OpenSSL, ob die private Notiz fehlt.</p>
            <Code>{'python3 -B scripts/portfolio_reader.py preview lieferung.json'}</Code>
            <Archive path="/openhealth-praxiswechsel-6.0.0-alpha.1.zip" title="Praxiswechsel 6.0 Alpha" />
            <GuideLinks links={[['api/portfolio/', 'Übergabe und Empfang']]} />
          </Example>
          <Example id="home" title="Eine Terminfrage an die Praxis senden">
            <p>Öffne <code>unterlagen.html</code> und lade <code>Maja.ohmappe</code> mit <code>Maja-Testmappe-7</code>. Wähle eine Frage aus und prüfe in <code>testpraxis.html</code>, welche Praxis sie erhält.</p>
            <Archive path="/openhealth-home-7.0.0-alpha.1.zip" title="OpenHealth Home 7.0 Alpha" />
            <div id="terminfragen">
              <p>Für die Patienten-App brauchst du eine eigene Einladung aus der lokalen Testakte. Übertrage nur <code>Terminfrage.json</code> und gib den Termincode getrennt weiter.</p>
              <GuideLinks links={[
                ['api/network/#rehearse-with-two-offline-practices', 'Offline-Übung'],
                ['api/network/#choose-a-transfer-method', 'Übertragung per App'],
                ['api/reference/#network', 'API für Terminfragen'],
              ]} />
            </div>
          </Example>
          <Example id="haushalt" title="Eine Abholung nach einer Umbuchung planen">
            <p>Öffne <code>unterlagen.html</code> und lade <code>Maja.ohmappe</code> mit <code>Maja-Testmappe-8</code>. Vergleiche die neue Uhrzeit in <code>begleitung.html</code> und <code>anzeige.html</code>.</p>
            <Archive path="/openhealth-haushalt-8.0.0-alpha.1.zip" title="Haushalt 8.0 Alpha" />
            <div id="regel">
              <p>Prüfe im SDK, wann der Abfahrtshinweis erscheint.</p>
              <Code>{'node sdk.cjs rule beispiele/abfahrtsregel.json'}</Code>
            </div>
          </Example>
          <Example id="entlassung" title="Leas Entlassung aus der Klinik begleiten">
            <p>Öffne <code>entlassung.html</code> und wähle „Probe beginnen“. Verfolge die Übergaben zwischen sechs Testeinrichtungen.</p>
            <Archive path="/openhealth-entlassung-9.0.0-alpha.1.zip" title="Entlassung 9.0 Alpha" />
            <p id="uebersicht">Für Leas Ansicht öffnest du <code>uebersicht.html</code>. Lade <code>Lea.ohsicht</code> mit <code>Lea-Testuebersicht-9</code> und vergleiche die Angaben mit <code>Lea-Berichtigung.ohsicht</code>.</p>
          </Example>
          <Example id="landesmodule" title="Zwei Landesprofile für Physiotherapie vergleichen">
            <p>Öffne <code>landesmodule.html</code> und plane sechs Sitzungen für Deutschland und die erfundene Insel Auen. Vergleiche die Testbelege mit <code>XZ.ohvergleich</code>.</p>
            <Archive path={'/openhealth-landesmodule-' + roadmap.version + '.zip'} title={'Landesmodule ' + edition} />
            <div id="landesmodul-sdk">
              <p>Vergleiche das ursprüngliche Profil mit der Korrektur im SDK.</p>
              <Code>{'node sdk.cjs country beispiele/country/xz-1.1.0.json beispiele/country/xz-1.1.1.json'}</Code>
            </div>
            <GuideLinks links={[
              ['germany/physiotherapy/', 'Physiotherapie in Deutschland'],
              ['germany/billing/', 'Heilmittelabrechnung'],
            ]} />
          </Example>
        </ExampleList>

        <div className={styles.contribute}>
          <Link className="btn btn-ink" href="/projekt/#mitmachen">Beitrag vorbereiten <ArrowRight size={18} /></Link>
          <a href={docs + 'contributing/'} hrefLang="en">Änderungen einreichen (EN) <ArrowUpRight size={16} aria-hidden="true" /></a>
          <Link href="/datenschutz/#demo">Datenschutz in der Demo</Link>
        </div>
      </div>
    </>
  )
}
