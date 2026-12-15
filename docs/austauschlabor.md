# Austauschlabor für synthetische Befunde

Das [lokale Werkzeug](../scripts/exchange-lab.ts) prüft einzelne erfundene Befunde und Studienverweise aus vier ausdrücklich begrenzten Teilprofilen. Es erzeugt eine Prüfliste und gegebenenfalls eine Kandidatendatei für die [Übernahme im Labor](umzug.md). Es hat keinen Datenbankzugang, ruft keine URLs ab und versendet keine Nachrichten. Für den Austausch einzelner Stammdatensätze gibt es weiterhin den [bisherigen Weg](exchange.md).

Für den [Geräteeingang mit synthetischem Zähler](geraeteadapter.md) gibt es zwei eigene Testdateien. Mit `--device` lassen sich die erste Messung und ihre Korrektur vor der Übernahme prüfen.

## Beispiel durchspielen

Mit installierten Projektabhängigkeiten im Projektverzeichnis ausführen. Für jeden Lauf einen neuen, geschützten Zielordner außerhalb geteilter Verzeichnisse wählen.

```sh
node --import tsx scripts/exchange-lab.ts --prepare docs/examples/austauschlabor.json output/austauschprobe
node --import tsx scripts/exchange-lab.ts --check docs/examples/austauschlabor.json output/austauschprobe
```

Der zweite Aufruf verarbeitet die Quelle erneut und vergleicht beide Ausgabedateien byteweise. Er überschreibt keine Datei. Ein geändertes Ergebnis, unbekanntes Eingabeformat, fehlende Testkennzeichnung oder unlesbare Quelle führen zu einem Fehler. Die Dateien liegen lokal im Klartext. Das Werkzeug legt den Ordner unter Unix mit höchstens 0700 und Dateien mit höchstens 0600 an.

1. In der [Testquelle](examples/austauschlabor.json) die externen Kennungen von Mara Testarchiv mit den Zuordnungen in `people` vergleichen. Die vier Quellen sind fiktiv.
2. In `pruefliste.json` die Zeilen prüfen. Die ersten vier Lieferungen sind bereit. Die fünfte ist eine identische Wiederholung der ersten. In der sechsten fehlt eine eindeutige Laborzuordnung. Die Klärung bleibt außerhalb des Kandidaten. Ein erfolgreicher Dateivergleich sagt nichts über die fachliche Freigabe aus.
3. `import.json` enthält eine Testperson und vier Akteneinträge. Bei ausschließlich ungeklärten Lieferungen wird keine Importdatei erzeugt. Die Prüfliste enthält nur Kennungen, Prüfwerte, Zuordnungsstatus und Fehlergründe. Auch diese Datei ist geschützt aufzubewahren.
4. Als Praxisleitung in einer separaten Testinstallation **Generalprobe → Datenumzug → Eigene JSON-Datei prüfen** öffnen und `import.json` auswählen. Die fünf Zeilen und die Originalangaben einzeln prüfen. Nur die bestätigte Übernahme legt Daten an.
5. Die Ausgabe unverändert erneut prüfen. Alle fünf Zeilen müssen als vorhanden erkannt werden. Bei abweichendem Messwert unter derselben Kennung verweigert die Vorschau die betreffende Zeile. Die doppelte oder unklare Lieferung anhand der Quelle aufklären. Keine neuen Kennungen erfinden, um einen Konflikt zu umgehen.

## Teilprofile der Version 1

Die folgenden Festlegungen beschreiben den [lokalen Adapter](../shared/exchange-lab.ts). Die zugrunde gelegten veröffentlichten Spezifikationen enthalten erheblich mehr Möglichkeiten. Die genannten Fassungen dienen als festes Testziel. Eine tatsächliche Geräteverbindung oder vollständige Konformitätsprüfung steht aus.

