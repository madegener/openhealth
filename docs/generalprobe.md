# Generalprobe für den Praxisbetrieb

Die Leitung einer Physiotherapiepraxis plant zehn Arbeitstage auf den vorgesehenen Geräten. Ziel ist eine dokumentierte Entscheidung über die weitere Erprobung. Die [Laborergebnisse für 0.6](meilenstein-06.md) können als Vergleich dienen. Die Aufgaben vor Ort bleiben offen, bis die Beteiligten sie selbst durchgeführt und ausgewertet haben.

## Vor dem ersten Tag

- Eine getrennte Testinstallation mit regulärer [Anmeldung](keycloak.md), lokalen Namen, [HTTPS](https.md), eigenem Datenbestand und dem Modul Physiotherapie 1.1.0 vorbereiten. Nur erfundene Personen, Konten, Texte und Dokumente verwenden. Die [Referenzpraxis](praxisprofil.md) enthält einen Beispieltagesablauf.
- Testgeräte, Ersatzgerät, Verantwortliche, Erreichbarkeit, zulässige Unterbrechung und zulässigen Datenverlust vorab festlegen. Den [Wiederanlauf](wiederanlauf.md) samt Sicherung, Kontenabgleich und Rückweg vor der Übung bestätigen.
- Das [Ersatzformular](../web/public/ersatzformular.html) vorab in ausreichender Anzahl auf A4 drucken, nummerieren und mit dem [Ausfallprotokoll](ausfallprotokoll.md) unabhängig vom Server bereithalten. Für den Papierbetrieb Aufbewahrung und Zuständigkeit festlegen.
- Als Praxisleitung **Generalprobe → Neuer Durchlauf** öffnen. Teststandort, Leitung, Geräte einschließlich Browser und Systemständen sowie Quellverfahren mit Version erfassen. Ausschließlich interne Kennungen verwenden. Die Anwendung erfasst Programmversion, Datenbankschema und aktive Module automatisch.

## Prüfplan für zehn Tage

Unter **Prüfplan** den Tag und den jeweiligen Prüfpunkt wählen. Zu jedem Ergebnis Datum, verantwortliche Person, Beobachtung und Verweis auf den Nachweis eintragen. Im Zweifel **Klärung offen** wählen. Ein fehlgeschlagener Versuch bleibt offen, bis der Ablauf nach der Korrektur wiederholt wurde. Ausgangsbericht und Nachweis getrennt aufbewahren.

