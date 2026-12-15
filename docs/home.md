# OpenHealth Home · eine Frage für den nächsten Termin

**7.0.0-alpha.1 · Lokale Erprobung mit erfundenen Daten**

Maja Testfall hat nach ihrem [Praxiswechsel](unterlagenmappe.md) mehrere
signierte Kopien auf dem eigenen Gerät. Sie will ihren Alltag besprechen.
Die frühere Praxis heißt Physiotherapie Nord, die neue Praxis West.
Mit dem Übungspaket lässt sich die Übergabe ohne Server durchspielen.
Für den ersten Durchgang gibt es eine [Papierprobe](gespraechsprobe.md).

## In fünf Minuten ausprobieren

1. **Starten.** Das Paket `OpenHealth-Home-7.0.0-alpha.1.zip` entpacken.
   `unterlagen.html` lokal im Browser öffnen, `Maja.ohmappe` auswählen und
   das öffentliche Übungskennwort `Maja-Testmappe-7` eingeben. Bei einem
   neuen Versuch wieder mit der ursprünglichen Beispieldatei beginnen.
   Eine eigene leere Mappe benötigt weder Praxiskopie noch Zugang zum Server.
2. **Nachsehen.** Im [Tagebuch](tagebuch.md) die Woche vom 23. bis
   29. November öffnen. Montag und Dienstag verweisen auf die erste
   Planfassung. Donnerstag und Samstag zeigen die zweite. Mittwoch ist
   eine Pause ohne Begründung. Für Freitag gibt es einen Messwert der Uhr.
   Für Freitag und Sonntag fehlt eine Angabe zur Übung. Die Übersicht
   unterscheidet vier Übungstage, eine Pause und zwei leere Tage.
3. **Freiwillig ausprobieren.** In „Messwerte“ den Dateiimport aktivieren.
   `Testwerte/Bewegung.json` zweimal einlesen. Nur die erste Übernahme
   ergänzt einen neuen Wert. Das zweite Beispiel enthält erfundene
   Schrittzahlen im Format eines Uhrenexports. Unter „Intelligence“ den
   Wochenrückblick öffnen. Die lokale Suche einschalten, die Wochennotizen
   auswählen, nach Themen ordnen und nach „Mittagspause“ fragen.
   Den Eintrag hinter der Textstelle öffnen. Die Suche und die Übersicht
   geben keine medizinische Bewertung ab.
4. **Eine Frage auswählen.** Unter „Gespräch“ die drei Fragen mit den
   Pfeilen sortieren. Nur „Wie kann ich meine Übungen besser in den
   Arbeitstag integrieren?“ ankreuzen. Bei „Ohne Anlage“ bleiben.
   Die Druckvorschau prüfen. Nach Bestätigung die Liste als Text oder
   auf Papier ausgeben. Die Druckvorschau über „Auswahl ändern“ verlassen.
   Jetzt ist keine Frage mehr markiert.
5. **Für West vorbereiten.** `Einladung-West.json` wählen. Den Termincode
   für West aus `Termincodes.txt` einfügen. Die Einladung prüfen und die Frage
   erneut auswählen. Am 18.12.2026 um 10:30 Uhr ist der Termin bei Praxis West.
   Vorschau und Empfänger prüfen. Nur die angezeigte Nachricht bestätigen
   und `Terminfrage.json` herunterladen. Jetzt auch **Mappe sichern**.
   Zum späteren Abgleich wird genau dieser neue Stand benötigt.
6. **Die Gegenseite öffnen.** In einem zweiten Fenster `testpraxis.html`
   öffnen. Für West die Datei `Terminfrage.json` auswählen. Erst den
   tatsächlichen Inhalt prüfen, dann dieselbe Frage-Datei erneut öffnen.
   West zählt weiterhin einen Eingang. Nord zählt keinen. Eingangsbeleg
   und Antwort speichern. Beim Neuladen vergisst die Testpraxis alle
   Eingänge. Sie führt keine echte Akte.
7. **Abgleichen.** Im ersten Fenster unter **Gespräch → Meine Terminfragen**
   nacheinander `Beleg.json` und `Antwort.json` als „Verschlüsselter Beleg“
   öffnen. Ein neuerer Beleg kann direkt eingelesen werden. Ein älterer
   Beleg setzt eine Antwort nicht zurück. Auch nach der Antwort bleibt
   die Frage offen, bis die Person sie als besprochen markiert.
8. **Abschließen.** Merksatz und gemeinsam vereinbarten nächsten Schritt
   getrennt festhalten. „Als besprochen markieren“ und „Privat speichern“.
   Zwei Fragen sind noch offen. Nach Änderungen **Mappe sichern** und
   diese Datei testweise neu öffnen. Eine spätere Änderung im Tagebuch
   verändert keine bereits ausgegebene Nachricht.

