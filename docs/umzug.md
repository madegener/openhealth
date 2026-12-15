# Generalprobe · Datenübernahme an Tag 1 bis 3

Für die [Heilmittelprüfung](heilmittel.md) steht ein [fertiger Fall](examples/heilmittel.json)
mit zwei Behandlungsterminen zur Verfügung. Die [fünf weiteren Fachmodule](fachmodule.md)
bringen jeweils drei getrennte Beispiele mit. Jede Quelle einzeln prüfen.

Für die zweite Fachrichtung gibt es ab Version 1.1 Alpha eine
[Testquelle für Psychotherapie](examples/psychotherapie.json) mit
einer Person und acht Moduleinträgen. Das Modul 1.1.0 vorher aktivieren
und die Datei unter **Eigene JSON-Datei prüfen** auswählen.
Der [Abgleich des Kontingents](psychotherapie.md#in-der-demo-ausprobieren)
gehört zum Test. **Beispiel prüfen** lädt weiterhin das Physiotherapie-Beispiel.

[Version 0.6](../ROADMAP.md#08-version-06--generalprobe-vor-ort) verwendet den
[fiktiven Export der Lernpraxis Nord](examples/umzug.json). Es gibt noch
kein führendes Altsystem einer Pilotpraxis. Das Laborformat
`openhealth-lab/1` ist eigens für diese Probe definiert. Für einen konkreten
Anbieter müssen Zuordnung und Konvertierung mit dessen Testexport gesondert
geprüft werden. Ausschließlich erfundene Daten verwenden. Das Kennzeichen
`synthetic: true` ist eine Erklärung der Quelle, keine Anonymisierung.

## Tag 1 · Quelle und Zuordnung prüfen

Die Praxisleitung hält den unveränderten Export, seine Versionsangabe und
den Abzug des Zielsystems getrennt vor. Für die Übung eine eigene
Testinstallation nutzen. Die [Sicherung mit Rückweg](wiederanlauf.md) vor
dem Lauf unabhängig prüfen. Keine parallelen Eingaben während des Umzugs.
Aktive Workflow-Regeln vorher prüfen, denn bei der Übernahme greifen die
normalen Ereignisse für neu angelegte Datensätze.

Das JSON-Objekt enthält `format`, `source`, `synthetic` und die Liste
`records`. Das Paar aus Quellkennung `source` und Satzkennung `key`
muss über alle Durchläufe stabil bleiben. Der Schlüssel ist innerhalb
der Quelle über alle Satzarten hinweg eindeutig. Er darf 1 bis 64
ASCII-Buchstaben, Ziffern, Punkte, Unter- und Bindestriche enthalten
und beginnt mit Buchstabe oder Ziffer. Das gilt auch für `source`.
Ein Paket enthält 1 bis 200 Sätze. Die gesamte JSON-Anfrage mit Nutzlast
und Freigabe ist auf 256 KiB begrenzt. Die Vorschau zählt die UTF-8-Bytes
der kompakten JSON-Anfrage einschließlich Base64, Prüftoken und Bestätigung.
Bei Überschreitung antwortet sie mit HTTP 413. Für größere Testbestände getrennte, in sich
geschlossene Pakete mit derselben Quellkennung bilden.

| Satz und Quellfelder | Zuordnung in OpenHealth | Grenzen, Verluste und Bearbeitung |
| --- | --- | --- |
| Alle Sätze mit `kind` und `key` | Verschlüsselter Herkunftsnachweis je bestätigtem Lauf, Zeilennummer ab 1 und lokale Zielkennung bei Zuordnung | Die Originalquelle separat aufbewahren. Der Nachweis enthält Entscheidung und Fingerabdrücke. Zurückgestellte Inhalte und Dateibytes werden nicht als Nutzdaten übernommen. |
| `patient` mit `firstName`, `lastName`, `birthDate`, optional `phone`, `email`, `address`, `insurance` | Stammdaten mit neuer lokaler UUID und GDT-Nummer | Datum als JJJJ-MM-TT, fehlende optionale Texte werden leer. Randabstände werden bereinigt. Ähnliche Namen und Geburtsdaten müssen manuell geklärt werden. Keine automatische Zusammenführung. |
| `appointment` mit `patient`, `staff`, `date`, `start`, `end`, `type`, `room`, optional `notes` und `series` | Geplanter Termin, Person und ggf. Verordnung über Quellschlüssel. `staff` entspricht exakt der E-Mail-Adresse eines aktiven Behandlungskontos. Lokale Praxiszeit HH:MM | Freitext-Raum vorab mit den lokalen Bezeichnungen abgleichen. Abwesenheit, Zeitkonflikt oder unbekanntes Konto erfordern Korrektur. Keine Übernahme von Absagehistorie oder Abrechnungsstatus. |
| `entry` mit `patient`, `title`, `content`, optional `treatedAt` | Akteneintrag. Der Behandlungszeitpunkt wird aus ISO 8601 mit Zeitzone nach UTC umgerechnet. | Als erfassendes Konto und Erfassungszeit gelten das Importkonto und der Importzeitpunkt. Externe Verfasser, Signaturen, Formatierung und Korrekturhistorie sind außerhalb dieses Formats. |
| `document` mit `patient`, `filename`, `base64`, `sha256` | Unveränderte Originalbytes als neue Version 1 in der Quarantäne. Herkunft aus `source` und `key`. SHA-256 als 64 kleine Hexadezimalzeichen | PDF, JPEG oder PNG nach Dateiprüfung. Bei Abweichung die Originalquelle erneut exportieren. Keine automatische Freigabe und keine alte Versionshistorie. Die [Dokumentprüfung](dokumente.md) bleibt erforderlich. |
| `module` mit `patient`, `module`, `version`, `form`, `values` | Eintrag im aktiven Modul mit identischer Version. Formularverweise werden zu lokalen IDs derselben Person und des passenden Formulars aufgelöst. | Nur deklarierte Felder. Bei Serien gelten die Regeln des aktiven Moduls einschließlich Zahl und Status der Einheiten. Das Beispiel prüft Verordnung und Übungsplan. Unbekannte oder inaktive Module und ungelöste Verweise zurückstellen. |

Bezugssätze stehen zuerst. Jede Referenz muss in derselben Datei auf eine
bereits eindeutig angenommene Zeile zeigen. In einer Folge-Datei den
zugehörigen unveränderten Bezugssatz erneut voranstellen. Unbekannte
Nutzfelder erzeugen eine Zurückstellung. Für weitere Felder, Textformate,
Rechte, Personalzuordnungen und externe Historien vor einer Ortsprobe
jeweils einen geprüften Übernahmeweg oder eine begründete Ausnahme eintragen.

## Tag 2 · Prüfen und bestätigen

1. Im unveränderten Laborprofil **Physiotherapie 1.1.0** installieren und
   aktivieren. Das Testkonto `admin@openhealth.local` muss behandeln dürfen.
   Am 9. März 2026 müssen dafür 10:00 bis 10:30 in Raum 1 und 10:30 bis
   11:00 in Raum 2 frei sein.
2. Als uneingeschränkte Praxisleitung die Vorschau der Beispieldatei
   aufrufen. Vorhandene Treffer, Neuanlagen, Dubletten und Fehler mit dem
   Original vergleichen. Die Vorschau verwendet die normalen Prüfungen
   und verwirft alle fachlichen Änderungen. Der Aufruf wird protokolliert.
3. Bei unerwarteten Ergebnissen abbrechen, Quelle prüfen und Vorschau
   wiederholen. Die Bestätigung gilt für den gesamten vorgelegten
   Entscheidungsstand. Änderungen an Quelle, Sitzung oder geprüfter
   Zuordnung erfordern eine neue Vorschau.
4. Übernahme einschließlich der begründeten Rückstellungen bestätigen.
   Alle angenommenen Zeilen und ihr Herkunftsprotokoll werden gemeinsam
   geschrieben. Bei einem technischen Fehler wird der Lauf zurückgerollt.
   Original und Prüfentscheidung von D101 separat abgleichen.

| Satzart | Quelle | Neu | Zurückgestellt | Unverändert im zweiten Lauf |
| --- | ---: | ---: | ---: | ---: |
| Personen | 4 | 2 | 2 | 2 |
| Termine | 2 | 2 | 0 | 2 |
| Akteneinträge | 1 | 1 | 0 | 1 |
| Anhänge | 1 | 1 | 0 | 1 |
| Moduleinträge | 2 | 2 | 0 | 2 |
| **Summe** | **10** | **8** | **2** | **8** |

P101 und P102 haben ähnliche Namen und unterschiedliche Geburtsdaten.
P103 ist eine absichtliche Dublette von P101. P104 enthält ein ungültiges
Geburtsdatum. Die beiden Rückstellungen sind erwartete Kontrollfälle.
D101 muss mit identischem SHA-256 aus dem gespeicherten Original
zurückgelesen werden. T101 und M101 verweisen nach der Übernahme auf V101
bei P101. T102 gehört P102. Zur Erhaltung der Herkunft lassen sich
übernommene Termine verschieben oder absagen. Löschen und Wechsel der
zugeordneten Person sind gesperrt.

## Tag 3 · Wiederholen und aussteigen

Für dieselbe Datei eine neue Vorschau erstellen und erneut bestätigen.
Erwartet werden **keine Neuanlagen**, dieselben acht Zielkennungen und zwei
begründete Rückstellungen. Im zweiten Lauf werden Herkunft und erneute
Bestätigung weiterhin protokolliert. Eine bereits übernommene Kennung mit
abweichendem Inhalt erzeugt einen Konflikt. Korrekturen am Ziel bleiben
erhalten. Zuvor zurückgestellte Sätze lassen sich nach einer Korrektur der
Quelle erneut vorlegen.

Für jede Satzart die Gesamtzahlen im Ziel vor und nach dem Durchlauf
vergleichen. Es gelten beide Gleichungen.

- Ziel nachher = Ziel vorher + Neuanlagen.
- Quelle = Neuanlagen + bereits vorhanden + begründet zurückgestellt.

Anschließend den vollständigen Ausstieg auf einem unabhängigen Arbeitsplatz
prüfen. Neben den Beständen die Originalbytes, die Verknüpfungen und die
Entscheidungen in `import_records` kontrollieren. Die offene
Dokumentenprüfung beachten. Bei unerklärter Differenz Testbetrieb
beibehalten. Für eine Rückkehr ausschließlich den vollständigen
vorherigen Stand isoliert wiederherstellen und spätere Änderungen nach
[Ausfallprotokoll](ausfallprotokoll.md) abgleichen.

## Schnittstelle und Wiederholung

Alle Pfade beginnen mit `/api/v1`. Es gelten die [Sitzungsregeln](../server/README.md).
Die uneingeschränkte Rolle Praxisleitung und die Bearbeitungsrechte für
alle beteiligten Bereiche sind erforderlich.

| Aufruf | Inhalt |
| --- | --- |
| `GET /imports/example` | Synthetischer Quellenexport als JSON |
| `POST /imports/preview` | Aufruf mit `{"data": …}`. Antwort mit Gesamtfingerabdruck, Prüftoken, `counts` und `items` |
| `POST /imports/commit` | Dieselben Daten, zusätzlich `token` aus der Vorschau und `confirmed: true`. Bei einem verlorenen Antwortpaket dieselbe Vorgangskennung im Header `Idempotency-Key` erneut senden. |

`digest` bezeichnet den SHA-256 der geordneten JSON-Daten mit sortierten
Objektschlüsseln. Die Dateiprüfsumme `verifiedSha256` bezieht sich auf die
dekodierten Originalbytes. Details zu den Datenstrukturen stehen in
[shared/import.ts](../shared/import.ts). Die
[Integrationstests](../server/import.test.ts) arbeiten mit isolierten
PostgreSQL-Schemata einschließlich Parallelität, Schlüsselwechsel und
gezielt fehlerhaften Eingaben.
