# @openhealth/kvdt

KVDT 6.10 · ADT-Feldausschnitt mit Leistungstagen und Gebührennummern. Nur synthetische Testdaten verwenden.

## Ausprobieren

Das geprüfte Archiv aus der [Paketübersicht](https://docs.openhealth.whatifthis.works/interfaces/) herunterladen. In einem Node.js-Projekt ab 22.12 installieren und das Beispiel als `probe.mjs` ausführen.

```sh
npm install ./openhealth-kvdt-0.1.0.tgz
node probe.mjs
```

```js
import { encodeFragment, parseFragment } from '@openhealth/kvdt'
import example from '@openhealth/kvdt/example.json' with { type: 'json' }

console.log(parseFragment(encodeFragment(example.fragment)))
```

## Umfang und Grenzen

Der synthetische ADT-Ausschnitt umfasst genau Satzart `0101` (8000), Patientennummer (3000), aufsteigende Leistungstage (5000) und mindestens eine fünfstellige Gebührennummer (5001) je Tag. Mehrere Nummern desselben Tages behalten ihre Reihenfolge. Die Beispielnummern sind frei erfunden.

`fragmentSchema` prüft das Objekt mit `patientId` und `days`. Jeder Tag enthält `date` im Format JJJJ-MM-TT sowie `fees` als Zeichenketten. `encodeFragment` schreibt ASCII mit CRLF und JJJJMMTT. `parseFragment` prüft Feldlängen und Reihenfolge. Maximal 32.768 Bytes.

Grundlage ist die [KVDT-Datensatzbeschreibung 6.10, Abschnitte 1.5 und 1.6](https://update.kbv.de/ita-update/Abrechnung/KBV_ITA_VGEX_Datensatzbeschreibung_KVDT.pdf#page=12). Weitere Pflichtfelder, EBM-, Quartals- und KV-Regeln sowie Verschlüsselung und Versand fehlen. Keine Abrechnungsdatei zur Einreichung.

Ungültige Eingaben lösen Fehler aus. Eingaben und Fehler können sensible Angaben enthalten. Der Export `profile` bezeichnet den unterstützten Ausschnitt.

## Prüfstatus

`npm --prefix node_modules/@openhealth/kvdt test` startet die mitgelieferten [Prüffälle](test.mjs). [Versionshistorie](CHANGELOG.md) · [Prüfläufe](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml) · [Beispieldaten](example.json)

Technische Eigenprüfung. Eine produktspezifische Zertifizierung ist gesondert zu klären. AGPL-3.0-only. Lizenz und TypeScript-Quellen liegen unter `dist/`.
