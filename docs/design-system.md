# Designsystem der OpenHealth-App

Die Praxis-App, die öffentliche Demo und die eigenständigen Offline-Ansichten
verwenden dieselben Bedienelemente.
[components.json](../components.json) wählt die shadcn-Variante `aria-nova`
mit React Aria und Lucide. Die angepassten Komponenten liegen unter
[web/src/components/ui](../web/src/components/ui). Die Website und die
Entwicklerdokumentation haben eigene Stylesheets.

## Komponenten ausprobieren

Die [Komponentengalerie](https://designsystem.openhealth.whatifthis.works/)
zeigt 41 Beispiele mit dem Quellcode der App. Mit `npm run design-system` öffnet
sich die lokale Vorschau auf Port 5176. Die Beispiele enthalten nur Testdaten.

| Aufgabe | Komponente | Beispiel in der App |
| --- | --- | --- |
| Aktionen und Ziele | `Button`, `LinkButton` | Dialoge, Downloads |
| Schalter und Filter | `Toggle`, `ButtonGroup` | Patientenakte, Aufgaben, Module |
| Beschriftete Eingabe | `FormField`, `Label`, `Input`, `Textarea` | Termin, Stammdaten |
| Formulare und Gruppen | `Form`, `FieldGroup`, `FieldSet`, `FormActions` | Buchung und Einstellungen |
| Native Formularwerte | `NativeCheckbox`, `Radio`, `FileInput` | Optionen, Versionsvergleich, Import |
| Datumsauswahl | `Calendar` | Monatsübersicht der Seitenleiste |
| Suche mit Lupe | `SearchInput` | Patientensuche, Befehlspalette |
| Feste Auswahl mit nativen Optionen | `NativeSelect` | Terminart, Standort |
| Unabhängige Filter | `Checkbox` | Terminarten im Kalender |
| Genau eine aktive Ansicht | `ToggleGroup` | Tag, Woche, Monat |
| Dialog mit Fokus-Rückgabe | `Dialog` | Patienten- und Termindialog |
| Lokale Auswahl am Auslöser | `Popover` | Teamfilter, Benutzermenü |
| Tastaturbefehle | `Command`, `Kbd` | Befehlspalette und Suchkürzel |
| Navigation | `Sidebar`, `Navigation`, `Pagination` | Hauptnavigation und Patientenliste |
| Zusammengehörige Inhalte | `Card`, `SectionHeader`, `Disclosure` | Akte, aufklappbare Protokolle |
| Listen und Tabellen | `Item`, `ItemGroup`, `Table` | Teamliste und Berechtigungsmatrix |
| Rückmeldung und Messwerte | `Toast`, `Progress`, `Meter`, `Spinner` | Speichern, Prüfschritte, Auslastung |
| Initialen neben dem Namen | `Avatar` | Patienten- und Teamliste |
| Status oder Kategorie | `Badge` | Terminart, Teamstatus |
| Fehler, leere Liste und Ladezustand | `Alert`, `Empty`, `Loading` | Patientenliste und Formulare |

Die React-Aria-Einzelauswahl verwendet die Rollen `radiogroup` und `radio`.
Das aktive Element trägt `aria-checked="true"`. Bei `Dialog` bleibt das native
`<dialog>` mit `showModal()`, Escape und dem bisherigen Fokusziel erhalten.
Bestehende Aufrufe von `Modal` und `ErrorBox` aus `common.tsx` bleiben gültig.

Für den Galerietest zuerst `npm run build:design-system` und anschließend
`node --test scripts/design-system-browser.mjs` ausführen. Wie bei den App-Tests
können `PLAYWRIGHT_MODULE` und `BROWSER_CHANNEL` gesetzt werden. Der Test
benötigt keine Datenbank.

## Formulare und Aktionen

Die [Patienten- und Terminformulare](../web/src/Editors.tsx) nutzen die gemeinsamen Komponenten. `Input` und `Textarea` geben die nativen Attribute und Refs weiter.
Bei Datums- und Zeitfeldern bleiben die Eingabeformate und die Werte in
`FormData` erhalten. Für die gemeinsamen Dialogaktionen gibt es weiterhin
`Actions` aus [common.tsx](../web/src/common.tsx).

```tsx
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/form-field'

<FormField label="Vorname" name="firstName" required maxLength={100}/>
<Button variant="outline" type="button" onPress={onClose}>Abbrechen</Button>
<Button type="submit" isDisabled={busy}>Speichern</Button>
```

| Bisherige Klasse | Komponente |
| --- | --- |
| `btn primary` | `<Button>` |
| `btn` | `<Button variant="outline">` |
| `icon` | `<Button variant="ghost" aria-label="…">` |
| `icon tiny` | `<Button variant="ghost" size="icon-xs" aria-label="…">` |
| `link` für eine Aktion | `<Button variant="link">` |
| `btn primary` auf einem Link | `<LinkButton href="…">` |

## Gestaltung beibehalten

Die gemeinsamen Farben, Radien und Höhen stehen in [styles.css](../web/src/styles.css).
[tailwind.css](../web/src/tailwind.css) bindet sie mit `@theme inline` an Tailwind 4.
Der Präfix `tw:` trennt Utilities wie `tw:h-button` von bestehenden Klassen.
Preflight bleibt ausgeschaltet. Das eigenständige Offline-Labor bettet die
gleichen Tailwind-Utilities und Schriftdateien lokal ein. Die Klassen `btn`, `primary`, `link` und
`icon` bleiben an den neuen Komponenten für mobile Ansichten und Modulstile erhalten.

Die herunterladbaren [Offline-Ansichten](../web/portfolio) verwenden für
Aktionen ohne das blaue App-Design `Button` und `Toggle` mit `variant="plain"`.
Sie behalten ihre lokalen Farben, Schriftgrößen und Druckregeln. Der
[HTML-Build](../web/portfolio/build.ts) bettet nur die für die jeweilige Ansicht
benötigten Stylesheets ein. Neue gemeinsame Abhängigkeiten auch in den
[Quellpaketen](../scripts/reader-ui.mjs) berücksichtigen.

## Galerie erweitern

Für ein neues Beispiel eine gleichnamige TSX-Datei unter
[examples/ui](../web/design-system/examples/ui) mit einem Default-Export anlegen.
In [patterns.ts](../web/design-system/patterns.ts) Gruppe, Symbol und Beschreibung
ergänzen. Vorschau und Kopierfunktion verwenden dieselbe Datei. Im
[Galerietest](../scripts/design-system-browser.mjs) die Anzahl und die
Tastaturprüfung ergänzen.

## Änderungen prüfen

1. Im Projektstamm mit `npx shadcn@4.24.1 add <name> --dry-run --view` die
   vorgeschlagenen Dateien prüfen. Vorhandene Anpassungen an OpenHealth beibehalten.
2. Zuerst eine Ansicht umstellen. Bei Suchfeldern mit Vorschlägen die
   Tastaturauswahl prüfen, bei Dialogen den Rücksprung des Fokus.
3. Mit `node --import tsx --test web/design-system.test.ts` nach direkt
   eingebauten HTML-Bedienelementen und klickbaren Ersatzflächen suchen.
   Der Test prüft JSX in `web/src` und `web/portfolio` außerhalb der UI-Bibliothek.
4. Mit `npm run build` und `npm run build:demo` beide Varianten bauen.
   Die [Tastaturprobe](tastatur.md) mit Testdaten ausführen und die Ansicht
   bei 1360, 390 und 320 CSS-Pixeln mit dem vorherigen Stand vergleichen.
