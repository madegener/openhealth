# Medizinische Schnittstellen für JavaScript und TypeScript

[![Paketprüfungen](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml/badge.svg?branch=main)](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml)

Jedes Paket funktioniert ohne OpenHealth-Server, Datenbank oder Anmeldung. Die Archive enthalten ESM, Typdeklarationen, Quelltext, AGPL-3.0-only, eine Anleitung, ein synthetisches Beispiel und ausführbare Tests. Alle Pakete sind experimentell. Ausschließlich synthetische Daten verwenden.

| Paket mit Anleitung und Beispiel | Teilprofil | Versionshistorie |
| --- | --- | --- |
| [@openhealth/bmp](bmp/) | Einzelnes XML-Element mit PZN und Dosierung nach BMP 2.8 | [Änderungen](bmp/CHANGELOG.md) |
| [@openhealth/gdt](gdt/) | Messung aus GDT 2.1, Satzart 6310 | [Änderungen](gdt/CHANGELOG.md) |
| [@openhealth/ldt](ldt/) | Zehn Felder eines Laborergebnisses nach LDT 3.2.18 | [Änderungen](ldt/CHANGELOG.md) |
| [@openhealth/kvdt](kvdt/) | KVDT 6.10, ADT-Feldausschnitt mit Leistungstagen und Gebührennummern | [Änderungen](kvdt/CHANGELOG.md) |
| [@openhealth/heilmittel](heilmittel/) | Regelprüfung einer Muster-13-Verordnung mit eigenem Katalog | [Änderungen](heilmittel/CHANGELOG.md) |
| [@openhealth/fhir](fhir/) | R4-Bundle mit Patient und finaler Observation | [Änderungen](fhir/CHANGELOG.md) |
| [@openhealth/dicom](dicom/) | Studienmetadaten als DICOM JSON | [Änderungen](dicom/CHANGELOG.md) |

## Ein Paket ausprobieren

Die [Entwicklerdokumentation](https://docs.openhealth.whatifthis.works/interfaces/) stellt die geprüften Archive beim Export bereit. Alternativ im Projektstamm mit Node.js 24 selbst erzeugen.

```sh
npm ci
npm run test:interfaces
```

In einem eigenen Projekt die gewünschte Datei aus `output/interfaces/` installieren. Die Installation benötigt nur die im Paket deklarierten Laufzeitabhängigkeiten. Die folgenden Befehle setzen eine lokale Kopie des Archivs voraus.

```sh
npm install ./openhealth-heilmittel-0.1.0.tgz
npm --prefix node_modules/@openhealth/heilmittel test
```

```js
import { checkOrder } from '@openhealth/heilmittel'
import sample from '@openhealth/heilmittel/example.json' with { type: 'json' }

const { order, catalog, state } = sample
const tooMany = { ...order, primary: [{ ...order.primary[0], qty: 7 }] }
const { blocked, messages } = checkOrder(tooMany, catalog, state)
console.log(blocked, messages.map(m => m.rule)) // true [ 'P3-11' ]
```

## Was der Prüfstatus aussagt

Der [CI-Lauf](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml) zeigt das Ergebnis je Paket und Commit, einschließlich Fehlern. Der vollständige lokale Lauf erzeugt `output/interfaces/status.json` mit Zeit, Version, Teilprofil, Prüffallzahl und SHA-256 je Archiv. Diese Momentaufnahme gehört ausschließlich zu den dort genannten Dateien. Die Dokumentation baut die Pakete vor dem Export neu und prüft die veröffentlichten Prüfsummen.

Die Tests verwenden erfundene Daten. Bei Heilmitteln prüfen sie ausgewählte Regeln aus der [Muster-13-Prüfmatrix](../docs/heilmittelverordnung-pruefmatrix.md). Die offizielle Prüfung des Produkts, die vollständigen KBV-Prüffälle und die Freigabe für einen Praxiseinsatz sind gesondert zu klären. Die Pakete enthalten keine amtlichen Kataloge.

## Zu einem Paket beitragen

1. Teilprofil und Grenze im README beschreiben. Einen kleinen synthetischen Erfolgsfall und eine konkrete Fehlerprobe in `test.mjs` ergänzen.
2. Den gemeinsamen Code in [shared/interfaces](../shared/interfaces/) oder für die Heilmittelregeln in [shared/hmv](../shared/hmv/) ändern. Das [Austauschlabor](../docs/austauschlabor.md) nutzt dieselben Parser. Zuordnung, Importfreigabe und Speicherung bleiben in der Anwendung.
3. Version in der jeweiligen `package.json` und Eintrag in `CHANGELOG.md` gemeinsam pflegen. Bei inkompatiblen Formaten auch die Profilkennung ändern. Beispiel und Installationsbefehl nachziehen.
4. Zum schnellen Test etwa `npm run test:interfaces -- gdt` ausführen. Archiv und Bericht des Einzellaufs liegen separat in `output/interfaces/gdt/`. Vor einer Freigabe alle Pakete prüfen. Die Tests installieren jedes npm-Archiv mit seinen deklarierten Abhängigkeiten aus der lokalen Installation in einem separaten Verzeichnis, führen README und Tests aus und prüfen den TypeScript-Import.

Die Pakete sind einzeln versioniert. Die OpenHealth-Anwendung bleibt privat im Sinne von npm. Für eine Veröffentlichung mit Berechtigung am npm-Scope das geprüfte Archiv und seine Versionsnummer kontrollieren, etwa mit `npm publish ./output/interfaces/openhealth-gdt-0.1.0.tgz --access public --dry-run`. Die CI veröffentlicht keine Pakete in der Registry.
