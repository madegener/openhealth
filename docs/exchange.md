# Austausch von Patientenstammdaten

OpenHealth unterstützt den lokalen Austausch **einzelner** Patienten über
FHIR-R4-JSON und ein begrenztes GDT-2.1-Profil. Beide Wege verarbeiten
Stammdaten. Befunde, Diagnosen, Versicherungsdaten, Termine, Dokumente
und Akteneinträge bleiben in der Praxis. Downloads enthalten persönliche
Daten und müssen entsprechend geschützt und nach dem Test gelöscht werden.

Für eine [Probeübernahme](umzug.md) und den
[vollständigen fachlichen Ausstieg](ausstieg.md) stehen ab 0.6 eigene
Werkzeuge bereit. Die folgenden Einzelwege bleiben unverändert.

## Verwendung

Für den Export die gewünschte Person prüfen, das Zielformat wählen und
die Datei lokal speichern. Für den Import eine Datei auswählen und die
Vorschau mit dem Original vergleichen. Vor dem Anlegen auf vorhandene
Personen prüfen. Erst die bestätigte Neuanlage vergibt eine interne ID.
Externe Kennungen werden weder als lokale ID übernommen noch zum
automatischen Zusammenführen benutzt.

Alle folgenden Pfade beginnen mit `/api/v1`. Die
[Sitzungsregeln der API](../server/README.md) gelten auch hier.

| Endpunkt | Verhalten |
| --- | --- |
| `GET /patients/:id/export/fhir` | Patient als `application/fhir+json`. |
| `GET /patients/:id/export/gdt` | JSON-Antwort mit `base64` für die binäre GDT-Datei. Der optionale Parameter `number` ersetzt die lokale GDT-Nummer nur für diesen Export. |
| `POST /patients/import/preview` | JSON-Körper mit `format` gleich `fhir` oder `gdt` und `data` als JSON-Text bzw. Base64. Liefert eine Vorschau ohne Datenbankänderung. |
| `POST /patients` | Geprüfte Daten wie gewohnt als neue Person anlegen. |

Für den Export sind `core.patients.read` und `core.export.run` nötig.
Ein erfolgreicher Export wird mit Person, Zeitpunkt, Format und
verantwortlichem Konto protokolliert. Vorschau und Neuanlage erfordern
`core.patients.write` und das zugehörige Leserecht. Die reguläre Neuanlage
erzeugt den Eintrag `patient.created`.

## Formatgrenzen

- Die [HL7-R4-Ressource Patient](https://hl7.org/fhir/R4/patient.html)
  enthält Name, vollständiges Geburtsdatum und soweit vorhanden Telefon,
  E-Mail und Anschrift. Der Import bevorzugt den offiziellen Namen, verwendet
  sonst den ersten Namen und übernimmt je eine Anschrift und die jeweils
  erste Telefonnummer und E-Mail-Adresse. Bundles, unvollständige Geburtsdaten
  und andere Ressourcentypen werden abgewiesen. Die Vorschau prüft die
  benötigten Felder. Sie ersetzt keine vollständige Profilvalidierung.
- Für [GDT 2.1, Abschnitte 3.2 und 4](https://www.qms-standards.de/files/GDT_2_1_0501_english.pdf)
  wird genau ein Stammdatensatz 6301 mit Version `02.10` unterstützt.
  GDT-Nummern sind in diesem Profil 1 bis 10 Ziffern lang. Die Datenbank
  erzeugt für jede Person eine eigene stabile Nummer. Namen dürfen jeweils
  höchstens 28 Zeichen lang sein. Der Export enthält Vorname, Nachname,
  Nummer und Geburtsdatum im Format TTMMJJJJ. Er verwendet Feld 9206 mit
  Wert 3 und den druckbaren gemeinsamen Zeichenvorrat von Latin-1 und
  Windows-1252. Nicht darstellbare Zeichen und zu lange Namen führen
  zum Abbruch. Der Import akzeptiert außerdem 7-Bit-ASCII bei Kennung 1
  sowie die Adressfelder 3106 und 3107. Er prüft Feldlängen, Satzlänge,
  eindeutige Feldkennungen und CRLF. Einzelne andere Zusatzfelder werden
  ignoriert. CP437 und GDT 3.x werden nicht unterstützt.

Die Dateiübergabe wurde mit simulierten Daten geprüft. Kompatibilität mit
einer konkreten Gerätesoftware, deutschen FHIR-Profilen oder TI-Diensten
muss vor einem Praxiseinsatz gesondert geprüft werden.
