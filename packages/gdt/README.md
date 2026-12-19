# @openhealth/gdt

GDT 2.1 · Ergebnissatz 6310 mit einer Messung. Nur synthetische Testdaten verwenden.

## Ausprobieren

Das geprüfte Archiv aus der [Paketübersicht](https://docs.openhealth.whatifthis.works/interfaces/) herunterladen. In einem Node.js-Projekt ab 22.12 installieren und das Beispiel als `probe.mjs` ausführen.

```sh
npm install ./openhealth-gdt-0.1.0.tgz
node probe.mjs
```

```js
import { parseResult } from '@openhealth/gdt'
import example from '@openhealth/gdt/example.json' with { type: 'json' }

console.log(parseResult(example.payload))
```

## Umfang und Grenzen

Liest genau einen [GDT-2.1-Ergebnissatz 6310](https://www.qms-standards.de/files/GDT_2_1_0501_english.pdf#page=21) mit einer Messung. Erwartet ASCII, CRLF und die Feldfolge `8000 8100 9206 9218 3000 3101 3102 3103 8402 6200 6201 8410 8420 8421`. Feldlängen schließen Kopf und CRLF ein. Feld 8100 enthält die Gesamtlänge. Das Datum hat die Form TTMMJJJJ.

Die Referenz `1873:2026-03-03:152350:EKG01:MUSTER-A` bleibt bei einer Wertkorrektur gleich. Der Messwert steht mit Einheit als Text in `value`. Kein Gerätetransport, keine Stammdatensätze oder weiteren GDT-Versionen.

Der Rückgabewert `Finding` enthält `external`, `firstName`, `lastName`, `birthDate`, `date`, `reference`, `label` und `value`. Beide Daten sind ISO-Kalendertage. Maximale Eingabelänge 32.768 UTF-16-Codeeinheiten. Die Zuordnung zu einer Akte bleibt beim Aufrufer.

Ungültige Eingaben lösen Fehler aus. Eingaben und Fehler können sensible Angaben enthalten. Der Export `profile` bezeichnet den unterstützten Ausschnitt.

## Prüfstatus

`npm --prefix node_modules/@openhealth/gdt test` startet die mitgelieferten [Prüffälle](test.mjs). [Versionshistorie](CHANGELOG.md) · [Prüfläufe](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml) · [Beispieldaten](example.json)

Technische Eigenprüfung. Eine produktspezifische Zertifizierung ist gesondert zu klären. AGPL-3.0-only. Lizenz und TypeScript-Quellen liegen unter `dist/`.