| Kennung im Labor | Unterstützter Umfang und Grundlage |
|---|---|
| `GDT-2.1-6310/1` | Ein Ergebnissatz mit einer Einzelmessung und vollständigen Identitätsangaben nach der [GDT-Spezifikation 2.1, Abschnitt 3.4](https://www.qms-standards.de/files/GDT_2_1_0501_english.pdf#page=21). ASCII, Version 02.10, Satzlänge und genau einmal die Felder 8000, 8100, 9206, 9218, 3000, 3101, 3102, 3103, 8402, 6200, 6201, 8410, 8420 und 8421 in dieser Reihenfolge. Datum TTMMJJJJ. Positive Patientennummer ohne führende Null. |
| `LDT-3.2.18-fields/1` | Projektspezifischer Ausschnitt eines Laborergebnisses. Die Feldkennungen und Formate orientieren sich an der [LDT-Satzbeschreibung 3.2.18 der KBV](https://update.kbv.de/ita-update/Vorquartale/ita_update_2025_Q2/Labor/Labordatenkommunikation/EXT_ITA_VGEX_LDT%203_2_18_Gesamtdokument.pdf#page=69) und dem [Feldkatalog](https://update.kbv.de/ita-update/Vorquartale/ita_update_2025_Q1/Service-Informationen/Feldkatalog/KBV_ITA_SIEX_Feld_und_Regelkatalog.pdf#page=44). Genau einmal 3000, 3101, 3102, 3103, 8311, 8302, 8410, 8411, 8420 und 8421. Datum JJJJMMTT. Die komplette LDT-Objektstruktur, mehrere Ergebnisse und Dateiköpfe werden nicht unterstützt. |
| `DICOM-JSON-2026d-study/1` | Eine Studie als JSON-Metadaten gemäß [DICOM PS3.18, Anhang F.4](https://dicom.nema.org/MEDICAL/DICOM/current/output/chtml/part18/sect_F.4.html). Das Beispiel verwendet genau ein Element und je einen Wert für Studiendatum, Modalität, Name, Patient ID, Aussteller der ID, Geburtsdatum und Study Instance UID. Der Aussteller entspricht der Quelle. Keine Bilddaten, keine DICOM-Dateien und kein Abruf aus einem Bildarchiv. |
| `FHIR-R4-observation/1` | [FHIR R4 Bundle](https://hl7.org/fhir/R4/bundle.html) vom Typ collection mit genau einem [Patient](https://hl7.org/fhir/R4/patient.html) und einer [Observation](https://hl7.org/fhir/R4/observation.html) in dieser Reihenfolge. Die Observation muss final sein, die Person exakt über ihre vollständige Test-URL referenzieren und Datum, `code.text` sowie `valueString` enthalten. Die URLs verwenden ausschließlich die im Beispiel gezeigte Struktur unter `example.invalid`. |

Beide zeilenorientierten Teilprofile verwenden im Labor druckbare ASCII-Zeichen, eine dreistellige Bytezahl einschließlich Kopf und CRLF, die vierstellige Feldkennung und einen Wert. Das JSON der beiden anderen Teilprofile steht als Zeichenkette in `payload`. Unbekannte Felder und doppelte Schlüssel werden abgewiesen. Das Quelldatum steht im Eintragstext. Es wird keine Behandlungszeit hinzugefügt.

## Zuordnung, Herkunft und Grenzen

Die Hülle `openhealth-exchange/1` erwartet `synthetic: true`, bis zu 100 Testpersonen und bis zu 100 Lieferungen. Eine Kennzeichnung kann echte Inhalte nicht erkennen. Nur selbst erzeugte Testdaten verwenden. Die Gesamtgröße ist auf 1 MiB begrenzt. Ein einzelnes `payload` umfasst höchstens 32.768 UTF-16-Codeeinheiten. Bei zu großer Ausgabe die Probe mit kleineren, eindeutig abgegrenzten Lieferungen wiederholen.

Eine eindeutige Zuordnung erfordert dieselbe Quelle, dieselbe externe Kennung sowie exakt Vorname, Nachname und vollständiges Geburtsdatum. Bei doppelten Stammdaten, uneindeutiger Personenkennung oder mehreren Kennungen derselben Quelle bleibt die Lieferung ungeklärt. Die Kennungen in `people` stammen nur aus der Testquelle. Das Werkzeug sucht keine vorhandenen Praxisakten und ordnet einer solchen Akte auch keine neuen Daten zu. Im Ziel prüft die bestehende Importvorschau erneut auf mögliche Dubletten.

Die Prüfliste bindet den Eingabetext über SHA-256. Der Prüfwert im einzelnen Eintrag bezieht sich auf den unveränderten UTF-8-Text der Nutzlast nach dem Auslesen aus der JSON-Hülle. Das Original für die Gegenprobe getrennt aufbewahren. Die Prüfsumme ist kein Echtheitsnachweis des Absenders.

Der logische Schlüssel bleibt für die jeweilige Quelle, Profilfassung und Ergebniskennung stabil. GDT nutzt Patientennummer, Datum, Uhrzeit, Verfahren und Testkennung. Beim Laborausschnitt zählen Laborauftragsnummer und Testkennung, bei FHIR die Observation-ID. Eine DICOM-Studie wird über ihre UID auch über Quellgrenzen hinweg erkannt. Abweichende Inhalte zu derselben Ergebniskennung werden innerhalb eines Laufs vollständig zurückgestellt. Bei späterer Wiederholung greift der Abgleich über die feste Quelle `OpenHealth-Austauschlabor-1` im Import. Unterschiedliche Kennungen für dieselbe Untersuchung oder inhaltlich gleiche Ergebnisse in mehreren Formaten benötigen einen manuellen Abgleich.

[Automatisierte Prüfungen](../server/exchange-lab.test.ts) decken die vier Beispiele, mehrdeutige Zuordnung, defekte Feldlängen, unpassende Referenzen, abweichende Wiederholungen, Vergleich der Ausgabedateien und die bestätigte Übernahme in eine isolierte Testdatenbank ab. Vor einer Erweiterung mit einem Partner Beispiele für jede Geräte- und Softwareversion vereinbaren, die Identitätsabgleiche und Wiederholungen nachstellen und den Rückweg prüfen.
