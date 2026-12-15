# Lastprobe der verschlüsselten Aktensuche

Die [Lastprobe](../scripts/search-benchmark.ts) misst die API über `POST /api/v1/record-search` auf dem lokalen Rechner. Sie läuft getrennt vom [Test der Patientenliste](../scripts/patient-benchmark.ts). Beide verwenden eigene Daten und haben unterschiedliche Aufgaben.

## Wiederholen

Abhängigkeiten des Projekts installieren. Eine vom Praxisbetrieb getrennte PostgreSQL-Testdatenbank mit Erlaubnis zum Anlegen eigener Schemas als `TEST_DATABASE_URL` bereitstellen. Die Variable über die lokale Testkonfiguration setzen und Zugangsdaten aus Berichten heraushalten. Die Probe greift weder auf eine Standardverbindung noch auf einen laufenden OpenHealth-Server zurück.

```sh
npm run benchmark:search
# Gleichwertiger direkter Aufruf
node --import tsx --test scripts/search-benchmark.ts
```

Der Test startet eine lokale HTTP-Instanz mit einem eigenen Datenbankschema und einem zufälligen temporären Datenschlüssel. Ein regulärer Testabschluss entfernt das Schema. Nach einem gewaltsamen Abbruch das Testsystem auf verbliebene Schemas prüfen. Die Messung selbst veröffentlicht nur Laufzeiten je Szenario. Bei einem Fehler bricht die Probe ohne Ergebnisbericht ab.

## Versuchsaufbau

100 fiktive Personen haben je 100 verschlüsselte Einträge mit kurzem, gleichartig aufgebautem Text. Die Einträge entstehen mit der Speicherfunktion der Anwendung. Eindeutige Zeitstempel geben die erwartete Reihenfolge vor. Zehn unabhängige Sitzungen desselben Testkontos suchen gleichzeitig im Bereich `chart`. Jede Sitzung folgt ihrem eigenen Cursor bis zum Ende, einschließlich leerer Seiten. Es gibt keine clientseitigen Wiederholungsversuche.

| Szenario | Verteilung | Treffer je Sitzung | Seiten je Sitzung |
| --- | --- | ---: | ---: |
| Selten | Jeder tausendste Eintrag | 10 | 40 |
| Häufig | Jeder fünfte Eintrag | 2.000 | 80 |

Die API untersucht pro Seite höchstens 256 Einträge und liefert höchstens 25 Treffer. Deshalb kann eine häufige Suche trotz schnell gefüllter Ergebnisseiten insgesamt mehr Seiten und mehr Protokollierung benötigen. Der Test prüft bei jedem Durchlauf HTTP-Status, Seitengrenzen, Gesamtzahl der gesichteten Einträge und alle Trefferkennungen in der erwarteten Reihenfolge. Eine ausgelassene, doppelte oder vertauschte Fundstelle lässt ihn scheitern.

## Lokaler Messlauf

Messung am 15. Dezember 2026 mit Node.js 24.0.2 und PostgreSQL 17 auf einem lokalen Testsystem. Ein Lauf umfasst 1.200 HTTP-Antworten. Die Reihenfolge ist fest. Zunächst laufen die seltenen, anschließend die häufigen Treffer.

| Dauer in ms | Selten p50 | Selten p95 | Häufig p50 | Häufig p95 |
| --- | ---: | ---: | ---: | ---: |
| Erste Seite | 260,6 | 336,1 | 333,5 | 462,7 |
| Folgeseite | 140,6 | 356,4 | 141,5 | 364,0 |
| Vollständiger Durchlauf | 6.862,1 | 6.960,4 | 14.318,2 | 14.386,7 |

Für eine Seite zählt die Zeit vom Aufruf bis zur gelesenen und dekodierten JSON-Antwort, einschließlich Rechteprüfung, Entschlüsselung und serverseitiger Protokollierung. Die Gesamtdauer umfasst alle aufeinanderfolgenden Seiten einer Sitzung mit den lokalen Prüfungen. Angegeben ist jeweils der aufgerundete Rang der sortierten Einzelwerte. Für die erste Seite und die gesamte Suche liegen je zehn Werte vor. Hier entspricht p95 dem langsamsten Lauf. Bei Folgeseiten fließen 390 beziehungsweise 790 Werte ein.

## Grenzen

Die Messung verwendet synthetische Kurztexte, dieselben Zugriffsrechte und unveränderte Akten. Sie umfasst weder Anmeldung und Browserdarstellung noch Praxisnetz, PDF-Suche, OCR, parallele fachliche Änderungen oder große Anhänge. Datenerzeugung und Migration liegen außerhalb der Messzeit. Caches und weitere Last auf dem Testrechner können die Werte beeinflussen. Daraus lässt sich keine garantierte Dauer auf anderer Hardware oder eine Freigabe für eine Praxis ableiten.
