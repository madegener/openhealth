# OpenHealth-Website

Die deutschsprachige Projektseite ist ein eigenes Next.js-Projekt mit App Router, TypeScript und Tailwind CSS. Alle Befehle in diesem Verzeichnis ausführen. Die Website hat ein eigenes Lockfile und braucht weder Quellordner noch laufende Dienste der Anwendung.

## Lokal starten

Mit Node.js 24 und npm getestet.

```sh
npm ci
npm run dev
```

Die Vorschau läuft auf [127.0.0.1:3100](http://127.0.0.1:3100/).

Um die Gastdemo zusammen mit der Website zu prüfen, im Hauptverzeichnis
`npm run demo:public` starten. In einem zweiten Terminal im Verzeichnis
`website` die Vorschau mit `OPENHEALTH_DEMO_URL=http://127.0.0.1:5175/ npm run dev`
öffnen. Die lokale Adresse gilt nur im Entwicklungsmodus.

## Projektumfrage

Die Auswahl der Perspektiven ist freiwillig. Wer „Praxis oder Praxisteam“ wählt, sieht die Fragen zu Praxissoftware, Wechsel und Kosten. „Softwareentwicklung oder IT“ ergänzt eine Frage zum Einstieg in die Entwicklung. Mehrere Perspektiven sind möglich. Wünsche, Mitarbeit, Tests und Genossenschaft stehen allen offen. Die Auswertung zählt ältere Antworten bei den Praxisfragen mit und berücksichtigt bei den neuen Fragen nur Teilnahmen seit der Erweiterung.

Die [Umfrage](http://127.0.0.1:3100/umfrage/) läuft im selben Next.js-Prozess wie die Website. `npm run dev` genügt. Die Route `POST /api/umfrage/` prüft die Eingaben und speichert sie in SQLite. Der Browser erhält einen Bestätigungscode. Die GET-Anfrage liefert nur die Protokollversion. Antworten und Kontaktadressen sind über die öffentliche API nicht abrufbar. Die Website verschickt keine E-Mails.

Next.js legt beim Start `website/.data/umfrage.sqlite` an. Das Verzeichnis liegt außerhalb von `public/` und `.next/`. Git und der Docker-Build schließen es aus. Lokal ausschließlich erfundene Daten verwenden. `npm run survey:test` nutzt eine eigene temporäre Datenbank.

### Dauerhafte Speicherung im Betrieb

In [Dokploy](../deploy/README.md#umfrage) bindet das Compose-Projekt das Volume `survey-data` unter `/var/lib/openhealth-survey` ein. Bei direktem Betrieb mit Node.js 24 vor dem Start `OPENHEALTH_SURVEY_DIR` auf ein privates, dauerhaftes Verzeichnis außerhalb des Checkouts setzen. Das Dienstkonto braucht Schreibrechte. Nur eine Website-Instanz mit lokalem SQLite-Speicher betreiben. Die Datei ist nicht selbst verschlüsselt.

```sh
export OPENHEALTH_SITE_URL=https://openhealth.whatifthis.works
export OPENHEALTH_SURVEY_DIR=/var/lib/openhealth-survey
npm run build
npm start
```

Der HTTPS-Proxy muss den Origin-Header erhalten. Eingaben nicht protokollieren. Anfragen pro IP am Proxy begrenzen. Vor Veröffentlichung einen Testeintrag mit erfundenen Angaben prüfen und wieder entfernen.

### Adminbereich

Für den [lokalen Adminbereich](http://127.0.0.1:3100/admin/umfrage/) ein eigenes zufälliges Passwort mit mindestens 16 Zeichen als `OPENHEALTH_SURVEY_ADMIN_PASSWORD` in `website/.env.local` hinterlegen. Die Datei nur für das eigene Konto lesbar machen. Next.js nach Änderungen neu starten. Ohne gültiges Passwort ist der Zugang gesperrt. Die öffentliche Umfrage läuft weiter.

Für Dokploy ein separates Passwort als [Laufzeitvariable im Compose-Projekt](../deploy/README.md#umfrage) setzen. Nach dem Wechsel des Passworts und Neustart sind bisherige Sitzungen ungültig. Eine Anmeldung gilt maximal eine Stunde. Auf gemeinsam genutzten Geräten nach der Auswertung abmelden und heruntergeladene Dateien entfernen.

- Die Statistik zählt alle aktiven Antworten einschließlich unbeantworteter Einzelfragen. Bei den Funktionen sind Mehrfachnennungen möglich. Gründung und Beitritt fassen die beiden entsprechenden unverbindlichen Interessenbekundungen zusammen.
- Die Kontaktliste zeigt nur freigegebene Adressen. Bei mehrfacher Freigabe derselben Adresse zählt die neueste. Der CSV-Export der Kontakte übernimmt den Filter über alle Seiten.
- Die Antwortansicht zeigt die einzelnen Fragebögen. Der CSV-Export der Antworten enthält alle aktiven Antworten ohne das E-Mail-Feld. Freitexte können trotzdem personenbezogene Angaben enthalten.

Beide CSV-Dateien verwenden UTF-8 und Semikolon als Trennzeichen. Felder mit möglichem Formelanfang erhalten ein führendes Apostroph. Exporte vertraulich behandeln und bei einem Widerruf sowie nach dem Ende der Auswertung auch lokale Kopien löschen.

### Antworten auswerten

Bei direktem Node-Betrieb mit installiertem SQLite-CLI als Dienstkonto in einer privaten Sitzung ausführen. Für Docker siehe [Auswertung im Container](../deploy/README.md#umfrage). Die erste Abfrage zählt die Rückmeldungen zur Genossenschaft. Die zweite zeigt nur ausdrücklich erlaubte Kontakte. Die dritte liefert alle Antworten einschließlich Freitext, ohne das separate Adressfeld.

```sh
sqlite3 -readonly -header -column "$OPENHEALTH_SURVEY_DIR/umfrage.sqlite" <<'SQL'
SELECT coalesce(nullif(json_extract(answers, '$.cooperative'), ''), 'Keine Angabe') AS Haltung, count(*) AS Anzahl FROM responses GROUP BY 1;
SELECT json_extract(answers, '$.email') AS Kontakt, json_extract(answers, '$.testing') AS Test, json_extract(answers, '$.cooperative') AS Genossenschaft FROM responses WHERE json_extract(answers, '$.contact') = 1;
SELECT json_remove(answers, '$.email') AS Antworten FROM responses;
SQL
```

Bei Widerruf über den Bestätigungscode (`receipt`) oder die Adresse zuordnen. Bei reinem Kontaktwiderruf Adresse entfernen und `contact` auf false setzen. Bei vollständigem Widerruf den Datensatz löschen. Nach Abschluss der Auswertung und Kontaktaufnahme die Daten löschen. Next.js entfernt 180 Tage alte Einträge beim Start und stündlich. Bei Stilllegung, in Sicherungen und Auszügen die Löschung separat sicherstellen. Vor Veröffentlichung die Frist und die Angaben zum Betrieb mit der Datenschutzerklärung abgleichen.

## Prüfen und bauen

```sh
npm run typecheck
npm run build
npm run social:check
npm run survey:test
```

Next.js nutzt für den Produktionsbuild Webpack. Mit `npm start` läuft die Website einschließlich der Umfrage als Node-Server. Die öffentlichen Seiten werden beim Build vorgerendert. Ein statischer Webroot allein reicht für die API nicht aus.

Impressum und Datenschutzerklärung stehen in `app/impressum/page.tsx` und `app/datenschutz/page.tsx`. Beide sind im Footer verlinkt und verwenden die Kontaktdaten aus `components/project-contact.tsx`.

Auf der Startseite und im Footer öffnet „Online-Demo“ die Fachbereichsauswahl. Die [schreibgeschützte Online-Demo](https://demo.openhealth.whatifthis.works/) liest den URL-Parameter `fachbereich` mit den Werten `physiotherapie`, `psychotherapie` und `hausarztpraxis`. Der Direktlink auf der Entwicklerseite startet wie jeder Aufruf ohne gültige Auswahl in der Physiotherapie. Der Fachbereich lässt sich auch in der Demo wechseln.

Jeder Fachbereich enthält zehn fiktive Behandlungsverläufe mit je zwei PDF-Dokumenten und 20 weitere Ersttermine mit Aufnahmebogen. „Beispieldokumente“ öffnet die erste Akte direkt im Reiter „Dokumente“. Die Inhalte stehen in `web/src/demo-cases.ts` und `web/src/demo-intakes.ts` im Hauptprojekt. Suche und PDF-Erzeugung laufen lokal im Browser.

Eine HTTPS-Adresse in `OPENHEALTH_DEMO_URL` ersetzt beim Build das Standardziel. Die Gastdemo bleibt ein eigenständiger statischer Build. Zuerst die Demo mit `npm run build:demo` im Hauptverzeichnis bauen und `dist/public-demo/` ausliefern, anschließend die Website neu bauen. Die Demo muss ohne Konto funktionieren und darf keine Eingaben speichern.

Die Datenschutzangaben beschreiben den Betrieb der Projektseite, der Dokumentation und der Online-Demo. Vor der Veröffentlichung insbesondere die tatsächlichen Löschabläufe für Protokolle, Sicherungen und E-Mails sowie mögliche Postfachweiterleitungen abgleichen. Die Datenschutzerklärung ändert keine Servereinstellungen.

Der GitHub-Link im Header führt standardmäßig zu [whatifthisworks/openhealth](https://github.com/whatifthisworks/openhealth). Eine beim Build gesetzte GitHub-Adresse in `OPENHEALTH_REPOSITORY_URL` ersetzt dieses Ziel. Die zusätzlichen Repository-Links auf der Projekt- und Entwicklerseite erscheinen, wenn die Variable eine HTTPS-Adresse enthält.

Die Entwicklerseite verlinkt auf die [englische Dokumentation](https://docs.openhealth.whatifthis.works/), die API-Referenz und einzelne Anleitungen. Eine beim Build gesetzte HTTPS-Basisadresse in `OPENHEALTH_DOCS_URL` ersetzt das Standardziel für alle Doku-Links.

## Linkvorschauen

Die öffentlichen Seiten verwenden `pageMetadata` aus `content/social.ts` für Seitentitel, Beschreibung, kanonische URL, Open Graph und X. Die Links zeigen auf `https://openhealth.whatifthis.works/`. Für eine andere Domain beim Build und bei der Prüfung `OPENHEALTH_SITE_URL` auf deren vollständige Adresse setzen.

Die JPEGs in `public/og/` sind Teil der Website. Der Build braucht dafür keinen Browser. Nach Änderungen an den Bildtexten in `content/cards.mjs`, den Screenshots oder den Vorlagen in `scripts/social-images.mjs` die Bilder mit `npm run social:images` neu erzeugen. Das Skript nutzt wie der Roadmap-Test Playwright mit Chromium und unterstützt `PLAYWRIGHT_MODULE` und `BROWSER_CHANNEL=chrome`. Danach erneut bauen und `npm run social:check` ausführen. Die Prüfung kontrolliert die HTML-Metadaten und die Bilddateien in `.next/server/app/` und die Bilder in `public/og/`.

## Inhalte pflegen

- `content/stand.md` enthält den Entwicklungsstand. Der Markdown-Text wird beim Build gerendert.
- `content/comparison.ts` enthält die Produkte und Merkmale für `/vergleich/`. Bei einer Aktualisierung auch die Quellen und das Prüfdatum in `app/vergleich/page.tsx` abgleichen. Die OpenHealth-Version bezieht sich auf diesen Stichtag.
- `content/tour.ts` definiert die Schritte. Die erste Koordinate des Markers ist der Abstand vom linken Rand in Prozent, die zweite der vom oberen Rand. Die Kennung bestimmt Bildname und URL-Fragment.
- `content/features.ts` ordnet die Beispiele, Aufnahmen und Roadmap-Verweise der Funktionsseite nach Aufgaben. Bei neuen Laborstufen das passende Beispiel ergänzen und die Version in `steps` eintragen. Die kleinere Auswahl der Startseite steht in `components/preview.tsx`. Die übrigen Texte liegen bei den jeweiligen Seiten unter `app/`.
- `public/screens/` enthält eigenständige Aufnahmen mit synthetischen Testfällen. Die sechs Bilder des Rundgangs stammen aus einer isolierten Physiotherapie-Probe. Die weiteren Aufnahmen stammen aus der OpenHealth-Testumgebung. Bei Aktualisierungen nur frei erfundene Daten verwenden und alle Bilddetails kontrollieren.
- `public/openhealth-sdk-10.0.0-alpha.1.zip` ist die unveränderte Offline-Werkstatt aus dem Projekt. Die Dateien `manifest.json` und `probe.json` unter `public/beispiele/` stammen aus `beispiele/sprachwerkstatt/`. Die `studio.json` wird über `studioFiles(checkStudio(studioProject()))` aus dem Projekt erzeugt. Bei einem SDK-Wechsel die zum Quellstand passende ZIP und die Beispiele gemeinsam aktualisieren. Bisherige SDKs bleiben unter ihrem jeweiligen Dateinamen verfügbar. Das ZIP wird ausschließlich als Download angeboten.
- Für den Praxiswechsel die geprüfte Laborübung unter `public/openhealth-praxiswechsel-6.0.0-alpha.1.zip` ablegen. Diese eigenständige Übung bleibt auch nach dem Wechsel auf OpenHealth Home mit dem Stand 6.0 Alpha verlinkt. Die Ansichten unter `public/screens/portfolio-timeline.png`, `portfolio-preview.png` und `portfolio-receipts.png` ergänzen die Funktionsseite. Ohne Bilder verwendet die Seite kurze Tabellen zum Testfall. Nach Änderungen den Export und den Browsertest wiederholen.
- Für OpenHealth Home das geprüfte Paket aus `../output/OpenHealth-Home-7.0.0-alpha.1.zip` unverändert nach `public/openhealth-home-7.0.0-alpha.1.zip` kopieren. Für die Funktionsseite `home-week.png`, `home-preview.png` und `home-answer.png` aus `../output/playwright/` nach `public/screens/` übernehmen. Auf der Entwicklerseite erscheinen nur vorhandene Übungsdateien mit ihrer jeweiligen SHA-256-Prüfsumme. Die Offline-Übung in `unterlagen.html` und `testpraxis.html` verwendet öffentliche Beispielcodes und das Kennwort `Maja-Testmappe-7`. Für den Austausch über die Patienten-App ist eine getrennte Testinstallation mit eigener Einladung erforderlich.
- Für den Haushalt das geprüfte Paket aus `../output/OpenHealth-Haushalt-8.0.0-alpha.1.zip` unverändert nach `public/openhealth-haushalt-8.0.0-alpha.1.zip` kopieren. Die drei Browserbilder `haushalt-termin.png`, `haushalt-regel.png` und `haushalt-anzeige.png` mit einem deutschsprachigen Browser erzeugen und nach `public/screens/` übernehmen. Die Übung mit dem öffentlichen Kennwort `Maja-Testmappe-8` braucht keinen laufenden Dienst. Der optionale Test mit Home Assistant ist getrennt in `../docs/haussteuerung.md` beschrieben. Den Link zur bisherigen Übung für 7.0 Alpha beibehalten.
- Für die Entlassung das geprüfte Paket aus `../output/OpenHealth-Entlassung-9.0.0-alpha.1.zip` unverändert unter `public/openhealth-entlassung-9.0.0-alpha.1.zip` ablegen. Die separate Haushaltsübung 8.0 bleibt erhalten. Die vier Aufnahmen `entlassung-klinik.png`, `entlassung-labor.png`, `entlassung-uebersicht.png` und `entlassung-notfall.png` aus `../output/playwright/` nach `public/screens/` übernehmen. Die beiden HTML-Dateien dieser Übung lokal testen. Der Ablauf steht in `../docs/entlassung.md`.
- Für die Landesmodule das getestete Paket aus `../output/OpenHealth-Landesmodule-10.0.0-alpha.1.zip` unverändert unter `public/openhealth-landesmodule-10.0.0-alpha.1.zip` ablegen. Die Aufnahmen `landesmodule-serie.png`, `landesmodule-vergleich.png` und `landesmodule-wechsel.png` aus `../output/playwright/` nach `public/screens/` übernehmen. Die getrennte Entlassungsübung bleibt auf 9.0. Das neue SDK enthält sechs Beispieldateien unter `beispiele/country/` und das Schema `modules/country.schema.json`.
- Logo, Schrift, Icons und Bilder sind lokal verfügbar. Das OpenHealth-Logo und die Lizenz wurden aus dem Projekt übernommen.

## Roadmap aktualisieren

Die [Roadmap](http://127.0.0.1:3100/roadmap/) zeigt den Entwicklungsstand und die Vorschläge bis 20.0. Die Suche läuft im Browser. Ohne JavaScript bleiben die Etappen, Prüffälle und der PDF-Download verfügbar. Einzelne Stufen lassen sich direkt verlinken, etwa über `/roadmap/#v1-8` oder `/roadmap/#v20-0`.

Die fünf Ziele von 11.0 bis 15.0 greifen die offenen Punkte aus dem [Produktvergleich](http://127.0.0.1:3100/vergleich/) auf. Das optionale Feld `proposal` in `content/comparison.ts` verweist auf den passenden Schritt, etwa `13.1` für die Auswahl eines Videodienstes. Der Link lässt den aktuellen Funktionsstatus unverändert. Bei einer Umplanung die Auswahl in `app/roadmap/timeline.tsx` und die Verweise im Vergleich abgleichen. Der Browsertest prüft die fünf Ziele und alle zehn Verweise.

Im vollständigen OpenHealth-Projekt nach Änderungen an `../ROADMAP.md`, `../docs/roadmap-10-20.md`, `../docs/roadmap-stand.md` oder der Projektversion in `../package.json` aus diesem Verzeichnis ausführen:

```sh
npm run roadmap:sync
npm run roadmap:check
```

Die Kurztexte der Etappen stehen in `scripts/sync-roadmap.mjs`. Der Generator prüft die Versionsfolge, das Datenbankschema und die 61 Laborbeschreibungen. Er schreibt Stand, Meilensteine, Vorschläge und Prüffälle nach `content/roadmap.json`. Die Prüfung vergleicht diese Datei mit den Quellen, ohne etwas zu schreiben. Die erzeugte Datei gehört zur Website, damit der eigenständige Build ohne das übergeordnete Projekt funktioniert.

Nach dem Build prüft `npm run roadmap:browser` den Stand auf der Start- und Projektseite, alle sechs neuen Laborstufen, Versionssuche, mobile Direktlinks und die Lesbarkeit ohne JavaScript. Der Test öffnet die Beispiele auf der Funktionsseite, lädt ihre Bilder und prüft, ob jede umgesetzte Laborstufe verlinkt ist. Er startet einen lokalen Next.js-Server mit temporärer Umfragedatenbank und setzt lokales Playwright mit Chromium sowie `unzip` für die Prüfung des Übungspakets voraus. Für eine getrennte Testumgebung kann `PLAYWRIGHT_MODULE` auf das vorhandene Playwright-Modul zeigen.

Der PDF-Download enthält die Langfristplanung von 9.1 bis 20.0. Bei einer neuen Fassung `../output/pdf/OpenHealth-Roadmap-9.1-20.0.pdf` nach `public/openhealth-roadmap-9.1-20.0.pdf` kopieren. Anschließend die Website neu bauen.

## Titelbild

Die SVG-Details in `components/hero-landscape.tsx` folgen den Koordinaten der Illustration (1774 × 887). Bei einem Bildwechsel die Himmelsmaske, das Solardach, die Fahrstrecke und die Windräder neu ausrichten. `components/hero-landscape.css` steuert den Ablauf über 56 Sekunden. Die Animation pausiert außerhalb des sichtbaren Bereichs. Bei reduzierter Bewegung bleibt die Landschaft still.

Die Hintergrundillustration `public/landschaft.webp` wurde mit dem integrierten Imagegen-Werkzeug erzeugt und für die Auslieferung in WebP konvertiert. Der verwendete Prompt ist unten dokumentiert.

```text
Use case: illustration-story
Asset type: borderless full-bleed panoramic landscape background artwork for OpenHealth, a German community open-source project, 2:1 landscape.
Primary request: A luminous airy hand-painted summer landscape of the foothills of the Bavarian Alps. Gentle, soft rolling mint-green and fresh yellow-green hills with wild grasses, patches of little white daisies, a few dark teal fir trees framing both outer edges, and a tiny red-roofed alpine village tucked into the hillside at the left edge. Layered ridges of beautiful faded blue alpine mountains seen through soft morning haze beyond. A few small graceful dark swifts together in the sky in the left third. Optimistic, quiet, charming and spacious. Strong graphic composition.
Composition: oversized pale powder-blue open sky occupies top 60 percent of canvas, lightest in middle, with gorgeous billowing sunlit white cumulus clouds rising from the outer left and right edges. Keep center and top absolutely calm, light and airy. The hills sweep down from both sides in a shallow valley shape. First distant mountain ridges begin at around 42% down on outer edges, low in center. Keep the most charming details near the leftmost and rightmost 15% between 50 and 85 percent down. Center bottom will be covered by an overlay added later.
Style: very high quality hand-painted editorial gouache landscape, refined contemporary Japanese animation background painting, softly simplified shapes with delicate painterly brush detail and warm paper grain, natural sunlight. Sky blue, cloud white, muted cornflower blues, celadon, grass and pine greens. Fresh mid-morning light.
Constraints: art only. No UI, no lettering or text, no logo, no borders, no people, no dramatic peaks in middle, no central subject, no sunset, no harsh gradients, not a photograph.
```

## Entwicklerseite

Die Illustration `public/medikamentendrohne.webp` zeigt eine Drohne mit Medikamentenbox über der Hügellandschaft der Startseite. Sie wurde mit dem integrierten Imagegen-Werkzeug und `public/landschaft.webp` als Vorlage erzeugt und als WebP exportiert. Auf schmalen Bildschirmen steht sie unter den Doku-Links.

```text
Create a wide 16:9 hand-painted editorial gouache illustration for the hero of the OpenHealth developer page. Use the supplied landscape as the visual reference for the scenery, light, brushwork, colours and atmosphere. Paint a fresh view over the same sunny rolling green hills with a little red-roofed village and church on a hillside to the right, dark spruce trees, hazy blue ridges and luminous clouds. Absolutely no people anywhere.

The single focal point is a small, friendly white and cobalt blue civilian medical delivery quadcopter flying above the valley, seen at a three-quarter angle. A compact enclosed white pharmacy cooler with a single bold blue medical plus symbol is visibly attached just beneath its body. Four neat arms, spinning propellers with delicate translucent brushstrokes. Warm sun glints and soft blue shadows, beautifully detailed gouache on paper throughout, including the drone. The white drone silhouette reads clearly against the blue sky.

Place the drone's center at 67% of frame width and 46% of frame height. Give it about 42% of the total image width including the propellers. Leave breathing room on every side, with the entire drone, package and rotors inside the middle 50% of the image height for a wide web crop. Keep the left third airy, pale, unobtrusive and low contrast. Full bleed landscape, no borders, text, letters, labels, UI, watermark, extra aircraft, human figures or faces.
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
