# Privates Tagebuch in OpenHealth Home

**Laborstand 7.0. Nur mit erfundenen Daten testen.** Der [Offline-Leser](home.md) führt das Tagebuch auch in einer leeren Mappe. Sie benötigen weder einen Praxiszugang noch eine Geräteverbindung. Dateiimport, lokale Suche und Erinnerungen sind jeweils anfangs ausgeschaltet.

## Eine Woche eintragen

1. Öffnen Sie `unterlagen.html` lokal im Browser. Wählen Sie „Neue Mappe“ oder öffnen Sie die verschlüsselte Übungsmappe.
2. Wählen Sie unter **Tagebuch → Woche** ein Datum aus. Die Woche beginnt am Montag. Tragen Sie ein persönliches Alltagsziel mit bis zu 180 Zeichen ein und wählen Sie „Wochenziel speichern“. Leeren und speichern entfernt das Ziel.
3. Wählen Sie „Geübt“ oder „Pause“. Für eine reine Notiz lassen Sie „Offen“ ausgewählt. Bis zu 800 Zeichen passen in eine Notiz. Ein leerer Tag ohne Eintrag bleibt in der Übersicht separat erkennbar.
4. Eine freiwillige Verknüpfung verweist auf die konkrete Fassung eines Übungsplans in der Mappe. Sie bleibt nach einem späteren Planwechsel erhalten. Über „Planfassung öffnen“ gelangen Sie zur Unterlage in der Zeitleiste.
5. Drücken Sie **Eintrag speichern**, bevor Sie den Tag oder die Ansicht wechseln. Vor dem Schließen des Lesers wählen Sie zusätzlich **Mappe sichern**. Prüfen Sie die heruntergeladene verschlüsselte Datei. Frühere Kopien bleiben unverändert, auch nach dem Entfernen von Einträgen.

Unter **Erinnerung** können Sie eine tägliche Uhrzeit setzen, den Hinweis pausieren oder wieder aktivieren. Der Leser prüft die Gerätezeit beim Aktivieren und etwa alle 30 Sekunden, solange die Mappe geöffnet und entsperrt ist. Ab der gewählten Uhrzeit weist er auf einen fehlenden Eintrag für heute hin. Auch eine reine Notiz genügt für den Tag. Der Browser kann Prüfungen in inaktiven Fenstern verzögern. Der Hinweis erscheint nur im Leser. „Ausblenden“ gilt für diesen Tag und diese Uhrzeit bis zum Sperren oder Schließen.

## Messwerte kontrollieren

Unter **Messwerte** stehen Handeingaben jederzeit zur Verfügung. Datum, Uhrzeit und UTC-Abstand sind getrennt zu prüfen. Für eigene Werte schlägt der Leser den UTC-Abstand des Geräts für den gewählten Zeitpunkt vor. Verwenden Sie bei einer Zeitumstellung den tatsächlich zutreffenden Abstand. In der Übersicht können Sie nach „Von Hand“ und „Aus Datei“ filtern. Die Tagesansicht ordnet jeden Wert dem Datum am Erfassungsort zu.

**Dateiimport aktivieren** öffnet die Formatwahl. In beiden Formaten lädt „Testdatei laden“ ein lokales Beispiel herunter. Eine Vorschau markiert neue, bereits vorhandene und widersprüchliche Werte. Prüfen Sie Quelle, Einheit und Erfassungszeit einschließlich UTC-Abstand. Wählen Sie jeden gewünschten Wert einzeln und drücken Sie „Auswahl übernehmen“. Beim Deaktivieren gehen unbestätigte Vorschauen verloren. Bestätigte Werte bleiben erhalten, bis Sie sie einzeln entfernen.

Der Vergleich berücksichtigt Herkunft, Quelle, Einheit und den absoluten Zeitpunkt. Beispielsweise bezeichnen `18:30:00+01:00` und `17:30:00Z` am selben Tag denselben Zeitpunkt. Eine zweite Einlesung fügt keinen identischen Wert hinzu. Unterschiedliche Werte für denselben Schlüssel werden gesperrt. Angaben von Hand bleiben getrennt. Es gibt keine automatische Bestätigung von Übungen anhand einer Messung.

### OpenHealth · Bewegung

Die UTF-8-Datei enthält maximal 1.500 Zeilenwerte und ist auf 256 KiB begrenzt. Erlaubt sind `Schritte` als ganze Zahl sowie `min` und `km` als Zahlen. Der Wertebereich reicht von 0 bis 100.000.000. Zeitangaben enthalten Datum, Stunden, Minuten, Sekunden, optional bis zu drei Nachkommastellen sowie `Z` oder einen UTC-Abstand bis ±14 Stunden. Unbekannte Abstände wie `-00:00`, doppelte Schlüssel und zusätzliche Felder werden abgewiesen. Die Quellbezeichnung ist eine ungeprüfte Kurzangabe aus der Datei. Verwenden Sie einen neutralen Gerätenamen ohne Personenbezug.

```json
{
  "format": "openhealth-motion-v1",
  "synthetic": true,
  "source": "Uhr Nord",
  "samples": [
    {"time":"2026-11-27T18:30:00+01:00","value":4215,"unit":"Schritte"},
    {"time":"2026-11-26T17:10:00+01:00","value":3238,"unit":"Schritte"}
  ]
}
```

### Fitbit · Schritte

