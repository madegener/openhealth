# Muster 13 in der Testpraxis

**Stand 17.12.2026 · Nur synthetische Daten · Keine KBV-Zulassung.** Das optionale Modul **Heilmittel verordnen** führt durch die ärztliche Verordnung in allen fünf Heilmittelbereichen. Es ist von der [Abrechnung erbrachter Physiotherapie](heilmittel.md) unabhängig. Der Server erlaubt die Funktion nur im Demobetrieb außerhalb des Piloten. Es gibt keinen Versand.

[Einzelprüfung aller 39 Pflichtfunktionen](heilmittelverordnung-abnahme.md) · [Umsetzungsplan](heilmittelverordnung.md) · [Prüfmatrix mit Eingaben und Sollwerten](heilmittelverordnung-pruefmatrix.md) · [KBV-Prüfpaket 2.5](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/KBV_ITA_AHEX_Pruefpaket_Heilmittel.pdf) · [Anforderungskatalog 2.7](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/EXT_ITA_VGEX_Anforderungskatalog_Heilmittel.pdf)

**Aktuelle Stammdaten** · Für die [automatische Aktualisierung](heilmittelverordnung-updates.md) nach der ersten Einrichtung `npm run demo:hmv` starten. Das Profil `auto` wählt den Stand zum Ausstellungsdatum aus. Die folgenden Prüffälle verwenden weiterhin die festen Daten der Standarddemo.

## In der Demo ausprobieren

1. Im Projektordner mit Python 3, curl, Node 24 und Docker Compose die folgenden Befehle ausführen. Die erste Zeile kann entfallen, wenn der lokale Bestand unter `tmp/hmv/` schon vorbereitet ist.

   ```sh
   npm run hmv:data
   npm run demo
   ```

