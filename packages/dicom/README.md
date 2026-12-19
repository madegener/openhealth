# @openhealth/dicom

DICOM JSON · Metadaten einer Studie mit Ausstellerprüfung. Nur synthetische Testdaten verwenden.

## Ausprobieren

Das geprüfte Archiv aus der [Paketübersicht](https://docs.openhealth.whatifthis.works/interfaces/) herunterladen. In einem Node.js-Projekt ab 22.12 installieren und das Beispiel als `probe.mjs` ausführen.

```sh
npm install ./openhealth-dicom-0.1.0.tgz
node probe.mjs
```

```js
import { parseStudy } from '@openhealth/dicom'
import example from '@openhealth/dicom/example.json' with { type: 'json' }

console.log(parseStudy(example.payload, example.source))
```

## Umfang und Grenzen

Liest genau eine Studie als [DICOM-JSON-Metadaten](https://dicom.nema.org/medical/dicom/current/output/chtml/part18/sect_F.4.html). Das Array enthält ein Objekt mit den Tags `00080020 00080061 00100010 00100020 00100021 00100030 0020000D`. Jeder Wert hat die im Beispiel gezeigte VR und genau einen Eintrag. Der Name hat die Form `Familienname^Vorname`.

Der zweite Parameter muss mit dem Aussteller der Patient ID übereinstimmen. `external` liefert die Patient ID, `reference` die Study Instance UID. Den ursprünglichen JSON-Text verwenden. Doppelte Schlüssel, weitere Tags und Pixelinhalte werden abgewiesen. Keine Binärdateien, Bilddarstellung oder PACS-Abfrage.

Der Rückgabewert `Finding` enthält `external`, `firstName`, `lastName`, `birthDate`, `date`, `reference`, `label` und `value`. Beide Daten sind ISO-Kalendertage. Maximale Eingabelänge 32.768 UTF-16-Codeeinheiten. Die Zuordnung zu einer Akte bleibt beim Aufrufer.

Ungültige Eingaben lösen Fehler aus. Eingaben und Fehler können sensible Angaben enthalten. Der Export `profile` bezeichnet den unterstützten Ausschnitt.

## Prüfstatus

`npm --prefix node_modules/@openhealth/dicom test` startet die mitgelieferten [Prüffälle](test.mjs). [Versionshistorie](CHANGELOG.md) · [Prüfläufe](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml) · [Beispieldaten](example.json)

Technische Eigenprüfung. Eine produktspezifische Zertifizierung ist gesondert zu klären. AGPL-3.0-only. Lizenz und TypeScript-Quellen liegen unter `dist/`.
