# Die Abfahrt nach einer Umbuchung

**OpenHealth Home 8.0 Alpha · Übung mit erfundenen Daten**

Maja Testfall hat am 18. Dezember 2026 um 10:30 Uhr einen Termin. Ihr Bruder
hat die Fahrt für 10 Uhr zugesagt. Welche Zeit gilt, wenn die Praxis 11:30 Uhr
anbietet? Diese Probe lässt sich ohne Server, Praxiszugang oder Geräte durchspielen.

## Start

Das Übungspaket entpacken und `unterlagen.html` lokal im Browser öffnen.
`Maja.ohmappe` mit dem öffentlichen Übungskennwort **Maja-Testmappe-8**
öffnen. **Haushalt → Tagesplan** zeigt die Abfahrt links und den
bestätigten Termin rechts. Unter **Begleitung → Zeitfenster** bleibt von
9 bis 12 Uhr und 11 bis 14 Uhr die gemeinsame Stunde von 11 bis 12 Uhr.
Der Wunsch dafür lässt sich separat prüfen. Er ändert keine Buchung.

**Mappe sichern** lädt eine neue verschlüsselte Datei mit dem aktuellen
Stand herunter. Vor dem Schließen diese Datei prüfen und nur mit der
neuesten Kopie weiterarbeiten. Das Fenster sperrt nach fünf Minuten
ohne Bedienung. Alte Kopien behalten ihre früheren Zugänge und Pläne.

## Erster Durchlauf ohne Haussteuerung

1. **Regeln → Regel prüfen** zeigt Majas persönliche Zeiten und daneben
   eine feste Probe mit drei Terminen. Bei 30 Minuten Wegezeit und Ruhe
   von 22 bis 7 Uhr bleiben vier Zeilen. Der alte Termin wurde ersetzt,
   einer abgesagt und eine Abfahrt fällt in die Ruhezeit. Nur 11 Uhr
   bleibt aktiv. Die Vorschau hat keine Gerätewirkung.
2. Unter **Tagesplan → Termindatei** die Datei `01-Vorschlag.json`
   auswählen. Die angezeigten Zeiten vergleichen und **Termin übernehmen**.
   Für 11:30 Uhr liegt nur ein Angebot vor. Es gilt weiter die bestätigte
   Buchung um 10:30 Uhr mit Abholung um 10 Uhr.
3. `02-Umbuchung.json` genauso übernehmen. Erst jetzt gilt 11:30 Uhr.
   Die Abfahrt wechselt auf 11 Uhr. Beim erneuten Einlesen bleibt es bei
   einer Buchung. Die alte Zusage gilt nicht mehr. Die frühere Begleitung
   selbst über die Änderung informieren.
4. **Fahrt organisieren** wählen. Als Begleitperson „Bruder“ und als
   Treffpunkt „Am Tor“ eintragen. **Anfrage prüfen** zeigt, was der
   Bruder erfährt. Persönlich absprechen und die neue Zusage eintragen
   oder die [getrennte Dateiprobe](begleitung.md) mit `begleitung.html`
   durchführen. Eine verspätete Antwort auf die erste Fahrt darf die neue
   Fahrt nicht bestätigen.
5. Die Mappe sichern und wieder öffnen. Eine Fahrt aufheben und eine
   Ersatzperson anfragen. Der Termin muss bei 11:30 Uhr bleiben.
   Erst die separate Praxisdatei `03-Absage.json` beendet die Buchung.
   Für den zweiten Durchlauf wieder die ursprüngliche Mappe verwenden.

Die Dateien stehen für die Ausgaben einer Übungspraxis. Mit eigenem
Testserver den [Terminabgleich](terminabgleich.md) vom Zeitraumwunsch bis
zur Buchung durchspielen. Ein Vorschlag enthält immer auch die zuletzt
bestätigte Buchung. Weicht diese von der persönlichen Liste ab, zunächst
bei der Praxis abgleichen. Wer telefonisch vereinbart, kann unter **Termin
selbst eintragen** eine eigene Zeile führen und dort später **Eintrag ändern**
wählen. Dieselbe Buchung nur auf einem Weg verwalten. Selbst erfasste
Einträge lösen keine Anfrage an die Praxis aus.

