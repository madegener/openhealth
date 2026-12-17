# Designsystem der OpenHealth-App

Die Praxis-App und die öffentliche Demo verwenden dieselben UI-Komponenten.
[components.json](../components.json) wählt die shadcn-Variante `aria-nova`
mit React Aria und Lucide. Die angepassten Komponenten liegen unter
[web/src/components/ui](../web/src/components/ui). Die Website und die
Entwicklerdokumentation haben eigene Stylesheets.

## Komponenten ausprobieren

Die [Komponentengalerie](https://designsystem.openhealth.whatifthis.works/)
lädt die gleichen Komponenten wie die App. Mit `npm run design-system` öffnet
sich die lokale Vorschau auf Port 5176. Die Beispiele enthalten nur Testdaten.

| Aufgabe | Komponente | Beispiel in der App |
| --- | --- | --- |
| Suche mit Lupe | `SearchInput` | Patientensuche, Befehlspalette |
| Feste Auswahl mit nativen Optionen | `NativeSelect` | Terminart, Standort |
| Unabhängige Filter | `Checkbox` | Terminarten im Kalender |
| Genau eine aktive Ansicht | `ToggleGroup` | Tag, Woche, Monat |
| Dialog mit Fokus-Rückgabe | `Dialog` | Patienten- und Termindialog |
| Lokale Auswahl am Auslöser | `Popover` | Teamfilter, Benutzermenü |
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

## Ein bestehendes Formular umstellen

Die [Patienten- und Terminformulare](../web/src/Editors.tsx) zeigen die erste
Etappe. `Input` und `Textarea` geben die nativen Attribute und Refs weiter.
Bei Datums- und Zeitfeldern bleiben die Eingabeformate und die Werte in
`FormData` erhalten. Für die gemeinsamen Dialogaktionen gibt es weiterhin
`Actions` aus [common.tsx](../web/src/common.tsx).

```tsx
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

<label>Vorname<Input name="firstName" required maxLength={100}/></label>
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
Preflight bleibt ausgeschaltet. Die Basisklassen für ältere Bedienelemente greifen
weiterhin im eigenständigen Offline-Labor. Die Klassen `btn`, `primary`, `link` und
`icon` bleiben an den neuen Komponenten für mobile Ansichten und Modulstile erhalten.

## Nächste Komponenten

1. Im Projektstamm mit `npx shadcn@4.24.1 add <name> --dry-run --view` die
   vorgeschlagenen Dateien prüfen. Vorhandene Anpassungen an OpenHealth beibehalten.
2. Zuerst eine Ansicht umstellen. Bei Suchfeldern mit Vorschlägen die
   Tastaturauswahl prüfen, bei Dialogen den Rücksprung des Fokus.
3. Mit `npm run build` und `npm run build:demo` beide Varianten bauen.
   Die [Tastaturprobe](tastatur.md) mit Testdaten ausführen und die Ansicht
   bei 1360, 390 und 320 CSS-Pixeln mit dem vorherigen Stand vergleichen.
