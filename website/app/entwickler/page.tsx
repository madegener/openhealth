import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { ArrowRight, ArrowUpRight, BookOpen, Braces, Download } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import Code from '@/components/code'
import { Intro, RepoLink } from '@/components/shared'
import { demoUrl } from '@/content/demo'
import { edition } from '@/content/release'
import { pageMetadata } from '@/content/social'
import roadmap from '@/content/roadmap.json'
import { docs, walkthroughs } from '@/content/documentation'
import styles from './entwickler.module.css'

export const metadata = pageMetadata('entwickler', {
  title: 'Für Entwickler',
  description: 'OpenHealth lokal starten, die REST-API erkunden und eigene Module mit dem Offline-SDK testen.',
})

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
            <h2>Offline-SDK herunterladen</h2>
            <p>Für die Formular- und Buchungsbeispiele genügt Node.js 24. Entpacke das SDK und öffne ein Terminal im entpackten Ordner.</p>
            <Code name="Terminal · SDK prüfen">{'node sdk.cjs diagnose'}</Code>
            <p>Der Befehl prüft die Dateien und die mitgelieferten Beispiele. Anschließend kannst du dein eigenes Modul anlegen.</p>
            <Archive path={kit} title={'Offline-SDK ' + edition} />
            <GuideLinks links={[
              ['modules/quickstart/', 'Erstes Modul'],
              ['modules/manifest/', 'Manifest und Prüffälle'],
              ['modules/lifecycle/', 'Installation und Rechte'],
            ]} />
          </section>
        </div>

        <section className={styles.examples}>
          <h2>Was kannst du mit OpenHealth entwickeln?</h2>

          <article id="erweiterung">
            <div>
              <h3>Ein eigenes Formular erstellen</h3>
              <p>Erstelle im Offline-SDK ein Modul für die Ausleihe und Rückgabe von Spielmaterial. Der Test prüft zum Beispiel, ob das Formular eine Stückzahl von null ablehnt.</p>
              <GuideLinks links={[['modules/quickstart/#create-the-module', 'Formulare erstellen und testen (EN)']]} />
            </div>
            <Code name="Terminal · im SDK-Ordner">{'node sdk.cjs new equipment "Materialausleihe"\nnode sdk.cjs check equipment\nnode sdk.cjs probe equipment'}</Code>
          </article>

          <article id="api">
            <div>
              <h3>Patienten und Termine per API abrufen</h3>
              <p>Wie viele Patienten sind in deiner Testpraxis erfasst? Wie viele Termine stehen an einem bestimmten Tag an? Melde dich in der lokalen Demo an und probiere die Abfragen mit dem verlinkten JavaScript aus.</p>
              <GuideLinks links={[['api/sessions/#count-patients-and-appointments', 'JavaScript für die Browserkonsole (EN)']]} />
            </div>
            <Code name="HTTP · mit lokaler Sitzung">{'GET /api/v1/patients?limit=1\nGET /api/v1/appointments?from=2026-03-16&to=2026-03-16'}</Code>
          </article>

          <article id="gruppenangebot">
            <div>
              <h3>Gruppenbuchungen mit Warteliste testen</h3>
              <p>Zwei Personen buchen gleichzeitig den letzten Platz. Teste im Offline-SDK beide Reihenfolgen. Nur eine Person darf eine Zusage erhalten, die andere kommt auf die Warteliste.</p>
              <GuideLinks links={[['modules/reservations/', 'Buchungsregeln testen (EN)']]} />
            </div>
            <Code name="Terminal · im SDK-Ordner">{'node sdk.cjs check beispiele/gruppenangebot\nnode sdk.cjs probe beispiele/gruppenangebot'}</Code>
          </article>
        </section>

        {Object.entries(walkthroughs).map(([id, url]) => (
          <a key={id} id={id} className={styles.moved} href={url} hrefLang="en">
            Diese Übung findest du jetzt in der Dokumentation (EN) <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        ))}

        <section className={styles.reference}>
          <h2>Weiterführende Dokumentation <span>(EN)</span></h2>
          <GuideLinks links={[
            ['start/offline/', 'Offline-Übungen'],
            ['architecture/', 'Aufbau der Anwendung'],
            ['api/sessions/', 'Sitzungen und Rechte'],
            ['api/writes/', 'Änderungen und Fehler'],
            ['api/reference/#series', 'Terminserien'],
          ]} />
        </section>

        <div className={styles.contribute}>
          <Link className="btn btn-ink" href="/projekt/#mitmachen">Beitrag vorbereiten <ArrowRight size={18} /></Link>
          <a href={docs + 'contributing/'} hrefLang="en">Änderungen einreichen (EN) <ArrowUpRight size={16} aria-hidden="true" /></a>
          <Link href="/datenschutz/#demo">Datenschutz in der Demo</Link>
        </div>
      </div>
    </>
  )
}