## Was wird weitergegeben?

| Übergabe | Inhalt | Was privat bleibt |
| --- | --- | --- |
| Druck oder Text | Ausgewählte Fragen in eigener Reihenfolge. Eine gewählte Anlage erscheint mit ihrem vollständigen lesbaren Inhalt. | Weitere Fragen, interne Reihenfolge der Gesamtliste, Termincodes, Merksätze, Tagebuch und Messungen. |
| Terminfrage | Eine Frage, neue Nachrichtenkennung und optional eine signierte Kopie. Die Einladung ordnet den Termin in einer Praxis zu. | Alle übrigen Inhalte der Mappe einschließlich des privaten Rückblicks und der Vereinbarung. |
| Erneute Vorlage | Exakt dieselbe verschlüsselte Datei. Bei einer erneuten Vorlage liefert die Praxis den aktuellen Beleg. | Spätere Änderungen, weitere Fragen und neue Unterlagen. |

Prüfen Sie persönlich auch frei eingetippten Text. Eine selbst in die Frage
kopierte Notiz wird Teil der Ausgabe. Eine Anlage enthält Name, Geburtsdatum,
Quelle, Fassung, Inhalt und zugehörige Kennungen. Für berichtigte Dokumente
die [Übergabe mit Nachträgen](unterlagenmappe.md) verwenden. In der Vorschau
des Lesers stehen alle freigegebenen fachlichen Angaben. Die technische
Verpackung einschließlich Signatur und Verschlüsselung ist maschinenlesbar.
Die Liste und der Ausdruck sind unverschlüsselt. Kopf- und Fußzeilen im
Druckdialog ausschalten und Ziel sowie Dateinamen prüfen.

## Eigener Praxisserver im Testnetz

Die installierte [Patienten-App](patienten-app.md) stellt den Offline-Leser
unter „Meine Unterlagen“ bereit. Zum Üben mit einer eigenen Testinstallation
die [Anleitung zu Terminfragen](praxisfragen.md) verwenden. Die dort erzeugte
Einladung und der separat übergebene Code gehören zusammen. Die Praxis prüft
den Eingang und entscheidet nach der Antwort über eine eigene Gesprächsnotiz
in der Akte. Die Testpraxis im ZIP ist ein vereinfachtes Gegenüber für die
Dateiübung. Ihre öffentlichen Einladungen und festen Beispielzeiten dienen
nur der Wiederholbarkeit. Sie passen zu keiner eigenen Installation.

## Speicherung und Grenzen

Die HTML-Datei enthält das Programm. Die verschlüsselte [Mappe](mappenformat.md)
enthält den gespeicherten Stand. Beim Wechsel der Ansicht zunächst die
jeweilige Eingabe speichern. Der Leser arbeitet im Arbeitsspeicher, sperrt
nach fünf Minuten und schreibt keine Datei im Hintergrund. Nach dem
Download die jüngste Fassung und ihren Wiederherstellungsschlüssel getrennt
sichern. Geht die zugehörige Mappe verloren, kann die Person mit der
Terminfrage allein keinen Antwortbeleg öffnen. Das Ändern des Kennworts
schützt frühere Dateien nicht nachträglich. Die öffentliche Übungsmappe
und ihre Codes niemals mit wirklichen Angaben verwenden.

## Selbst bauen und prüfen

Im Quellverzeichnis mit den Projektabhängigkeiten und Python 3 ausführen.
Für den Browserlauf muss das lokale Playwright-Modul mit Chromium verfügbar
sein. Bei externer Installation `PLAYWRIGHT_MODULE` auf dessen Einstieg setzen.

```sh
npm ci
npm run build
node --import tsx --test web/home.test.ts web/home-diary.test.ts
node --import tsx --test scripts/home-browser.mjs
node --import tsx scripts/home-kit.mjs
```

Der letzte Befehl erzeugt ein neues ZIP unter `output`. Ein vorhandenes ZIP
bleibt geschützt. Für weitere Läufe einen neuen Ausgabeordner als Argument
übergeben. Für den Test der entpackten Auslieferung `HOME_TEST_KIT` auf den
Ordner mit den beiden HTML-Dateien setzen. Im Unterordner `Quellen` des
Pakets lässt sich der Leser samt Testpraxis nach Anleitung neu bauen.
Die [Papierprobe](gespraechsprobe.md) kann unabhängig erstellt werden.
Die [Serverprobe](praxisfragen.md) braucht eine separate Testdatenbank.
