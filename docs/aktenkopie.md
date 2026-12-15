# OH-08 · Berichtigung und Aktenkopie

Diese Funktionen sind für die Probe mit erfundenen Daten gedacht. Die
Praxis prüft vor jeder Weitergabe Identität, Berechtigung und Rechte Dritter.

## Eine Berichtigung erfassen

1. Im Verlauf der Patientenakte oder in einem aktiven Modul den betreffenden
   Originaleintrag suchen. Datum, Person und Zuordnung prüfen.
2. **Berichtigen oder ergänzen** wählen. Eine **Berichtigung** korrigiert
   eine falsche Angabe. Ein **Nachtrag** ergänzt den bisherigen Text.
3. Den Grund und den neuen Text eintragen. Mit **Änderung speichern** bestätigen.
   Beim Abbrechen nach einer Eingabe erscheint eine Rückfrage.

Der Originaleintrag bleibt unverändert. Alle Änderungen stehen unmittelbar
darunter mit Verfasser, Erfassungszeit und Grund. Die Suche im Aktenverlauf
bezieht die Änderungen an den dortigen Einträgen ein. Nachträge an einem
Modulformular erscheinen im Modul und erhöhen die Anzahl der Sitzungen
einer Behandlungsserie nicht. Sie überschreiben keine strukturierten
Feldwerte und fließen nicht in automatische Berechnungen ein. Eine falsche
Zuordnung oder Leistungsanzahl daher zur gesonderten fachlichen Prüfung
vorlegen. Es gibt noch keine automatische Stornierung.

## Die Kopie erzeugen und prüfen

1. In **Patientenakte → Verlauf → Aktenkopie** die angezeigte Person und
   das Geburtsdatum vergleichen. Die Ausgabe bezieht sich ausschließlich
   auf die geöffnete Akte. Verknüpfte Akten jeweils separat prüfen.
2. Die Positionen aufklappen. Anlagen vorab im Bereich
   [Dokumente](dokumente.md) sichten. Offene oder gesperrte Eingänge
   verhindern die Ausgabe, bis eine Entscheidung getroffen wurde.
3. Für eine vollständige Kopie alle Positionen ausgewählt lassen.
   Für eine Teilkopie Einträge, Termine, Dokumentversionen, das gesamte
   jeweilige Modul, einzelne Freigaben, Nachrichten oder Kontakt- und
   Versicherungsdaten abwählen. Die
   Auswahl ändert das Original nicht. Berichtigungen bleiben immer
   beim jeweiligen Eintrag. Der Name, das Geburtsdatum und die Kennung
   bleiben enthalten. Freitexte, Dateiinhalte und Versionen einzeln
   prüfen. Textstellen werden nicht automatisch geschwärzt.
4. Identität und Berechtigung, Umfang und Rechte Dritter sowie den
   geschützten Speicherort bestätigen. Eine geänderte Auswahl setzt
   diese Bestätigungen zurück. **ZIP herunterladen** oder **Teilkopie
   herunterladen** wählen. Hat sich der Datenstand zwischenzeitlich
   geändert, ist eine neue Prüfung erforderlich. **Erneut prüfen** lädt
   die aktuelle Akte mit allen Positionen abgewählt. Den Umfang erneut
   auswählen und die drei Bestätigungen wiederholen. Bei abweichendem Namen
   oder Geburtsdatum die Akte schließen und neu öffnen.

Prüfung und erfolgreiche Erstellung erscheinen im Protokoll.
**Die ZIP-Datei ist unverschlüsselt.** Der Bericht enthält die Zahl
ausgelassener Positionen, keine Kennungen der ausgelassenen Inhalte.
Bei einer Teilkopie die Kennzeichnung und die Inhalte vor jeder Weitergabe
nochmals vergleichen.

| Datei | Inhalt |
| --- | --- |
| `Akte.txt` | Lesbare Übersicht mit Stammdaten, Chronik einschließlich Berichtigungen und Nachträgen, Formularen, Terminen und Anlagenverzeichnis |
| `Akte.json` | Strukturierte Fassung mit Originalkennungen, Formularmanifesten, Verweisen, Erfassungszeiten und Dateinamen |
| `Leistungsliste.txt` | Bei Vollkopien mit Serien die Verordnungen, bestätigten Einheiten und offenen Nachweise. Für gekürzte Kopien entfällt die Auswertung. |
| `Anlagen/` | Unveränderte Originaldateien mit eindeutigen Kennungen. Gleichnamige Uploads überschreiben sich nicht |
| `Pruefbericht.json` | Version des Ausgabeformats, Aktenkennung, Erstellungszeit, Anzahl der Einträge je Bereich, Dateigrößen und SHA-256-Prüfsummen |
| `SHA256SUMS` | Prüfsummen aller Nutzdateien und des Prüfberichts |

