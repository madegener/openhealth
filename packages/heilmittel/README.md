# @openhealth/heilmittel

Muster 13 · Verordnungen mit eigenem Katalog und Verlauf prüfen. Nur synthetische Testdaten verwenden.

## Ausprobieren

Das geprüfte Archiv aus der [Paketübersicht](https://docs.openhealth.whatifthis.works/interfaces/) herunterladen. In einem Node.js-Projekt ab 22.12 installieren und das Beispiel als `probe.mjs` ausführen.

```sh
npm install ./openhealth-heilmittel-0.1.0.tgz
node probe.mjs
```

```js
import { checkOrder } from '@openhealth/heilmittel'
import example from '@openhealth/heilmittel/example.json' with { type: 'json' }

console.log(checkOrder(example.order, example.catalog, example.state).messages)
```

## Umfang und Grenzen

Die Anwendung und das Paket nutzen dieselben Muster-13-Regeln. `checkOrder` prüft zuerst die Struktur der Verordnung mit `orderSchema`. Katalog und Verlauf sind vertrauenswürdige, vom Aufrufer geprüfte Eingaben vom Typ `Catalog` und `RecordState`. Das Beispiel enthält einen erfundenen Miniaturkatalog und gibt eine leere Meldungsliste zurück.

`messages` enthält Regelkennung, Feld, Text und Stufe. Bei `block` oder `correct` ist `blocked` wahr. Warnungen und Hinweise bleiben einzeln auszuwerten. `correct(order, result)` erzeugt einen Mengenvorschlag, der erneut geprüft werden muss. `receipt` kann personenbezogene Eingaben enthalten.

Die Tests greifen P2-01, P3-09, P3-11, P3-13 und P3-16 auf. Die [OpenHealth-Prüfmatrix](https://github.com/whatifthisworks/openhealth/blob/main/docs/heilmittelverordnung-pruefmatrix.md) ordnet die weitergehenden Prüfaufgaben dem [KBV-Katalog](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/EXT_ITA_VGEX_Anforderungskatalog_Heilmittel.pdf) zu. Amtliche Stammdaten, Formularausdruck und die vollständige Durchführung des KBV-Prüfpakets gehören nicht zu diesem Paket.

Ungültige Eingaben lösen Fehler aus. Eingaben und Fehler können sensible Angaben enthalten. Der Export `profile` bezeichnet den unterstützten Ausschnitt.

## Prüfstatus

`npm --prefix node_modules/@openhealth/heilmittel test` startet die mitgelieferten [Prüffälle](test.mjs). [Versionshistorie](CHANGELOG.md) · [Prüfläufe](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml) · [Beispieldaten](example.json)

Technische Eigenprüfung. Eine produktspezifische Zertifizierung ist gesondert zu klären. AGPL-3.0-only. Lizenz und TypeScript-Quellen liegen unter `dist/`.