## Zweiter Durchlauf mit Steuerung

1. In der ursprünglichen Mappe unter **Geräte** Testlampe und persönlichen
   Taster ausdrücklich zuordnen. Den Hinweis für 10 Uhr wählen, Signalplan
   prüfen und speichern. Die gesamte Datei ist vor der Ausgabe einsehbar.
2. `anzeige.html` in einem eigenen Fenster öffnen. **Übungsuhr starten**
   stellt die Anzeige auf 09:45 Uhr. Die Datei in Kanal A übernehmen.
   **Steuerung ausschalten**, bevor sich die Buchung ändert.
3. In der privaten Mappe Vorschlag, Umbuchung und die erneute Fahrtzusage
   wie oben durchspielen. Während die Steuerung aus ist, bleibt der
   Tagesplan verfügbar. Unter **Geräte** nur 11 Uhr in die nächste
   Ausgabe aufnehmen. Die neue Datei anhand von Kanal und Fassung prüfen.
   Die neue Mappe sichern.
4. In der Anzeige **10:15** wählen, die aktuelle Fassung für Kanal A
   einlesen und bestätigen. Zum Vergleich dieselbe Fassung zweimal laden.
   Es muss bei null ausgelösten Hinweisen bleiben. Die optionale Datei
   `Kanal-B.json` gehört zur zweiten Testperson und nur in Kanal B.
5. **11:00** wählen. Genau ein Hinweis pro gewähltem Kanal erscheint.
   Taste A quittieren. Die Taste von B bleibt verfügbar. **Rückmeldung
   speichern** in A liefert `Taster.json`. Vor dem Öffnen der Gastansicht
   sichern. In der Gastansicht sind nur der neutrale Zustand und die
   Anleitung zum Verlassen sichtbar. Zum Zurücksetzen die Seite neu laden.
6. In der privaten Mappe unter **Geräte → Tasterrückmeldung** die Datei
   prüfen. Erst ab dem tatsächlichen Zeitpunkt des Tastendrucks kann die
   Person die Rückmeldung übernehmen. Die Übungsuhr verstellt nur die
   Anzeige. Für einen Versuch am heutigen Tag einen eigenen Testtermin
   wenige Minuten in der Zukunft anlegen und die Gerätezeit verwenden.
   Nach dem Quittieren bleiben Fahrt und Behandlungstermin unverändert.

**Wichtig bei Änderungen** · Der Leser überträgt keinen Stand im
Hintergrund. Die bisherige Steuerung ausschalten, bis der neue Plan dort
eingelesen und geprüft wurde. Die Ausgabe in Home allein stoppt keine
bereits übergebene Datei. Bei einer Absage einen leeren Ersatzplan
übergeben. Vor dem Wechsel die alte Zuordnung trennen und gespeicherte
Pläne prüfen. Bei unklarem Stand die Steuerung aus lassen. Auf Home
Assistant die virtuelle Lampe vor der nächsten Probe selbst ausschalten.
Die [Anleitung für den isolierten Adapter](haussteuerung.md) enthält
die getrennte Laborprobe mit virtuellen Geräten.

## Eigene Einstellungen

Die Wegezeit kann zwischen 0 und 720 Minuten liegen. Der Leser rechnet
in deutscher Ortszeit und lehnt doppeldeutige oder übersprungene
Terminuhrzeiten bei der Zeitumstellung ab. Geänderte Abholzeiten
erfordern neue Fahrtzusagen. Ruhezeiten gelten einschließlich Beginn und
bis zum Ende ausschließlich. Eine Verschiebung um fünf Minuten ändert
nur den Hinweis, kann ihn in die Ruhezeit legen und benötigt für die
Steuerung einen neuen Plan.

Die große Taste und eine freiwillig aktivierte lokale deutsche Stimme
benötigen die geöffnete, entsperrte Mappe. Bei fehlender Stimme bleibt
ein sichtbarer Hinweis. Die Ausgabe sagt nur „Ein Hinweis ist bereit.“
Zur Probe einen Termin mit Fälligkeit in zwei Minuten wählen. Vergangene
Abfahrten werden beim Start nicht nachgeholt. Der erste Anzeigeversuch
ist auf die erste Minute ab Fälligkeit begrenzt. Die Tasten sind bis
15 Minuten ab Fälligkeit benutzbar. Weitere individuelle Ausgaben lassen
sich unter **Regeln** abschalten. Für einen einzelnen Lichtversuch nur
Licht und Taster wählen. Ohne Ausgaben bleibt der Tagesplan erhalten.

