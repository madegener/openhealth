# Begrenzten Pilotbetrieb erproben

OpenHealth 1.0.0-rc.1 · Schema 13 · Physiotherapie 1.1.0

**Nur synthetische Daten verwenden.** Die Simulation prüft, ob die Praxis einen begrenzten Arbeitsablauf überwachen, sicher anhalten und geordnet zurückgeben kann. Kein Status gibt OpenHealth für echte Patientendaten frei. Es gibt noch keine Pilotpraxis. Den späteren Einsatz müssen Praxisleitung und Fachverantwortliche anhand der für ihren Standort erbrachten Nachweise gesondert beurteilen.

## Was in der Demo möglich ist

In der Seitenleiste oder über **Strg + K** als Praxisleitung **Pilotbetrieb** wählen. Über **Simulation planen** einen Entwurf anlegen. Unter **Prüfregister** lassen sich Nachweise für die Übung erfassen. **Verlauf und Bericht** zeigt Änderungen und erstellt eine Druckfassung oder JSON. Die Startprüfung kennzeichnet die vereinfachte Anmeldung als Sperrgrund. Ein Entwurf allein ändert den übrigen Testbetrieb nicht.

## Eine getrennte Simulation vorbereiten

1. Eine isolierte [Testinstallation mit regulärer Keycloak-Anmeldung](deployment.md) und eigenen Testkonten verwenden. Eine umgestellte Demokonfiguration genügt nicht. Das Testsystem und sein Sicherungsziel dürfen keine echten Daten enthalten. Alle hier beschriebenen Tätigkeiten sind Übungen.
2. [Physiotherapie](physiotherapie.md) in der vorgesehenen Fassung aktivieren. Nur unveränderte Serienmodule aus dem ausgelieferten lokalen Katalog sind für die Simulation vorgesehen. Andere aktive Module und konfigurierte KI-Dienste sperren den Start. Modulverwaltung, Datenumzug und KI-Aufrufe bleiben während der Simulation gesperrt. TI-Versand und direkte Kassenabrechnung gehören nicht zum Umfang.
3. Die [Generalprobe](generalprobe.md) auf dem zu prüfenden Softwarestand am selben Standort durchführen. Alle 51 Punkte, Papierabgleich, Befunde, Nachtests und Restrisiken auswerten. Ein früherer Durchlauf mit Schema 11 bleibt lesbar. Für den Start zählt der zum aktuellen Stand passende Durchlauf.
4. Rechte für jeden Arbeitsbereich und jedes Konto einzeln prüfen. Nur die tatsächlich benötigten Rechte gewähren. Für die spätere Vor-Ort-Probe Zuständigkeit für den Support, Erreichbarkeit, Vertretung und Übergabe mit dem Team vereinbaren.

### Umfang schriftlich begrenzen

Unter **Pilotbetrieb → Simulation planen** den Standort wie in der Generalprobe schreiben und den Durchlauf auswählen. Zweck, erlaubte Testdaten, Rollen, beteiligte Konten einschließlich Leitung, bisheriges System, Supportzeiten, Ersatzverfahren, Beginn, Ende und Höchstalter der Sicherung eintragen. Im Entwurf kann die Generalprobe später verknüpft werden.

Die Testversion unterstützt bis zu 100 aktive Konten mit Anmeldebindung, höchstens 93 Kalendertage und ein Sicherungsalter von 1 bis 1.440 Minuten. Die Bestandsgrenze von 1 bis 10.000 Personen gilt für **alle Personen in der isolierten Testdatenbank**. Sie ist keine Auswahl einzelner Akten. Leserechte folgen zusätzlich den Rollen, Behandlungsteams und Vertretungen. Der Text zu den erlaubten Daten dient der Arbeitsanweisung. Die Software kann den Inhalt von Freitexten und Dateien nicht auf echte Patientendaten prüfen.

Jedem übertragenen Prozess genau eine verbindliche Dokumentationsstelle und eine Verantwortung für den Abgleich zuordnen. Das bisherige Verfahren bleibt für alle übrigen Prozesse führend.

