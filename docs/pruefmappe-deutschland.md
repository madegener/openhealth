# Prüfmappe Deutschland

Stand 17.12.2026 · OpenHealth 10.0.0-alpha.1 · Interne Vorbereitung

Die Mappe unterstützt die 16 am Anfang dieser Runde offenen [Prüfpunkte](../developer-docs/content/docs/germany/index.mdx). Im Studio unter **Module → OpenHealth Studio → Deutschland** starten. Alternativ nach der Projektinstallation `node scripts/germany-kit.mjs` ausführen und `output/deutschland/Pruefmappe.html` lokal öffnen. Die HTML-Datei braucht weder Server noch Internet.

## Die acht offenen Entscheidungen gemeinsam testen

**Acht offene Entscheidungen → Beispiel für alle acht starten** lädt R1 und die acht Prüfpunkte mit einer simulierten Berichtigung bei B2. Die Übersicht trennt den Grunddatensatz, die interne Vorprüfung und die fehlenden Einzelbelege. Unter **Vorprüfung und Entwürfe** die jeweiligen Anfragen herunterladen. Die [Prüfakte](pruefakte-acht.md) beschreibt Gegenproben, Quellen und externe Aufgaben für jeden Punkt. Auch eine gespeicherte Beispielmappe bleibt eine Übung.

Zum Wiederholen erzeugt der Befehl oben zusätzlich `Beispiel-acht.json` und neun editierbare Textvorlagen. Bei S3 die Auslieferungen getrennt behandeln. Für M3 zuerst die Funktion in M2 beurteilen. Für M4 müssen auch die Risikoketten in M3 vollständig sein. Ältere Testmappen lassen sich weiterhin öffnen. Neue Nachweisrollen bleiben dabei leer.

## Einen Fall durcharbeiten

1. Nur erfundene Daten verwenden. Prüftag und Zielbuild festlegen. Pro Variante, Fall, Standort und Vertrag eine eigene Mappe verwenden.
2. **Prüfpunkt** wählen und **Testwerte einsetzen**. Diese Werte zeigen die Bedienelemente und sind keine Nachweise. Für die Beispiele ist der 17.12.2026 voreingestellt. Auf den 01.01.2027 wechseln und bei A1, R1 und V3 die Hinweise vergleichen.
3. Bei A3 eine Abgabe simulieren, Eingang quittieren und zurückweisen. Eine Korrektur anlegen, den Dateiverweis ändern und die neue Fassung erproben. Beide Fassungen bleiben im Bericht. Die Prüflogik unterscheidet technische Quittung und fachliche Annahme. Der Dublettenschutz gilt für die einzelne Testkette.
4. Bei F2 einen Ausfall nach dem Signaturschritt erproben. Den Ersatzweg dokumentieren. Eine angenommene Testbescheinigung stornieren, die Ablehnung des Stornos simulieren und nach der Korrektur den Stornobezug prüfen. Der Laborablauf ist keine Anleitung für den klinischen Einsatz oder die Entscheidung über einen erneuten Versand.
5. Bei den acht offenen Punkten nach der Vorprüfung **Einzelbelege** öffnen, zuordnen und bei Bedarf vergleichen. Für die anderen Punkte über **Testbeleg zuordnen** eine lokale Testdatei bis 32 MiB auswählen. Gespeichert wird nur der SHA-256-Wert. Er belegt weder die Herkunft noch eine Signatur. Der Entwurf ist unverschlüsselt und kann außerhalb des Programms geändert werden.
6. **Testmappe sichern** vor dem Schließen verwenden. Mit **Testmappe öffnen** einen Entwurf fortsetzen. Der separate Prüfbericht enthält die Eingaben, die Historie, Hinweise und die ausstehenden Entscheidungen. Kein Upload und keine automatische Freigabe. Die interne Erinnerung unter I3 wird beim Öffnen für den gewählten Prüftag berechnet. Es gibt keinen Benachrichtigungsdienst.

## Evidenz und Grenzen

**A1, A3, F2, V3, R1, I3, D1 und D3** haben jetzt geprüfte Teilfunktionen. KVDT-Zulassung, echte Abgabe, Profilvalidierung, Signatur, Partnerdaten, Anzeige, Betroffenheitsentscheidung und EHDS-Konformität bleiben gesondert nachzuweisen. **R2, I2, S3, B2, M2, M3, M4 und M7** bleiben offen. Selbst vollständig ausgefüllte Formulare belegen keine externe Entscheidung oder tatsächliche Durchführung.

| Prüfung | Reproduktion und Ergebnis |
| --- | --- |
| [Regeln](../web/germany-lab.test.ts) | `node --import tsx --test web/germany-lab.test.ts` · 27 bestanden. Die Datei wird auch durch `npm run test:release` mit eigener Testdatenbank erfasst. |
| [Acht Vorprüfungen](../web/germany-review.test.ts) | `node --import tsx --test web/germany-review.test.ts` · 17 bestanden. Die Fälle prüfen auch den Wechsel der Regelstände, die Belegbindung und fehlende Voraussetzungen. |
| [Technischer Anhang](../scripts/germany-evidence.mjs) | Mit isolierter Testdatenbank und HMV-Prüfbestand `node scripts/germany-evidence.mjs` ausführen. Die Datei `output/deutschland/Technischer-Anhang.md` belegt drei Modulstände und neun technische Gegenproben aus 55 bestandenen Tests. |
| [Browser](../scripts/germany-browser.mjs) | Nach `npm run build` und Erzeugen der Mappe mit Testdatenbank und Playwright `node --import tsx --test scripts/germany-browser.mjs` · Vier Tests für Studio und mobile Offline-Mappe bestanden. |
| [Demo](../scripts/dmp-demo-browser.mjs) | `npm run build:demo` und `node --test scripts/dmp-demo-browser.mjs` · 30 fiktive Auszüge auf zwei Bildschirmgrößen geprüft. |
| [FHIR-Beispielprüfung](../scripts/germany_fhir.py) | Python ab 3.10, `python3 scripts/germany_fhir.py --download`. Zum Wiederholen mit lokalem Cache die Option weglassen. Beide Archive sind über SHA-256 gebunden. Geänderte Fassungen vor Übernahme prüfen. |

Der [KBV-eAU-Satz](https://update.kbv.de/ita-update/DigitaleMuster/eAU/) enthält zwölf Bescheinigungen, ein Storno und zwei Fehlerantworten. Zwei eigenständige Beispiele verwenden dieselbe logische Kennung. Stornoziele müssen eindeutig sein. Der [KBV-eVDGA-Satz](https://update.kbv.de/ita-update/DigitaleMuster/eVDGA/) enthält elf reguläre Beispiele und einen PKV-Negativfall. Die Strukturprüfung erkennt diesen anhand der Versicherungsart. Für jede der 27 XML-Dateien wurde zusätzlich ein Feld beschädigt und die Änderung erkannt. Der Lauf prüft ausgewählte Referenzen, Felder und Datumswerte. Er ersetzt weder die vollständige FHIR-Validierung noch KBV-Prüfmodule, Transport- und Annahmetests.

Die Beispieldaten, Entwürfe und Berichte bleiben lokal. Keine dieser Dateien als offizielle Einreichung verwenden. Die [deutsche Prüfliste](../developer-docs/content/docs/germany/index.mdx) verweist je Punkt auf den Test, den zugehörigen Quellstand und den nächsten Schritt.
