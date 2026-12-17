# Terminabgleich mit Home

Lokale Probe für [Version 8.0](../ROADMAP.md#zielbild-80) mit erfundenen Daten. Die Praxis führt den Termin im [Kalender](kalender.md). [Home](haushalt.md) hält eine private Kopie des zuletzt persönlich abgeglichenen Stands. Bei Abweichungen vor der Fahrt in der Praxis nachfragen.

## Einen Zeitraum anfragen

1. Zwei Personen vergleichen in **Haushalt → Begleitung** freiwillig ausgewählte Zeitfenster. Für den [Zeitvergleich](begleitung.md) von 9 bis 12 Uhr mit 11 bis 14 Uhr liegt die gemeinsame Zeit zwischen 11 und 12 Uhr. Einen passenden Ausschnitt überprüfen, bestätigen und `Terminwunsch.json` speichern.
2. In einem eigenen Browserprofil ohne Praxisanmeldung die Patienten-App der richtigen Praxis unter `/patienten-app/` öffnen. Praxisname und Adresse prüfen. **Meine Termine → Terminwunsch aus Home** wählen. Alternativ direkt `/terminportal/` öffnen.
3. Die **Wunschdatei** auswählen. Der Browser vergleicht den Zeitraum lokal mit den ohnehin abrufbaren freien Plätzen. Die Auswahl der Datei löst keine Anfrage aus. **Wunsch entfernen** hebt den Filter auf.
4. Einen freigegebenen Platz wählen oder über **Zeitraum anfragen** den Zeitraum selbst vorschlagen. Name, Geburtsdatum und Rückrufnummer der Testperson ergänzen. Erst nach Sichtprüfung das Kontrollkästchen bestätigen und **Anfrage senden** wählen. Den geheimen Abrufbeleg getrennt und sicher verwahren.
5. Am [Empfang](terminportal.md) über **Anfragen aktualisieren → Anfrage prüfen** den Vorgang öffnen. Ein freier Wunschzeitraum reserviert keinen Platz. Zuerst eine konkrete Freigabe als Gegenvorschlag hinterlegen. Die Person prüft diesen unter **Anfrage abrufen** und kann ihn annehmen oder ablehnen. Nach Zustimmung am Empfang die Akte zuordnen und Identität, Rückruf und Termin prüfen. Erst **Verbindlich buchen** legt den Termin an. Bei einer Anfrage zu einem bereits ausgewählten freien Platz kann diese Prüfung gleich beginnen.

Beim Empfang kommen Kontakt und ausgewählter Zeitraum oder der einzelne Platz an. Er erhält keine Begründung, beteiligten Personen, anderen Zeitfenster, Fahrtdaten oder Geräteeinstellungen. Jeder Vorschlag bleibt unverbindlich. Für den Zeitraum gelten deutsche Ortszeit und höchstens 180 Tage Vorlauf.

## Eine bestehende Buchung verschieben

Die folgende Probe beginnt mit einer bestätigten Portalbuchung um 10:30 Uhr. Dafür zwei [Zeitfenster](terminportal.md) gleicher Terminart um 10:30 und 11:30 Uhr vorbereiten. Eine telefonische Anfrage über den Empfang funktioniert ebenfalls, sobald der Beleg der anrufenden Person vorliegt.

| Schritt | In der Praxis | In der Patienten-App und in Home |
| --- | --- | --- |
| Bestätigung | Den ersten Platz auf 10:30 Uhr buchen. | **Anfrage abrufen → Stand abrufen** mit dem Beleg öffnen und den Termin wie unten beschrieben übernehmen. Bei 30 Minuten Wegezeit ergibt sich eine Abfahrt um 10 Uhr. |
| Vorschlag | Unter **Terminportal → Buchungen → Umbuchung prüfen** die neue Zeit 11:30 Uhr wählen, Person und Zeiten prüfen und **Umbuchung vorschlagen**. | **Stand prüfen** zeigt den Vorschlag. Bei Übernahme des Vorschlags bleibt die Abfahrt um 10 Uhr gültig. |
| Antwort | Bei Telefonanfragen die persönlich abgeglichene Antwort über **Telefonisch zugestimmt** oder **Telefonisch abgelehnt** erfassen. | Bei einer Online-Anfrage selbst **Umbuchung zustimmen** oder **Umbuchung ablehnen** wählen. Die Zustimmung allein verschiebt den Termin noch nicht. |
| Abschluss | **Anfragen aktualisieren → Umbuchung prüfen** öffnen, alte und neue Zeit abgleichen, **Verbindlich umbuchen**. | **Stand prüfen** und die neue Datei übernehmen. Jetzt gilt 11:30 Uhr. Die Abfahrt verschiebt sich auf 11 Uhr. Für die neue Fahrt ist eine eigene Zusage nötig. |
| Absage | Bei Bedarf den Behandlungstermin im Kalender absagen. | **Stand prüfen** und die Absage übernehmen. Der Hinweis entfällt. Eine reine Fahrtabsage in Home ändert keinen Praxistermin. |

Die Praxis ändert denselben Kalendereintrag und erhält dessen Serienbindung. Bisherige Zugänge für Terminfragen verfallen bei der Umbuchung. Die alte Freigabe schließt, sie wird nicht automatisch neu angeboten. Die neue Zeit wird beim Abschluss erneut auf Verfügbarkeit, Aktenstand, Kalenderstand und gegebenenfalls Serienrechte geprüft. Eine Ablehnung oder **Vorschlag zurückziehen** lässt den bestehenden Termin in Kraft. Ist die neue Zeit inzwischen belegt, die Situation prüfen und gegebenenfalls einen anderen Vorschlag vereinbaren.

## Den Stand in die persönliche Mappe übernehmen

1. In der Patienten-App die aktuelle Buchung oder Absage prüfen und **Termin für Home speichern** wählen. Die App zeigt den Stand und die Kennung der Datei an. Die Kennung ist je Buchung stabil. Sie gewährt keinen Zugriff auf die Praxis.
2. Die eigene Mappe im lokalen Leser `unterlagen.html` öffnen. Unter **Haushalt → Tagesplan → Termin abgleichen** die gerade gespeicherte `Termin.json` auswählen. Die Anzeige mit Quelle, Kennung, Stand, Datum, Uhrzeit und gegebenenfalls dem Vorschlag aus der Patienten-App vergleichen. Bei Abweichungen **Verwerfen** wählen und den Stand neu abrufen.
3. Den Abgleich bestätigen, **Termin übernehmen** und die aktualisierte **Mappe sichern**. Ein älterer Stand oder eine erneut geladene identische Datei ändert die aktuelle Buchung nicht. Bei einer Umbuchung die bisherige Begleitung selbst benachrichtigen, eine neue Fahrt abstimmen und gegebenenfalls den [Signalplan](haussteuerung.md) neu übertragen.

Beide Übergabedateien sind **unverschlüsselt und unsigniert**. Sie enthalten Zeitangaben. Kopien nach dem Abgleich geschützt aufbewahren oder löschen. Wer den geheimen Abrufbeleg kennt, kann den Stand lesen und antworten. Dieser Code gehört weder in die Termin- noch in die Wunschdatei. Es gibt keinen automatischen Versand, Hintergrundabgleich oder Zugriff der Praxis auf Home.

## Grenzen und Wiederanlauf

- Ein Termin, der ohne Portalbeleg direkt im Kalender angelegt wurde, kann nach Rücksprache in Home selbst eingetragen werden. Bei einer direkten Kalenderänderung zeigt der alte Beleg keine neue Zeit oder fremde Zuordnung. Dann mit der Praxis klären. Bei verlorenen Belegen vor einer erneuten Buchung dort nachfragen.
- Der Abruf endet 14 Tage nach dem maßgeblichen Zeitraum. Bei einer offenen Umbuchung zählt der bisher bestätigte Termin. Nach einer geprüften Wiederherstellung sind frühere Belege ungültig. Eine aktive oder pausierte Pilotsimulation sperrt öffentliche Portalaufrufe und den Bereich für Umbuchungen.
- Die Praxis braucht für diesen Ablauf weder Zugang zum Hausnetz noch ein Konto bei einem anderen Dienst. Die Probe erteilt keine Freigabe für echte Termine, Patientendaten oder einen Internetbetrieb.

## Schnittstelle und Nachweise

Der [OpenAPI-Vertrag](../server/openapi-household.json) beschreibt die Ergänzungen der [Portal-API](terminportal.md#schnittstellen). [Die strikten Dateiformate](../shared/household-office.ts) erlauben im Wunsch nur Format, Testkennzeichen, Tag, Beginn und Ende. Der Empfang erhält nach Bestätigung einen eigenen API-Aufruf statt der Datei. Die Termindatei enthält Format, Testkennzeichen, eine abgeleitete Kennung, Fassung, Status, Tag und Beginn. Nur bei `proposed` kommen Tag und Beginn des Vorschlags hinzu. Die Absage erhält eine höhere Dateifassung. Die lokale Dateikennung ist von Patienten-, Anfrage- und Kalenderkennungen getrennt.

Die [Datenbankprobe](../server/household-office.test.ts) verwendet eine getrennte PostgreSQL-Testinstanz über `TEST_DATABASE_URL`. Die [Browserprobe](../scripts/household-office-browser.mjs) benötigt den App-Build und Chromium. Sie vergleicht die Dateien der Patienten-App mit den Einträgen des getrennten Offline-Lesers und prüft gleichzeitig den Praxisbestand.

```sh
node --import tsx --test server/portal.test.ts server/household-office.test.ts
node --import tsx --test scripts/household-office-browser.mjs
```