| Prozess | Was bei der Auswahl zu beachten ist |
| --- | --- |
| Stammdaten | Aufnahme, Änderung und Verknüpfungen. Beim letzten freien Platz darf nur eine gleichzeitige Eingabe erfolgreich sein. |
| Termine | Buchung, Änderung, Absage, Warteliste und Abwesenheit. Terminziele müssen zum Testteam gehören. |
| Dokumentation | Akteneinträge, Nachträge und persönliche Entwürfe. Entwürfe vor Tagesabschluss prüfen. |
| Dokumente | Eingang, Prüfung und Zuordnung der Testdateien. |
| Behandlungsserien | Modulformulare und ihre Nachträge. Wird mit der Dokumentation auch ein Termin bestätigt, müssen beide Abläufe offen sein. |
| Aufgaben | Bearbeitung und Übergabe im Team. Aktive Regeln erfordern den Prozess Aufgaben. Automatische Empfänger müssen im Pilotteam sein. |

Beispiel für einen eng begrenzten ersten Durchlauf sind Stammdaten und Termine mit zwei Testkonten. Bei der Regel „Aufnahme prüfen“ auch Aufgaben übernehmen oder die Regel vor der Probe deaktivieren. Den Betrieb mit Kalender und Akte vorab als getrennte Abläufe durchspielen.

### Prüfregister und Start

Die [sieben Prüfthemen und vier Startnachweise](pruefregister.md) einzeln erfassen. Für die vier Startnachweise gibt es keine Ausnahmen. Der Nachweis **Rückweg und Zugriffsrechte** bindet die geprüften Teamrechte und die Revision der Generalprobe. Bei einer Änderung vor dem Start erneut prüfen und den Nachweis neu erfassen. Eine Änderung am Pilotplan setzt die aktuelle Nachweisliste zurück. Frühere Fassungen bleiben im Verlauf erhalten.

Die Übersicht nennt die Sperrgründe. Sobald alle geklärt sind, prüft die Leitung unter **Simulation starten** den Umfang und trägt die begründete Entscheidung sowie den Zeitpunkt des letzten geprüften Sicherungsstands ein. An einem Standort kann jeweils nur eine Simulation laufen oder angehalten sein. Der Start beendet bestehende Sitzungen außerhalb des Pilotteams. Vorher alle Arbeitsplätze über den Wechsel informieren und offene Eingaben sichern.

## Im laufenden Betrieb

- Den tatsächlichen Sicherungslauf in der [Betriebsübersicht](betrieb.md) und den zugehörigen Prüfbeleg kontrollieren. Über **Sicherungsstand melden** den Zeitpunkt des Abzugs und den Nachweis erfassen. Maßgeblich ist der Sicherungsstand, nicht der Zeitpunkt der Meldung. Das Zeitfeld verwendet die Ortszeit des Geräts. Die Anzeige nennt die Berliner Ortszeit.
- Die Zeitangabe ist eine **manuelle Bestätigung**. Die Eingabe erstellt keine Sicherung und verifiziert keine Signatur. Sicherung, getrennte Kopie und Überwachung müssen über die [Betriebswerkzeuge](wiederanlauf.md) eingerichtet werden. Für eine reale Umgebung bleiben die Betriebsnachweise offen.
- Unter **Tagesabgleich** täglich je Prozess den lokalen Stand mit der vereinbarten Dokumentationsstelle vergleichen. Auch Tage ohne Änderungen als solche dokumentieren. Offene Vorgänge, unklare Antworten und Papierpositionen prüfen. Erst nach der letzten Eingabe bestätigen. Abhängige Abläufe zuerst prüfen, Aufgaben zuletzt abschließen.
- Ein positiver Abschluss sperrt den entsprechenden Prozess für den Rest des Kalendertags in Europe/Berlin. Ein ungelöster Widerspruch hält die gesamte Simulation an. Die Klärung wird als weitere Fassung erfasst. Eine Wiederaufnahme hebt den Tagesabschluss nicht auf.
- Beim nächsten Zugriff nach einer Fristüberschreitung hält der Server den Pilot an. Er kontrolliert auch offene Vortage, Zeitraum, Nachweise, Rechte und Softwarestand. Der Browser fragt den Status regelmäßig ab. Andere Tabs erhalten nur ein Aktualisierungssignal. Bei abgeschaltetem Server gibt es keine Statusmeldungen aus der Anwendung.

