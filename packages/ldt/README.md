# @openhealth/ldt

LDT 3.2.18 · Zehn Felder eines Laborergebnisses. Nur synthetische Testdaten verwenden.

## Ausprobieren

Das geprüfte Archiv aus der [Paketübersicht](https://docs.openhealth.whatifthis.works/interfaces/) herunterladen. In einem Node.js-Projekt ab 22.12 installieren und das Beispiel als `probe.mjs` ausführen.

```sh
npm install ./openhealth-ldt-0.1.0.tgz
node probe.mjs
```

```js
import { parseResult } from '@openhealth/ldt'
import example from '@openhealth/ldt/example.json' with { type: 'json' }

console.log(parseResult(example.payload))
```

## Umfang und Grenzen

Liest einen projektspezifischen Ausschnitt nach der [LDT-Satzbeschreibung 3.2.18](https://update.kbv.de/ita-update/Vorquartale/ita_update_2025_Q2/Labor/Labordatenkommunikation/EXT_ITA_VGEX_LDT%203_2_18_Gesamtdokument.pdf#page=69). Erwartet ASCII, CRLF und die Feldfolge `3000 3101 3102 3103 8311 8302 8410 8411 8420 8421`. Feldlängen schließen Kopf und CRLF ein. Das Datum hat die Form JJJJMMTT.

Die Referenz `L-176:LAB-X` kombiniert Auftrag und Messgröße. `value` enthält Ergebnis und Einheit im Originaltext. Keine LDT-Dateiköpfe, Objektstruktur, Mehrfachbefunde oder Laboranbindung.

Der Rückgabewert `Finding` enthält `external`, `firstName`, `lastName`, `birthDate`, `date`, `reference`, `label` und `value`. Beide Daten sind ISO-Kalendertage. Maximale Eingabelänge 32.768 UTF-16-Codeeinheiten. Die Zuordnung zu einer Akte bleibt beim Aufrufer.

Ungültige Eingaben lösen Fehler aus. Eingaben und Fehler können sensible Angaben enthalten. Der Export `profile` bezeichnet den unterstützten Ausschnitt.

## Prüfstatus

`npm --prefix node_modules/@openhealth/ldt test` startet die mitgelieferten [Prüffälle](test.mjs). [Versionshistorie](CHANGELOG.md) · [Prüfläufe](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml) · [Beispieldaten](example.json)

Technische Eigenprüfung. Eine produktspezifische Zertifizierung ist gesondert zu klären. AGPL-3.0-only. Lizenz und TypeScript-Quellen liegen unter `dist/`.
