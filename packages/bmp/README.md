# @openhealth/bmp

BMP 2.8 · XML für einen PZN-Eintrag mit Dosierung. Nur synthetische Testdaten verwenden.

## Ausprobieren

Das geprüfte Archiv aus der [Paketübersicht](https://docs.openhealth.whatifthis.works/interfaces/) herunterladen. In einem Node.js-Projekt ab 22.12 installieren und das Beispiel als `probe.mjs` ausführen.

```sh
npm install ./openhealth-bmp-0.1.0.tgz
node probe.mjs
```

```js
import { encodeMedication } from '@openhealth/bmp'
import example from '@openhealth/bmp/example.json' with { type: 'json' }

console.log(encodeMedication(example.medication))
```

## Umfang und Grenzen

Ein einzelnes XML-Element `M` für einen Abschnitt des Bundeseinheitlichen Medikationsplans. Der Test ergibt `<M p="1" m="1" v="2" dud="Test"/>`. Die erfundene Nummer und die Mengen dienen ausschließlich der Formatprüfung.

`medicationSchema` erwartet acht PZN-Ziffern ohne den Nullwert. Der Export entfernt führende Nullen. `dosage` enthält entweder `text` oder eine Freitexteinheit `unit` und mindestens eine Menge von 1 bis 99 für `morning`, `noon`, `evening` oder `night`. Texte sind im Teilprofil auf 12 druckbare ASCII-Zeichen oder deutsche Umlaute und ß begrenzt. Der Export maskiert XML-Sonderzeichen.

Grundlage ist [Anlage 3, BMP 2.8, Felder 4.0, 4.5 und 4.6](https://www.kbv.de/documents/infothek/rechtsquellen/weitere-vertraege/praxen/medikationsplan/medikationsplan-anlage-3.pdf#page=55). Es fehlen vollständiger Plan, Barcode, XSD-Prüfung, PZN-Prüfziffer, Arzneimitteldatenbank und medizinische Bewertung.

Ungültige Eingaben lösen Fehler aus. Eingaben und Fehler können sensible Angaben enthalten. Der Export `profile` bezeichnet den unterstützten Ausschnitt.

## Prüfstatus

`npm --prefix node_modules/@openhealth/bmp test` startet die mitgelieferten [Prüffälle](test.mjs). [Versionshistorie](CHANGELOG.md) · [Prüfläufe](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml) · [Beispieldaten](example.json)

Technische Eigenprüfung. Eine produktspezifische Zertifizierung ist gesondert zu klären. AGPL-3.0-only. Lizenz und TypeScript-Quellen liegen unter `dist/`.