Der Leser unterstützt eine eng begrenzte Variante des [Schrittarchivs](https://gist.github.com/tsmith512/ab9f4afe1cacb35e3a44e7bd249ac7d5) als einzelne entpackte Datei `steps-JJJJ-MM-TT.json`. [Ein Formatbeispiel aus der Fitbit-Community](https://community.fitbit.com/t5/Blaze/Data-Archive-Download/td-p/4092093) zeigt die beiden Textfelder. Die Laborprobe verwendet ausschließlich das folgende erfundene Beispiel als `steps-2026-11-26.json`.

```json
[
  {"dateTime":"11/26/26 17:10:00","value":"53"},
  {"dateTime":"11/26/26 17:11:00","value":"12"},
  {"dateTime":"11/27/26 08:04:00","value":"0"}
]
```

- Der Leser interpretiert `MM/TT/JJ hh:mm:ss` als 24-Stunden-Uhr und die Jahreszahl als 2000 bis 2099. `value` besteht aus bis zu acht Ziffern. Zusätzliche Felder, etwa Name, Gerätekennung oder Koordinaten, verhindern die Übernahme der gesamten Datei. Es gelten 4 MiB, 50.000 Messungen pro Datei und 1.500 Messungen pro Tag als Obergrenzen.
- Bestätigen Sie den Messtag und den UTC-Abstand. Für die Testdatei gilt `+01:00`. Über „Schritte prüfen“ gelangen Sie zur Einzelvorschau. Für Angaben in UTC tragen Sie `Z` ein. Bei wechselndem Abstand übernehmen Sie jeweils nur die passenden Werte. Bei unklarer Zeitzone oder Einheit brechen Sie ab.
- Die beiden Felder liefern keinen Nachweis für Einheit, Herkunft, Zeitzone oder künstlich erzeugte Daten. Dateiname und Bestätigung dienen der Zuordnung. Laden Sie keine echten Archive. Der Leser übernimmt nur die ausgewählten Schrittzahlen mit Zeit und neutraler Quellenangabe. Es gibt keine Anmeldung beim Anbieter und keine laufende Synchronisation.

## Wochenrückblick und lokale Suche

**Intelligence → Wochenrückblick erstellen** zählt die gespeicherten Angaben getrennt nach bestätigter Übung, Pause, fehlendem Eintrag und gegebenenfalls reiner Notiz. Die Anzeige verlinkt auf die sieben Tage. Sie funktioniert bei deaktivierter Suche und leitet keine Gründe aus Notizen ab.

Aktivieren Sie die lokale Suche bei Bedarf und wählen Sie bis zu 25 Quellen aus. Zur Wahl stehen Notizen der angezeigten Woche, Textkörper einzelner Dokumentfassungen und persönliche Randnotizen. Messwerte und Gesprächsfragen gehören nicht zum Suchbestand.

- **Nach Themen ordnen** bildet aus mindestens zwei ausgewählten Texten ein temporäres TF-IDF-Modell. Es gewichtet Wörter nach ihrer Häufigkeit im jeweiligen Text und ihrer Seltenheit in der Auswahl. Die Gruppierung nutzt Kosinusähnlichkeit und vollständige Verknüpfung. Jede zusammengeführte Gruppe muss mindestens ein gemeinsames Wort haben. Prüfen Sie den Vorschlag über die verlinkten Quellen.
- **Quellen durchsuchen** sortiert Zeilen per BM25 und zeigt bis zu acht wörtliche Treffer. Die Suche gleicht Wörter ohne Groß- und Kleinschreibung ab und behandelt „ß“ wie „ss“. Sie kann bei abweichenden Wortformen Treffer übersehen. Ein Treffer belegt nur den Wortlaut der Quelle. Es gibt keine Diagnose oder Behandlungsempfehlung.
- Auswahl, Suchfragen, Themenmodell und Treffer bleiben vorübergehend im Arbeitsspeicher. Beim Verlassen des Bereichs oder Abschalten der Suche werden sie verworfen. Die Einstellung selbst wird mit der Mappe gesichert. Es gibt weder Modell-Download noch Telemetrie. Eine [Gesprächsfrage](praxisfragen.md) wird separat formuliert und bestätigt.

## Wiederholbarer Versuch

Öffnen Sie Majas Beispielwoche vom 23. bis 29. November 2026 ohne Netzwerkverbindung.

| Prüfung | Erwartung |
| --- | --- |
| Woche und Wochenrückblick | Montag, Dienstag, Donnerstag und Samstag sind bestätigt. Mittwoch ist eine Pause ohne angegebenen Grund. Freitag und Sonntag bleiben leer. |
| Plan am Montag, anschließend am Donnerstag öffnen | Erst Fassung 1, dann Fassung 2. |
| Freitag auswählen | 4.215 Schritte, weiterhin ohne Eintrag. |
| OpenHealth-Testdatei zweimal einlesen | Beim ersten Mal ist nur der Donnerstag neu. Nach Übernahme bleibt beim zweiten Mal kein neuer Wert. |
| Fitbit-Testdatei prüfen und eine Messung wählen | Nur die gewählte Messung wird übernommen. Die übrigen Messungen bleiben außerhalb der Mappe. |
| Alle Wochennotizen auswählen und nach Themen ordnen | „Arbeit“ führt zu Dienstag und Donnerstag. |
| „Was stand zur Mittagspause?“ eingeben und suchen | Die Fundstelle führt zum Montag. Ohne dessen Auswahl fehlt dieser Treffer. |

Die automatisierten Prüfungen laufen mit `node --import tsx --test web/home-diary.test.ts web/home.test.ts`. Die Dateivarianten wurden mit synthetischen Beispielen umgesetzt. Geräteversuche, unabhängige Prüfung und Erprobung mit einer Pilotpraxis stehen aus.
