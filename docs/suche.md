# Aktensuche und lokale Texterkennung

Laborstand für synthetische Daten. Beide Funktionen arbeiten vor Ort. Für die Aktensuche reichen App und PostgreSQL. Die optionale Texterkennung lässt sich getrennt einrichten.

## Fundstellen in der Akte prüfen

1. **Aktensuche** in der Navigation oder über **Strg + K** öffnen.
2. Eine zusammenhängende Wortfolge von 3 bis 120 Zeichen eingeben. Groß- und Kleinschreibung sowie die Länge von Leerraumfolgen spielen keine Rolle. Bei Bedarf die Quellen auf Akteneinträge oder Dokumente einschränken.
3. **Suche starten** wählen. Im Ergebnis stehen Person, Geburtsdatum, Zeitpunkt, Quellenart und ein Textauszug. Treffer öffnen die zugehörige Akte mit markiertem Original, Nachtrag, Berichtigung oder der exakten Dokumentversion. Ein PDF-Treffer öffnet zusätzlich die Textvorschau mit dem markierten Auszug.
4. Bei **Weitere Quellen vorhanden** auch den nächsten Abschnitt durchsuchen. Ein Abschnitt kann leer sein, obwohl spätere Abschnitte Treffer enthalten. Nach Änderungen eine neue Suche starten.

Die Suche umfasst Titel und Inhalt gespeicherter Kerneinträge sowie Begründung und Text ihrer Nachträge und Berichtigungen. Sie kann daher auch inzwischen berichtigte Angaben finden. Immer den Verlauf am Original lesen. Private Entwürfe, Module einschließlich ihrer Nachträge, Termine und Aufgaben bleiben ausgeschlossen.

Bei freigegebenen Dokumenten werden alle zugänglichen Fassungen berücksichtigt. Durchsucht werden Dateiname, Quelle und dieselben einfachen PDF-Auszüge wie in der Vorschau. Die Vorschau liest maximal 40 einzelne unkomprimierte Textfelder mit dem PDF-Operator `Tj` aus dem ersten MiB. Auszugnummern sind keine Seitenzahlen. Komprimierte Texte, Scans, Sonderzeichen und komplexe Layouts können fehlen oder falsch erscheinen. Ein leeres Suchergebnis belegt daher keine vollständige Abwesenheit des Begriffs.

## Rechte und Verarbeitung

Erforderlich sind `core.patients.read` und `core.records.read`. Für Dokumente gilt zusätzlich `core.documents.read`, für [vertrauliche Unterlagen](vertrauliche-dokumente.md) außerdem `core.documents.confidential.read`. Aktenzuordnung und zeitlich begrenzte Vertretungen schränken den Bestand vor der Auswertung ein. Verborgene Dokumente zählen auch bei der Abschnittsgröße nicht mit. Die App prüft die Sitzung vor der Antwort und fordert beim Öffnen die aktuelle Quelle neu an.

Die App entschlüsselt die zugänglichen Quellen abschnittsweise im Arbeitsspeicher. Es gibt keinen zusätzlichen Volltextindex, keinen Suchverlauf auf dem Server und keinen Suchbegriff in der URL. Das Protokoll erfasst Suchvorgang, Benutzer und ausgegebene Quellverweise ohne Suchbegriff oder Textauszug. Der Browser erhält `Cache-Control: no-store`. Bereits angezeigte Angaben lassen sich bei Rechteentzug nicht rückwirkend zurückholen.

Pro Abschnitt verarbeitet die App bis zu 256 Quellen oder 25 Treffer, beginnend mit den neuesten Quellen. Nach Erreichen von 20 MiB geprüfter Dateigröße geht es im nächsten Abschnitt weiter. Ein einzelnes Dokument wird ganz geprüft und kann die Schwelle überschreiten. Die Suche liest den Bestand bei jeder Anfrage erneut. Bei großen Beständen entsprechend Zeit einplanen.

Die [Lastprobe mit zehn Sitzungen](suchmessung.md) erfasst erste Trefferseite, Folgeseiten und den vollständigen Durchlauf separat. Fundstellen werden erst nach dem Protokollieren der gesamten Seite zurückgegeben. Dokumentzuordnung und Freigabe werden vor der Protokollierung nachgeprüft.

## Eine Seite erkennen

Unter **Dokumente** bei einer freigegebenen Datei **Texterkennung** wählen. Zusätzlich ist `core.ai.use` nötig. Bei PDFs eine Seite von 1 bis 999 wählen. Bilder haben eine Seite. Die lokale Verarbeitung für diesen Auftrag bestätigen und **Seite erkennen** wählen. Die gesamte Datei geht an den lokalen Dienst, der eine Seite auswertet. Eine fehlende oder nicht lesbare Seite kann einen Fehler ergeben.

