# Vom Rezept zum Abschlussbericht · Entwicklungsstand 0.4

15. Dezember 2026 · OpenHealth 0.4.0-alpha.1 · Schema 10 · Physiotherapie 1.1.0

**Der Fall aus [Kapitel 06 der Roadmap](../ROADMAP.md#06-version-04--sechs-einheiten-physiotherapie)
ist in zwei automatisierten Browserdurchläufen erfolgreich abgeschlossen worden.**
Eine Pilotpraxis gibt es noch nicht. Die Abnahme durch zwei Menschen an
einem Desktop und einem echten Tablet steht aus. Ausschließlich
synthetische Daten verwenden.

## Ausprobieren

In der lokalen Demo eine Testperson öffnen und **Physiotherapie →
Verordnung anlegen** wählen. Für einen sofortigen Durchlauf den Beginn
mindestens sechs Wochen zurücklegen. Die [Anleitung](physiotherapie.md)
führt Schritt für Schritt durch den Fall. Unter **Serienübersicht**
erreicht die Praxisleitung die Arbeitsliste. Auf einer Installation ohne
Verordnungen ist diese anfangs leer. Die Browserproben arbeiten mit
eigenen, anschließend verworfenen Testdatenbanken.

| Station | Beobachtung in beiden Durchläufen |
| --- | --- |
| Empfang | Die zweite Verordnung lag bereits vor. Der Empfang erfasste eine weitere mit sechs Einheiten, buchte sechs wöchentliche Termine und sah keine Behandlungsnotizen. |
| Erste Sitzung | Nach dem Speichern ging die Antwort verloren. Die Wiederholung mit derselben Vorgangskennung erzeugte nur eine Sitzung. Stand 1 von 6. |
| Absage | Der zweite Termin wurde mit Grund abgesagt. Der Ersatz blieb mit der Serie und der Absage verbunden. Das Team wechselte Behandlungsperson, Raum und Tag. Stand 1 von 6. |
| Vertretung | Eine befristet berechtigte Person dokumentierte den Ersatz und ergänzte eine Übung per Nachtrag. Nach Entzug sperrte sich die Ansicht. Der direkte Zugriff mit der bisherigen Sitzung scheiterte. Stand 2 von 6. |
| Verlauf | Übungsplan, Zwischenbefund, vier weitere Sitzungen und ein nachträglich bestätigter Nachweis wurden gespeichert. |
| Abschluss | Die Behandlungsperson prüfte Bericht, Nachtrag und Leistungsliste. Die Praxisleitung konnte aus der Arbeitsliste zur richtigen Verordnung wechseln. Stand 6 von 6. |
| Gegenprobe | Die andere Serie blieb unverändert. Die vollständige Aktenkopie enthielt Bericht, Leistungsliste, Absage, Ersatz, Übungsplan und Nachtrag. Der Browser lud keine externen Inhalte. |

Die [Kalenderprobe](../scripts/calendar-browser.mjs) deckt zusätzlich
Warteliste, Urlaub, Konflikte, Tastaturbedienung und Raumwechsel ab.
Abwesenheiten gelten ganztägig. Wartelistenwünsche werden manuell
eingelöst. Eine [Terminfolge](kalender.md) wird nur vollständig gebucht.
Danach sind ihre Termine einzeln änderbar.

## Regeln und Grenzen

- Nur ein gültiger Termin mit zugeordneter Sitzung und bestätigtem Nachweis
  zählt. Zusätzliche Kontakte benötigen eine Begründung und bleiben außerhalb
  der verordneten Menge. Ein regulärer Abschluss verlangt vollständige
  Nachweise, die passende Anzahl und einen aktuellen Bericht. Ein Abbruch
  braucht einen Grund. Offene Termine und Wartelistenwünsche sind vorher
  zu klären.
- Alte Sitzungen haben zunächst keinen gesicherten Terminbezug. Die
  Behandlung prüft die Zuordnung für den tatsächlichen Tag und ergänzt
  den Nachweis. Unklare Altbestände bleiben zur fachlichen Klärung offen.
  Nachträge lassen den ursprünglichen Inhalt und die Zählung unverändert.
- Serienformulare speichern auf Bestätigung. Beim Neuladen oder Sperren
  können ungespeicherte Eingaben verloren gehen. Die Leitung erhält
  gegenwärtig die gesamte Serienübersicht. Für große Bestände stehen
  Messungen der Serienübersicht und gegebenenfalls eine Seiteneinteilung aus.
- Die Bestätigung stammt vom angemeldeten Teammitglied. Automatische
  Prüfung von Heilmittelvorgaben, Unterschriften, Zuzahlungsberechnung,
  Abrechnung, TI und Versand gehören nicht zum geprüften Ablauf.
- Das [Manifest](../modules/physiotherapy/manifest.json) bestimmt Heilmittel,
  Vorlagen und Berichtspflicht. Das [SDK](../modules/README.md) stellt die
  sieben fest definierten Serienformulare, Terminbezug und Prüfungen bereit.
  Das [zweite Beispiel](examples/ergotherapie.json) lässt sich mit anderen
  Leistungsarten importieren. Freie Programmlogik wird nicht ausgeführt.

## Prüfungen am 15. Dezember 2026

| Prüfung | Ergebnis |
| --- | --- |
| Build und Typprüfung | Lokal und im Docker-Build bestanden. Das generierte Manifest-Schema stimmt mit der eingecheckten Datei im Prüflauf überein. |
| Datenbank und Anwendung | 108 von 108 Tests auf PostgreSQL 16.11 und erneut 108 von 108 auf PostgreSQL 17, jeweils ohne ausgelassene Tests. |
| [Serien](../server/modules/series.test.ts) und [Kalender](../server/calendar.test.ts) | Unter anderem konkurrierende Dokumentation der letzten Einheit, zusätzlicher Kontakt, konkurrierende Raum- und Urlaubsbuchungen, Abbruch, Abschluss und genau eine Folgeaufgabe nach wiederholter Absage geprüft. |
| [Modulwechsel](../server/modules/upgrade.test.ts) | Bestehende verschlüsselte Einträge blieben unverändert. Alte Titel waren für den Empfang maskiert. Abweichende Vorgänger und installierte Abhängigkeiten verhinderten den Wechsel. Die YAML-Vorschau und ein eigenständiger Fall im zweiten Modul funktionierten. |
| [Browser](../scripts/physio-browser.mjs) | Je vier getrennte Konten auf Desktop mit 1400 × 910 Pixeln und simuliertem Touch-Tablet mit 820 × 1180 Pixeln. Vier weitere Browserproben zu Kalender, Team, Vertretung und Akte bestanden. |
| [Suche](../scripts/patient-benchmark.ts) | 10.000 synthetische Personen, zehn parallele Browserkontexte, 100 Abfragen. Median 205 ms, 95. Perzentil 218 ms bis zur Anzeige. Separate Suche über die API im 95. Perzentil 62 ms. |
| [Wiederaufbau](freigabe.md) | Anmeldung mit zweitem Faktor, Datenvergleich und Integritätsprüfung bestanden. Vom Start der leeren Datenbanken bis zum Abgleich vergingen 39,5 Sekunden auf demselben Rechner. |

Die Browserproben nutzen vorbereitete Sitzungen in isolierten Schemas.
Die gesonderte Docker-Probe verwendet Keycloak mit TOTP. Das Testsystem
lief auf einem Apple M1 Pro mit Node.js 24.0.2 und Chrome 159.0.8154.59.

### Bedienwege im automatisierten Fall

| Aufgabe ab der geöffneten Serie | Bedienaktionen im Skript | Desktop | Simuliertes Tablet |
| --- | ---: | ---: | ---: |
| Verordnung mit Nummer und ausstellender Stelle aufnehmen | 9 | 205 ms | 176 ms |
| Absagen und Ersatz mit neuer Behandlungsperson und neuem Raum buchen | 9 | 329 ms | 277 ms |
| Sitzung mit Ziel, Verlauf, Übung und Nachweis dokumentieren | 6 | 131 ms | 123 ms |

Gezählt wurden Klicks auf Schaltflächen, Änderungen von Formularwerten
und Tastenkürzel zum Verschieben. Jede Zeit ist ein einzelner Skriptlauf
einschließlich der Serverantwort. Lese-, Eingabe- und Entscheidungszeit
eines Menschen sind daraus nicht ableitbar. Der Vergleich mit einem
ersten Praxistest steht aus.

## Update und erneute Prüfung

Beim [Umstieg auf Schema 10](data-protection.md#umstieg-auf-schema-10)
bleibt eine installierte Modulversion zunächst bestehen. Die Praxisleitung
prüft die Rechte und bestätigt den Wechsel in der Modulverwaltung.
Die lokale Demo wurde von Schema 9 auf 10 und anschließend von Physiotherapie
1.0.0 auf 1.1.0 aktualisiert. Die 40 Testpersonen, 204 Termine und 40
Akteneinträge blieben erhalten. Es gab noch keine Modulwerte. Die Probe mit
älteren Modulwerten lief separat. Der Keycloak-Neustart meldete zeitweise
einen Clusterkonflikt. Der Dienst wurde selbstständig wieder bereit.
Anmeldung, Serienübersicht, Abmeldung und Protokollprüfung mit 26
Ereignissen waren erfolgreich. Die Demo-Sicherung und der Wiederherstellungsschlüssel
liegen auf demselben Rechner. Die getrennte Verwahrung und ein Wiederanlauf
auf anderer Hardware stehen für [0.5](../ROADMAP.md#07-version-05--sicherung-und-wiederanlauf) aus.

Für lokale Prüfungen im Projektordner eine eigene leere Testdatenbank über
`TEST_DATABASE_URL` angeben. Playwright und Chrome lokal bereitstellen,
gegebenenfalls über `PLAYWRIGHT_MODULE` den Pfad zur Playwright-Moduldatei
angeben. Für die isolierte Prüfung im Git-Klon gelten die
[Voraussetzungen des Wiederaufbaus](freigabe.md).

```sh
npm ci
npm run build
npm run test:release
BROWSER_CHANNEL=chrome PILOT_BROWSER=1 node --import tsx --test scripts/physio-browser.mjs scripts/calendar-browser.mjs scripts/team-browser.mjs scripts/records-browser.mjs scripts/coverage-browser.mjs
BROWSER_CHANNEL=chrome PILOT_BROWSER=1 npm run benchmark:patients
```
