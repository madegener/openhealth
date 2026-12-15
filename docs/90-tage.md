# Die ersten 90 Tage · Umsetzung und Nachweise

Stand 15. Dezember 2026 · [Roadmap, Kapitel 03](../ROADMAP.md#03-die-ersten-90-tage) · Datenbankschema 8

Dieser Bericht hält die damalige Messung fest. Der [Folgebericht zu Schema 9](meilenstein-03.md) beschreibt die inzwischen umgesetzten Arbeiten für 0.3.

**Die lokale Demo mit synthetischen Daten kann weiter erprobt werden.** Für Echtdaten und den Einsatz in einer
Praxis fehlt die Freigabe. Es gibt noch keine Pilotpraxis. Der erste
Fachablauf ist Physiotherapie, der nächste ist Psychotherapie.

## Stand der acht Arbeitspakete

| Paket und Federführung | Ergebnis und Nachweis | Verbleibende Abnahme |
| --- | --- | --- |
| OH-01 · Produkt und Praxis | [Praxistag mit Empfang, Behandlung und Leitung](praxisprofil.md), Grenzen und Ersatzverfahren als Beispielszenario ausgearbeitet | Team befragen, bisher führende Systeme und Ansprechpartner eintragen |
| OH-02 · Technik und Datenschutz | [Datenwege, Rollenmatrix, Geräte und Prüfregister](pruefplan.md) für die Testinstallation erfasst | Tatsächliche Geräte, Zuständigkeiten und externe Prüfungen am Standort festlegen |
| OH-03 · Entwicklung | [Build, Typprüfung, 67 Tests, regulärer Keycloak-Login mit TOTP](freigabe.md) lokal aus einem sauberen Klon bestanden. Ausgelassene Tests stoppen die Prüfung. | [Workflow](../.github/workflows/release.yml) im Ziel-Repository laufen lassen und Freigabe dort konfigurieren |
| OH-04 · Backend | [Vergleichsmessung](#messung-der-patientensuche), [Suchindex](../server/directory.ts), begrenzte Trefferseiten und gezielter Einzelabruf umgesetzt | Datenverteilung, Netz und Geräte am Standort nachmessen, Rückschlüsse aus dem Index bewerten |
| OH-05 · Backend und Oberfläche | Zwei Browser bearbeiten dieselben [Stammdaten und Termine](../web/src/RevisionConflict.tsx). Eingaben bleiben beim Konflikt erhalten. [API-Tests](../server/pilot.test.ts) prüfen auch veraltete Löschversuche. | Mit zwei Personen an getrennten Arbeitsplätzen wiederholen |
| OH-06 · Plattform und Betrieb | Nach verlorener Speicherantwort genau eine Aufnahme und eine Aufgabe. [Wiederherstellung](freigabe.md) in leere Datenbanken einschließlich Keycloak und Dateiabgleich bestanden | Aufbau auf separater Hardware einschließlich Software, DNS, Zertifikaten und getrennt verwahrten Schlüsseln nachholen |
| OH-07 · Praxis und Entwicklung | [Vertretung einrichten und entziehen](vertretung.md). [API-Tests](../server/coverage.test.ts) und [Sitzungstests](../web/session.test.ts) prüfen Reichweite, Ablauf und Wechsel. | Rollen und Wechsel an echten Geräten mit der künftigen Praxis erproben |
| OH-08 · Fachteam und Entwicklung | [Korrekturen und Aktenkopie](aktenkopie.md) umgesetzt. [Wiederholbare Tests](../server/archive.test.ts) für sechs Einheiten, zwei Serien, Ausfall und Ersatz sowie separat zwei Berichtigungen und drei Anlagen bestanden. | Fachliche Vollständigkeit, Ausnahmen, Drittangaben und Herausgabe prüfen |

Die Zuständigkeiten sind Rollen. Die spätere Praxis benennt die jeweiligen
Personen. Die Nachweise dokumentieren ausgeführte Tests und keine bereits
verstrichenen 90 Tage Praxisbetrieb.

## Messung der Patientensuche

Der [Lasttest](../scripts/patient-benchmark.ts) erzeugt 10.000 Testpersonen mit
wiederkehrenden Vornamen, Nachnamen, Geburtsdaten und Kontaktdaten. Zehn
getrennte Sitzungen arbeiten parallel auf einem Apple M1 Pro, macOS arm64,
Node 24.0.2 und PostgreSQL 16.11. Server und Browser laufen lokal.

| Messpunkt | Abrufe | Median | 95. Perzentil | Mittlere Antwortgröße |
| --- | ---: | ---: | ---: | ---: |
| Vorher, vollständige Liste mit 10.000 Personen | 20 | 552 ms | 838 ms | 2.428.287 Byte |
| Neue Liste, 50 Kurzdatensätze | 20 | 15 ms | 58 ms | 5.842 Byte |
| Neue Suche, 30 Treffer per API | 100 | 82 ms | 132 ms | 3.544 Byte |
| Neue Suche bis zur Anzeige der Trefferseite im Browser | 100 | 226 ms | 382 ms | im Browser nicht erfasst |

Die erste Zeile ist eine Messung vor der Umstellung. Die anderen Zeilen
stammen aus dem letzten Durchlauf. Die API-Zeiten umfassen das Lesen der
JSON-Antwort. Die Liste enthält jetzt nur Kennung, Vorname, Nachname und
Geburtsdatum. Die vollständigen Stammdaten werden einzeln abgerufen.
Der Vergleich beschreibt die Änderung beim Öffnen der Liste. Für die
vorherige Version liegt keine Zeitmessung bis zur Anzeige im Browser vor.

Der [Browsertest](../scripts/pilot-browser.mjs) füllt in Chrome 159.0.8154.59
bei 1360 × 850 Pixeln zehnmal je zehn Suchfelder. Er misst vom Beginn der
Eingabe einschließlich 110 ms Eingabeverzögerung, bis der 30. passende
Eintrag im Layout erscheint. Der langsamste Aufruf dauerte 389 ms.
**100 von 100 lagen unter 500 ms** bei einem Ziel von mindestens 95.
Die beiden früheren erfolgreichen Läufe hatten ein 95. Perzentil von 280 und 351 ms.
Die Lastprobe verwendet isolierte Testsitzungen. Den regulären Login
prüft der separate [Freigabetest](freigabe.md).

### Erneut prüfen

Nur eine getrennte PostgreSQL-Testdatenbank mit der Berechtigung zum
Anlegen von Schemas verwenden. Der Browserlauf benötigt zusätzlich ein
lokal verfügbares Playwright-Paket mit Chromium oder Chrome.

```sh
npm ci
npm run build
export TEST_DATABASE_URL=postgresql://localhost/openhealth_test
npm run test:release
npm run benchmark:patients
PILOT_BROWSER=1 BROWSER_CHANNEL=chrome npm run benchmark:patients
BROWSER_CHANNEL=chrome node --import tsx --test scripts/coverage-browser.mjs
```

Bei separat installiertem Playwright die Umgebungsvariable
`PLAYWRIGHT_MODULE` auf dessen absoluten `index.mjs`-Pfad setzen. Für das
mit Playwright installierte Chromium die Angabe `BROWSER_CHANNEL=chrome`
weglassen. Der Browserlauf schreibt Screenshots unter `output/playwright/`
und bricht beim Verfehlen des 500-ms-Ziels ab. Er erzeugt keine Konten
in der laufenden Demo. Für den kompletten Freigabelauf einschließlich
Wiederherstellung gelten die [separaten Voraussetzungen](freigabe.md).

## Was im Fehlerfall passiert

- **Gleichzeitige Eingaben.** Platz A ändert den Raum, Platz B den Termintext.
  Nach dem Vergleich bleiben beide Änderungen erhalten. Bearbeiten beide
  dieselbe Telefonnummer, muss Platz B einen Wert auswählen und erneut
  speichern. Der Server prüft auch dann die Revision. Eine geänderte
  Patientenzuordnung verlangt eine erneute Prüfung im Vergleich. Beim
  Wechseln der Person im Formular blieb der Hinweis der ersten Person
  verborgen und erschien erst wieder bei erneuter Auswahl dieser Person.
- **Unklare Bestätigung.** Der Browser verwirft im Test absichtlich eine
  erfolgreiche Antwort nach dem Datenbank-Commit und sendet dieselbe
  Vorgangskennung erneut. Geprüft werden beide HTTP-Versuche, 10.001 Personen
  und genau eine Aufgabe. Die [lokale Wiederholung](../server/operations.ts)
  gilt für denselben Vorgang in derselben Sitzung. Nach Seitenneuladen oder
  Benutzerwechsel zuerst den Bestand prüfen. Das Verfahren ist keine
  Offline-Warteschlange für ausgefallene Server oder externe Systeme.
- **Zugriff endet beim Schreiben.** Ein Test blockiert die Änderung vor
  dem Einfügen, beendet die Sitzung und gibt die Blockierung frei. Der
  Eintrag, die zugehörige Aufgabe und die gespeicherte Antwort bleiben aus.
- **Vertretung am zweiten Platz.** Die [zusätzliche Browserprobe](../scripts/coverage-browser.mjs)
  unterscheidet zwei gleichnamige Personen anhand ihres Geburtsdatums.
  Nur die freigegebene Akte war sichtbar. Die Vertretung konnte berichtigen
  und hatte keinen Exportzugriff. Nach Entzug sperrte sich die Ansicht.
  Die Leitung sah Original und Berichtigung und lud die Kopie als ZIP herunter.
- **Datenbankverlust.** Beim [Wiederaufbau](freigabe.md) im temporären
  Git-Klon vergingen vom Start der leeren Datenbanken bis zur erneuten
  Anmeldung und dem Datenabgleich im letzten Lauf 32,4 Sekunden. Die Messung umfasst
  weder Beschaffung noch Einrichtung des Hosts oder den Image-Build.
- **Aktualisierung der Demo.** Beim Wechsel von Schema 7 auf 8 blieben
  die Anzahlen von 40 Personen, 204 Terminen und 40 Einträgen erhalten.
  Alle Personen haben einen befüllten Suchindex. Die Datenbank meldete
  nach dem Neustart eine erfolgreiche Verbindung.

## Entscheidungen, Risiken und nächster Meilenstein

| Geplanter Zeitpunkt | Aktuelle Bewertung | Voraussetzung für den nächsten Schritt |
| --- | --- | --- |
| Tag 30 | Profil und Referenzmessung liegen als Laborstand vor. | Praxis finden, reale Arbeitsabläufe und Geräte bestätigen, externe Prüfungen terminieren. |
| Tag 60 | Technische Mehrplatzproben bestanden. Keine formelle Freigabe von 0.2. | Internet am Teststandort trennen, Kernfunktionen und Ersatzverfahren prüfen. Bei unberechtigtem Zugriff oder ungeklärtem Datenverlust Ausbau aussetzen. |
| Tag 90 | Vertretung und Aktenkopie sind vorführbar. Die Praxisabnahme fehlt. | Mit dem Fachteam vorführen, Abweichungen und Aufwand für 0.3 erfassen. Anschließend 0.3 und 0.4 neu planen. |

Die größten offenen Risiken sind der weiterhin praxisweite Zugriff regulärer
Rollen, die Klartextausgabe von Kopien, die Sichtbarkeit von Metadaten,
die Abhängigkeit von Schlüsseln und die noch ungeübte Wiederherstellung
auf Ersatzhardware. Für 0.3 stehen Behandlungszuordnung, Dokumentprüfung,
Aufbewahrung und kontrollierte Herausgabe an. Für 0.4 folgen Verknüpfungen
zwischen Termin und Sitzung, Ausfallstatus und fachliche Serienprüfung im
Physiotherapie-Modul. Die [Roadmap](../ROADMAP.md) führt die weiteren
Freigabekriterien auf.
