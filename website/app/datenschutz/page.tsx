import { ProjectContact, ProjectEmail } from '@/components/project-contact'
import { Intro } from '@/components/shared'
import { pageMetadata } from '@/content/social'
import styles from './privacy.module.css'

export const metadata = pageMetadata('datenschutz', {
  title: 'Datenschutzerklärung',
  description: 'Welche Daten OpenHealth beim Besuch der Website, in der Online-Demo und bei Kontakt per E-Mail verarbeitet und wie du deine Rechte ausübst.',
})

const sections = [
  {
    id: 'kontakt',
    title: 'Wer ist verantwortlich?',
    content: <>
      <ProjectContact />
      <p>Für Fragen zum Datenschutz und zur Ausübung deiner Rechte erreichst du mich per E-Mail oder
        per Post. Bei Briefen an die c/o-Anschrift kann die Polyxo Studios GmbH die Angaben
        auf dem Umschlag sehen.</p>
    </>,
  },
  {
    id: 'hosting',
    title: 'Hosting und Zugriffsprotokolle',
    content: <>
      <p>Die Projektwebsite, die englische Dokumentation und die Online-Demo laufen auf Servern
        der <a href="https://docs.hetzner.com/de/general/company-and-policy/data-protection-at-hetzner/">Hetzner Online GmbH</a> in Deutschland.</p>
      <p>Beim Aufruf einer Seite oder einem Download erhält der Server deine IP-Adresse, den Zeitpunkt
        und die angeforderte Adresse. Je nach Einstellung übermittelt dein Browser auch Angaben zum
        Gerät, zur Browserversion und zur Seite, von der du kommst. Ohne die Verbindungsdaten kann
        der Server die angeforderten Inhalte nicht an dich senden.</p>
      <p>Zugriffsprotokolle können außerdem den Antwortstatus enthalten. Sie werden nach <strong>14 Tagen</strong> gelöscht.
        Ich nutze sie, um Fehler zu finden und Angriffe zu erkennen. Mein berechtigtes Interesse ist
        der sichere und zuverlässige Betrieb des Angebots gemäß Art. 6 Abs. 1 Buchst. f DSGVO.</p>
    </>,
  },
  {
    id: 'website',
    title: 'Website und Dokumentation',
    content: <>
      <p>Du kannst die Seiten ohne Konto lesen. Schriften, Bilder und Skripte werden vom jeweiligen
        Projektserver geladen. Ich setze auf diesen Seiten keine Analyse- oder Werbecookies ein.
        Die Suche in der Roadmap und der Dokumentation verarbeitet deine Suchbegriffe im Browser.</p>
      <p>Wenn du in der Dokumentation die Darstellung umstellst, merkt sich dein Browser die Auswahl
        lokal unter <code>theme</code>. Sie bleibt dort, bis du sie änderst oder die Websitedaten löschst.
        Die Speicherung dient der von dir gewählten Darstellung (§ 25 Abs. 2 Nr. 2 TDDDG).</p>
      <p>Die Feedbackvorlage und die heruntergeladenen Offline-Übungen bearbeitest du auf deinem Gerät.
        Sie senden deine Eingaben nicht automatisch an mich. Manche Übungsdateien sind unverschlüsselt.
        Lösche gespeicherte Dateien selbst, wenn du sie nicht mehr brauchst.</p>
      <p>GitHub ist als externer Link eingebunden. Erst wenn du dem Link folgst, erhält GitHub die
        Verbindungsdaten deines Browsers. Für die Verarbeitung dort gilt die{' '}
        <a href="https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement">Datenschutzerklärung von GitHub</a>.
        Beiträge im öffentlichen Repository sind für andere sichtbar.</p>
    </>,
  },
  {
    id: 'demo',
    title: 'Online-Demo',
    content: <>
      <p className={styles.notice}><strong>Die Online-Demo ist frei zugänglich und schreibgeschützt.</strong>{' '}
        Du brauchst kein Konto. Die Personen, Akten und Termine sind erfunden.
        Bitte verwende auch bei der Suche keine echten Patienten- oder Gesundheitsdaten.</p>
      <p>Dein Browser erzeugt die Beispieldaten beim Öffnen der Demo. Suchbegriffe und Filter
        verarbeitet er nur im Arbeitsspeicher. Wenn du die Seite neu lädst, beginnt die Demo
        von vorn. Die Demo hat keine Verbindung zu einer Praxisdatenbank.</p>
      <p>Für die Demo setzt die Anwendung keine Anmelde- oder Tracking-Cookies. Beim Laden der
        Seite und ihrer Dateien fallen die unter <a href="#hosting">Hosting und Zugriffsprotokolle</a>{' '}
        beschriebenen Verbindungsdaten an.</p>
    </>,
  },
  {
    id: 'umfrage',
    title: 'Umfrage zum Projekt',
    content: <>
      <p>Die Teilnahme ist freiwillig. Ich werte die Antworten aus, um Funktionen, Mitarbeit, Tests und
        die mögliche Gründung einer Genossenschaft zu planen. Bitte trage keine Namen,
        Patienten- oder Gesundheitsdaten ein.</p>
      <p>Beim direkten Absenden speichere ich deine Antworten mit Eingangszeit, Bestätigung
        der Einwilligung und einem zufallsbasierten Code auf dem Projektserver, getrennt von
        der Praxissoftware. Du kannst ohne E-Mail-Adresse teilnehmen. Für Rückfragen und
        Einladungen zur Mitarbeit, zu Tests oder Gesprächen zur Genossenschaft speichere und nutze ich deine
        Adresse zusammen mit den Antworten nur mit deiner gesonderten Einwilligung.</p>
      <p>Grundlage für die Auswertung und die freiwillige Kontaktaufnahme ist jeweils deine
        Einwilligung (Art. 6 Abs. 1 Buchst. a DSGVO). Du kannst sie jederzeit mit Wirkung für die
        Zukunft einzeln per E-Mail an <ProjectEmail /> widerrufen. Den Code aus deiner Bestätigung
        kannst du zur Zuordnung angeben. Ohne Code oder Kontaktadresse kann ich einzelne Antworten
        unter Umständen nicht wiederfinden.</p>
      <p>Die Umfrageantworten und Kontaktangaben lösche ich nach Abschluss der Auswertung und
        Kontaktaufnahme, spätestens nach sechs Monaten. Zusammengefasste Ergebnisse ohne
        Personenbezug können darüber hinaus bestehen bleiben.</p>
    </>,
  },
  {
    id: 'email',
    title: 'Kontakt per E-Mail',
    content: <>
      <p>Wenn du an <ProjectEmail /> schreibst, verarbeite ich deine Absenderadresse,
        gegebenenfalls deinen Namen, den Inhalt der Nachricht und mitgesendete Anhänge.
        Eingehende Nachrichten laufen über einen Mailserver der{' '}
        <a href="https://www.1blu.de/datenschutz/">1blu GmbH</a>. Bitte sende keine Patientendaten,
        Zugangscodes oder Screenshots mit persönlichen Angaben.</p>
      <p>Die Kontaktaufnahme ist freiwillig. Um dir per E-Mail zu antworten, brauche ich eine
        erreichbare Rückadresse. Mein berechtigtes Interesse ist es, Fragen und Projektfeedback
        zu bearbeiten (Art. 6 Abs. 1 Buchst. f DSGVO). Ich bewahre die Korrespondenz auf, solange
        sie zur Klärung deines Anliegens und für Rückfragen erforderlich ist. Gesetzliche
        Aufbewahrungspflichten bleiben unberührt (Art. 6 Abs. 1 Buchst. c DSGVO).</p>
    </>,
  },
  {
    id: 'rechte',
    title: 'Deine Rechte',
    content: <>
      <p>Du kannst Auskunft über deine Daten und die Berichtigung falscher Angaben verlangen.
        Unter den gesetzlichen Voraussetzungen kannst du die Löschung deiner Daten,
        die Einschränkung der Verarbeitung und die Übertragung deiner Daten verlangen
        (Art. 15 bis 20 DSGVO).</p>
      <p>Du bist weder gesetzlich noch vertraglich verpflichtet, für den Besuch personenbezogene Angaben
        zu machen. Eine automatisierte Entscheidung über dich mit rechtlichen oder ähnlich erheblichen
        Auswirkungen, einschließlich Profiling, findet nicht statt.</p>
      <p>Du kannst dich bei einer Datenschutzaufsichtsbehörde beschweren, beispielsweise an deinem
        Wohnort oder bei der{' '}
        <a href="https://www.datenschutz.sachsen.de/beschwerde-einreichen.html">Sächsischen Datenschutz- und Transparenzbeauftragten</a> (Art. 77 DSGVO).</p>
    </>,
  },
  {
    id: 'widerspruch',
    title: 'Dein Widerspruchsrecht',
    content: <>
      <p>Bei einer Verarbeitung auf Grundlage berechtigter Interessen kannst du jederzeit aus Gründen,
        die sich aus deiner besonderen Situation ergeben, widersprechen (Art. 21 Abs. 1 DSGVO).
        Schreibe dafür zum Beispiel an <ProjectEmail />.</p>
      <p>Danach verarbeite ich diese Daten nur weiter, wenn ich zwingende schutzwürdige Gründe
        nachweisen kann, die deine Interessen, Rechte und Freiheiten überwiegen, oder wenn ich
        die Daten brauche, um Rechtsansprüche geltend zu machen, auszuüben oder zu verteidigen.</p>
    </>,
  },
]