2. Die ausgegebene lokale Adresse öffnen, standardmäßig [127.0.0.1:5174](http://127.0.0.1:5174). Mit `admin@openhealth.local` und dem Startkennwort aus `.env.demo` anmelden. Unter **Module → Heilmittel verordnen** installieren und aktivieren.
3. Über **Generalprobe → Datenumzug → Eigene JSON-Datei prüfen** die Datei `tmp/hmv/testpersonen.json` auswählen. Die beiden synthetischen Testpersonen prüfen und übernehmen. Nach dem Import beim nächsten Mal die vorhandenen Akten nutzen. Die Zuordnung zu den Versichertendaten aus XML_22 und XML_05 erfolgt nur bei exaktem Vor- und Nachnamen und Geburtsdatum. Das freie Versicherungsfeld ist keine Quelle für Kennungen.
4. Über die Patientensuche mit **Strg+K** Ingrid öffnen und **Heilmittel verordnen** wählen. In einer leeren Testpraxis beginnen. Die Oberfläche setzt das Tagesdatum ein. Für einen Vergleich mit den Belegen bei jeder Neuerstellung und Übernahme den 16.12.2026 verwenden. Die automatische Prüfung setzt die Browseruhr auf diesen Tag. Für beide Akten **Test-VSD für dieses Quartal einlesen** wählen. Das simuliert einen Nachweis. Ohne ihn erscheint eine Regresswarnung.
5. Mit **Entwurf speichern** vor dem Wechsel der Akte sichern. Ein Entwurf je Akte ist für das berechtigte Team verfügbar. Die Ausstellung verbraucht den Entwurf. Die Reiter innerhalb des Moduls erhalten laufende Eingaben. **Neu beginnen** oder das Übernehmen einer Vorlage fragt bei ungesicherten Änderungen nach. Mit `npm run demo:stop` die Demo beenden. Die Demodaten bleiben erhalten.

Für andere synthetische Akten ohne Test-eGK sind unter **Testpersonalien bearbeiten** ein KVK- oder SKT-Testdatensatz und abweichende Druckangaben möglich. Beim Ändern der Kennung wird ein erneuter Quartalsnachweis benötigt. Der Dialog ist bei zugeordneter Test-eGK gesperrt. Unter **Verlauf** können ältere Verordnungen vor Oktober 2020 mit Datum, Quelle und Text archiviert und wieder gelesen werden. Unter **Weitere Angaben → Interne Notiz und besondere Druckangaben** stehen ein interner Vermerk sowie ASV- und Ersatzkennzeichen zur Verfügung.

### In vier Schritten durch PF06

| Schritt | Aufgabe im Modul | Kontrolle |
| --- | --- | --- |
| 06.1 | Physiotherapie, `M54.0-` und `Z98.8` mit Eingabetaste übernehmen. Gruppe WS, Symptome a und b wählen. Blanko bestätigen, Hausbesuch Nein, Therapiebericht anfordern. **Vorschau prüfen**, dann ausstellen. | Der Testdruck zeigt BLANKOVERORDNUNG. Mittel, Mengen und Frequenz sind leer. |
| 06.2 | Unter **Verlauf** die Blankoverordnung übernehmen. **Selbst festlegen** wählen, KG und MT je 3, zusätzlich Wärmetherapie mittels heiße Rolle 6. Vorschau kontrollieren und ausstellen. | 6 Einheiten, 193,92 € Prüfpreis. Die Ergänzung erhöht den Preis und zählt bei dieser Kombination nicht zur Verordnungsmenge. |
| 06.3 | Den letzten Beleg übernehmen, die Blankooption ausdrücklich ablehnen. KG und MT auf je 4 sowie die Ergänzung auf 8 setzen. | Die Summe überschreitet die WS-Grenze von 6. Die Vorschau ist gesperrt. Die Meldung führt zur Eingabe zurück. |
| 06.4 | Im offenen Vorgang MT entfernen. KG und Ergänzung je auf 7 setzen. **Mengen korrigieren** wählen. | Beide Werte werden auf 6 gesetzt. Den Vorgang für den Prüflauf verwerfen. Zwei ausgestellte Verordnungen bleiben im Verlauf. |

**Auslegung von 06.4.** Die referenzierte 06.3 darf wegen der Sperre aus P3-11 nicht als Ausstellung gespeichert werden. Daher verwendet der Versuch denselben offenen Eingabestand. Das Vorgehen vor einer Einreichung mit der Prüfstelle klären.

Die ICD-Suche unterstützt Begriffe, Pfeiltasten und Eingabetaste. Die Prüfung unterscheidet Informationen, bestätigungspflichtige Hinweise, korrigierbare Mengen und Sperren. Vor einer Ausstellung die Angaben und Hinweise in der Vorschau prüfen. Bei der Übernahme werden Datum, persönliche Preise, Fallzuordnung und Bedarf neu bewertet. Eine zulässige Blankovorlage kann direkt fortgeführt werden.

## Ergebnisse der Generalprobe

Entwicklungsstart mit PF06, anschließend vollständiger Lauf PF01 bis PF08 in einer frischen Datenbank mit gemeinsamer Historie. Ingrid wird in PF01, 06 und 07 verwendet, Brigitte in PF02 bis 05. Die [23 Einzelanweisungen und die fallweise Kontrollrechnung](heilmittelverordnung-pruefmatrix.md#anweisungen-und-erwartete-ergebnisse) sind separat aufgeschlüsselt.

| Fall | Beobachtet |
| --- | --- |
| 01 | Die isolierte Ergänzung und die Kombinationen gelangen. Zwei Bestandteile und die dritte Sechserkombination wurden gesperrt. Bei 54 von 50 blieb eine weitere Ausstellung möglich. Bei maximal drei Einheiten wöchentlich wurden 37 gesperrt und 36 zugelassen. |
| 02 | Blankoangebot über die Gruppe DF. Nach Ablehnung führte b zur Nagelbearbeitung mit vier bis sechs Wochen Abstand. |
| 03 | Die fehlende Leitsymptomatik löste einen übersteuerbaren Hinweis aus. Die hinterlegte Genehmigung galt bei der Übernahme weiter. Eine spätere Änderung ließ die ausgestellten Belege unverändert. |
| 04 | SB1 mit langfristigem Heilmittelbedarf (LHM). Bei individueller Symptomatik war Text erforderlich. Ziele und Dringlichkeit blieben in der Detailansicht erhalten. |
| 05 | Die umgekehrte Codefolge mit aktuellem Akutereignis ergab besonderen Verordnungsbedarf (BVB). Die Tabelle des Pakets bestimmt den Bereich Physiotherapie. |
| 06 | Zwei Ausstellungen, zwei unzulässige Eingaben, eine bestätigte Korrektur. |
| 07 | Ernährungstherapie SAS mit LHM und 100 Einheiten ohne Frequenz war möglich. |
| 08 | 19 aktive Ausstellungen einschließlich einer Blankoverordnung, 262 Einheiten, 11.647,32 €. Ein BVB-Treffer, zwei LHM-Treffer, keine Schnittmenge, zwei individuelle Genehmigungskennzeichnungen. |

Die Summen sind eigene Erwartungswerte, gegen die auch der CSV-Export geprüft wird. Für 01.7 bleibt die Pluralform aus dem Stamm erhalten. Für 01.8 und 01.9 entfällt bei abgelaufenem Akutzeitraum das BVB-Kennzeichen. Die Zwölfwochenregel folgt gesondert aus der Diagnosekombination. Für 03.2 gilt ein Kalenderjahr ab Verordnungsdatum. Die Auslegung der Zweifelsfälle ist [hier dokumentiert](heilmittelverordnung-pruefmatrix.md#vor-einer-offiziellen-einreichung-klären).

## Datenstände und Betrieb

- [Import](../scripts/hmv-data.py) mit SHA-256-Prüfung der [beiden PDFs und fünf Testarchive](heilmittelverordnung.sha256) sowie der zusätzlichen SDKT-Prüfdatei und vier lokaler Referenzen. `npm run hmv:data -- --offline` verwendet ausschließlich `tmp/hmv/sources/`. Andere Quellordner lassen sich mit `--source <Ordner>` wählen. Bei abweichenden Prüfsummen zuerst Quelle und Fachstand überprüfen. Für Änderungen an den festen Prüffassungen Import, Integritätsprüfung im Server und Regressionstests gemeinsam aktualisieren.
- Im [Automatikprofil](heilmittelverordnung-updates.md) läuft der erste Abruf beim Start, danach täglich. Unter **Vorgaben** stehen die verfügbaren Zeiträume und die letzte erfolgreiche Prüfung. `npm run hmv:update` prüft die Quellen einmalig.
- Der Prüfbestand enthält 40 Gruppen, 15.931 ICD-Codes und 19 verschiedene Preispositionen. Die historischen Laufzeiten gehören zur Prüffassung. Unter **Vorgaben** sind Versionen, Richtlinien, Diagnoseliste und die Rahmenvorgaben mit Anhang 1 lokal abrufbar. Beim Tarifwechsel fragt das Modul vor dem Ersetzen eigener Preise nach. Die drei persönlichen Vorbelegungen, Preisanzeige und abweichenden Preise gelten pro Konto und Browser. Für Vergleichsläufe die Prüfpreise wiederherstellen.
- Optional lädt `npm run hmv:data -- --compare 2027-01-01` einen getrennten Januar-Vergleich aus den [KBV-Stammdateien](https://update.kbv.de/ita-update/Stammdateien/KBV_Stammdateien/), der [GKV-Blankodatei](https://www.gkv-datenaustausch.de/leistungserbringer/aerzte/aerzte.jsp) und den [GKV-Preisen](https://www.gkv-heilmittel.de/fuer_heilmittelerbringer/heilmittelpreise/heilmittelpreise.jsp). Der Import liest das KBV-Archiv 2027.1.4 ohne Ausführung. 44 Gruppen, 16.905 ICD-Codes und 228 Preispositionen sind unter **Vorgaben** als Vorschau ohne Vorgeschichte und Ausstellung nutzbar. Mit `HMV_PROFILE=2027-01-01 npm run demo` wird dieser Bestand für Testausstellungen im Januar 2027 aktiviert. Das Startdatum ist außerhalb des Zeitfensters der 01.01.2027. Entwürfe, Nachweise, Genehmigungen und Historie werden getrennt vom Standardprofil `prf` geführt. Ohne Angabe von `HMV_PROFILE` startet wieder das historische Prüfprofil. Der reguläre Stand vom 31.12.2026 fehlte im abrufbaren Paket. Ein unpassender Stichtag wird abgelehnt. Ein vollständiger Vorher-Nachher-Vergleich derselben LHM-Diagnose steht aus.
- Die Demo bindet den vorbereiteten Ordner [schreibgeschützt](../compose.hmv.yaml) ein. Bei direktem Serverstart gelten `SEED_DEMO=true` und optional `HMV_DATA_DIR`. Testquellen und Belege bleiben lokal außerhalb von Git. Vor Weitergabe Nutzungsrechte prüfen. Das Modul kann ohne Datenbankmigration deaktiviert werden. Historie und Protokoll bleiben erhalten.

## Rechte und Schnittstellen

Der [API-Vertrag](../server/openapi-hmv.json) beschreibt die [eigenen Routen](../server/modules/hmv.ts). [Datenmodell](../shared/hmv/model.ts) und [Regeln](../shared/hmv/rules.ts) sind für Editor und Server gemeinsam. Beim Ausstellen prüft der Server die Revision unter Sperre der Akte, berechnet den Fall erneut und prüft, ob der Beleg auf eine Seite passt. Wiederholungen mit identischem Idempotenzschlüssel erzeugen keine zweite Ausstellung. Entwurf, Genehmigung, Ausstellung und Storno sind verschlüsselte Moduleinträge. Eine Änderung der Genehmigung überschreibt keine frühere Dokumentation.

| Aufgabe | Erforderliche Rechte |
| --- | --- |
| Lesen | `hmv.prescription.read`, `core.records.read` und `core.patients.read` |
| Entwurf, Testpersonalien und Nachweis erfassen | Zusätzlich `core.records.write` und `hmv.prepare.write` |
| Genehmigung, Ausstellung einschließlich Altbeleg oder Storno | Zusätzlich zum Lesen `core.records.write` und je nach Aufgabe `hmv.approval.write`, `hmv.prescription.write` oder `hmv.cancel.write` |
| Eigene aktive Belege im erlaubten Aktenumfang auswerten | Zusätzlich zum Lesen `hmv.statistics.read` |
| Auswahl oder alle eigenen Belege einschließlich Stornos exportieren | Zusätzlich zur Statistik `hmv.export.read` und `core.export.run` |

Das Modul verlangt explizite Rechte. Für den MFA-Test genügt eine eigene Rolle mit **Entwürfe vorbereiten** und den damit verknüpften Basisrechten. Unter **Statistik** grenzt **Nur diese Akte** die Treffer ein. Mit **Alle Filter zurücksetzen** lässt sich die Gesamtansicht wiederherstellen. CSV als UTF-8 mit Semikolon importieren und Kennungen im Tabellenprogramm als Text behandeln.

## Prüfungen wiederholen

Die Integrationstests benötigen eine eigene PostgreSQL-Testdatenbank in `TEST_DATABASE_URL`. Der Testserver erzeugt pro Lauf ein isoliertes Schema und einen temporären Schlüssel. Für den Browserlauf Playwright und Chromium bereitstellen. Optional `PLAYWRIGHT_MODULE` auf die lokale Playwright-Moduldatei setzen und `BROWSER_CHANNEL=chrome` für installiertes Chrome setzen.

```sh
npm run hmv:data
npm run hmv:data -- --compare 2027-01-01
npm run build
npm run test:hmv:catalog > tmp/hmv/abnahme.log
python3 scripts/hmv-audit.py --results tmp/hmv/abnahme.log
HMV_FIRST=06 npm run test:hmv
npm run test:hmv
npm run test:hmv:updates
npm test
npm run test:release
npm run test:browser
```

Für den Abgleich von Katalogseiten, Testnamen und Protokoll wird Python mit `pypdf` benötigt. Der mit `HMV_FIRST=06` markierte Browserlauf endet nach PF06. Der nächste beginnt mit leerer Historie und prüft das gesamte Paket einschließlich PDF-Download, Datenübernahme, Statistik, Genehmigungsänderung und Entwurf nach Neuladen. Siehe [Browserablauf](../scripts/hmv-browser.mjs) und [Regel- und API-Tests](../server/modules/hmv.test.ts). Sind die Prüfdaten nicht installiert, prüft die allgemeine Browsersuite nur die Sperre. Für die vollständige Abnahme immer den gezielten Lauf mit Daten ausführen.

### Lokale Belege

```sh
HMV_EVIDENCE=1 npm run test:hmv
python3 scripts/hmv-evidence.py output/hmv/run-XXXXXX
```

Den im Test ausgegebenen Laufordner einsetzen. Für die Videoaufnahme die Playwright-Videounterstützung installieren. Die [Aufbereitung](../scripts/hmv-evidence.py) benötigt Python mit `pypdf` und `reportlab` sowie FFmpeg im Suchpfad oder als `FFMPEG`. Sie prüft CSV-Summen, Schrittzahlen, Testkennzeichnung, Seitenzahl der Einzeldrucke, Abspielbarkeit und Paketgröße. Acht PDFs mit beschrifteten Screenshots und 19 Testdrucken sowie acht verlangsamte Browseraufnahmen liegen in `Belege/` und direkt in `Zert_495_LOKAL.zip`. Die Kennung LOKAL ist ein Platzhalter. Kein automatischer Upload.

Unter **Verlauf → Test-PDF** steht eine A5-Kontrollansicht mit eigenen Hilfslinien bereit. **Testaufdruck auf Vordruck** erzeugt nur Einträge und Testkennzeichnung. Ein Exemplar auf weißem A5-Papier in 100 % Größe ohne Anpassung ausdrucken. Gegen einen Testvordruck legen und Personalien, langen Namen, Kreuze, Zeilen, Stempel und Ränder prüfen. Drucker, Treiber und Abweichungen in Millimetern protokollieren. Die [Abbildung auf S. 51](https://www.kbv.de/documents/infothek/rechtsquellen/bundesmantelvertrag/anlage-02-vordruckvereinbarung/02_Erlaeuterungen.pdf#page=51) dient der Orientierung. Die Positionen sind bisher ausschließlich digital geprüft.

## Abdeckung und offene Abnahmen

Die [Einzelprüfung](heilmittelverordnung-abnahme.md) ordnet alle 39 Pflichtfunktionen den Kriterien, Tests und noch offenen Nachweisen zu. Im letzten Lauf bestanden 39 Katalogtests, der Januartest, die 50 Prüfungen von `test:hmv`, die 16 Prüfungen von `test:hmv:updates`, die 536 Freigabetests und 63 Browsertests. Die Läufe überschneiden sich.

Für die Testpraxis gelten weiterhin folgende Grenzen.

- Die automatische Aktualisierung erfasst die maschinenlesbaren KBV- und GKV-Stammdaten der Heilmittelverordnung. Die PDF-Referenzen bleiben fest. Für Dezember 2026 fehlt ein reguläres KBV-Paket.
- Keine echten Kartenleser, keine produktive Abrechnung und keine TI-Übermittlung. Das Modul arbeitet mit einer Testpraxis und einer Test-LANR.
- Physischer Vordruckvergleich und fachliche Abnahme der Regeln, Sonderfälle, Stammdaten und Texte stehen aus.

### Bedienbarkeit mit einem Praxisteam erproben

Der Browserlauf prüft Tastatureingaben und Ansichten mit 1480 × 1050, 740 × 525 und 390 × 844 Pixeln. Es gibt bisher keine gemessenen Bedienzeiten von Menschen. Fünf Verordnende und zwei MFA sollen mit synthetischen Fällen und ohne Klickanleitung arbeiten. Je Aufgabe ab geöffneter Akte bis zur korrekten Vorschau messen. Mit Tastatur und 200 % Zoom wiederholen. Die folgenden Ziele sind interne Vorschläge.

| Aufgabe | Ziel |
| --- | --- |
| Standardverordnung erstellen | Mindestens vier von fünf ohne Hilfe, Median bis 90 Sekunden |
| Vorlage mit einer Änderung übernehmen | Median bis 30 Sekunden, keine veralteten Angaben |
| Blanko wechseln und Mengenfehler beheben | Alle fünf erkennen Hinweis, Korrektur und Sperre |
| Entwurf als MFA übergeben | Beide können vorbereiten, keine unzulässige Ausstellung |

Pro Versuch eine Zeile ausfüllen. Bei falscher Akte, übersehener Mengenänderung oder unzulässiger Ausstellung den Fehler vor der nächsten Runde beheben.

| Testkürzel und Rolle | Aufgabe und Gerät | Sekunden | Ohne Hilfe korrekt | Fehler und Rückfragen | Änderung und Nachtest |
| --- | --- | ---: | --- | --- | --- |
| | | | | | |

Die formelle KBV-Prüfung, eine fachliche Zweitabnahme, die übrigen PVS-Zulassungen und eine mögliche spätere TI-Ausgabe sind offen. Keine Verwendung für echte Verordnungen.