## Unterbrechung und kontrollierte Wiederaufnahme

**Bei einer falschen Zuordnung, Fremdzugriff, ungeklärtem Verlust, unzuverlässiger Dokumentation oder überschrittener Sicherungsgrenze sofort die Arbeit unterbrechen.** Über **Pilot anhalten** Anlass und eine kurze Vorgangskennung ohne Falldetails melden. Der Stopp braucht keine aktuelle Planrevision. Bei Serverausfall sofort das vereinbarte Ersatzverfahren verwenden.

1. Praxisleitung und IT informieren. Ausgangszeit und betroffene Bereiche festhalten. Belege geschützt sichern, Fälle eingrenzen und erforderliche Zugangssperren vornehmen. [Ersatzformular](../web/public/ersatzformular.html) und [Ausfallprotokoll](ausfallprotokoll.md) unabhängig vom Server bereithalten.
2. Bei angehaltener Simulation blockiert die API fachliche Schreibzugriffe. Der ursprünglichen Leitung bleibt der lesende Vergleich möglich. Zugänge und Sitzungen lassen sich im Rahmen der bestehenden Rechte weiter sperren. Der Stopp ersetzt weder eine Gerätesperre noch den Entzug kompromittierter Konten. Bereits sichtbare Inhalte und heruntergeladene Dateien müssen vor Ort gesichert werden.
3. Eine wiederhergestellte aktive oder bereits angehaltene Simulation bleibt **angehalten**. Den Status `pilotPaused` im Wiederanlaufbericht und das Ereignis **Wiederherstellung** im Pilotbericht prüfen. Frühere Sitzungen sind ungültig. Auch außerhalb der Sicherung festgehaltene Änderungen und Sperren abgleichen.
4. Abweichungen klären, Rückstände mit dem Ersatzverfahren vergleichen und unvollständige Abgleiche dokumentieren. Für die **Wiederaufnahme** müssen Ursache und Abhilfe, Abgleich, erfolgreicher Nachtest, aktueller Sicherungszeitpunkt und eine neue Entscheidung vorliegen. Neue Rechte, geänderter Softwarestand oder ein anderer Umfang erfordern bei verbleibender Sperre einen neuen Plan.
5. Sind die Voraussetzungen nicht erfüllt, unter **Beenden** Entscheidung und Übergabe an das bisherige Verfahren festhalten. Offene Punkte bleiben im Abschlussbericht sichtbar. Ein Abschluss beendet die besonderen Schreibgrenzen und kehrt in den gewöhnlichen synthetischen Testbetrieb zurück. Er führt keine automatische Rückübertragung aus. Vor einem kleineren Durchlauf einen neuen Entwurf und neue Nachweise anlegen.

## Bericht und Nachweise

Die Leitung prüft **Verlauf und Bericht**. Die aktuelle Planfassung, Register, Abgleiche, Vorfälle, frühere Fassungen und Entscheidungen gehören zusammen. HTML und JSON sind unverschlüsselt. In einem geschützten Verzeichnis ablegen. Die Druckfassung enthält keine aktiven Skripte. Der [vollständige Ausstieg](ausstieg.md) umfasst auch die Pilotprotokolle.

Der [Laborbericht](meilenstein-09.md) trennt die automatisierten Nachweise von den Aufgaben einer künftigen Praxis. Eine externe Prüfung oder eine Freigabe zur Verarbeitung echter Daten entsteht durch das Ausfüllen des Registers nicht.

## Nach der Übergabe

Die [Abschlussprüfung 1.0](abschlusspruefung.md) bleibt für die Leitung
erreichbar. Messwerte und Übergabe bleiben fest. Prüfvermerke können als
weitere Versionen ergänzt werden. Der Bericht weist offene Punkte aus.
