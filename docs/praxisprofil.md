# OH-01 · Ein Tag in der Physiotherapie

**Arbeitsstand vom 15. Dezember 2026.** Es gibt noch keine Pilotpraxis. Dieses
Beispiel ist ein Drehbuch für die gemeinsame Erprobung mit erfundenen Daten.
Die Rollen beschreiben den vorgesehenen Ablauf. Mit einem Praxisteam wurden
noch keine Gespräche geführt.

## Rahmen und Grenzen

Für den ersten Durchlauf nehmen wir einen Standort, zwei Behandlungsräume,
zwei gleichzeitig besetzte Arbeitsplätze und ein namentliches Vertretungskonto
an. Als Lastprobe verwenden wir zusätzlich zehn gleichzeitige Sitzungen und
10.000 Testpersonen. Die tatsächliche Größe einer künftigen Praxis ist offen.

**Führendes System** ist im Test für alle fiktiven Vorgänge die isolierte
OpenHealth-Installation. Für die Versorgung ist noch kein System benannt.
Bei einer späteren Parallelprobe bleiben Stammdaten, Kalender, Akte, Dokumente,
Verordnungen und Abrechnung im jeweils bisherigen Verfahren der Praxis
verbindlich. Vor Beginn erfasst die Leitung je Bereich den Namen des Systems,
die Version, die zuständige Person und das Ersatzverfahren bei Ausfall.
Es gibt keinen Rückimport aus der Testumgebung.

Der Versuch umfasst Aufnahme, Terminplanung, persönliche Übergabe, Dokumentation,
Korrektur, Aktenkopie und Wiederanlauf. Ausgeschlossen sind Echtdaten, produktive
Abrechnung, echte Verordnungsprüfung, TI, Versand, praktischer Geräteanschluss,
externe Supportzugriffe und KI-Verarbeitung. Die zweite geplante Fachrichtung
ist Psychotherapie. Vor der Übernahme von Abläufen klären wir mit einem eigenen
Fachteam insbesondere Vertraulichkeit, Vertretung und Akteneinsicht.

## Vom ersten Kontakt bis zur Übergabe

| Zeit | Wer handelt | Handlung und erwartetes Ergebnis |
| --- | --- | --- |
| 07:30 | Leitung | Team, Räume, Anmeldungen und letzte Sicherung prüfen. Regel „Aufnahme prüfen“ für neu angelegte Personen aktivieren. Zugriff der Vertretung ist zunächst leer. |
| 08:00 | Empfang | Zwei ähnlich benannte Testpersonen über Name und Geburtsdatum unterscheiden. Eine dritte Person neu anlegen. Bei unklarer Speicherbestätigung dieselbe Eingabe im offenen Dialog wiederholen. In der Aufgabenliste erscheint ein einziger Auftrag. |
| 08:15 | Empfang und Behandlung | Beide öffnen denselben Termin. Platz A wechselt den Raum, Platz B ergänzt einen organisatorischen Hinweis. Die zweite Person prüft beide Fassungen, übernimmt die Auswahl und speichert erneut. Einen gleichzeitigen Doppeltermin ablehnen. |
| 09:00 | Behandlung | Identität vor dem Öffnen der Akte prüfen. Zwei Serien A und B anlegen. Nur A erhält die erste Sitzung. Einen Akteneintrag erfassen und drei gleichnamige harmlose Testdateien hochladen. Der Empfang darf keine Akte einsehen. |
| 10:30 | Empfang | Die zweite Buchung absagen und einen verknüpften Ersatz buchen. Die Absage bleibt im Verlauf und zählt nicht als Sitzung. |
| 11:00 | Leitung | Eine Vertretung ausschließlich für diese Person und die Dauer des Ersatztermins freigeben. Getrenntes Konto verwenden, vorherigen Arbeitsplatz sperren. |
| 11:15 | Vertretung | Freigegebene Person finden, Zugriff auf eine zweite Person prüfen. Ersatzsitzung in A dokumentieren und eine fehlerhafte Angabe mit Begründung berichtigen. Das Original bleibt lesbar. |
| 12:00 | Leitung | Freigabe bei geöffneter Akte entziehen. Alte Sitzung verwerfen, erneut anmelden und fehlenden Zugriff nachweisen. Beim Benutzerwechsel auch einen alten Tab prüfen. |
| 16:00 | Behandlung | Für die Probe die weiteren vier Behandlungstage durchspielen. Sechs Sitzungen in A, keine in B. Im Aktenverlauf zusätzlich ein Original zweimal berichtigen. |
| 17:00 | Leitung | Aufgaben abgleichen und Änderungsprotokoll prüfen. Aktenkopie im geschützten Testordner erstellen, Anlagen öffnen, Anzahl und Prüfsummen abgleichen. Keine Weitergabe. |
| 17:30 | Betrieb | Sicherung und Wiederanlauf in einer leeren Testinstallation prüfen. Die bisherige Sitzung muss ungültig sein. Erneut anmelden und Testdaten vergleichen. |

Der Tag fasst mehrere Termine für eine Vorführung zusammen. Im
[zehntägigen Prüfplan](generalprobe.md) werden Rollen, Ausfall und
Datenumzug getrennt ausgewertet. Im
[automatisierten Test](../server/archive.test.ts) sind die sechs Einheiten
und die Dateiprüfung mit zwei Korrekturen zwei getrennte Fälle.
Das Modul zählt dokumentierte Sitzungen. Es entscheidet noch nicht über die
Abrechenbarkeit einer Einheit. Die [Bedienanleitung](workspace.md),
die [Vertretungsprobe](vertretung.md) und die [Aktenkopie](aktenkopie.md)
beschreiben die einzelnen Schritte.

## Ausfall und offene Praxisentscheidungen

Bei abgebrochener Verbindung zuerst den Speicherstatus klären. Nach einem
Neustart oder Benutzerwechsel den Bestand und das Protokoll prüfen, bevor
ein Vorgang neu erfasst wird. Bei Ausfall des lokalen Servers die Probe
unterbrechen. Reale Abläufe bleiben im bisherigen Praxisverfahren. Im Test
Zeit, Vorgangsart und zuständige Rolle ohne Personenangaben notieren, nach
Wiederanlauf mit einer zweiten Person abgleichen und die Abweichung festhalten.

| Gespräch vor einer Vor-Ort-Probe | Noch zu erheben | Abnahme |
| --- | --- | --- |
| Empfang | Patientenidentifikation, Spitzenlast, Terminarten, Ausfälle, Ausweichkalender und Übergabe | offen |
| Behandlung | Verordnungsvarianten, Serien, Unterbrechungen, Dokumentation, Korrektur und Abschluss | offen |
| Leitung | Führende Systeme je Bereich, Vertretungsbefugnisse, Kopien, Eskalation, Entscheidungsrecht und Rückweg | offen |
| Technik und Datenschutz | Geräte, Netze, Zuständigkeiten, Prüftermine, realistische Datenmengen und akzeptabler Datenverlust bzw. Ausfallzeit | offen |

Für jede Zeile bei der Erprobung Datum, zuständige Person, tatsächlichen
Ablauf, Abweichung, zugehörigen Test und Entscheidung festhalten.
Die Freigabe erfordert einen neuen Beschluss der künftigen Praxis.