Zum Test die ZIP-Datei in einen leeren geschützten Ordner entpacken und in
diesem Ordner unter macOS `shasum -a 256 -c SHA256SUMS` oder unter Linux
`sha256sum -c SHA256SUMS` ausführen. Jede aufgeführte Datei muss als
korrekt bestätigt werden. Die Anzahlen aus dem Prüfbericht zusätzlich mit
dem erwarteten Fall vergleichen. Die Prüfsummen helfen, beschädigte Dateien
zu erkennen. Sie sind kein Herkunftsnachweis.

Die Kopie enthält den Datenstand einer einzelnen Transaktion. Entwürfe,
interne Aufgaben, Zugriffsprotokolle und gelöschte Kalendertermine sind
ausgenommen. **Abgesagte** Termine bleiben mit Zeitpunkt und Grund
erhalten. Die volle Kopie enthält Verweise auf Verordnung und Ersatz.
Für gekürzte Kopien entfernt der Server die Verknüpfungen zu ausgelassenen
Terminen und Serien. Freitexte zusätzlich von Hand auf Angaben zu ausgelassenen
Inhalten prüfen. Die Kopie ersetzt weder eine vollständige Datenbanksicherung noch
eine geprüfte Freigabe zur Weitergabe. Das Format `OpenHealth/2` verarbeitet bis zu
64 MiB Nutzdaten einschließlich Ablageinformationen im Arbeitsspeicher.
Bei Überschreitung der Grenze, einem inaktiven verwendeten Modul, fehlenden
Rechten oder Prüffehlern wird kein Teilarchiv geliefert.

## Erweiterungen ab Schema 17

Eine bestätigte [Messung](geraeteadapter.md) erscheint als Akteneintrag.
Berichtigungen verweisen auf das Original. Offene Messungen, technische
Freigabecodes, der Marktplatz und die Übergabeliste gehören nicht in die
Einzelkopie. Bei einem Eintrag aus einem zurückgerufenen, inaktiven Modul
bleibt die Ausgabe der vollständigen Akte gesperrt. Den Eintrag getrennt im
Modularchiv sichten und die weitere Bearbeitung mit der Leitung klären.

## Erweiterungen ab Schema 16

Die Prüfung zeigt jede zusätzliche Position mit Zeitstempel und Inhalt.
Beim Abwählen einer Quelle entfallen ihre abhängigen Positionen ebenfalls.
Nach erneutem Einschließen der Quelle jede gewünschte Position wieder
einzeln auswählen. Grunddaten und bereits freigegebene Einträge bleiben
auch dann erhalten, wenn nur die zusätzliche Position abgewählt wird.

| Bereich | Geprüfter Inhalt und Grenzen |
| --- | --- |
| Berichtsübergabe | Ein- und ausgehende Berichte, Berichtigungen, Rückfragen, Antworten und Empfangsbestätigungen mit Richtung, Absender, Empfänger, Zweck, Berichtsdatum, Fassung und Text. Das Abwählen des Physiotherapie-Moduls entfernt den von dieser Praxis ausgehenden Berichtsverlauf. Von außen begonnene Übergaben separat prüfen. |
| Übungsfreigabe | Je Fassung der freigegebene Plan, Häufigkeit, Gültigkeit und aktueller Stand. Für eine ausgelassene Serie entfällt die Freigabe mit dem Modul. |
| Rückmeldung | Jede Rückfrage oder Rückmeldung mit Kanal, Zeitpunkt und zugehöriger Antwort ist einzeln abwählbar. Das Abwählen der Freigabe entfernt auch die zugehörigen Rückmeldungen. |
| Terminportal | Nur bereits gebuchte und dieser Akte zugeordnete Anfragen mit Eingang, Kanal, Rückrufnummer und gegebenenfalls Bezug zum vorhandenen Termin. Die Abwahl dieses Termins oder der Kontaktposition entfernt den zugehörigen Vorgang. Unzugeordnete Anfragen und veröffentlichte Zeitfenster bleiben außerhalb der Kopie. |
| Hausbesuche | Ein auf dem Praxisserver gespeicherter, noch offener Besuchsentwurf sperrt die Ausgabe bis zur Klärung durch die Behandlung. Die Prüfung zeigt keinen Entwurfstext. Nach Übernahme erscheint die Sitzung im Modul. Lokale Eingaben im getrennten Tablet-Tab sind dem Server vor dem ersten Abgleich unbekannt. Wegezeit und technische Quittungen erscheinen nicht im Archiv. |
| Sprache und Aufgaben | Bestätigte Nachträge und Pläne erscheinen am regulären Eintrag. Sprachvorschauen und interne Aufgaben bleiben ausgeschlossen. |

Bei Zusatzpositionen enthält `Akte.json` das Feld `extensions` mit Art,
Bezeichnung, Zeitstempel und geprüften Angaben. `Akte.txt` führt sie in
Abschnitt 4a auf. Der Prüfbericht zählt die ausgegebenen Zusatzpositionen
unter `counts.extensions`. Übertragungscodes, Abrufbelege, daraus gebildete
Suchschlüssel, Nachrichtenprüfwerte und technische Vorgangskennungen
bleiben ausgeschlossen. Freitexte, auch in Antworten und empfangenen
Berichten, vor einer Weitergabe gesondert auf Fremdangaben prüfen.

