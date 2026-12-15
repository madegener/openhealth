# Lastproben auf weiteren Geräten vergleichen

Mit `benchmark:report` führt jedes Gerät zwei Messungen mit synthetischen Daten aus. Der lokale Selbstbericht lässt sich auf einem anderen Gerät prüfen und mit einem zweiten Lauf vergleichen. Eine frei gewählte Gerätebezeichnung gehört ins interne Prüfprotokoll der Praxis. Die Datei enthält keine solche Kennung.

## 1 · Testplatz vorbereiten

Auf beiden Rechnern denselben geprüften Quellstand verwenden. Vor jedem Lauf einen frischen Browser-Build erstellen. Node.js, eine **separate PostgreSQL-Testdatenbank** mit Recht zum Anlegen von Schemas sowie Playwright und Chromium oder Chrome müssen lokal zur Verfügung stehen. Den Test auf der jeweiligen Zielhardware ausführen, möglichst mit derselben Browser- und Datenbankversion, derselben Energieeinstellung und ohne weitere Lastproben. Den Speicherort der Datenbank pro Versuch gleich halten.

```sh
npm ci
npm run build
mkdir -m 700 messungen
```

Die lokale Testkonfiguration setzt `TEST_DATABASE_URL`. Falls Playwright separat installiert ist, `PLAYWRIGHT_MODULE` auf dessen lokalen Moduleinstieg setzen. Mit `BROWSER_CHANNEL=chrome` lässt sich ein vorhandener Chrome-Browser wählen. Bei Nutzung des zu Playwright gehörenden Chromium den Kanal weglassen. Zugangsdaten ausschließlich über die geschützte Testkonfiguration bereitstellen.

## 2 · Pro Gerät messen

Auf dem ersten Gerät die erste Zeile, auf dem zweiten Gerät die zweite ausführen. Für jeden weiteren Durchgang einen neuen Dateinamen wählen.

```sh
npm run benchmark:report -- run --out messungen/basis.json
npm run benchmark:report -- run --out messungen/probe.json
```

Die Anwendung startet auf Loopback. Jede Lastprobe legt ein eigenes temporäres Schema und einen temporären Datenschlüssel an. Die Browserprobe ist verpflichtend. Eine bestehende Demo muss dafür nicht laufen. Folgende Messungen erfolgen nacheinander.

| Messpunkt | Stichprobe |
| --- | --- |
| Patientenliste und Stammdatensuche über die API | 10.000 synthetische Personen, zehn Sitzungen, 20 Listenaufrufe und 100 Suchen |
| Stammdatensuche im Browser | Zehn getrennte Browserkontexte mit jeweils zehn Suchen. Gemessen wird vom Ausfüllen des Suchfelds bis zum sichtbaren 30. passenden Eintrag. |
| [Aktensuche über die API](suchmessung.md) | 10.000 verschlüsselte Einträge, zehn Sitzungen. Bei seltenen Treffern 40, bei häufigen Treffern 80 Seiten je Sitzung. Erste Seite, Folgeseiten und kompletter Durchlauf werden getrennt erfasst. |

Für die Browserprobe werden außerdem konkurrierende Änderungen an Termin und Stammdaten sowie eine verlorene Antwort beim Anlegen einer Person geprüft. Die Messung endet nur erfolgreich, wenn diese Funktionsprüfungen abgeschlossen sind. Die Aktensuche folgt auch leeren Seiten und prüft Reihenfolge und Vollständigkeit jeder Trefferliste.

## 3 · Bericht lesen und vergleichen

Beide Dateien in ein geschütztes Verzeichnis auf einem Auswertungsrechner übernehmen. Für Anzeige und Vergleich sind die installierten Projektabhängigkeiten erforderlich. Datenbank, Browser und Anwendung müssen dafür nicht laufen.

```sh
npm run benchmark:report -- show --report messungen/basis.json
npm run benchmark:report -- compare --base messungen/basis.json \
  --other messungen/probe.json --out messungen/vergleich.json
```

