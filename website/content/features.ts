import { walkthroughs } from './documentation'
import { BookOpen, CalendarDays, Files, FolderLock, Globe2, Hospital, House, Layers3, Server, UsersRound, type LucideIcon } from 'lucide-react'

type Shot = { name: string; alt: string }

type Feature = {
  title: string
  text: string
  steps?: string[]
  more?: { href: string; label: string }
  screen: Shot
  companion?: Shot
  example?: { heading: string; rows: [string, string][] }
}

type Group = {
  id: string
  label: string
  heading: string
  icon: LucideIcon
  items: Feature[]
}

export const groups: Group[] = [
  {
    id: 'planung', label: 'Planung', heading: 'Termine und Ausfälle', icon: CalendarDays,
    items: [
      {
        title: 'Wochenpläne vergleichen',
        text: 'Was passiert, wenn Raum 1 ausfällt? Was ändert sich, wenn eine Fachkraft nur bis mittags arbeitet? Die Leitung vergleicht beide Varianten mit derselben Woche. Die Vorschau zeigt betroffene Termine, freie Minuten und mögliche Ersatzplätze. Der Kalender bleibt unverändert.',
        steps: ['3.6'],
        screen: { name: 'wochenvergleich', alt: 'Wochenvergleich mit Raumausfall und verkürzter Arbeitszeit in zwei Spalten' },
      },
      {
        title: 'Rückrufe vorbereiten',
        text: 'Für Noras Termin ist Raum 2 frei. Vor dem Anlegen der Rückrufaufgabe prüft OpenHealth den Vorschlag erneut. Hat jemand den Raum inzwischen gebucht, muss die Leitung neu vergleichen. Das Team bestätigt jeden Rückruf einzeln und übernimmt Kontakt und Umbuchung selbst.',
        steps: ['3.7'],
        screen: { name: 'rueckruf', alt: 'Bestätigte Planvariante mit einem Raumvorschlag und der Aktion „Rückrufaufgabe anlegen“' },
      },
      {
        title: 'Kalender und Warteliste',
        text: 'Der Empfang plant Einzeltermine und Serien in der Tages-, Wochen- oder Monatsansicht. Wird ein Platz frei, zeigt die Warteliste passende Wünsche nach Zeit, Dauer, Raum und Fachkraft. Der Empfang hält das Gesprächsergebnis fest und bestätigt die Buchung.',
        steps: ['1.8'],
        screen: { name: 'kalender', alt: 'Wochenkalender mit farblich getrennten Terminarten für fünf Praxistage' },
      },
      {
        title: 'Zwei Standorte und Wegezeiten',
        text: 'Eine Behandlung endet um 10.30 Uhr im Norden. Bei 25 Minuten Wegezeit kann dieselbe Fachkraft frühestens um 10.55 Uhr im Süden beginnen. Der Kalender prüft die Anfahrt zusammen mit Raum und Personal. Aktenrechte vergibt die Praxis getrennt.',
        steps: ['2.5'],
        screen: { name: 'standorte', alt: 'Einstellungen der beiden Standorte Nord und Süd mit Räumen und Personal' },
      },
      {
        title: 'Heute in der Praxis und Aufgaben',
        text: 'Ein Ersatztermin fehlt, ein Antrag ist fällig und ein Sitzungsentwurf wartet auf den Abschluss. Die Tagesliste führt direkt zum jeweiligen Vorgang. Im Arbeitsbereich kann das Team Aufgaben nach Fälligkeit filtern, übergeben und abschließen.',
        steps: ['1.6'],
        screen: { name: 'heute', alt: 'Tagesliste mit offenen Ersatzterminen, Wiedervorlagen, Entwürfen und Zielauswertungen' },
      },
    ],
  },
  {
    id: 'patientenkontakt', label: 'Patientenkontakt', heading: 'In der Praxis und zu Hause', icon: UsersRound,
    items: [
      {
        title: 'Patienten-App und Übungspläne',
        text: 'Jede Testpraxis hat ihre eigene installierbare Web-App. Patienten können einen freigegebenen Übungsplan lesen und genau zu dieser Fassung nachfragen. Eine Bezugsperson kann vorübergehend eine einzelne Fassung sehen. Für den Abruf braucht die App eine Verbindung zur Praxis im Testnetz.',
        steps: ['3.5', '2.2'],
        screen: { name: 'patienten-app', alt: 'Startansicht der Patienten-App mit Terminen, Übungsplan und Zugang für Bezugspersonen' },
        companion: { name: 'plan', alt: 'Freigegebener Übungsplan der Testpraxis Nord mit einer Frage zur ersten Fassung' },
      },
      {
        title: 'Terminportal und Telefon',
        text: 'Online und am Telefon stehen dieselben Zeitfenster zur Auswahl. Der Empfang prüft die Anfrage, gleicht die Person mit der Akte ab und bestätigt den Termin oder schlägt eine Alternative vor. Erst die Bestätigung macht die Buchung verbindlich.',
        steps: ['2.1'],
        screen: { name: 'portal-abgleich', alt: 'Prüfung einer Terminanfrage mit Auswahl von Akte und Behandlungsserie' },
      },
      {
        title: 'Aufnahme am Tablet',
        text: 'Ein Einmalcode öffnet einen leeren Kontaktbogen zu einer vorhandenen Testakte. Der Empfang vergleicht die Angaben und übernimmt zum Beispiel nur die neue Telefonnummer. Das Formular hat derzeit feste Felder.',
        steps: ['1.14'],
        screen: { name: 'tablet', alt: 'Auswahl der geänderten Kontaktdaten vor der Übernahme in die Akte' },
      },
      {
        title: 'Hausbesuche ohne Netz',
        text: 'Vor der Abfahrt wählt die Fachkraft Termine und Unterlagen aus. Unterwegs kann sie im offenen Tablet-Tab einen Entwurf schreiben. Bis zum Abgleich muss der Tab geöffnet bleiben. Zurück in der Praxis prüft der Server Zugriffsrechte und Änderungen, dann bestätigt das Team die Übernahme.',
        steps: ['2.4'],
        screen: { name: 'hausbesuch', alt: 'Offline-Ansicht eines Hausbesuchs mit Sitzungsentwurf und anschließendem Abgleich' },
      },
    ],
  },
  {
    id: 'praxiswechsel', label: 'Praxiswechsel', heading: 'Maja zieht um', icon: FolderLock,
    items: [
      {
        title: 'Die eigene Mappe offline lesen',
        text: 'Maja Testfall verwahrt signierte Textkopien aus zwei Testpraxen in einer verschlüsselten Datei. Auch wenn die Portale geschlossen sind, kann sie die Mappe lokal öffnen. In der Zeitleiste sieht sie, warum die neue Planfassung auf Übungskarte B verweist.',
        steps: ['5.1', '5.2'],
        more: { href: walkthroughs.praxiswechsel, label: 'Mit Testdaten ausprobieren (EN)' },
        screen: { name: 'portfolio-timeline', alt: 'Zeitleiste mit den Unterlagen von Maja Testfall und den Fassungen ihres Übungsplans' },
        example: {
          heading: 'Zwei Pläne, zwei Berichte',
          rows: [['17. November', 'Übungsplan mit Karte A'], ['24. November', 'Abschlussbericht aus Nord'], ['25. November', 'Übungsplan mit Karte B'], ['Datum unklar', 'Abschlussbericht aus Süd']],
        },
      },
      {
        title: 'Nur zwei Unterlagen mitnehmen',
        text: 'Laut Bericht war der letzte Termin am 23. November. Im Kalender steht der 24. Maja hält ihre Frage zur Textstelle privat fest. Für die neue Praxis wählt sie den Bericht aus Nord und den aktuellen Plan aus. Vor der Ausgabe prüft sie Empfänger und Inhalt.',
        steps: ['5.3', '5.4'],
        screen: { name: 'portfolio-preview', alt: 'Vorschau der Weitergabe mit Abschlussbericht und aktuellem Übungsplan' },
        example: {
          heading: 'Auswahl für die neue Praxis',
          rows: [['Abschlussbericht', 'Mitnehmen'], ['Aktueller Übungsplan', 'Mitnehmen'], ['Weiterer Bericht', 'In der Mappe lassen'], ['Private Frage', 'Bleibt bei Maja']],
        },
      },
      {
        title: 'Eingang und Übernahme unterscheiden',
        text: 'Zwei Testpersonen heißen Maja Testfall. Die neue Praxis klärt die Zuordnung im separaten Empfangsprogramm. Sie übernimmt den Bericht und prüft noch den Plan. Die Praxis Nord bestätigt den 24. November. Maja reicht die Berichtigung einzeln nach. Für den Papierweg gibt es einen eigenen Beleg.',
        steps: ['5.5', '5.6'],
        more: { href: '/roadmap/#v6-0', label: 'Zur gesamten Probe' },
        screen: { name: 'portfolio-receipts', alt: 'Belege für die Unterlagen der Testperson mit dem Stand der Übernahme' },
        example: {
          heading: 'Erster Beleg im Testfall',
          rows: [['Eingegangen', 'Beide Unterlagen'], ['Übernommen', 'Abschlussbericht'], ['Noch offen', 'Übungsplan']],
        },
      },
    ],
  },
  {
    id: 'home', label: 'Tagebuch', heading: 'Majas nächster Termin', icon: BookOpen,
    items: [
      {
        title: 'Eine Woche zu Hause',
        text: 'Maja möchte ihre Übungen in den Arbeitstag einbauen. In OpenHealth Home führt sie dazu ein privates Tagebuch. Viermal hat sie geübt, einmal pausiert. Für Freitag zählt die Uhr 4.215 Schritte. Ob sie geübt hat, bleibt wie am Sonntag offen. Maja kann Messwerte selbst eintragen oder aus einer Datei einlesen. Frühere Einträge behalten die damalige Planfassung.',
        steps: ['6.1', '6.2'],
        more: { href: walkthroughs.home, label: 'Majas Woche offline öffnen (EN)' },
        screen: { name: 'home-week', alt: 'Majas Woche mit vier Übungstagen, einer Pause und zwei Tagen ohne Eintrag' },
        example: {
          heading: 'Die Woche im Tagebuch',
          rows: [['Geübt', '4 Tage'], ['Pausiert', '1 Tag'], ['Ohne Eintrag', '2 Tage']],
        },
      },
      {
        title: 'Eine von drei Fragen auswählen',
        text: '„Wie kann ich meine Übungen besser in den Arbeitstag integrieren?“ Maja lässt ausgewählte Quellen auf ihrem Gerät nach Themen ordnen und prüft die Fundstellen. Für den Termin wählt sie nur diese eine Frage aus. In der Vorschau sieht sie auch, ob sie eine Unterlage beigefügt hat.',
        steps: ['6.3', '6.4'],
        screen: { name: 'home-preview', alt: 'Vorschau für Praxis West mit der einzelnen Frage zum Arbeitstag ohne Anlage' },
        example: {
          heading: 'Auswahl für das Gespräch',
          rows: [['Eine Frage', 'Für die Praxis'], ['Zwei weitere Fragen', 'Privat'], ['Tagebuch und Messwerte', 'Privat']],
        },
      },
      {
        title: 'Die Antwort der Praxis lesen',
        text: 'Maja prüft die Einladung mit dem getrennt erhaltenen Termincode. Sie übergibt die verschlüsselte Datei über die Patienten-App oder persönlich. Praxis West bittet sie, die aktuelle Übungskarte mitzubringen. Die Fachkraft entscheidet gesondert über einen Akteneintrag. Majas persönlicher Merksatz bleibt in ihrer Mappe.',
        steps: ['6.5', '6.6'],
        more: { href: '/roadmap/#v7-0', label: 'Zur gesamten Probe' },
        screen: { name: 'home-answer', alt: 'Eingangszeit, Praxisantwort und Bitte, die aktuelle Übungskarte mitzubringen' },
        example: {
          heading: 'Nach dem Termin',
          rows: [['Antwort der Praxis', 'Für Maja'], ['Privater Merksatz', 'Nur in der Mappe'], ['Akteneintrag', 'Eigene Entscheidung der Fachkraft']],
        },
      },
    ],
  },
  {
    id: 'haushalt', label: 'Haushalt', heading: 'Eine Stunde später los', icon: House,
    items: [
      {
        title: 'Die Abholung neu vereinbaren',
        text: 'Maja und ihr Bruder haben beide von 11 bis 12 Uhr Zeit. Diese Stunde kann Maja als Terminwunsch weitergeben. Die Praxis bietet ihr 11:30 Uhr an. Bis zur bestätigten Umbuchung bleibt der Termin um 10:30 Uhr bestehen. Für die spätere Abholung um 11 Uhr braucht Maja eine neue Zusage. Sagt ihr Bruder ab, bleibt der Praxistermin bestehen.',
        steps: ['7.3', '7.4'],
        more: { href: walkthroughs.haushalt, label: 'Die Umbuchung offline ausprobieren (EN)' },
        screen: { name: 'haushalt-termin', alt: 'Majas Terminliste mit der Abfahrt eine halbe Stunde vor dem Termin' },
        example: {
          heading: 'Nach der Umbuchung',
          rows: [['Praxistermin', '11:30 Uhr'], ['Abholung', '11 Uhr'], ['Frühere Zusage für 10 Uhr', 'Gilt nur für die alte Zeit']],
        },
      },
      {
        title: 'Die Erinnerung vorher prüfen',
        text: 'Maja braucht eine halbe Stunde für den Weg. Die Vorschau zeigt, wann sie losfahren muss und welche Hinweise wegen einer Absage oder einer Ruhezeit entfallen. Sie kann die Regel als Vorlage mitnehmen und an drei Beispielterminen prüfen. Nach einem Gerätewechsel entscheidet sie neu, welche Lampe und welche Taste sie verwenden möchte.',
        steps: ['7.2', '7.6'],
        more: { href: walkthroughs.regel, label: 'Die Regel im SDK prüfen (EN)' },
        screen: { name: 'haushalt-regel', alt: 'Vorschau der Abfahrtsregel mit Wegezeit und drei Testterminen' },
        example: {
          heading: 'Drei Testtermine',
          rows: [['Umgebucht', 'Erinnerung um 11 Uhr'], ['Abgesagt', 'Kein Hinweis'], ['In der Ruhezeit', 'Kein Hinweis']],
        },
      },
      {
        title: 'Ein Licht für die Abfahrt',
        text: 'Nach einem Neustart um 10:15 Uhr gleicht Maja die Anzeige mit ihrer persönlichen Liste ab. Der alte Hinweis für 10 Uhr entfällt. Um 11 Uhr leuchtet die Testlampe. Gäste sehen keine Termindetails. Mit ihrer Taste kann Maja den eigenen Hinweis quittieren oder um fünf Minuten verschieben. In der geöffneten Mappe kann sie zusätzlich die lokale Ansage „Ein Hinweis ist bereit“ einschalten.',
        steps: ['7.1', '7.5'],
        more: { href: '/roadmap/#v8-0', label: 'Zur gesamten Probe' },
        screen: { name: 'haushalt-anzeige', alt: 'Gemeinsame Anzeige um 11 Uhr mit neutralem Lichtsignal und getrennten Tasten für zwei Personen' },
        example: {
          heading: 'Persönliche Hinweise',
          rows: [['10:15 Uhr', 'Aktuellen Plan abgleichen'], ['11 Uhr', 'Testlampe leuchtet'], ['Gastansicht', 'Keine Termindetails']],
        },
      },
    ],
  },
  {
    id: 'entlassung', label: 'Entlassung', heading: 'Lea kommt nach Hause', icon: Hospital,
    items: [
      {
        title: 'Wer übernimmt den ersten Besuch?',
        text: 'Die Klinik am Park verschickt drei Anfragen. Alle drei bleiben offen, auch wenn schon Empfangsbelege vorliegen. Pflege Nord hat keine Kapazität. Pflege Süd sagt für den nächsten Morgen zu. Die Klinik bestätigt den Termin. Ob der Besuch stattgefunden hat, bleibt offen.',
        steps: ['8.1', '8.2'],
        more: { href: walkthroughs.entlassung, label: 'Entlassung offline ausprobieren (EN)' },
        screen: { name: 'entlassung-klinik', alt: 'Die Klinik hat den Besuch mit Pflege Süd vereinbart. Plan und Laborbefund sind noch offen.' },
        example: {
          heading: 'Die Klinik fragt nach',
          rows: [['Pflege Nord', 'Keine Kapazität'], ['Pflege Süd', 'Zusage'], ['Erster Besuch', 'Vereinbart']],
        },
      },
      {
        title: 'Was passiert bei einer Berichtigung?',
        text: 'Die Praxis schickt der Apotheke den ausgewählten Planausschnitt und dokumentiert die Klärung. Einen doppelt gelieferten Laborbefund gibt es nur einmal. Berichtigt das Labor ihn später, muss die neue Schicht diese Fassung prüfen und die erneute Rückmeldung an Lea festhalten.',
        steps: ['8.3', '8.4'],
        screen: { name: 'entlassung-labor', alt: 'Der berichtigte Befund wartet auf Zuordnung. Für die frühere Fassung ist die telefonische Rückmeldung dokumentiert.' },
        example: {
          heading: 'Zwei Fassungen, zwei Prüfungen',
          rows: [['Erste Fassung', 'Rückmeldung erfolgt'], ['Berichtigung', 'Prüfung offen'], ['Erneute Rückmeldung', 'Ausstehend']],
        },
      },
      {
        title: 'Bei wem kann Lea nachfragen?',
        text: 'Lea liest auf ihrem Gerät, wer sich um welche Frage kümmert. Sie wechselt zwischen Deutsch und Englisch und vergleicht Fristen, Uhrzeiten und Dokumentbezüge. Originale behalten ihre Sprache. Eine fehlende Übersetzung ist gekennzeichnet.',
        steps: ['8.6'],
        more: { href: walkthroughs.uebersicht, label: 'Leas Übersicht öffnen (EN)' },
        screen: { name: 'entlassung-uebersicht', alt: 'Persönliche Übersicht mit den nächsten Schritten und Ansprechstellen für Lea Testfall Hafen' },
        example: {
          heading: 'Ansprechstellen für Lea',
          rows: [['Erster Besuch', 'Pflege Süd'], ['Plan klären', 'Praxis am Markt'], ['Befund besprechen', 'Praxis am Markt']],
        },
      },
      {
        title: 'Was soll auf den Ausdruck?',
        text: 'Lea wählt Kontakte und Angaben einzeln aus. In der Vorschau prüft sie Quellen, Prüfdatum und offene Widersprüche. Der Ausgabestand macht ältere Ausdrucke erkennbar. Die Notfallübersicht ist eine Übung mit erfundenen Daten. Ihre fachliche Prüfung steht aus.',
        steps: ['8.5'],
        screen: { name: 'entlassung-notfall', alt: 'Vorschau der freiwilligen Notfallübersicht vor dem Drucken' },
        example: {
          heading: 'Vor der Ausgabe',
          rows: [['Kontakte', 'Einzeln auswählen'], ['Angaben', 'Quelle und Datum prüfen'], ['Offene Widersprüche', 'Sichtbar lassen']],
        },
      },
    ],
  },
  {
    id: 'landesmodule', label: 'Länder', heading: 'Eine Serie, zwei Landesprofile', icon: Globe2,
    items: [
      {
        title: 'Was zählt als Sitzung?',
        text: 'Nora Testfall Ufer hat sechs Physiotherapietermine. Der 13. Januar fällt aus. Das Team bestätigt den Ersatz am 14. Januar. Der Kern führt die Termine. Das Fachmodul übernimmt die sechs bestätigten Sitzungen in den Beleg. Das Landesmodul liefert die regionale Kennung.',
        steps: ['9.1', '9.2'],
        more: { href: walkthroughs.landesmodule, label: 'Noras Fall offline ausprobieren (EN)' },
        screen: { name: 'landesmodule-serie', alt: 'Sechs Sitzungen für Nora und ein Ersatztermin am 14. Januar' },
        example: {
          heading: 'Noras Physiotherapie im Januar 2027',
          rows: [['13. Januar', 'Ausgefallen'], ['14. Januar', 'Ersatztermin'], ['Bestätigt', '6 × 30 Minuten']],
        },
      },
      {
        title: 'Welche Regel gilt am Behandlungstag?',
        text: 'Am 15. Januar ändert sich die Testregel. Auf beiden Belegen stehen drei Leistungen vor dem Stichtag und drei ab diesem Tag. In Deutschland trägt Nora die Kennung DE-0042, auf der erfundenen Insel Auen XZ-0042. Beim Wechsel der Sprache bleiben Profil und Termine gleich.',
        steps: ['9.3', '9.4'],
        more: { href: walkthroughs['landesmodul-sdk'], label: 'Profil im SDK prüfen (EN)' },
        screen: { name: 'landesmodule-vergleich', alt: 'Vergleich der gemeinsamen Sitzungen und der regionalen Angaben auf den Testbelegen' },
        example: {
          heading: 'Testregeln am Stichtag',
          rows: [['Profil', 'Bis 14. und ab 15. Januar'], ['Deutschland', 'DE-A → DE-B'], ['Insel Auen', 'XZ-1 → XZ-2']],
        },
      },
      {
        title: 'Wer betreut die nächste Fassung?',
        text: 'Zwei getrennte Paketbauten machen Abweichungen sichtbar. Für die Insel Auen übernimmt Team C die Pflege von Team B. Die Praxis prüft die geänderte Beschriftung der Kennung. Sie kann zur vorigen Fassung zurückkehren und frühere Belege weiter lesen.',
        steps: ['9.5', '9.6'],
        more: { href: '/roadmap/#v10-0', label: 'Zur gemeinsamen Probe' },
        screen: { name: 'landesmodule-wechsel', alt: 'Übergabe des Testprofils Insel Auen an Team C mit Vergleich der Fassungen' },
        example: {
          heading: 'Zuständigkeit für Insel Auen',
          rows: [['Bisherige Fassung', '1.1.0 · Team B'], ['Korrektur', '1.1.1 · Team C'], ['Rückweg', '1.1.0']],
        },
      },
    ],
  },
  {
    id: 'akte', label: 'Akte & Berichte', heading: 'Dokumentation und Austausch', icon: Files,
    items: [
      {
        title: 'Geräteeingang und Korrekturen',
        text: 'Ein simulierter Zähler meldet zwölf Wiederholungen. Das Team prüft die Quelle, die Fassung und die Zuordnung zur Akte. Eine spätere Korrektur ergänzt den ursprünglichen Wert. Unklare Zuordnungen bleiben offen. Echte Geräte sind noch nicht angebunden.',
        steps: ['3.4'],
        screen: { name: 'geraeteingang', alt: 'Geräteeingang mit einer simulierten Messung und einer passenden Testakte' },
      },
      {
        title: 'Patientenakte und Vertretung',
        text: 'Termine, Sitzungen und Zwischenbefunde gehören zur selben Serie. Nachträge bleiben mit dem ursprünglichen Eintrag verbunden. Die Praxisleitung kann einer Vertretung befristet Zugriff auf eine einzelne Akte geben. Für die Weitergabe lässt sich eine Aktenkopie erstellen.',
        more: { href: '/rundgang/', label: 'Behandlungsserie erkunden' },
        screen: { name: 'verlauf', alt: 'Patientenakte mit Physiotherapie-Serie, bestätigten Terminen und Zwischenbefund' },
      },
      {
        title: 'Dokumenteneingang und Suche',
        text: 'Beim Sichten lokaler Dateien erkennt OpenHealth identische Scans. Das Team prüft die Zuordnung zur Akte vor der Ablage. Die Suche findet freigegebene Inhalte und zeigt die Fundstelle. Für gescannte Dokumente lässt sich eine lokale Texterkennung ergänzen.',
        steps: ['1.9'],
        screen: { name: 'dokumenteneingang', alt: 'Dokumenteneingang mit Dateiliste, Vorschau und Auswahl der Testakte' },
      },
      {
        title: 'Lokale KI-Schreibassistenz',
        text: 'Aus ausgewählten Befunden und einer eigenen Notiz entstehen Vorschläge für den Bericht. Die Fachkraft prüft jede Passage an der Quelle und übernimmt sie einzeln. Fehlende Belege bleiben als Lücke sichtbar. Der gezeigte Test nutzt ein simuliertes Modell.',
        steps: ['1.10'],
        screen: { name: 'schreibassistenz', alt: 'Berichtshilfe mit markierter Originalstelle und einer Passage ohne gültigen Beleg' },
      },
      {
        title: 'Lokale Sprachsteuerung',
        text: 'Die Fachkraft kann einen Übungsplan aufrufen, einen Nachtrag vorbereiten oder eine Aufgabe anlegen. Vor dem Speichern prüft sie den erkannten Text, die Person und das Ziel. Die gleichen Schritte sind per Tastatur möglich.',
        steps: ['2.3'],
        screen: { name: 'stimme', alt: 'Vorschau eines per Sprache vorbereiteten Nachtrags mit Bestätigung in der Akte' },
      },
      {
        title: 'Berichte zwischen Praxen übergeben',
        text: 'Eine Testpraxis wählt einen Bericht und prüft Empfänger, Anlass und Inhalt. Die zweite Praxis erhält eine verschlüsselte Datei und den Code auf getrennten Wegen. Rückfragen und Berichtigungen beziehen sich auf die übergebene Fassung.',
        steps: ['2.6'],
        screen: { name: 'bericht', alt: 'Berichtsübergabe mit Auswahl des Abschlussberichts und Eingabe der Empfängerpraxis' },
      },
    ],
  },
  {
    id: 'module', label: 'Fachmodule', heading: 'Module und Formulare', icon: Layers3,
    items: [
      {
        title: 'Eine Sprachgruppe im Studio entwerfen',
        text: 'Der Empfang sieht die Belegung, die Behandlung zusätzlich die persönliche Rückmeldung. In der Vorschau prüft die Praxisleitung beide Ansichten. Vor der Weitergabe testet die Offline-Werkstatt, was bei zwei Anmeldungen für den letzten Platz passiert.',
        steps: ['4.1', '4.2'],
        more: { href: '/entwickler/#gruppenangebot', label: 'Beispiel ausprobieren' },
        screen: { name: 'studio-vorschau', alt: 'Rollenvorschau für den Empfang mit sechs belegten Plätzen und einer wartenden Person' },
      },
      {
        title: 'Absagen und Nachrücken üben',
        text: 'In der Academy übt eine Empfangskraft mit Testpersonen, wie sie eine Absage bearbeitet und den Platz nach Rücksprache neu vergibt. Danach wechselt sie zur Behandlung und prüft die Rückmeldung. Der zweite Durchlauf kommt ohne Hilfestellung aus.',
        steps: ['4.3'],
        screen: { name: 'studio-academy', alt: 'Academy mit Übungsgruppe, Warteliste und erstem Schritt zur Absage' },
      },
      {
        title: 'Platzanfragen und Auswertungen',
        text: 'Zwei simulierte Praxen tauschen eine Anfrage und eine Antwort ohne Teilnehmerliste aus. Eine Auskunft löst keine Buchung aus. Ein eigener Versuch zeigt mit sechs Beispielen, welche frei gewordenen Plätze wieder belegt wurden. Lücken bleiben sichtbar. Alle Dateien enthalten Testdaten und bleiben unverschlüsselt.',
        steps: ['4.4', '4.5'],
        screen: { name: 'studio-connect', alt: 'Connect mit einer Platzanfrage von Praxis A und der Antwort von Praxis B' },
      },
      {
        title: 'Ein Modul gemeinsam weiterentwickeln',
        text: 'Das neue Team ergänzt den Rückmeldebogen um ein freiwilliges Textfeld. Bei der Übernahme prüft die Praxisleitung Herkunft, Änderungen und die lokalen Regeln. Die Platzgrenze bleibt erhalten. Der Empfang kann weiterhin Anmeldungen bearbeiten, ohne Rückmeldungen zu sehen.',
        steps: ['4.6'],
        screen: { name: 'studio-empfang', alt: 'Das Empfangskonto sieht die eigene Anmeldung nach dem Nachrücken, ohne Behandlungsnotizen' },
      },
      {
        title: 'Marktplatz und Community-Module',
        text: 'Im lokalen Marktplatz vergleicht die Praxis signierte Verzeichnisse. Herkunft, Rechte, Versionskonflikte und Rückrufe sind vor der Installation sichtbar. Eigene Module aus der Offline-Werkstatt lassen sich in der Vorschau prüfen und getrennt aktivieren.',
        steps: ['3.3', '1.11'],
        screen: { name: 'marktplatz', alt: 'Lokales Modulverzeichnis mit dem Logopädie-Beispiel Sprachwerkstatt und seinen Rechten' },
      },
      {
        title: 'Formularbaukasten',
        text: 'Das Team entwirft Felder und Auswahlmöglichkeiten, prüft die Druckansicht und vergleicht Änderungen mit dem Vorgänger. Neue Fassungen erhalten eine eigene Modulkennung. Die Praxis bestimmt, wer die Formulare lesen und bearbeiten darf.',
        steps: ['1.13'],
        more: { href: '/entwickler/#module', label: 'Modul-SDK' },
        screen: { name: 'baukasten-felder', alt: 'Formularbaukasten mit Feldliste, Vorschau, Versionsvergleich und Druckansicht' },
      },
      {
        title: 'Ergotherapie und Logopädie',
        text: 'In der Ergotherapie verbindet das Team ein geändertes Ziel mit seinem Vorgänger. Fällige Auswertungen erscheinen unter „Heute“. In der Logopädie lassen sich Rückmeldungen zu zwei Übungsplänen vergleichen und einzelne Übungen ausdrucken.',
        steps: ['1.7', '1.15'],
        more: { href: '/fachrichtungen/', label: 'Fachrichtungen' },
        screen: { name: 'logopaedie', alt: 'Logopädie mit zwei Fassungen eines Übungsplans und den jeweiligen Rückmeldungen' },
      },
      {
        title: 'Psychotherapie und Kontingente',
        text: 'Die Arbeitsliste zeigt, welche Anträge offen sind, wann eine Wiedervorlage ansteht und wie viele Einheiten verbleiben. Das Team erfasst Bewilligungen selbst. Für Sitzungen und Berichte stehen persönliche Entwürfe zur Verfügung.',
        more: { href: '/fachrichtungen/', label: 'Zu den Fachmodulen' },
        screen: { name: 'kontingent-liste', alt: 'Arbeitsliste der Psychotherapie mit Anträgen, Einheiten und Prüfterminen' },
      },
      {
        title: 'Privatabrechnung',
        text: 'Aus dokumentierten Leistungen entsteht ein Rechnungsentwurf. Die Praxisleitung gleicht Preise ab und verfolgt offene Posten, Teilzahlungen, Stornos und Erstattungen. Die fachliche und steuerliche Prüfung steht aus.',
        screen: { name: 'rechnungen', alt: 'Entwurf einer Privatrechnung mit Leistungspositionen aus einem Testfall' },
      },
    ],
  },
  {
    id: 'betrieb', label: 'Praxisbetrieb', heading: 'Praxis einrichten und übergeben', icon: Server,
    items: [
      {
        title: 'Wartung und IT-Wechsel',
        text: 'Die Wartungsansicht zeigt die letzte Sicherung und die zuletzt geprüfte Wiederherstellung getrennt. Beim IT-Wechsel spielt die Testpraxis ihren Bestand auf einem Ersatzgerät ein, prüft alte Zugänge und Modulrückrufe und führt die begonnene Behandlungsserie fort.',
        steps: ['3.2'],
        more: { href: '/roadmap/#v4-0', label: 'Übergabeprobe' },
        screen: { name: 'wartung', alt: 'Wartungsansicht mit Sicherungsstand, geprüfter Wiederherstellung und Übergabecheckliste' },
      },
      {
        title: 'Praxisübersicht und Auslastung',
        text: 'Wie viele ausgefallene Termine wurden wieder belegt? Die Praxisübersicht zeigt Buchungen und Absagen pro Tag. Freie Behandlungszeit ist eine Schätzung. Offene Rechnungen sieht nur, wer dafür die nötigen Rechte hat.',
        steps: ['1.16'],
        screen: { name: 'praxisuebersicht', alt: 'Praxisübersicht mit belegten Zeitfenstern, Absagen und geschätzter freier Zeit' },
      },
      {
        title: 'Praxisprofile weitergeben',
        text: 'Eine zweite Testpraxis kann ausgewählte Einstellungen und Vorlagen übernehmen. Räume und Rollen ordnet sie vor Ort zu. Die Profildatei ist unverschlüsselt, deshalb prüft das Team alle Freitexte vor der Weitergabe.',
        steps: ['1.17'],
        screen: { name: 'praxisprofil-zuordnung', alt: 'Lokale Zuordnung eines Raums und einer Rolle bei der Profilübernahme' },
      },
      {
        title: 'Einrichtung und OpenHealth OS',
        text: 'Der Assistent führt durch Räume, Konten, Rollen und Module und setzt nach einer Pause am gespeicherten Stand fort. Für OpenHealth OS gibt es eine optionale Bauanleitung für ein Installationsmedium. Die Prüfung auf Praxisgeräten steht aus.',
        steps: ['1.12', '3.1'],
        screen: { name: 'einrichtung', alt: 'Einrichtungsassistent mit getrennten Testfällen für Empfang und Behandlung' },
      },
    ],
  },
]