Für Übungen gelten die Leserechte der vollständigen Behandlungsserie.
Für den Berichtsverkehr braucht es die uneingeschränkte Praxisleitung mit
Aktenschreibrecht. Für bestätigte Portalvorgänge ist zusätzlich das Recht
zur Kalenderverwaltung ohne Team- oder Vertretungsbeschränkung nötig.
Fehlen Rechte oder ist eine benötigte Erweiterung abgeschaltet, bricht
die Prüfung ab. Abwählen ist kein Weg, diese Rechte zu umgehen.

## API und Rechte

Die [Sitzungs- und Zugriffsregeln](../server/README.md) gelten für alle Pfade.
Der gemeinsame Präfix ist `/api/v1/patients/:id`. Eine befristete Vertretung
benötigt zusätzlich eine aktive Freigabe für diese Person.

- `GET /amendments` liefert Berichtigungen und Nachträge des Aktenverlaufs.
  Für Einträge eines aktiven Moduls `?moduleId=physiotherapy` angeben.
  Es gelten das Leserecht für die Akte und gegebenenfalls das jeweilige
  Formularleserecht.
- `POST /amendments` speichert eine neue Änderung. Erforderlich sind die
  Kennung `entryId` des Originals, `kind` mit `correction` oder `addendum`,
  `reason` und `content`. Für ein Modul zusätzlich `moduleId` setzen.
  Das Ziel muss zur gleichen Person gehören. Neben den Leserechten werden
  die Schreibrechte für Akte und gegebenenfalls Formular geprüft. Eine
  wiederholte Übermittlung innerhalb derselben Sitzung mit gleichem Inhalt
  und demselben `Idempotency-Key` vermeidet Doppelungen.
- `POST /archive/review` mit `{}` gibt die Kurzangaben zu Identität und
  Geburtsdatum als `patient`, den aktuellen Umfang als `items`
  und eine an Aktenstand und Sitzung gebundene Kennung `token` zurück.
  Das optionale Feld `requires` einer Position verweist auf vorherige
  Positionen, die für die Ausgabe enthalten sein müssen. Die Kennung nach
  einer erneuten Prüfung ersetzen. Neue Antworten oder Rücknahmen erfordern
  ebenfalls eine neue Prüfung.
- `POST /archive` mit dieser Kennung, `omit` als Liste abzuwählender
  `key`-Werte (leer für die Vollkopie), `identityChecked`, `thirdPartyChecked`
  und `storageChecked` jeweils auf `true` liefert `application/zip`.
  Der frühere Direktdownload per GET entfällt ab Schema 9.
  Für beide Schritte benötigt die Rolle
  `core.export.run` sowie Leserechte für Stammdaten, Akte, Dokumente,
  Kalender und alle in dieser Akte verwendeten Modulformulare. Die
  mitgelieferte Rolle Praxisleitung enthält diese Rechte.

## Wiederverwendbare Abnahmetests

Mit einer getrennten PostgreSQL-Testdatenbank im Projektverzeichnis ausführen.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test node --import tsx --test server/archive.test.ts
```

Der [erste Test](../server/archive.test.ts) verwendet ein Original, zwei
Berichtigungen und drei gleichnamige Dateien. Er kontrolliert die Trennung
ähnlicher Personen, die unberührte Originalzeile, die Verschlüsselung des
Grunds und die Prüfsummen nach dem Export.

Der Kompatibilitätstest für den Vorgängerstand legt zwei Physiotherapieserien für dieselbe Person an.
Er dokumentiert die erste Sitzung, löscht einen abgesagten Kalendereintrag
und erfasst den Ersatztermin mit einer zeitlich begrenzten Vertretung.
Nach ihrer Berichtigung wird die Freigabe entzogen. Vier weitere Sitzungen
vervollständigen den Fall. Trotz wiederholter Übermittlung jeder Sitzung
stehen am Ende sechs Einheiten in Serie A und keine in Serie B. Die Kopie
enthält sechs bestehende Termine, zwei Serien, sechs Sitzungen und die
Berichtigung. Die Absage ist im Zugriffsprotokoll nachweisbar. Die aktuelle
[Serienprobe](meilenstein-04.md) verwendet die Absagefunktion. Sie prüft
sechs bestätigte Termine, den siebten abgesagten Termin, den Ersatzbezug,
den ergänzten Nachweis, den Nachtrag und den Bericht in der vollständigen Kopie.


Die Erweiterungsproben in derselben Testdatei prüfen den Ausschluss einer
Rückfrage samt Antwort, einer Freigabe, des gesamten Moduls und eines
Portaltermins. Sie verwenden eine eingeschränkte Vertretung mit zusätzlichem
Exportrecht und prüfen den Ausschluss von Zugangsdaten, einem offenen
Hausbesuch und einem internen Sprachauftrag.
