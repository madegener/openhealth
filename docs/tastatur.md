# Tastatur und Vergrößerung

## Orientierung am Arbeitsplatz

Nach der Anmeldung führt die erste Tabulatortaste zum Link **Zum Hauptinhalt**. Mit **Eingabe** überspringt man die Seitenleiste. Die nächste Tabulatortaste erreicht **Seitenleiste umschalten**. Der blaue Rahmen zeigt das fokussierte Bedienelement.

| Ziel | Tasten |
| --- | --- |
| Vorwärts oder zurück zum nächsten Bedienelement | **Tab** oder **Umschalt + Tab** |
| Innerhalb der Hauptnavigation wechseln | **↑** und **↓**, **Pos1** und **Ende** für das erste und letzte Ziel |
| Markierten Bereich öffnen | **Eingabe** |
| Patienten oder Aktionen suchen | **Strg + K**, am Mac auch **⌘ + K**. Suchtext eingeben, mit **↑** und **↓** auswählen und mit **Eingabe** öffnen |
| Dialog oder Menü verlassen | **Esc**. Bei mehreren Ebenen zuerst das innere Menü schließen |

Bei schmaler Ansicht öffnet die Schaltfläche **Seitenleiste umschalten** eine eigene Navigationsebene. Der Fokus beginnt beim aktuellen Bereich. Beim Schließen mit **Esc** kehrt er zur Schaltfläche zurück. Nach einem Bereichswechsel beginnt die Tastaturbedienung im Hauptinhalt. Das Benutzermenü lässt sich mit **Eingabe** öffnen. Bei geöffneter schmaler Seitenleiste gelangt man auch rückwärts vom Schließen-Knopf mit **Umschalt + Tab** dorthin.

Im Dialog bleibt die Tab-Reihenfolge zwischen erstem und letztem erreichbarem Element. **Esc** schließt einen abbrechbaren Dialog und führt zur aufrufenden Schaltfläche zurück. Während eines Speichervorgangs kann das Schließen vorübergehend gesperrt sein. Bei einem Wechsel auf eine neue Seite oder wenn der Auslöser entfällt, kann der Fokus stattdessen zum Hauptinhalt wechseln.

## Vergrößerung prüfen

Im Browser die Ansicht vergrößern und die Fensterbreite verringern. Auf schmalen Flächen stehen Werkzeugleisten und Formularfelder untereinander. Bei niedrigen Fenstern nach unten blättern. Das Zeitraster der Wochenansicht lässt sich innerhalb des Kalenders horizontal verschieben. Für eine einzelne Spalte **Tag** auswählen.

## Browserprobe mit Testdaten

In einer getrennten Entwicklungsinstallation mit installierten Abhängigkeiten, gesetzter `TEST_DATABASE_URL` für die Testdatenbank und verfügbarem Playwright mit Chromium ausführen. Für einen extern installierten Browser können wie bei den übrigen Browserproben `PLAYWRIGHT_MODULE` und `BROWSER_CHANNEL` gesetzt werden.

```sh
npm run build
node --import tsx --test scripts/accessibility-browser.mjs
```

Der Test legt eine fiktive Person und eine Testsitzung direkt über die Testumgebung an. Alle anschließenden UI-Schritte verwenden ausschließlich Tastendrücke. Bei 1280 × 840 CSS-Pixeln prüft er den Sprung zum Inhalt, die Auswahl in der Befehlspalette, den Übergang in einen Dialog sowie Fokusumlauf und Rückkehr. Bei 320 × 480 CSS-Pixeln folgen die eingeblendete Navigation, verschachteltes Schließen mit **Esc**, die Patientenliste, der Stammdatendialog, eine gespeicherte Namensänderung und die Rückkehr zum Kalender.

Die Probe kontrolliert, ob der Fokus im sichtbaren Fenster liegt und die geprüften Container ohne seitlichen Überlauf auskommen. Screenshots liegen in `output/playwright/tastatur-*.png`. Die reduzierte Fensterbreite prüft das Umbrechen der Oberfläche. Echten Browserzoom, individuelle Schriftvergrößerung, verschiedene Screenreader, die Keycloak-Anmeldung und die übrigen Fachabläufe separat mit Nutzenden erproben. Eine vollständige Prüfung der Barrierefreiheit steht noch aus.