export default function Datenschutz() {
  return (
    <div className={styles.privacy}>
      <Intro kicker="Stand 17. Dezember 2026" title="Datenschutzerklärung">
        Hier erfährst du, wie ich Daten auf der OpenHealth-Website, in der Dokumentation und
        in der Online-Demo verarbeite. Für eigene Installationen gelten die Hinweise der jeweiligen Betreiber.
      </Intro>
      <div className={`wrap ${styles.layout}`}>
        <nav aria-label="Inhalt der Datenschutzerklärung">
          <div className="eyebrow">Auf dieser Seite</div>
          {sections.map(({ id, title }) => <a key={id} href={`#${id}`}>{title}</a>)}
        </nav>
        <div className={styles.text}>
          {sections.map(({ id, title, content }) => (
            <section key={id} id={id}>
              <h2>{title}</h2>
              {content}
            </section>
          ))}
          <p>Die Gesetzestexte findest du in der{' '}
            <a href="https://eur-lex.europa.eu/eli/reg/2016/679/oj/deu">Datenschutz-Grundverordnung (DSGVO)</a>{' '}
            und in <a href="https://www.gesetze-im-internet.de/ttdsg/__25.html">§ 25 TDDDG</a>.</p>
        </div>
      </div>
    </div>
  )
}
