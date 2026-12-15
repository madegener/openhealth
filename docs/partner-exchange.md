# Platzanfragen und Auswertung in zwei Testpraxen

Im **Modulkatalog → OpenHealth Studio → Connect & Research** kann die
Praxisleitung zwei getrennte Versuche mit erfundenen Daten durchführen.
Beide laufen im Browser. Sie haben keinen Zugriff auf die Belegung
installierter Module, die Warteliste, Rückmeldungen oder Akten.
Die Auswahl **Praxis A** und **Praxis B** simuliert zwei Schreibtische
im selben Browser. Für getrennte Arbeitsplätze kann jede Seite das Studio
auf ihrem eigenen Testsystem öffnen und die JSON-Dateien manuell austauschen.

**Nur synthetische Beispiele verwenden.** Die Dateien sind unverschlüsselt
und unsigniert. Das Feld `synthetic` und das Dateiformat belegen weder
Herkunft noch Inhalt. Kein Versand und keine Buchung erfolgen automatisch.
Die Übungen benutzen nur den Arbeitsspeicher. Beim Schließen des Studios
oder mit **Beide Übungen zurücksetzen** beginnt eine neue Probe. Vorher
gespeicherte Dateien bleiben am Speicherort.

## 4.4 · OpenHealth Connect

1. In Praxis A den lokalen Vorgang **A-01** und einen der beiden
   Gruppentermine wählen. **Platz anfragen** erstellt die Anfrage.
2. Zu Praxis B wechseln. **Nachricht von Praxis A prüfen** öffnet die
   Vorschau. Auf einem zweiten Gerät stattdessen in A **Nachricht
   herunterladen** und in B **Nachricht aus Datei prüfen** wählen.
3. Die Anfrage mit der eigenen Planung abgleichen. B wählt **B-02** und
   bestätigt **Eingang übernehmen**. Eine zweite Übernahme derselben
   Nachricht verändert den Verlauf nicht.
4. B kann **Bedarf erfragen**. A übernimmt die Rückfrage und kann den
   Bedarf bestätigen oder die Anfrage zurückziehen. Nach Bestätigung
   übernimmt B die Antwort und meldet einen freien Platz oder die volle
   Belegung. A prüft und übernimmt diese Auskunft. Die verbindliche
   Platzvergabe erfolgt getrennt durch die jeweilige Praxis.

### Gekreuzte Nachrichten prüfen

Im zweiten Durchlauf nach Schritt 3 direkt **Freien Platz melden** wählen.
A zieht die Anfrage zurück, bevor die Auskunft eingeht. Jetzt die Meldung
aus B in A prüfen und übernehmen. A kennzeichnet sie als verspätet.
Die Rücknahme bleibt gültig. B übernimmt anschließend die Rücknahme.
Auch eine Rücknahme, die vor der ursprünglichen Anfrage eintrifft, sperrt
diesen Vorgang. Ein erneuter Versuch erfordert einen neuen Übungsstand.

Pro Übung gibt es einen Vorgang je Schreibtisch. Das Dateiformat
`openhealth-connect-lab-v1` enthält die Laborbestätigung, die Seite A oder B,
den Testtermin, eine feste Nachrichtenart und zufällige Kennungen für
Anfrage, Nachricht und Vorgänger. Bei der Anfrage ist der Vorgänger leer.
Die Rücknahme verweist immer auf die ursprüngliche Anfrage. Eine Nachricht
mit fremdem Bezug, anderer Gruppe oder widersprüchlich belegter Kennung
scheitert. Die lokalen Vorgangsnummern verlassen ihren Schreibtisch nicht.
Der Schutz vor Wiederholungen gilt nur während dieser Übung.

## 4.5 · OpenHealth Research

**Wie viele kurzfristig frei gewordene Plätze wurden neu besetzt?**
Jede Zeile steht für einen freigewordenen Platz. Pro Platz wird der
Ausgang bei Gruppenbeginn einmal erfasst. Der Zeitraum reicht vom
Gruppenbeginn rückwärts bis einschließlich der gewählten Stundengrenze.
Ein leerer Minutenwert kennzeichnet eine fehlende Zeitangabe.

| Testplatz | Absage in Minuten vor Beginn | Ausgang bei Beginn | Wertung mit 24 Stunden |
| --- | ---: | --- | --- |
| 1 | 30 | Neu besetzt | Gezählt |
| 2 | 1440 | Neu besetzt | Gezählt, genau an der Grenze |
| 3 | 90 | Frei geblieben | Im Zeitraum, kein Ersatz |
| 4 | 1441 | Neu besetzt | Außerhalb |
| 5 | 180 | Offen | Möglich, Ausgang fehlt |
| 6 | fehlt | Neu besetzt | Möglich, Zeit fehlt |

1. In A **Lokal auswerten** wählen. Vier Absagen liegen sicher im
   Zeitfenster. **Zwei** Plätze wurden sicher neu besetzt. Bis zu **vier**
   sind möglich. Die Obergrenze zählt alle offenen Ausgänge im Zeitfenster
   sowie alle Fälle ohne Zeitangabe, sofern sie nicht nachweislich frei blieben.
2. Den Plan mit den Beispielen herunterladen. In B die Datei prüfen und
   übernehmen. Alternativ im selben Studio **Plan von Praxis A prüfen**
   wählen. Beide Teams müssen mit demselben Plan dieselben Zahlen erhalten.
   Für die Gegenprobe die Grenze auf zwölf Stunden senken. Ein Platz wurde
   sicher neu besetzt, maximal drei sind möglich.
3. Jede Praxis prüft die Zeilen und Lücken. Erst mit gesetztem Prüfhaken
   ist der Ergebnisdownload aktiv. Eine Änderung am Plan oder einem
   Beispiel erfordert einen neuen Durchlauf und eine neue Prüfung, auch bei
   unveränderten Summen.

Der Plan `openhealth-research-lab-v1` enthält Frage, Einschlussregel,
Stunden, Rechenweg und bis zu 100 erfundene Beispiele. Die separate
Ergebnisdatei `openhealth-research-result-v1` enthält Regeln, Summen und
die Bestätigung der lokalen Sichtprüfung. Sie enthält keine Einzelzeilen.
Es gibt keine frei ausführbaren Berechnungen. Beide Laborimporte erwarten
unveränderte JSON-Dateien bis 32 KiB. Zusätzliche Felder, doppelte
Schlüssel und unbekannte Formate führen zur Ablehnung.

## Automatisierte Prüfung

Die [Ablauf- und Formatprüfungen](../server/partner-exchange.test.ts)
benötigen nur die installierten Projektabhängigkeiten.

```sh
node --import tsx --test server/partner-exchange.test.ts
```

Die [Browserprobe](../scripts/partner-browser.mjs) gehört zu
`npm run test:browser` und verwendet die isolierte Testdatenbank der
[Freigabeprüfung](freigabe.md). Unabhängige Praxen, dauerhafte Zuordnung,
authentisierter Nachrichtentransport und Auswertungen auf Praxisdaten
bleiben außerhalb dieser Laborprobe.
