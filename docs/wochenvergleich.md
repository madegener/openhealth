# Wochenvergleich und Rückrufaufgaben

**Laborstand 4.0 Alpha** · [Roadmap 3.6 und 3.7](../ROADMAP.md#vorschlag-ab-31) · [Kalender](kalender.md) · [Standorte](standorte.md) · [Hausbesuche](hausbesuche.md)

Mit synthetischen Testdaten lässt sich erproben, welche Termine ein Raumausfall oder ein früheres Arbeitsende betreffen würde. Die Praxisleitung braucht uneingeschränkten Patientenzugriff, Kalenderverwaltung und das Recht, Praxisdaten zu verwalten. Für Rückrufaufgaben kommt die Workflowverwaltung hinzu. Während eines laufenden oder angehaltenen Pilotverfahrens sind die Arbeitsschritte gesperrt.

## In der Anwendung ausprobieren

1. Zwei Fachkräfte und zwei Testpersonen verwenden. Für die nächste Woche am Montag um 14 Uhr eine halbe Stunde in **Raum 1** eintragen. **Raum 2** und **Raum 3** bleiben um diese Zeit frei.
2. **Wochenvergleich** öffnen und einen beliebigen Tag dieser Woche auswählen. Variante A lässt Raum 1 ausfallen. In Variante B arbeitet die eingetragene Fachkraft bis 12 Uhr. Beide Einschränkungen gelten jeweils für die ganze Woche.
3. **Woche vergleichen** und **Betroffene Termine** öffnen. Bei den voreingestellten Praxiszeiten und sonst leerem Kalender schlägt A Raum 2 um 14 Uhr vor. B sucht eine halbe Stunde vor Mittag.
4. **Variante A bestätigen und prüfen** erzeugt den Arbeitsvorschlag. Originalzeit, Raum, Fachkraft und betroffene Person stehen beim Vorschlag. Die bestätigende Leitung ist für neue Aufgaben zuständig. Bis hierher gibt es weder Aufgaben noch Kalenderänderungen.
5. In einem zweiten Fenster die andere Fachkraft mit der zweiten Testperson für 14 Uhr in Raum 2 buchen. Im ersten Fenster **Rückrufaufgabe anlegen** wählen. Der Server erkennt die Belegung, sperrt die alte Vorschau und legt keine Aufgabe an.
6. **Woche neu vergleichen**, Variante A erneut bestätigen und den neuen Vorschlag prüfen. Den Rückruf einzeln bestätigen. Unter **Aufgaben** über den Filter **Rückruf zum Wochenplan** aufrufen, bei Bedarf an den Empfang übergeben und nach Bearbeitung abschließen. Wiederholte Freigaben derselben Terminfassung erzeugen auch nach Übergabe oder Abschluss keine zweite Aufgabe.

Die Aufgabe ist am Tag der Bestätigung fällig und verweist auf den ursprünglichen Termin. Vor einer tatsächlichen Terminänderung muss das Team die aktuelle Belegung und die Eignung des Ersatzraums prüfen. Ein Vorschlag reserviert keinen Platz. Der Assistent kann weder Termine buchen noch Nachrichten verschicken. Diese Entscheidungen bleiben eigenständige Arbeitsschritte.

## Was die Zahlen bedeuten

| Anzeige | Berechnung |
|---|---|
| Ausgangslage | Alle unabgesagten Termine von Montag bis Sonntag nach Berliner Kalenderdatum. Beide Varianten verwenden denselben Datenbankstand. |
| Unverändert | Termine, die der jeweiligen Einschränkung entsprechen. |
| Verdrängt | Termine im gesperrten Raum oder nach dem neuen Arbeitsende. Auch ein Termin, der vor dem Arbeitsende beginnt und danach endet, zählt dazu. |
| Mit Ersatzvorschlag | Verdrängte Termine mit einem passenden Alternativplatz. Auch ohne freien Platz kann ein Rückruf zur Klärung sinnvoll sein. |
| Freie Raumminuten | Öffnungsminuten je verfügbarem Raum abzüglich der Belegung innerhalb dieser Zeiten. Der Versuch rechnet mit den vorgeschlagenen Umzügen. Verschiebbare Termine ohne Ersatz bleiben in der Variante offen. Die Zahl sagt nichts über die freie Zeit des Teams aus. |
| Zusätzliche Wegezeit | Positiver Unterschied zur Ausgangswoche. Pro Fachkraft und Tag zählen reservierte Besuchswege und die konfigurierte Zeit zwischen aufeinanderfolgenden Standorten. Reservierte Wege in derselben Lücke werden auf den Wechsel angerechnet. |

Die Suche bearbeitet Termine chronologisch. Sie hält Tag, Dauer, Fachkraft und Person fest und sucht innerhalb der Öffnungszeit die nächstgelegene freie Minute. Bei gleichem Zeitabstand hat der bisherige Standort Vorrang. Räume, Person, Fachkraft, Standortzuordnung und Wege müssen passen. Andere Originaltermine und frühere Vorschläge desselben Szenarios blockieren ihre Plätze. So hängt kein Schritt davon ab, dass zuerst ein anderer Termin verschoben wird. Diese vorsichtige Suche kann Möglichkeiten übersehen, die sich nur durch einen gemeinsamen Tausch ergeben.

Begonnene, eingetroffene, abgeschlossene oder dokumentierte Termine, offene Hausbesuchsabgleiche, reservierte Besuchswege und nicht verfügbare Fachkräfte sind für automatische Vorschläge gesperrt. Die Ansicht zeigt die Gründe. Raumgröße, Gerätebedarf und individuelle Verfügbarkeit außerhalb des Kalenders müssen Menschen prüfen.

## Regeln, lokales Modell und Freigabe

Ohne Modell erstellt der Server die Vorschläge und ordnet die Rückrufe chronologisch. Wer das Recht für lokale KI hat und einen lokalen Ollama-Dienst mit `OLLAMA_URL` und `OLLAMA_MODEL` eingerichtet hat, kann die Priorisierung je Vergleich einschalten. Das Modell erhält nur die Zahl offener Rückrufe und die Zahl der Fälle ohne Ersatz. Es darf zwischen chronologischer Reihenfolge und der Priorisierung von Fällen ohne Ersatz wählen. Fehler oder unerwartete Antworten führen zur angezeigten lokalen Regelreihenfolge. Das Modell hat keinen Zugriff auf Kalender, Namen, Texte oder Schreibaktionen.

Die Vorschau gilt 15 Minuten in der aktuellen Sitzung. Der Server bindet die gewählte Variante an den geprüften Kalenderstand. Er berechnet die Woche vor dem Arbeitsvorschlag und bei jeder Aufgabenfreigabe erneut. Für die Freigabe sperrt er den ursprünglichen Termin und synchronisiert sich mit Buchungen am betroffenen Tag. Eine geänderte Terminfassung, ein belegter Platz oder neue Praxiseinstellungen können die gesamte Vorschau ungültig machen. Ein Vergleich wird im Änderungsprotokoll erfasst, die eigentlichen Planvarianten bleiben flüchtig. Aufgaben entstehen nur bei Einzelbestätigung. Sie sind keine neuen Auslöser für Workflowregeln.

Über `OPENHEALTH_DISABLED_FEATURES=assistant` bleibt nur der Vergleich verfügbar. Mit `planning` werden Vergleich und Assistent gemeinsam abgeschaltet. Bereits bestätigte Aufgaben bleiben im Arbeitsbereich unter den üblichen Kalender- und Patientenrechten erreichbar.

## Technische Probe

Die drei POST-Endpunkte unter `/api/v1/planning` heißen `/compare`, `/prepare` und `/callback`. [API-Tests](../server/planning.test.ts) prüfen unter anderem Wegezeiten, Konkurrenz, Wiederholung, Übergabe und den Modellvertrag mit einem lokalen Testdienst. Die [Browserprobe](../scripts/planning-browser.mjs) führt das obige Beispiel mit zwei synthetischen Testpersonen aus.

Für die folgenden Befehle muss `TEST_DATABASE_URL` auf eine isolierte Testdatenbank zeigen. Die Browserprobe benötigt außerdem den gebauten Webclient und Chromium.

```sh
node --import tsx --test server/planning.test.ts server/desk.test.ts server/workflow.test.ts
node --import tsx --test scripts/planning-browser.mjs
```