Das Ergebnis lässt sich zeilenweise durchsuchen. Bis zu 20 Feldvorschläge übernehmen ausdrücklich beschriftete Zeilen wie „Datum“ oder „Betreff“ und verweisen auf die Zeilennummer. Die Angaben anhand der betreffenden Seite des Originals prüfen. Die Anzeige erstellt weder Akteneinträge noch Formularwerte, Aufgaben oder einen durchsuchbaren OCR-Bestand. Nach dem Schließen ist für dieselbe Anzeige ein neuer Auftrag nötig.

## Optionales OCR-Labor einrichten

Eine separate Testinstallation aus [der Installationsanleitung](../README.md) mit eigener Konfiguration und ausschließlich synthetischen Daten verwenden. Im Beispiel heißt die Konfigurationsdatei `.env`. Das Erstellen des Dienst-Images benötigt Paketquellen und Docker. Für die Zertifikate wird OpenSSL mit `-addext` benötigt.

```sh
sh scripts/ocr-container.sh image
sh scripts/ocr-container.sh credentials
docker compose --env-file .env -f compose.yaml -f compose.ocr.yaml up -d --build
```

Der Dienst verwendet lokal Poppler und Tesseract mit Deutsch und Englisch. Er hat keinen veröffentlichten Port, keinen Datenbankzugang und ausschließlich ein internes Docker-Netz mit der App. Die App bleibt für ihre bisherigen Dienste in den bestehenden Netzen. Beide Seiten prüfen die Dienstidentität über TLS 1.3 und ein eigens erzeugtes Zertifikatspaar. Die Gegenstelle ist fest auf `ocr:8082` eingestellt. Der Browser kann keine andere URL wählen.

Die Schlüssel liegen in `openhealth-ops/ocr` hinter einem Verzeichnis mit Modus 0700. Die Einzeldateien werden lesbar für die nicht privilegierten Containerbenutzer eingebunden. Verzeichnisrechte beibehalten, Schlüssel nicht einzeln in lesbare Ablagen kopieren. Der temporäre Signaturschlüssel wird nach der Erstellung entfernt. Die Zertifikate gelten 365 Tage. Vor Ablauf oder nach Wiederherstellung den Dienst und die App anhalten, das bisherige Schlüsselverzeichnis geschützt beiseitelegen, `credentials` für ein neues Verzeichnis wiederholen und beide Dienste neu erstellen. Anschließend eine bekannte Übungsseite prüfen. Die optionale Einrichtung gehört nicht zum automatischen Wiederanlauf der Basisinstallation.

Die Verarbeitung läuft seriell in einem schreibgeschützten Container mit temporärem Arbeitsspeicher, einer CPU und 512 MiB Speichergrenze. Dateigröße, Laufzeit und Ausgabe sind begrenzt. Die App bricht den Aufruf nach 40 Sekunden ab. Es gibt keine automatische Wiederholung und keinen externen Ersatzdienst. Bei Ausfall bleibt die normale Dokumentansicht verfügbar. Für die Deaktivierung den OCR-Dienst mit beiden Compose-Dateien stoppen und anschließend die App mit der Basisdatei allein neu erstellen.

## Schnittstellen und Prüflauf

Alle Pfade liegen unter `/api/v1` und verwenden die bestehende Anmeldung. Die Pilotbeschränkungen bleiben wirksam.

| Aufruf | Inhalt |
| --- | --- |
| `POST /record-search` | `query`, optional `area` mit `all`, `chart` oder `documents`. Das verschlüsselte `next` der Antwort als `cursor` für dieselbe Sitzung und Suche senden. |
| `GET /ai/ocr` | `enabled` meldet die Konfiguration. Die Erreichbarkeit prüft erst ein Auftrag. |
| `POST /patients/:patientId/ai/ocr` | `id`, `revision`, `page`, `confirmed: true`. Antwort mit Seite und Text. |

Für den Funktionstest einen fiktiven Begriff in einen Eintrag, eine Berichtigung sowie eine einfache PDF-Datei schreiben. Die Datei darf erst nach der Freigabe erscheinen. Alle drei Treffer öffnen und nach Rechteentzug mit erneuter Anmeldung prüfen. Für den OCR-Test eine gescannte Seite mit einem beschrifteten Feld verwenden und auch eine nicht vorhandene Seite testen. Die automatisierten Prüfungen stehen in `server/search.test.ts`, `server/document-scope.test.ts` und `scripts/search-browser.mjs`.
