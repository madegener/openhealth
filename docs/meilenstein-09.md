# Version 0.9 · Begrenzten Pilotbetrieb erproben

15. Dezember 2026 · OpenHealth 0.9.0-alpha.1 · Schema 12 · Physiotherapie 1.1.0

**Die technischen Abläufe sind mit synthetischen Fällen erprobt. Eine Freigabe für echte Daten steht aus.** Der [Pilotbereich](pilotbetrieb.md) verbindet die [Generalprobe](generalprobe.md) mit einem dokumentierten Umfang, einem eigenen [Prüfregister](pruefregister.md), der täglichen Abstimmung und einem kontrollierten Rückweg. Da es noch keine Pilotpraxis gibt, sind alle im Labor dargestellten Freigaben, Personen und Belege erfunden.

## Ergebnis des Freigabelaufs

In einer getrennten, frisch geklonten Testkopie mit 257 Quelldateien liefen `npm ci`, Typprüfung und Produktionsbuild, die Pflichtprüfungen, die Browser- und Lastprobe sowie die Wiederherstellung aus dem signierten Paket. [Anleitung zur Wiederholung](generalprobe.md#technische-probe-wiederholen). Es wurde kein Test übersprungen.

| Prüfung | Beobachtung |
| --- | --- |
| Anwendung mit PostgreSQL 17.12 | 149 von 149 Tests bestanden |
| Vergleich mit PostgreSQL 16 | Dieselben 149 Tests bestanden |
| Betriebswerkzeuge | 35 von 35 Tests bestanden |
| Chrome | 13 von 13 Browserproben bestanden |
| Last | Zehn parallele Kontexte und 10.000 synthetische Personen. Unter 100 Suchvorgängen lag die Mitte bei 202 ms, das 95. Perzentil bei 308 ms und der höchste Wert bei 323 ms. Der Grenzwert lag bei 500 ms. |
| API | 95. Perzentil von 100 Suchanfragen 31 ms, von 20 Listenaufrufen 48 ms |

Die Messungen stammen von einem Mac mit Apple M1 Pro, Node.js 24.0.2 und Chrome 159.0.8154.59. Zehn Kontexte auf einem Rechner simulieren die Last. Messungen an getrennten Praxisarbeitsplätzen und ein externer CI-Lauf stehen aus.

## Start, Eingrenzung und Unterbrechung

- Die [Entwurfsprobe](../scripts/pilot-control-browser.mjs) prüfte die Tastaturbedienung, schmale Fenster, die fehlende Prozessauswahl, gesperrten Start, Nachweise, Änderung des Plans, frühere Fassungen und die Berichtsausgabe. Der Start bleibt im Demoprofil gesperrt.
- Die [aktive Simulation](../scripts/pilot-active-browser.mjs) erzeugte in einem leeren Testschema eine Generalprobe mit 51 Testnachweisen und einem Papierabgleich. Für den verknüpften Plan wurden elf erfundene Registereinträge gesetzt. Nach dem Start waren die erste Aufnahme und ein Stopp in einem zweiten Tab möglich. Der nächste Schreibversuch lieferte HTTP 423. Nach Abgleich der beiden Prozesse, Nachtest und Wiederaufnahme blieb die Aufnahme für den abgeschlossenen Tag gesperrt. Der Bericht enthielt Vorfall, Entscheidungen und Übergabe. Die Browserproben verwenden einen lokalen Anmeldeersatz. Der Wiederaufbau prüft Keycloak separat.
- Die [API-Tests](../server/pilot-control.test.ts) prüften konkurrierende Aufnahmen für den letzten freien Platz, nicht beteiligte Konten, alte Revisionen, geänderte Rechte und Nachweise, Fristüberschreitung und offene Konflikte. Eine Aufnahme, deren Regel eine Aufgabe nach dem Tagesabschluss angelegt hätte, wurde einschließlich der Folgeaufgabe zurückgerollt.
- Der Zeitpunkt der letzten geprüften Sicherung wird von der Leitung gemeldet. Die Frist wird serverseitig kontrolliert. Der Eintrag ist kein Nachweis einer erfolgreichen Sicherung. Die tatsächliche Paketprüfung erfolgt über die getrennten [Betriebswerkzeuge](wiederanlauf.md).

## Ausfall bei laufender Simulation

Die [Laborprobe](../scripts/resilience_trial.py) arbeitete mit drei eigenen Compose-Projekten. Der Ausgangsstand enthielt eine abgeschlossene Physiotherapieserie und eine laufende Simulation. Auf die Sicherung folgten eine Kontensperre, ein unterbrochener und fortgesetzter Schlüsselwechsel, der Verlust des Ausgangssystems und ein Update mit einer bewusst fehlerhaften Migration.

| Zeit im abschließenden Lauf | Messwert |
| --- | ---: |
| Alter des Sicherungsstands beim simulierten Ausfall | 49,1 s |
| Wiederaufbau des vorherigen Pakets bis zur technischen Betriebsbereitschaft | 68,9 s |
| Fehlgeschlagenes Update einschließlich Rückweg, Anmeldung und Fallvergleich | 104,5 s |

Die fehlerhafte Migration musste zurückrollen. Die Tresorkopie ermöglichte die Wiederherstellung mit leeren Volumes, erneuter Anmeldung über Keycloak 26.8.2 und zweitem Faktor. Das später gesperrte Konto blieb gesperrt, die vorherige Sitzung ungültig. Der Abgleich umfasste Protokollkette, Rechte, Akte, Aufgabenzuordnung, Originaldatei, sechs Einheiten, Absage, Ersatz und Arbeitsliste.

Die wiederhergestellte Simulation war angehalten. Der Versuch einer neuen Aufnahme scheiterte mit HTTP 423. Nach dokumentierter Übergabe prüfte der Lauf den einmaligen Papiernachtrag, den wiederholten Datenumzug und das unabhängige Lesen des vollständigen Ausstiegs einschließlich des Vorfalls. Ein getrennter vorheriger Durchlauf benötigte 118,3 Sekunden für Updateversuch und Rückweg. Die Zeitwerte schließen Ersatzgerätebeschaffung, Übertragung aus einem externen Tresor, die organisatorische Freigabe und den späteren Papierabgleich aus.

## Übernahme von 0.6

Der archivierte Quellstand 0.6.0-alpha.1 erzeugte in einer eigenen PostgreSQL-Instanz Demodaten, ein Prüfprotokoll und einen Testimport. Nach dem Wechsel von Schema 11 auf 12 und erneutem Start stimmten die vollständigen Zeilen in neun Tabellen überein. Das waren 42 Personen, 206 Termine, 41 Akteneinträge, vier Konten, eine Modulinstallation, zwei Moduleinträge, zehn Importentscheidungen, ein Dokument und eine Generalprobe. Der frühere Durchlauf war weiterhin lesbar. Ein neuer Pilotplan wurde nicht automatisch angelegt. Die alte Anwendung lehnte Schema 12 ab. Der unabhängige Leser konnte auch ein Ausstiegsarchiv aus 0.6 verarbeiten.

## Was bis zur Praxisentscheidung fehlt

Die [Startbedingungen der Roadmap](../ROADMAP.md#bedingungen-für-den-start) bleiben offen. Benötigt werden insbesondere eine benannte Praxis mit Team, geregelten Supportzeiten, tatsächlichem Quell- und Zielverfahren, geprüfter Datenübernahme samt Rückweg, Übungen auf den Standortgeräten und unabhängige Nachweise. Schriftliche Belege müssen inhaltlich bewertet werden. Es gibt keinen Schalter zur Freigabe eines Echtbetriebs.

Die für 1.0 vorgeschlagenen vier aufeinanderfolgenden Beobachtungswochen, 30 abgeschlossenen Serien und ein zweiter unabhängiger Installationsort sind durch die Laborläufe nicht belegt.