Ohne `--out` erscheint der Vergleich nur im Terminal. Jede Zeile stellt das 95. Perzentil der Probe dem Basiswert gegenüber. Ein positiver Unterschied bedeutet längere Wartezeit. Die Prozentangabe bezieht sich auf den Basiswert. Die Vergleichsdatei enthält beide geprüften Berichte und die Differenzen. Für weitere Vergleiche die ursprünglichen Einzelberichte aufbewahren.

**Das Roadmap-Ziel gilt für die sichtbare Patientensuche im Browser.** Mindestens 95 von 100 Suchen müssen jeweils höchstens 500 ms dauern. Für die Aktensuche wurde kein eigener Grenzwert gesetzt. Die Entscheidung verwendet ungerundete Messungen. p50 und p95 sind der aufgerundete Rang der sortierten Einzelwerte. Die Darstellung rundet auf die nächste Zehntelmillisekunde auf. Bei nur zehn Messungen ist p95 das Maximum.

| Exitcode | Bedeutung |
| --- | --- |
| 0 | Vollständiger Lauf, Browserziel erreicht. Beim Vergleich zählt die zweite Messung. |
| 2 | Vollständiger Lauf, Browserziel verfehlt. Der Bericht ist für die Auswertung verfügbar. |
| 1 | Unvollständige Prüfung, fehlerhafte Eingaben oder keine sichere Ausgabe möglich. Keine gültige neue Messung verwenden. |

## Schutz und Grenzen

- Der Bericht enthält das Messformat, die Projektversion, Betriebssystemfamilie, Prozessorarchitektur, Klassen für logische Prozessoren und Arbeitsspeicher, Hauptversionen von Node.js, PostgreSQL und Chromium, Stichprobengrößen, Zeiten und Zielerreichung. Hostnamen, Geräte- und Sitzungskennungen, Zugangsdaten, Suchtexte, Bildschirmbilder, einzelne Laufzeiten und Konsolenprotokolle der Testprozesse werden nicht übernommen.
- Die Messung verarbeitet die einzelnen Laufzeiten in einem privaten temporären Verzeichnis. Sie verwirft fehlende, abgebrochene und übersprungene Tests sowie unpassende Anzahlen, ungültige Werte und widersprüchliche Ergebnisse. Bei harter Unterbrechung eventuell verbliebene Testschemas und temporäre Verzeichnisse kontrollieren.
- Dateien werden erst nach erfolgreicher Prüfung über einen lokalen Hardlink veröffentlicht, unter Unix mit Modus 0600. Vorhandene Ziele und symbolische Links werden abgewiesen. Das Zielverzeichnis muss bereits existieren und Hardlinks unterstützen. Bei einem Fehler zunächst Testzugang, Build, Browser und Ziel prüfen. Die getrennten Einzelbefehle zur Fehlersuche können zusätzliche lokale Diagnoseausgaben und Bildschirmbilder erzeugen.
- Der Vergleich verlangt das gleiche Format und die gleiche Projektversion. Identische Berichte sind als Vergleich ausgeschlossen. Die SHA-256-Prüfsumme erkennt versehentliche Änderungen. Sie bestätigt weder Herkunft noch die Hardware. Zwei Läufe auf demselben Gerät können verschieden ausfallen. Die Praxis muss Quellstand, tatsächlich eingesetzte Geräte und räumliche Trennung selbst prüfen und festhalten.
- Zehn Browserkontexte auf einem Rechner simulieren keine zehn unabhängigen Geräte im Praxisnetz. Der Test umfasst weder Keycloak-Anmeldung noch das Netz einer konkreten Praxis. Ein einzelner Durchlauf kann von Hintergrundlast und Caches beeinflusst sein. Mehrere Durchläufe und deren Streuung dokumentieren. Eine Freigabe für den Praxisbetrieb bleibt eine gesonderte Entscheidung.

Die früheren Werte der [Browserprobe](meilenstein-03.md) und der [Aktensuche](suchmessung.md) bleiben historische Messungen. Für einen direkten Vergleich beide Proben mit dem neuen Verfahren wiederholen.