**Regel exportieren** enthält Wegezeit, Ruhezeit und Ausgabewünsche.
`Abfahrtsregel.json` eignet sich für die [Modulwerkstatt](sdk-werkstatt.md).
Vorlagen enthalten keine Termine oder Gerätekennungen. Nach dem Einlesen
die Vorschau bestätigen. Die Stimme bleibt zunächst aus. Licht und
Taster sind erst nach erneuter Zuordnung verfügbar.

## Wer erhält was?

| Empfänger | Umfang und Grenze |
| --- | --- |
| Praxis | Bestätigt abgesendeter Zeitraum oder gewählter Platz mit Kontaktangaben im Portal. Keine Begleitung oder Gerätedaten. |
| Begleitung | Für die Abholung Tag, Abholzeit und Treffpunkt. Für den Zeitvergleich nur die Frage zum ausgewählten Tag. Übergabecode separat weitergeben. |
| Steuerung | Kanal, Fassung, neutrale Kennungen, Auslösezeiten und Ausgaberechte. Die Gerätezuordnung bleibt lokal. |
| Gast | Neutrales Licht ohne Person, Zeitpunkt, Praxis und Detailansicht. Auch der Zeitpunkt eines Lichtsignals kann auffallen. |
| Persönliche Mappe | Buchung, Fahrt, frühere Anfragen, Codes und Einstellungen. Niemand sonst benötigt die Mappe. |

Wunsch, Termindatei, Regel, Signalplan und Tasterrückmeldung sind
unverschlüsselt und unsigniert. Quelle und Stand persönlich prüfen.
Der Gastmodus ist eine reduzierte Anzeige und keine Zugriffskontrolle.
Für den Versuch keine echten Daten, medizinischen Geräte oder Alarme
verwenden. Fehlende Hinweise sind bei Ausfall möglich.

## Beobachtungsbogen für eine spätere unabhängige Probe

Mit je einer Person für Maja, Begleitung, weiteren Haushalt und Empfang
durchspielen. Beide Durchläufe mit derselben Ausgangsmappe beginnen.
Vor jeder Bestätigung den Empfänger und den sichtbaren Inhalt in eigenen
Worten beschreiben lassen. Automatisierte Ergebnisse getrennt festhalten.

| Beobachtung | Ohne Steuerung | Mit Steuerung |
| --- | --- | --- |
| Von Hand erneut eingegebene Termin- und Abholzeiten | ____ | ____ |
| Dateiübergaben und Rückfragen | ____ | ____ |
| Alte oder doppelte Hinweise | ____ | ____ |
| Aktuelle Hinweise um 11 Uhr für Maja | ____ | ____ |
| Empfänger und Umfang vor jeder Freigabe erkannt | ____ | ____ |
| Andere Person kann nur ihren eigenen Hinweis quittieren | entfällt | ____ |
| Zeitbedarf, Irrtümer und Hilfebedarf | ____ | ____ |

Die menschliche Erprobung, die Verständlichkeit der Freigaben, lokale
Stimmen, echte Endgeräte und der Einsatz in einer Praxis bleiben offen.

## Technische Wiederholung

Im vollständigen Quellstand mit installierten Abhängigkeiten das Paket
in einen leeren Zielordner bauen. Die Browserproben verwenden den
Projektaufbau und ein lokal vorhandenes Playwright mit Chromium.

```sh
node --import tsx scripts/household-kit.mjs output
node --import tsx --test web/household*.test.ts
npm run build
node --import tsx --test scripts/household-browser.mjs scripts/household-rides-browser.mjs
```

Der [Portalversuch](terminabgleich.md) benötigt zusätzlich eine getrennte
Testdatenbank. Die eigenständige Anzeige speichert ihren Zustand nur im
offenen Fenster. Der Home-Assistant-Adapter führt einen lokalen Verlauf.
