# Automatische Stammdaten für die Heilmittelverordnung

**Stand 17.12.2026 · Nur in der lokalen Testpraxis mit synthetischen Akten**

## Aktivieren und prüfen

Für eine bereits vorbereitete Demo genügt `npm run demo:hmv`. Bei der ersten Einrichtung im Projektordner zunächst `npm run hmv:data` für die festen Testpersonen und PDF-Unterlagen ausführen. Die übrigen Schritte stehen in der [Kurzanleitung](heilmittelverordnung-praxis.md#in-der-demo-ausprobieren). Das Januar-Vergleichsprofil ist optional.

Der [Demostart](../scripts/demo.mjs) setzt `HMV_PROFILE=auto` und schaltet das [Compose-Profil](../compose.hmv.yaml) `hmv-auto` dazu. Der Dienst `hmv-updater` prüft sofort, nach Erfolg alle 24 Stunden, nach Fehlern nach einer Stunde. Die erste Übertragung des KBV-Pakets umfasst rund 191 MiB. Der Dienst hat ein eigenes Netzwerk, keine Datenbankzugangsdaten und nur den Ordner `tmp/hmv/updates` als beschreibbares Volume. Die Anwendung liest die Daten über ihren schreibgeschützten Ordner. Der Dienst sendet keine Patienten- oder Praxisdaten.

Unter **Heilmittel verordnen → Vorgaben → Automatische Aktualisierung** stehen die letzte erfolgreiche Prüfung und die verfügbaren Zeiträume. **Stände neu laden** liest den lokalen Index erneut. Die Oberfläche prüft ihn zudem minütlich und beim Zurückkehren ins Fenster. Bei einem fehlgeschlagenen Lauf oder mehr als 26 Stunden seit der letzten erfolgreichen Prüfung erscheint ein Hinweis. Bei einem leeren Bestand die Logs mit `docker compose -p openhealth-demo --env-file .env.demo -f compose.yaml -f compose.hmv.yaml --profile hmv-auto logs hmv-updater` prüfen.

Für einen direkten Serverstart außerhalb von Compose unter macOS oder Linux mit Python ab 3.9 genügen `npm run hmv:update` für einen Lauf oder `npm run hmv:watch` für den dauerhaften Dienst. Der Server benötigt `SEED_DEMO=true` und `HMV_PROFILE=auto`. Bei abweichendem `HMV_DATA_DIR` den Zielordner explizit mit `npm run hmv:watch -- --out "$HMV_DATA_DIR/updates"` angeben. Ein Dateischloss verhindert gleichzeitige Schreibvorgänge.

## Quellen und zeitliche Zuordnung

| Herausgeber | Inhalt | Prüfung |
| --- | --- | --- |
| [KBV-Stammdateien](https://update.kbv.de/ita-update/Stammdateien/KBV_Stammdateien/) | SDHM, SDHMA mit BVB und LHM, SDICD und SDKT | Schnittmenge der vier XML-Zeiträume aus `service_tmr` und des Lieferquartals. Kostenträger, IK und Abrechnungsbereich werden zusätzlich zum Ausstellungsdatum geprüft. |
| [GKV-Datenaustausch](https://www.gkv-datenaustausch.de/leistungserbringer/aerzte/aerzte.jsp) | SDHMBV für Blankoverordnungen | Beginn und optionales Ende aus dem XML. Eine neuere Fassung löst die vorherige ab ihrem Gültigkeitsbeginn ab. |
| [GKV-Heilmittelpreise](https://www.gkv-heilmittel.de/fuer_heilmittelerbringer/heilmittelpreise/heilmittelpreise.jsp) | HMP-Höchstpreise zur Orientierung bei der Verordnung | Frühestens ab dem veröffentlichten Stichtag und dem XML-Beginn. Zusätzlich gilt der Zeitraum jeder Position. Die Preise sind keine Abrechnungsgrundlage. |

Der [Importer](../scripts/hmv_update.py) sortiert Revisionsnummern numerisch und hält bereits geladene Quartale auch nach dem Entfernen aus dem Verzeichnis vor. Bei mehreren Preispaketen desselben Datums hat die höhere numerische Dateiendung wie `~1` Vorrang. Eine Berichtigung mit späterem Gültigkeitsbeginn lässt den früheren Teil eines bereits gespeicherten Quartals bestehen. Ein abgelöster Stand lebt nach Ablauf seines Nachfolgers nicht wieder auf. Fehlende Pflichtpositionen oder unbekannte Schnittstellen führen zu einer Fehlermeldung. Bei einer befristeten Position endet der nutzbare Zeitraum spätestens mit deren Ablauf, sofern kein neuer Preis vorliegt.

Beide Grenzen sind einschließlich. Neue Verordnungen erhalten das Tagesdatum in Berlin, gespeicherte Entwürfe behalten ihr Datum. Bei einer Lücke lässt sich der Tag ändern oder ein verfügbarer Zeitraum auswählen. Ein Klick auf einen Zeitraum setzt den ersten gültigen Tag. Die Ausstellung bleibt bis zur erfolgreichen Prüfung gesperrt. Beim Wechsel bleiben Eingaben erhalten und werden erneut bewertet. Eigene Preise lassen sich bei einem Tarifwechsel bestätigen oder ersetzen.

Der [Server](../server/modules/hmv-updates.ts) prüft den Stand aus dem lokalen Index für jedes Ausstellungsdatum und vergleicht den SHA-256-Wert mit der Bestätigung aus dem Browser. Eine veraltete Bestätigung führt zu HTTP 409, eine zeitliche Lücke zu HTTP 422. Belege enthalten Versionsangaben, Prüfsumme und damalige Preise. Anzeige, Statistik, PDF und Storno funktionieren unabhängig vom aktuellen Quartal. Neue Vorgänge im festen Januarprofil und im Automatikprofil haben getrennte Testhistorien. Bereits gespeicherte GKV-Einträge bleiben in der Automatik sichtbar. Vor der Trennung geschriebene Vergleiche lassen sich nicht für jede Ereignisart sicher nachträglich zuordnen. Für einen belastbaren Nachtest eine frische, isolierte Testdatenbank verwenden. Die KBV-Prüffälle im Profil `prf` haben eine eigene Historie und feste Dateien.

## Fehlerbehandlung und Rückkehr zum Prüfprofil

Der Import ruft nur zugelassene HTTPS-Adressen ab. Das Installationsarchiv wird als Datenquelle gelesen. Es wird kein Java-Code ausgeführt. Bekannte Pakete haben festgelegte SHA-256-Werte. Bei einem neuen Dateinamen vertraut der Erstbezug dem HTTPS-Ursprung und den Format- und Inhaltsprüfungen. Das ist keine unabhängige Signaturprüfung. Danach wird die Prüfsumme gespeichert. Bei geänderten Bytes unter bekanntem Namen, neuen Schnittstellenversionen oder geänderten Downloadpfaden muss die Quelle vor einer Anpassung geprüft werden. Der Dienst nutzt ETag und Last-Modified, wenn der Herausgeber diese bereitstellt.

Die Dateien unter `updates/cache` enthalten normalisierte Quelldaten, `cache.json` die Herkunft und Prüfsummen. Fertige Kataloge liegen unter `updates/catalogs`. Der Index `updates/index.json` wird erst zum Schluss atomar ersetzt. Fehler belassen den vorherigen Index und werden in `status.json` vermerkt. Alte Stände dürfen nur in ihrem bisherigen Zeitraum verwendet werden. Den Ordner gegen fremde Schreibzugriffe schützen und vollständig sichern, da frühere Quartale nicht zwingend nachladbar sind.

Mit `npm run demo:stop` die Dienste beenden. `npm run demo` ohne gesetztes `HMV_PROFILE` öffnet wieder das historische Prüfprofil. Vorhandene Belege und lokale Stammdaten bleiben gespeichert. Die [PDF-Referenzen](heilmittelverordnung-praxis.md#datenstände-und-betrieb) und die KBV-Prüfdateien werden separat gepflegt.

## Nachweis

Das [Docker-Prüfprotokoll vom 17.12.2026](heilmittelverordnung-docker.md) beschreibt den vollständigen Abruf, die Kontrolle im geöffneten Browser, den simulierten Netzausfall und den isolierten Test einer Preiskorrektur.

`npm run test:hmv:updates` prüft mit synthetischen Lieferungen und ohne externen Abruf den [Import und seine Fehlerfälle](../scripts/hmv_update_test.py), [Zeitgrenzen und Integrität](../server/modules/hmv-updates.test.ts) sowie [API und Browser](../scripts/hmv-auto.mjs). Benötigt werden der Prüfbestand, ein aktueller Build, Playwright mit Chromium und eine eigene PostgreSQL-Testdatenbank wie in der [Testanleitung](heilmittelverordnung-praxis.md#prüfungen-wiederholen). Die Tests umfassen Mitternacht in Berlin, Jahreswechsel, Schaltjahr, Quartalsgrenzen, Gültigkeitslücken, Preiswechsel, Korrekturen und unveränderte Belege.

Der Live-Abruf am 17.12.2026 ergab KBV 2027.1.4 und einen gemeinsamen Zeitraum vom 01.01. bis 31.03.2027. 44 Diagnosegruppen, 16.905 ICD-Codes, 1.699 Bedarfsregeln, 117 Blankoindikationen, 228 Preise und die Kostenträgerdaten stimmten mit dem festen Januar-Vergleich überein. Das KBV-Verzeichnis enthielt kein Paket für das vierte Quartal 2026. Die fachliche Gegenprobe derselben Diagnose mit zwei regulären Jahresständen bleibt offen. Eine KBV-Zulassung oder Freigabe für echte Verordnungen liegt nicht vor.
