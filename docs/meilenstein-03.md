# Verlässliche Patientenakte · Entwicklungsstand 0.3

15. Dezember 2026 · Schema 9 · [Roadmap](../ROADMAP.md#05-version-03--verlässliche-patientenakte) · [Praxishandbuch](workspace.md)

**Der Teststand ist für die Erprobung mit synthetischen Daten vorgesehen.**
Es gibt noch keine Pilotpraxis. Dieser Bericht bezieht sich auf den
damaligen Paketstand 0.1.0. Die bisherigen Versuche beziehen
sich auf eine Physiotherapiepraxis mit einem Standort. Psychotherapie
folgt nach gesonderter Prüfung der Vertraulichkeitsanforderungen.

## In der Demo ausprobieren

1. In der [lokalen Demo](http://127.0.0.1:5174) über Keycloak anmelden.
   Nach dem Upgrade offene Tabs neu laden. Unter **Patienten** eine
   Testperson öffnen und Vorname, Nachname und Geburtsdatum vergleichen.
2. Unter **Neuer Patient** dieselben Angaben mit einem Tippfehler im
   Vornamen eingeben. Beim Hinweis **Mögliche Verwechslung** den
   vorhandenen Datensatz prüfen. Eine zweite Akte nur für eine andere
   Person anlegen. Die Prüfung deckt häufige Schreibvarianten ab und kann
   Personen übersehen. Bereits doppelt angelegte Akten kann die Leitung
   [mit Begründung verknüpfen und wieder trennen](workspace.md#personen-vor-der-aufnahme-unterscheiden).
   Beide Originale behalten ihre Kennungen, Zugriffe und getrennten Kopien.
3. Unter **Patientenakte → Neuer Eintrag** eine zurückliegende
   Behandlungszeit in Berliner Ortszeit eintragen. Den persönlichen Entwurf
   schließen und erneut öffnen. **Eintrag freigeben** ergänzt Erfassungszeit
   und Verfasser. Zwei Berichtigungen am Original erfassen.
4. Unter **Dokumente** drei harmlose Testanlagen aufnehmen. Die
   [Prüfung](dokumente.md) anhand der Quelle durchführen, jede Datei
   freigeben und die Vorschau öffnen. Bei falscher Zuordnung kann die
   Leitung eine einzelne Version mit Begründung verschieben. Danach muss
   sie in der Zielakte neu geprüft werden.
5. Unter **Aktenkopie** die vollständige Ausgabe prüfen. Für eine zweite
   Ausgabe eine Anlage abwählen. Die [Anleitung zur Kopie](aktenkopie.md)
   beschreibt den Vergleich beider ZIP-Dateien mit dem Original.
   Änderungen seit der Vorschau erfordern eine neue Prüfung. Abgewählte
   Einträge entfallen mit ihren Nachträgen. Der Inhalt einzelner
   Textstellen und Anlagen wird nicht automatisch geschwärzt.
6. Im Profil **Änderungsprotokoll** öffnen, nach der Person filtern
   und **Integrität prüfen** wählen. Das [Protokoll](protokoll.md)
   erfasst die Einsicht. Eine Prüfung umfasst auch die Ereignisse
   außerhalb der gefilterten Seite.

## Wer die Akte sieht

Bestehende Konten behalten ihre bisherige Reichweite. Unter
**Einstellungen → Behandlungsteam** kann die Leitung ein Konto auf
einzelne Personen beschränken. Die Zuordnung gilt für die gesamte Akte
im Rahmen der jeweiligen Rollen. Eine Terminbuchung erteilt keine Rechte.
Für die Erprobung gibt es zwei getrennte Verfahren.

| Verfahren | Freigabe und Kontrolle |
| --- | --- |
| [Behandlungsteam](behandlungsteam.md) | Zuordnung bis zum Entzug. Eine von der Leitung begründete Ausnahme gilt ab sofort für 1 bis 120 Minuten. Nach Ende oder Entzug sind die Zugriffe zu prüfen und das Ergebnis festzuhalten. Die Zeitgrenze ist eine Testvorgabe. |
| [Vertretung](vertretung.md) | Die Leitung bestimmt Beginn, Ende und Personen. Zum frühesten Ende sperrt die Sitzung. Eine erneute Anmeldung berücksichtigt die dann gültigen Rechte. |

Ein Entzug beendet die betroffenen Sitzungen. Bis zur nächsten Prüfung
können bereits übertragene Inhalte noch kurz sichtbar sein. Heruntergeladene
Dateien bleiben auf dem Gerät. Bei einer Umstellung von praxisweitem
auf eingeschränkten Zugriff deshalb vorher alle Arbeitsplätze sperren.
Eine Trennung nach Behandlungsepisode oder Standort ist noch offen.

## Messungen und ausgeführte Tests

| Prüfung | Beobachtung |
| --- | --- |
| Build und Pflichtprüfungen | 88 von 88 Tests bestanden, keine übersprungen. Typprüfung und Build lokal und im [frischen Git-Klon](freigabe.md) erfolgreich. Vier OpenAPI-Teilverträge auf lokale Verweise, Pfadparameter und Erfolgsantworten geprüft. |
| [Stammdaten und Akte](../server/records.test.ts) | Gleichzeitige Aufnahme, Dublettenbestätigung, Aufheben einer Zuordnung und Behandlungszeit geprüft. Nach Ende der Sitzung enthielten auch blockierte Leseanfragen und Schreibkonflikte mit und ohne Vorgangskennung keine Stammdaten. |
| [Fallkopie](../server/archive.test.ts) | Unverändertes Original mit zwei Berichtigungen und drei gleichnamigen Anlagen einschließlich Prüfsummen. Eine ähnlich benannte Person blieb getrennt. Auch der bestehende synthetische Fall mit sechs Einheiten lief durch. |
| [Browserprobe zur Akte](../scripts/records-browser.mjs) | Bei parallelen Änderungen blieb der lokale Entwurf lesbar und der neuere Serverstand erhalten. Eine veraltete Kopie wurde abgelehnt. Nach erneuter Prüfung fehlten die abgewählte Anlage, der neue Eintrag und der private Entwurf in der Teilkopie. |
| [Vertretung](../scripts/coverage-browser.mjs) und [Team](../scripts/team-browser.mjs) | Manueller Entzug und zeitgesteuertes Ende bei offener Akte, Ausnahme und anschließende Prüfung. Drei Browserabläufe einschließlich Aktenprobe bestanden. Die Tabletansicht wurde mit 820 × 1180 Pixeln und Touch simuliert. |
| [Lokale Ereignisse](../server/audit.test.ts) | Änderungen, Lücken und fehlende Enden bei erhaltenem Kettenkopf erkannt. Ein interner Empfänger kann nach Fehlern und Neustarts ab seiner letzten bestätigten Position fortfahren. Es läuft kein zusätzlicher Zustelldienst für externe Empfänger. |
| [Offline-Probe und Wiederaufbau](freigabe.md) | App, Keycloak und beide Datenbanken in internen Docker-Netzen. Passwortwechsel, TOTP, Kalender, Akte, Datei und Physiotherapie erfolgreich. Vom Start zweier leerer Datenbanken bis zur erneuten Anmeldung und zum Abgleich vergingen 33,7 Sekunden auf demselben Host. |

Die drei Browserproben verwenden vorbereitete Sitzungen in isolierten
Testdatenbanken. Die reguläre Anmeldung prüft der separate Keycloak-Lauf.
Beim [Lasttest](../scripts/patient-benchmark.ts) liefen zehn getrennte
Chrome-Sitzungen mit 10.000 synthetischen Personen auf einem Apple M1 Pro
mit macOS arm64, Node 24.0.2 und PostgreSQL 16.11. Chrome 159.0.8154.59
lief mit 1360 × 850 Pixeln. Die Browserzeit umfasst die Eingabeverzögerung
bis zum Erscheinen des 30. passenden Treffers.

| Messpunkt im abschließenden Lauf | Abrufe | Median | 95. Perzentil |
| --- | ---: | ---: | ---: |
| Liste mit 50 Kurzdatensätzen über die API | 20 | 18 ms | 42 ms |
| Suche mit 30 Ergebnissen über die API | 100 | 61 ms | 85 ms |
| Suche bis zur Anzeige im Browser | 100 | 232 ms | 334 ms |

**100 von 100 Browseranfragen lagen unter 500 ms.** Im vorherigen
Durchlauf lag das 95. Perzentil bei 216 ms. Die Werte hängen von der
lokalen Last ab. Beide Browser konnten Termin- und Stammdatenkonflikte
auflösen. Nach Verlust einer erfolgreichen Speicherantwort entstanden
genau eine Aufnahme und eine Aufgabe.

## Installation und Wiederholung

Vor dem [Umstieg auf Schema 9](data-protection.md#umstieg-auf-schema-9)
Software, beide Datenbanken und Konfiguration einschließlich der Schlüssel
sichern. Ältere Dateien benötigen eine erste Prüfung. Externe Clients an
die [API-Änderungen](../server/README.md) anpassen. Die direkte Ausgabe
per GET entfällt. Die neue API bindet die Ausgabe an die geprüfte Fassung
und die Sitzung.

Die lokale Demo wurde von Schema 8 auf 9 aktualisiert. Vorher wurden
beide Datenbankarchive und die Konfiguration verschlüsselt gesichert.
Die Archive wurden entschlüsselt und ihre Inhaltsverzeichnisse geprüft.
Alle 40 Testpersonen, 204 Termine und 40 Akteneinträge blieben erhalten.
Der Demobestand hatte keine Dokumente oder Modulwerte. Die 16 übernommenen
Protokollereignisse bestanden die Integritätsprüfung. Beim Neustart meldete
Keycloak vorübergehend einen Clusterfehler. Nach rund 50 Sekunden war der
Dienst bereit. Die Anmeldung über den Browser, die Protokollprüfung und
die Abmeldung gelangen anschließend.

Die [Voraussetzungen aus dem 90-Tage-Bericht](90-tage.md#erneut-prüfen)
gelten weiter. Dafür eine separate PostgreSQL-Testdatenbank und lokal
installiertes Playwright verwenden. Bei Bedarf `PLAYWRIGHT_MODULE` setzen.

```sh
npm run build
export TEST_DATABASE_URL=postgresql://localhost/openhealth_test
npm run test:release
PILOT_BROWSER=1 BROWSER_CHANNEL=chrome npm run benchmark:patients
BROWSER_CHANNEL=chrome node --import tsx --test scripts/records-browser.mjs scripts/team-browser.mjs scripts/coverage-browser.mjs
```

## Grenzen und nächste Entscheidung

- Die [Dokumentprüfung](dokumente.md) umfasst Format- und Strukturprüfungen.
  Sie enthält keinen Virenscanner. PDF-Vorschauen zeigen nur einfache
  Textauszüge. Die Kopie ist auf 64 MiB begrenzt und liegt als
  **unverschlüsselte ZIP-Datei** vor.
- Erst ab der Migration gibt es eine prüfbare Ereigniskette. Um eine
  vollständige Rücksetzung der Datenbank zu erkennen, muss ein
  Vergleichsstand außerhalb der Installation aufbewahrt werden.
- Die [Abnahme vor Ort](pruefplan.md) mit Praxisleitung, Empfang,
  Behandlung und Technik steht aus. Dazu gehören die fachliche Prüfung,
  das Rechte- und Aufbewahrungskonzept, Datenschutz und Sicherheit,
  [HTTPS](https.md), unabhängige Schlüsselverwahrung, reale Endgeräte
  und ein Wiederanlauf auf separater Hardware. Eine formelle Freigabe
  für echte Patientendaten liegt nicht vor.
- Der [Folgebericht zu 0.4](meilenstein-04.md) dokumentiert den inzwischen
  erprobten Ablauf mit Terminbezug, Absage, Ersatz und Abschluss.
