# Begleitung und Zeitfenster

Diese Übung für OpenHealth Home 8.0 funktioniert mit erfundenen Daten offline. Zwei Personen stimmen eine Fahrt ab. Die [Praxisbuchung](kalender.md) bleibt davon unabhängig. Die Begleitperson braucht nur `begleitung.html`, die Anfrage und den getrennt übergebenen Code. Sie erhält weder die Mappe noch deren Kennwort oder Wiederherstellungsschlüssel.

## Gemeinsame Zeit finden

1. In `unterlagen.html` die Mappe öffnen. Unter **Haushalt → Begleitung → Zeitfenster** zeigt das Beispiel für den 18. Dezember 2026 zwei Angaben. Die erste Person hat von 9 bis 12 Uhr Zeit, ihr Bruder von 11 bis 14 Uhr. Für den Wunsch bleibt 11 bis 12 Uhr.
2. Für einen eigenen Versuch **Vergleich beenden** aufklappen, die Entfernung bestätigen und **Vergleich entfernen** wählen. Bestehende Fahrten bleiben erhalten. Pro Mappe ist ein Vergleich für einen Tag vorgesehen.
3. Tag, private Bezeichnung der Begleitperson und bis zu acht eigene, überschneidungsfreie Zeitfenster eintragen. Alle Uhrzeiten gelten für Deutschland. **Zeitvergleich prüfen** zeigt genau den Tag und die Frage. Die eigenen Zeiten bleiben auf diesem Gerät.
4. Freigabe bestätigen und **Anfrage speichern**. `Anfrage.json` und den mit **Übergabecode anzeigen** sichtbaren Code auf getrennten Wegen an die gewählte Person geben. Mit **Mappe sichern** den aktuellen Stand einschließlich Code aufbewahren. Für eine mündliche Absprache **Persönlich anfragen** wählen und die genannten Zeiten nach Bestätigung von Hand eintragen.
5. Die zweite Person öffnet die Datei in `begleitung.html`, trägt den Code ein und wählt ihre eigenen Zeitfenster oder **Keine Zeit anbieten**. Die Vorschau prüfen, bestätigen, **Antwort speichern** und nur `Antwort.json` zurückgeben. Mit **Fertig** die Ansicht schließen. Der Leser schließt eine geöffnete Anfrage auch nach fünf Minuten ohne Eingabe.
6. Unter **Antwort der Begleitperson** die Antwort einlesen. Nur Zeiträume mit einer gemeinsamen Dauer sind auswählbar. Bei fehlender Schnittmenge einen anderen Vergleich beginnen. Beide Personen entscheiden selbst, welche Zeiten sie nennen. Die Leser fragen keine Kalender ab und erfassen keine Gründe für belegte Zeiten.
7. Einen Zeitraum innerhalb der Schnittmenge auswählen, bei Bedarf kürzen und **Terminwunsch prüfen**. Nach der Bestätigung **Terminwunsch speichern**. Die Datei enthält im Klartext ausschließlich Formatkennung, Übungskennzeichen, Tag, Beginn und Ende.

```json
{"format":"openhealth-wish-v1","synthetic":true,"day":"2026-12-18","start":"11:00","end":"12:00"}
```

Erst in der Patienten-App der gewählten Praxis `Terminwunsch.json` öffnen, Kontaktdaten ergänzen und die Anfrage ausdrücklich absenden. Der Empfang prüft die verfügbaren Termine. Wegezeiten und weitere Verpflichtungen bei der Auswahl selbst berücksichtigen. Es gibt keine automatische Buchung, Fahrtzusage oder Übertragung an die Praxis. Die Datei nach der Übergabe entfernen, wenn sie nicht mehr benötigt wird.

## Eine Abholung vereinbaren

