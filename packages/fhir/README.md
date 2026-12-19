# @openhealth/fhir

FHIR R4 · Collection mit Patient und finaler Observation. Nur synthetische Testdaten verwenden.

## Ausprobieren

Das geprüfte Archiv aus der [Paketübersicht](https://docs.openhealth.whatifthis.works/interfaces/) herunterladen. In einem Node.js-Projekt ab 22.12 installieren und das Beispiel als `probe.mjs` ausführen.

```sh
npm install ./openhealth-fhir-0.1.0.tgz
node probe.mjs
```

```js
import { parseObservation } from '@openhealth/fhir'
import example from '@openhealth/fhir/example.json' with { type: 'json' }

console.log(parseObservation(example.payload, example.base))
```

## Umfang und Grenzen

Ein [FHIR-R4-Bundle](https://hl7.org/fhir/R4/bundle.html) vom Typ `collection` enthält zuerst einen Patient und dann eine finale [Observation](https://hl7.org/fhir/R4/observation.html) mit Datum, `code.text` und `valueString`. Der zweite Parameter ist eine vorab festgelegte HTTPS-Basis mit abschließendem Schrägstrich. Beide `fullUrl` und die Patientenreferenz müssen dazu passen. Es gibt keinen Netzwerkabruf.

Die Testreferenz ist die Observation-ID `F428`. Als Eingabe den ursprünglichen JSON-Text verwenden. Doppelte Schlüssel, weitere Elemente und zusätzliche Felder werden abgewiesen. Keine allgemeine Ressourcen-, Terminologie- oder Profilvalidierung.

Der Rückgabewert `Finding` enthält `external`, `firstName`, `lastName`, `birthDate`, `date`, `reference`, `label` und `value`. Beide Daten sind ISO-Kalendertage. Maximale Eingabelänge 32.768 UTF-16-Codeeinheiten. Die Zuordnung zu einer Akte bleibt beim Aufrufer.

Ungültige Eingaben lösen Fehler aus. Eingaben und Fehler können sensible Angaben enthalten. Der Export `profile` bezeichnet den unterstützten Ausschnitt.

## Prüfstatus

`npm --prefix node_modules/@openhealth/fhir test` startet die mitgelieferten [Prüffälle](test.mjs). [Versionshistorie](CHANGELOG.md) · [Prüfläufe](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml) · [Beispieldaten](example.json)

Technische Eigenprüfung. Eine produktspezifische Zertifizierung ist gesondert zu klären. AGPL-3.0-only. Lizenz und TypeScript-Quellen liegen unter `dist/`.