| Tag | Punkte | Ablauf und erforderliche Belege |
| --- | ---: | --- |
| 1 | 2 | Bereitschaft prüfen. Die [Feldzuordnung](umzug.md) an einem synthetischen Testexport des führenden Verfahrens nachvollziehen. Quelle, Ziel, Version und unvermeidbare Verluste festhalten. |
| 2 | 3 | Unter **Datenumzug** Vorschau prüfen, Zuordnungen bestätigen und begründete Rückstellungen dokumentieren. Getrennt nach Personen, Terminen, Einträgen, Dateien und Modulbezügen zählen. Originalprüfsummen abgleichen. Identische Eingabe erneut verarbeiten, es dürfen keine neuen Fälle oder Dateien entstehen. |
| 3 | 2 | Den [Ausstieg](ausstieg.md) unter Schreibpause üben. Bestand, Beleg und unabhängigen Leser vergleichen. Anschließend die Rückübernahme in das bisherige Testverfahren und die Lesbarkeit dort separat belegen. Für jeden Vorgang genau ein führendes Verfahren benennen. |
| 4 | 2 | Gleichnamige Personen am Geburtsdatum unterscheiden. An zwei Geräten gleichzeitig denselben Termin ändern, Raum wechseln, Doppelbuchung und unklare Speicherbestätigung prüfen. Datenmenge, parallele Sitzungen, Wartezeiten und Fehler auf der Zielhardware messen. |
| 5 | 3 | Akte und Entwurf an einem gemeinsam genutzten Arbeitsplatz öffnen. Jeweils Sperren, Abmelden und Benutzerwechsel prüfen. Einen weiteren Tab, Zurück, Neuladen und erneuten Aufruf einbeziehen. Jede Sichtbarkeit fremder Inhalte als Befund melden. |
| 6 | 25 | Empfang, Behandlung, Vertretung, Leitung und Technik erledigen je fünf [Rollenaufgaben](../shared/rehearsal.ts) ohne Hilfestellung. [Arbeitsbereiche und Übergabe](arbeitsbereich.md) nutzen. Je Aufgabe Dauer, Hindernis und Abschluss durch die Rolle festhalten. Optional den [Praxisablauf Physiotherapie](praxisablauf.md) an beiden Geräten ergänzen. |
| 7 | 2 | Rollenaufgaben ohne Maus mit sichtbarem Fokus und Dialogrückkehr wiederholen. Bei 200 % Vergrößerung und auf Tablets im Hoch- und Querformat auf erreichbare Aktionen prüfen. |
| 8 | 2 | Internetzugang des Testnetzes unterbrechen. Lokal neu anmelden, Aufnahme, Termin und Dokumentation prüfen. Separat den Testserver ausfallen lassen, Alarmweg prüfen, auf Papier wechseln und am Ersatzgerät wieder anlaufen. Zeiten und Abgleich nachweisen. |
| 9 | 2 | Unabhängige technische und fachliche Berichte jeweils mit Version, Umfang und Ausschlüssen zuordnen. Befunde einzeln mit Schweregrad und Zuständigkeit nachverfolgen. |
| 10 | 8 | Sieben Bereiche aus [Kapitel 09](../ROADMAP.md#09-prüfplan-für-deutschland) mit dem [Prüfregister](pruefplan.md) abgleichen. Für jeden Punkt Fassung, Anwendbarkeit, Begründung, Nachweis und nächsten Prüfanlass festhalten. Abschließend mit der Leitung Risiken und offene Punkte bewerten. |

### Umzug und Rückweg zuerst im Labor testen

**Datenumzug → Beispiel prüfen** liest den [Beispielexport](examples/umzug.json). Bei einem passenden, leeren Ziel erwartet die Probe acht eindeutige Sätze, eine Dublette und einen Fehler. Die Vorschau protokolliert die Prüfung. Erst die bestätigte Übernahme speichert die fachlichen Änderungen. Bei der Wiederholung werden dieselben acht Sätze als vorhanden erkannt. Beide Berichte geschützt ablegen. Ein Fremdsystem braucht eine geprüfte Zuordnung zum Laborformat und einen eigenen Rückweg.

Das **Ausstiegsarchiv ist unverschlüsselt**. Es enthält auch zurückgehaltene Originaldateien und Entwürfe. Ausgabe nur nach gesonderter Autorisierung in einem privaten Verzeichnis auf einem verschlüsselten Datenträger. Die lokale Kontokennung dokumentiert die Zuordnung zur Leitung. Die Person am Terminal muss organisatorisch autorisiert sein. Beleg und Prüfsumme getrennt verwahren. Das Archiv ist für die fachliche Weiterverwendung vorgesehen. Für den Wiederanlauf einschließlich Keycloak die signierte Sicherung verwenden.

### Papierverfahren und Befunde

Unter **Papierabgleich** jedes ausgegebene Blatt nach dem Wiederanlauf einzeln abgleichen. Zuerst den tatsächlich wiederhergestellten Stand prüfen. Bereits vorhandene Vorgänge markieren. Fehlende Einträge in der zuständigen Fachansicht einmal nachtragen und das Ergebnis durch eine zweite Person prüfen lassen. Eine ungeklärte Position bleibt offen. Blattnummer, Bereich, Zuständigkeit, Gegenprüfung und Verweis im Protokoll festhalten. Die Namen der beiden Prüfer sind manuelle Angaben. Der Dialog schreibt keine Behandlung in die Akte.

Unter **Befunde** Titel, Einstufung, zuständige Person und Korrekturplan erfassen. Einen fehlgeschlagenen Nachtest mit Nachweis im Plan dokumentieren. Erst bei erfolgreicher Wiederholung Datum und Ergebnis des Nachtests ergänzen. Pro Durchlauf sind jeweils bis zu 250 Befunde und Papierpositionen vorgesehen. Die Auswahl zeigt die 50 jüngsten Durchläufe. Bei einem Versionskonflikt den aktuellen Stand neu laden und die Änderung abgleichen.

## Abschluss und Grenzen

In **Rahmendaten** die Restrisiken ergänzen. Unter **Protokoll** Druckfassung und JSON zum geprüften Stand speichern. Beide Ausgaben enthalten interne Angaben und gehören in einen zugriffsbeschränkten Ablageort. Die Ausgabe enthält die aktuellen Ergebnisse und frühere Fassungen geänderter Nachweise, Befunde, Papierpositionen und Rahmendaten mit Stand, Änderungskonto und Zeitpunkt. Für einen anderen Standort, Gerätepark, eine andere Quelle oder einen geänderten Softwarestand einen neuen Durchlauf anlegen. Bei Änderungen erneut exportieren. Die Verantwortlichen prüfen die Belege und schließen die Auswertung außerhalb der Anwendung ab.

Die vereinfachte Demo-Anmeldung, eine Änderung von Version, Schema oder aktiven Modulen, offene oder fehlgeschlagene Prüfungen, fehlender oder ungeklärter Papierabgleich, Befunde ohne erfolgreichen Nachtest und eine fehlende Risikobewertung führen zu **Testbetrieb fortsetzen**. Mit vollständigen Angaben lautet der Status **Separate Pilotentscheidung erforderlich**. Das System prüft weder die Unabhängigkeit der Personen noch den Inhalt externer Belege. Es erteilt keine Freigabe für echte Daten.

## Weiter zur Pilotsimulation

Ab 0.9 lässt sich ein vollständiger Durchlauf desselben Standorts und
Softwarestands in einem [Pilotplan](pilotbetrieb.md) auswählen. Der Plan
hat ein eigenes [Prüfregister](pruefregister.md). Ein Durchlauf aus 0.6
bleibt für die frühere Fassung erhalten. Bei einem Versionswechsel die
Generalprobe auf dem neuen Stand wiederholen.

## Technische Probe wiederholen

Die [Voraussetzungen des Freigabelaufs](freigabe.md) installieren. Hinzu kommen ein lokales Playwright-Modul und der passende Browser. Hier wird ein installiertes Chrome verwendet. Den absoluten Pfad anpassen und in einem sauberen Git-Checkout starten.

```sh
export PLAYWRIGHT_MODULE=/absoluter/pfad/zu/playwright/index.mjs
export BROWSER_CHANNEL=chrome
npm run rehearsal:check
```

Für lokale Entwicklungen ohne eingecheckten Stand gilt `npm run rehearsal:check -- --worktree`. Der Lauf startet eine eigene PostgreSQL-17-Instanz, prüft Anwendungen, Betrieb, Browser und Last mit 10.000 Testpersonen und führt danach die isolierte Wiederaufbauprobe aus. Den Prüfhost während der Messung von weiterer Last freihalten. Der Lauf beendet seine Testprojekte. Konsolenausgabe und Messwerte für die Auswertung sichern.

Zum Eingrenzen einzelner Browserprobleme nur auf einer dafür eingerichteten, leeren Testdatenbank arbeiten. Die Browserproben verwenden einen lokalen Anmeldeersatz. Der anschließende Wiederaufbau im Gesamtlauf prüft Keycloak separat mit zweitem Faktor.

```sh
npm ci
npm run build
export TEST_DATABASE_URL=postgresql://localhost/openhealth_test
npm run test:browser
PILOT_BROWSER=1 npm run benchmark:patients
```
