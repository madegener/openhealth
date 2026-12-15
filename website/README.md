# OpenHealth-Website

Die deutschsprachige Projektseite ist ein eigenes Next.js-Projekt mit App Router, TypeScript und Tailwind CSS. Alle Befehle in diesem Verzeichnis ausführen. Die Website hat ein eigenes Lockfile und braucht weder Quellordner noch laufende Dienste der Anwendung.

## Lokal starten

Mit Node.js 24 und npm getestet.

```sh
npm ci
npm run dev
```

Die Vorschau läuft auf [127.0.0.1:3100](http://127.0.0.1:3100/).

## Prüfen und exportieren

```sh
npm run typecheck
npm run build
```

Next.js nutzt für den Produktionsbuild Webpack. Der statische Export liegt in `out/`. Diesen Ordner als Webroot mit Verzeichnisindex `index.html` ausliefern. Für eine lokale Kontrolle eignet sich beispielsweise `python3 -m http.server 3127 --bind 127.0.0.1 --directory out`. Ein Doppelklick auf die HTML-Datei löst die absoluten Pfade zu Schrift, Skripten und Bildern nicht auf.

Vor einer Veröffentlichung die Angaben zu Projektverantwortlichen, Kontakt und Hosting ergänzen. Der optionale Wert `OPENHEALTH_REPOSITORY_URL` ist die öffentliche HTTPS-Adresse des Projekts. Beim Build setzen, damit die Projekt- und Entwicklerseiten den Link anzeigen. Ohne Adresse bleibt die Verlinkung ausgeblendet. Die Website enthält kein Formular zum Übermitteln von Daten. Die Feedbackvorlage ist ein lokaler Markdown-Download.

Sobald die englische Dokumentation erreichbar ist, beim Export `OPENHEALTH_DOCS_URL=https://docs.openhealth.whatifthis.works/` setzen. Auf der Entwicklerseite erscheint dann der Link zur Dokumentation. Ohne diese Variable bleibt er ausgeblendet.

## Inhalte pflegen

- `content/stand.md` enthält den Entwicklungsstand. Der Markdown-Text wird beim Build gerendert.
- `content/tour.ts` definiert die Schritte. Die erste Koordinate des Markers ist der Abstand vom linken Rand in Prozent, die zweite der vom oberen Rand. Die Kennung bestimmt Bildname und URL-Fragment.
- `content/features.ts` ordnet die Beispiele, Aufnahmen und Roadmap-Verweise der Funktionsseite nach Aufgaben. Bei neuen Laborstufen das passende Beispiel ergänzen und die Version in `steps` eintragen. Die kleinere Auswahl der Startseite steht in `components/preview.tsx`. Die übrigen Texte liegen bei den jeweiligen Seiten unter `app/`.
- `public/screens/` enthält eigenständige Aufnahmen mit synthetischen Testfällen. Die sechs Bilder des Rundgangs stammen aus einer isolierten Physiotherapie-Probe. Die weiteren Aufnahmen stammen aus der OpenHealth-Testumgebung. Bei Aktualisierungen nur frei erfundene Daten verwenden und alle Bilddetails kontrollieren.
- `public/openhealth-sdk-7.0.0-alpha.1.zip` ist die unveränderte Offline-Werkstatt aus dem Projekt. Die Dateien `manifest.json` und `probe.json` unter `public/beispiele/` stammen aus `beispiele/sprachwerkstatt/`. Die `studio.json` wird über `studioFiles(checkStudio(studioProject()))` aus dem Projekt erzeugt. Bei einem SDK-Wechsel die zum Quellstand passende ZIP und die Beispiele gemeinsam aktualisieren. Das ZIP wird ausschließlich als Download angeboten.
- Für den Praxiswechsel die geprüfte Laborübung unter `public/openhealth-praxiswechsel-6.0.0-alpha.1.zip` ablegen. Diese eigenständige Übung bleibt auch nach dem Wechsel auf OpenHealth Home mit dem Stand 6.0 Alpha verlinkt. Die Ansichten unter `public/screens/portfolio-timeline.png`, `portfolio-preview.png` und `portfolio-receipts.png` ergänzen die Funktionsseite. Ohne Bilder verwendet die Seite kurze Tabellen zum Testfall. Nach Änderungen den Export und den Browsertest wiederholen.
- Für OpenHealth Home das geprüfte Paket aus `../output/OpenHealth-Home-7.0.0-alpha.1.zip` unverändert nach `public/openhealth-home-7.0.0-alpha.1.zip` kopieren. Für die Funktionsseite `home-week.png`, `home-preview.png` und `home-answer.png` aus `../output/playwright/` nach `public/screens/` übernehmen. Auf der Entwicklerseite erscheinen nur vorhandene Übungsdateien mit ihrer jeweiligen SHA-256-Prüfsumme. Die Offline-Übung in `unterlagen.html` und `testpraxis.html` verwendet öffentliche Beispielcodes und das Kennwort `Maja-Testmappe-7`. Für den Austausch über die Patienten-App ist eine getrennte Testinstallation mit eigener Einladung erforderlich.
- Logo, Schrift, Icons und Bilder sind lokal verfügbar. Das OpenHealth-Logo und die Lizenz wurden aus dem Projekt übernommen.

## Roadmap aktualisieren

Die [Roadmap](http://127.0.0.1:3100/roadmap/) zeigt den Entwicklungsstand und die Vorschläge bis 20.0. Die Suche läuft im Browser. Ohne JavaScript bleiben die Etappen, Prüffälle und der PDF-Download verfügbar. Einzelne Stufen lassen sich direkt verlinken, etwa über `/roadmap/#v1-8` oder `/roadmap/#v20-0`.

Im vollständigen OpenHealth-Projekt nach Änderungen an `../ROADMAP.md`, `../docs/roadmap-10-20.md`, `../docs/roadmap-stand.md` oder der Projektversion in `../package.json` aus diesem Verzeichnis ausführen:

```sh
npm run roadmap:sync
npm run roadmap:check
```

Die Kurztexte der Etappen stehen in `scripts/sync-roadmap.mjs`. Der Generator prüft die Versionsfolge, das Datenbankschema und die 43 Laborbeschreibungen. Er schreibt Stand, Meilensteine, Vorschläge und Prüffälle nach `content/roadmap.json`. Die Prüfung vergleicht diese Datei mit den Quellen, ohne etwas zu schreiben. Die erzeugte Datei gehört zur Website, damit der eigenständige Build ohne das übergeordnete Projekt funktioniert.

Nach dem Export prüft `npm run roadmap:browser` den Stand auf der Start- und Projektseite, alle sechs neuen Laborstufen, Versionssuche, mobile Direktlinks und die Lesbarkeit ohne JavaScript. Der Test öffnet die Beispiele auf der Funktionsseite, lädt ihre Bilder und prüft, ob jede umgesetzte Laborstufe verlinkt ist. Er verwendet nur Dateien aus `out/` und setzt lokales Playwright mit Chromium sowie `unzip` für die Prüfung des Übungspakets voraus. Für eine getrennte Testumgebung kann `PLAYWRIGHT_MODULE` auf das vorhandene Playwright-Modul zeigen.

Der PDF-Download enthält die Langfristplanung von 9.1 bis 20.0. Bei einer neuen Fassung `../output/pdf/OpenHealth-Roadmap-9.1-20.0.pdf` nach `public/openhealth-roadmap-9.1-20.0.pdf` kopieren. Anschließend die Website neu exportieren.

## Titelbild

Die Hintergrundillustration `public/landschaft.webp` wurde mit dem integrierten Imagegen-Werkzeug erzeugt und für die Auslieferung in WebP konvertiert. Der verwendete Prompt ist unten dokumentiert.

```text
Use case: illustration-story
Asset type: borderless full-bleed panoramic landscape background artwork for OpenHealth, a German community open-source project, 2:1 landscape.
Primary request: A luminous airy hand-painted summer landscape of the foothills of the Bavarian Alps. Gentle, soft rolling mint-green and fresh yellow-green hills with wild grasses, patches of little white daisies, a few dark teal fir trees framing both outer edges, and a tiny red-roofed alpine village tucked into the hillside at the left edge. Layered ridges of beautiful faded blue alpine mountains seen through soft morning haze beyond. A few small graceful dark swifts together in the sky in the left third. Optimistic, quiet, charming and spacious. Strong graphic composition.
Composition: oversized pale powder-blue open sky occupies top 60 percent of canvas, lightest in middle, with gorgeous billowing sunlit white cumulus clouds rising from the outer left and right edges. Keep center and top absolutely calm, light and airy. The hills sweep down from both sides in a shallow valley shape. First distant mountain ridges begin at around 42% down on outer edges, low in center. Keep the most charming details near the leftmost and rightmost 15% between 50 and 85 percent down. Center bottom will be covered by an overlay added later.
Style: very high quality hand-painted editorial gouache landscape, refined contemporary Japanese animation background painting, softly simplified shapes with delicate painterly brush detail and warm paper grain, natural sunlight. Sky blue, cloud white, muted cornflower blues, celadon, grass and pine greens. Fresh mid-morning light.
Constraints: art only. No UI, no lettering or text, no logo, no borders, no people, no dramatic peaks in middle, no central subject, no sunset, no harsh gradients, not a photograph.
```

## Mitmachbereich

Für „Gestalte OpenHealth mit.“ entstand `public/zukunftssee.webp` mit dem integrierten Imagegen-Werkzeug. Als Stilvorlage diente `public/landschaft.webp`. Das Panorama wurde für die Website in WebP konvertiert. Auf schmalen Bildschirmen zeigt der Abschnitt das gesamte Bild unter dem Text.

```text
Use case: illustration-story
Asset type: borderless panoramic background illustration for the community section of OpenHealth, very wide landscape format, 3:1 aspect ratio.
Reference: landschaft.webp is the style reference. Paint a companion panorama from another place in the same beautiful illustrated world. Preserve its delicate gouache brushwork, paper grain, natural proportions, clear luminous morning light, airy powder blue sky and rich sunlit greens. Change the scenery and composition.
Scene: A spectacular tranquil turquoise lake among the Bavarian foothills, a fresh spring meadow with tiny daisies at the near shore, clumps of dark firs and silver birch framing the outer corners. Across the lake successive ridgelines recede in translucent cornflower blue haze. Billowing white sunlit clouds far to the sides. Warm and optimistic. A little red-roofed village sits amongst trees on the right shore. On the left hillside, a small inviting near-future clinic of timber and glass with a gently curved planted roof and a short row of dark blue solar panels, nestled amongst trees. At the right a tiny sleek white electric train glides over a graceful slender low viaduct curving along the shore. In the blue sky over the left hillside, one small autonomous white quadcopter carrying a little medical parcel, with a tiny soft turquoise light. A very faint small constellation of just a few white pinpoints joined by fine gossamer lines, like a neural network behind the little drone, is the only abstract accent. Technological hints should be quiet discoveries in a gorgeous natural landscape. Nature fills 95 percent of the painting.
Composition: true extra-wide horizontal panorama for a shallow web banner. Keep the middle 44 percent of the canvas wide open, luminous, pale and low in detail for dark text added later. Distant hills dip very low in the center, uninterrupted sky above and silvery light reflecting on the lake below. Concentrate the interesting details in the left and right outer quarters at 40 to 75 percent down so they survive panoramic cropping. Wide shot, all buildings, drone and vehicles small in scale. Soft painterly detail throughout, sophisticated hand-painted animation background quality, fresh contemporary landscape painting.
Constraints: full bleed artwork only. No UI, no lettering or text, no legible signs, no logos, no borders, no people, no robots, no cyberpunk, no large icons or graphic overlays, no oversized network, no tech motif across the middle, no central subject, no harsh gradients, no photorealism.
```
