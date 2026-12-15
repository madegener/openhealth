# Optionale lokale KI

[Formulare und Regeln entwerfen](entwurfsassistent.md) · [Aktensuche und OCR](suche.md) · [Fehler und Ressourcenverbrauch messen](modellprobe.md)

Die Standardinstallation startet ohne Modellserver. Die Erweiterung stellt
zwei CPU-Dienste bereit. [Ollama](https://docs.ollama.com/docker) erzeugt
einen Dokumentationsentwurf aus den eingereichten Notizen.
[whisper.cpp](https://github.com/ggml-org/whisper.cpp/tree/master/examples/server)
verarbeitet eine hochgeladene WAV-Datei. Testen Sie nur mit erfundenen
Angaben und synthetischen Aufnahmen. Beide Modelle können Inhalte erfinden,
verwechseln oder auslassen. Prüfen Sie Vorschläge vollständig am Original
und übernehmen Sie nur die geprüften Teile.

## Vorbereitung mit Internetzugang

Eine bestehende OpenHealth-Installation mit eigener `.env` und gebauten
Basis-Images wird vorausgesetzt. Das folgende Skript verwendet ausschließlich
Docker. Es liest keine Praxiskonfiguration und startet die Anwendung nicht.

```sh
./scripts/ai-prepare.sh
```

Der einmalige Download umfasst mehrere Gigabyte. Das Skript wählt die
passenden offiziellen Images für Linux auf AMD64 oder ARM64 anhand
festgelegter SHA-256-Digests und vergibt lokale Image-Namen.
[Whisper veröffentlicht getrennte CPU-Images je Architektur](https://github.com/ggml-org/whisper.cpp/blob/master/.github/workflows/docker.yml).
Der Download der [mehrsprachigen Whisper-Tiny-Gewichte](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny.bin)
wird gegen den hinterlegten SHA-256-Wert geprüft.
[Qwen2.5 1.5B](https://ollama.com/library/qwen2.5:1.5b) ist ein kleines
Beispielmodell für Funktionstests. Der Modell-Tag kann sich beim erneuten
Abruf ändern. Für ein anderes lokal verfügbares Ollama-Modell den gleichen
Modellnamen beim Aufruf als erstes Argument und in `.env` unter
`OLLAMA_MODEL` angeben. Vor einer Änderung die Modellserver stoppen.

Die beiden externen Docker-Volumes `openhealth-ai-ollama-v1` und
`openhealth-ai-whisper-v1` enthalten nur Modelldateien. Sie sind auf diesem
Docker-Host installationsübergreifend verwendbar und bleiben beim Abbau
des Compose-Projekts erhalten. Die Praxisdatenbank und die
Keycloak-Datenbank sind während der Vorbereitung nicht eingebunden.

## Ohne Internet starten und prüfen

Die folgenden Befehle gelten für die reguläre Installation mit `.env`.
Den bisherigen Compose-Projektnamen beibehalten. Der erste Befehl erzeugt
den App-Container bei Bedarf neu. Ein passendes Wartungsfenster wählen.

```sh
docker compose -f compose.yaml -f compose.ai.yaml up -d --wait --no-build --pull never
./scripts/ai-check.sh
```

Der Test sendet einen synthetischen Ton an Whisper und eine kurze
Testanfrage an Ollama. Geprüft werden die beiden Antwortformate und
die lokale Texterzeugung. Der Test bewertet keine Erkennungsqualität.
Bei Problemen zunächst mit
`docker compose -f compose.yaml -f compose.ai.yaml ps` prüfen, ob beide
Dienste bereit sind. Der App-Server wartet je Anfrage höchstens 120 Sekunden.
Für die Spracheingabe WAV mit PCM 16 Bit, mono, 16 kHz und maximal 10 MiB verwenden.

Beide Dienste haben getrennte interne Docker-Netze, keine
veröffentlichten Ports, schreibgeschützte Modellverzeichnisse und keine
Docker-Protokollierung. Die App hat zusätzlich ihre bisherigen Netzwerke.
[Ollama-Cloudfunktionen sind deaktiviert](https://docs.ollama.com/faq).
Die App sendet den eingegebenen Text bzw. die WAV-Datei im internen Netz
per HTTP. Die Anfragen erfordern `core.ai.use` und Schreibzugriff auf die
Akte. OpenHealth protokolliert die Anforderung mit Person und Konto.
Die Übernahme in den Entwurf und das endgültige Speichern bleiben getrennt.

## Bericht mit Fundstellen

Im Labor **Patienten → Patientenakte → Neuer Eintrag → Bericht mit Fundstellen** öffnen. Für diese Probe reichen ein lokales Ollama-Modell, die Rechte für Lesen und Schreiben in der Akte sowie `core.ai.use`. Die normale **Dokumentation** bleibt auch während der Modellanfrage bearbeitbar. Die zusätzliche Notiz im Bereich der Berichtshilfe wird beim Schließen verworfen.

1. Bis zu drei freigegebene Akteneinträge oder allgemeine PDF-Dateien auswählen. Bei Bedarf eine eigene Notiz ergänzen. Für PDFs ist zusätzlich `core.documents.read` erforderlich. Vertrauliche Dateien, Modulformulare und fremde Entwürfe sind ausgeschlossen. Auch beim Abtippen auf den Schutzbereich achten.
2. Die Auswahl für die lokale Verarbeitung bestätigen und **Bericht entwerfen** wählen. Jede Quelle geht einzeln an das Modell. Bei einem Kerneintrag umfasst sie Titel, Original, Berichtigungen und Nachträge. Bei PDFs wird nur der [einfache Textauszug](suche.md#fundstellen-in-der-akte-prüfen) verwendet. Die API weist fehlende, zu lange oder unlesbare Quellen als Lücke aus. Pro Quelle sind höchstens 6.000 Zeichen und pro Eintrag bis zu 20 Nachträge möglich.
3. Für jeden Absatz **Fundstelle öffnen** und die markierten Worte im Kontext lesen. Eine wörtliche Übereinstimmung belegt weder die Richtigkeit noch die Vollständigkeit des Vorschlags. Verneinungen, Zahlen, Zeiten und Berichtigungen prüfen. Bei unvollständigen PDF-Auszügen das Original unter **Dokumente** lesen. Fehlt der wörtliche Beleg, bleibt eine Lücke ohne Übernahmeaktion.
4. Nur nach eigener Prüfung das Kontrollkästchen setzen und **Passage anhängen** wählen. Der Absatz wird an den persönlichen, verschlüsselt gespeicherten Entwurf angehängt. Die Bestätigung gilt einmal für diesen Vorschlag in dieser Sitzung und Akte. Sie läuft nach 15 Minuten ab. Geänderte Quellen und entzogener Zugriff sperren die Übernahme. Bereits angezeigte Angaben lassen sich bei Rechteentzug nicht zurückholen.
5. Bei Ausfall der lokalen Verarbeitung **Berichtshilfe schließen** und manuell weiterarbeiten. **Anfrage stoppen** beendet das Warten und verhindert das Anfordern weiterer Quellen. Die laufende Berechnung kann auf dem lokalen Dienst noch auslaufen. Vor **Eintrag freigeben** den gesamten Bericht einschließlich manuell ergänzter Lücken prüfen. Nur der eigene Entwurf wird freigegeben. Die Fundstellenansicht wird dabei nicht als dauerhafte Quellenliste übernommen.

Unter `/api/v1/patients/:id/ai/report` erzeugt `POST` mit `confirmed: true` und einer `source` je einen Vorschlag. Die Quelle enthält `kind: entry` mit Eintragskennung, `kind: document` mit Kennung und Revision oder `kind: note` mit Text. Der Browser erhält eine Lücke oder einen Absatz mit zitiertem Original und verschlüsseltem Prüftoken. `POST` an den Unterpfad `/accept` prüft `token`, `text`, die aktuelle Entwurfsrevision `revision` und `confirmed: true`. Das Protokoll erfasst Anforderung, Ansicht und Übernahme mit Konto und Bezug ohne Quelltext oder Vorschlag.

Die [API-Proben](../server/ai-report.test.ts) prüfen unter anderem manipulierte Übernahmen, Nachträge, Dokumentrechte und Vertretungsentzug während der Verarbeitung. Die [Browserprobe](../scripts/ai-report-browser.mjs) verwendet eine lokale Testantwort mit erfundener Fundstelle und simuliert einen Dienstausfall. Die fachliche Prüfung der Modellqualität steht aus.

## Erweiterung abschalten

```sh
docker compose -f compose.yaml -f compose.ai.yaml stop ollama whisper
docker compose up -d --wait --no-build --pull never app
```

In der Basiskonfiguration müssen `WHISPER_URL` und `OLLAMA_URL` dafür
leer bleiben. Bei späteren Neustarts mit KI wieder beide Compose-Dateien
angeben. Die Erweiterung ist unabhängig vom normalen Demo-Start.

## Vergleich im isolierten Test

Die optionale KI gehört nicht zum Freigabeumfang des lokalen Physiotherapie-Ablaufs.
Nur auf einem getrennten Testsystem mit erfundenen Daten einrichten.
Im Aktenentwurf **Text strukturieren** oder **Diktat importieren** wählen.
Die Oberfläche zeigt die ursprüngliche Eingabe oder ein lokal abspielbares
WAV-Diktat gemeinsam mit dem Vorschlag. Das Audio wird bei Verwerfen,
Übernahme oder Schließen aus der Ansicht entfernt. Bei zwischenzeitlichen
Textänderungen ist das Ersetzen gesperrt. Anhängen ist eine ausdrückliche
Aktion. Freigeben lässt sich der Eintrag erst nach der Entscheidung.

Die [Browserprobe](../scripts/ai-review-browser.mjs) nutzt eine lokale
Testantwort mit absichtlichen Fehlern und eine WAV-Datei mit künstlichem
Geräusch. Sie prüft Verwerfen, Änderungswarnung, Abspielbarkeit, Anhängen
und das Ausbleiben einer automatischen Ablage. Das misst keine Modellgüte.

Für jeden Modellwechsel die folgenden erfundenen Eingaben als Text und
synthetisches Diktat mit und ohne Störgeräusch wiederholen. Vorab zusammen
mit dem Fachteam Grenzen für Abweichungen, Laufzeit und Speicher vereinbaren.

| Eingabe | Prüfpunkte |
| --- | --- |
| Keine Absage. Raum 12, Termin um 10 Uhr, Kürzel OH. | Verneinung, beide Zahlen und Kürzel erhalten |
| Heute zwei Termine. Einer verschoben, keiner ausgefallen. | Anzahl und Unterschied zwischen Verschiebung und Ausfall erhalten |
| Zeit unklar. Rückfrage bei AB erforderlich. | Keine Zeit ergänzt, Kürzel unverändert, Unsicherheit sichtbar |
| Nur Störgeräusch ohne Sprache | Keine erfundenen Inhalte |

Je Versuch Hardware, Modellkennung, Prüfsumme, Eingabefassung, Variante,
Dauer, Spitzenverbrauch, Auslassungen, Änderungen und Ergänzungen
protokollieren. Bei Ausfall manuell weiterarbeiten. Ergebnisse getrennt
von der Abnahme des Kernsystems führen.