1. Unter **Haushalt → Begleitung → Abholung** die Abfahrt zu einem bestätigten Termin wählen. Im Beispiel hat der Bruder bereits für 10 Uhr zugesagt. Ändert sich die bestätigte Abfahrt auf 11 Uhr, erscheint die bisherige Fahrt unter **Frühere Abholungen**. Die alte Zusage gilt für die neue Zeit nicht mehr.
2. Eine neue Begleitperson und einen neutralen Treffpunkt wie „Am Tor“ eintragen. Die Bezeichnung der Person bleibt in der Mappe. Das Feld **Treffpunkt** wird weitergegeben. Keine Namen, Praxisangaben oder Gesundheitsdaten eintragen.
3. **Anfrage prüfen** zeigt die Frage mit Datum, Abholzeit und Treffpunkt. Ausdrücklich bestätigen und wie beim Zeitvergleich per Datei oder persönlich anfragen. Für jede neue Fahrt gibt es eine eigene Kennung und einen neuen Code. Nach Änderungen **Mappe sichern** und mit der neuesten Datei weiterarbeiten.
4. In `begleitung.html` **Zusagen** oder **Absagen** wählen. Nach der Vorschau die ausgewählte Antwort bestätigen und speichern. Die anfragende Person liest `Antwort.json` ein oder erfasst die persönliche Absprache. Eine verspätete Antwort auf eine frühere Anfrage wird für die neue Abholung zurückgewiesen.
5. Fällt eine zugesagte Begleitperson aus, kann sie die ursprüngliche Anfrage erneut öffnen, absagen und die anfragende Person direkt informieren. Eine eingelesene Absage beendet diese Anfrage. Eine alte Zusage belebt sie nicht wieder.
6. Wer die Fahrt organisiert, kann unter **Fahrt aufheben oder Ersatz anfragen** die einzelne Fahrt aufheben und anschließend jemand anderen fragen. Pro Termin ist nur eine Anfrage offen oder zugesagt. Das Aufheben einer Fahrt ändert den Praxistermin nicht. Die Mappe fasst bis zu 500 Fahrtanfragen einschließlich früherer Abholungen.

Bei Änderungen oder Aufhebung die bisherige Begleitperson selbst informieren. Unter **Frühere Abholungen** lässt sich nach Vorschau und Bestätigung eine `Absage.json` für die alte Zeit erzeugen. Sie öffnet sich mit dem ursprünglichen Code. Sie enthält weder den Treffpunkt noch die neue Uhrzeit. Nach dem Öffnen dieser Absage blockiert der Begleitleser die frühere Anfrage bis zum Neuladen. Eine bereits übergebene Datei lässt sich offline nicht aus der Ferne löschen.

## Was die Dateien offenlegen

Die Dateien für die Begleitung tragen neutrale Dateinamen. Sichtbar sind Format, Übungskennzeichen, zufällige Anfragekennung, Initialisierungswert und verschlüsselte Daten einschließlich Prüftag. Für jede Anfrage erzeugt der Leser einen zufälligen 256-Bit-Schlüssel als 64-stelligen Hexadezimalcode. AES-GCM verwendet pro Ausgabe einen neuen zufälligen 96-Bit-Initialisierungswert und bindet Format, Übungskennzeichen und Anfragekennung an den Inhalt. Anfrage, Antwort und eventuelle Aufhebung derselben Fahrt sind über diese Kennung zuordenbar.

Wer Datei und Code hat, kann den Inhalt lesen und selbst eine Antwort erzeugen. Die Datei belegt keine Identität. Empfänger und Änderungen persönlich abgleichen. Bereits übergebene Kopien und frühere Mappensicherungen bleiben lesbar. Keine automatische Zustellung, keine Fernsperre, kein Zugriff der Begleitperson auf Praxis oder Haussteuerung. Für echte Daten fehlen die Erprobung und Freigabe.

Die Dateiregeln lassen sich mit `node --import tsx --test web/household-rides.test.ts` prüfen. Die Browserprobe `node --import tsx --test scripts/household-rides-browser.mjs` verwendet nach dem App-Build zwei getrennte Chromium-Kontexte ohne Netz und benötigt Playwright.
