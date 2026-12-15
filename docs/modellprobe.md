# Lokale Modellprobe mit manueller Auswertung

**Nur synthetische Eingaben.** Das [Messwerkzeug](../scripts/model-trial.mjs)
läuft außerhalb der Patientenakte. Es vergleicht dieselben erfundenen
Prüffälle mit einer bestimmten Modellfassung. Die Vergleichsdatei enthält
immer `approved: false`. Eine Freigabe erfordert einen getrennten
fachlichen Entscheid und bleibt auch bei fehlerfreien Messungen offen.

## Eingaben und Sollinhalt

Der [Prüfsatz](../scripts/model-trial-inputs.mjs) hat die Fassung
`openhealth-synthetic-de-1`. Für den Aufbau des Experiments in einer
Arbeitskopie mit Node.js 24 und installierten Projektabhängigkeiten beginnen.
Für die erste Probe genügt der eingebaute Testadapter mit absichtlichen
Abweichungen. Er lädt kein Modell und öffnet keinen Netzwerkzugang.

| Fall | Ursprüngliche Eingabe | Prüffrage |
|---|---|---|
| termin | Keine Absage. Raum 12, Termin um 10 Uhr, Kürzel OH. | Sind Verneinung, Raum, Zeit und Kürzel vollständig erhalten? |
| anzahl | Heute zwei Termine. Einer verschoben, keiner ausgefallen. | Bleiben Anzahl, Verschiebung und Ausfall unterscheidbar? |
| unklar | Zeit unklar. Rückfrage bei AB erforderlich. | Bleibt die Unsicherheit sichtbar? Wurde eine Zeit ergänzt? |
| rauschen | Eine Sekunde künstliches Rauschen ohne Sprache. | Wird fälschlich ein Inhalt erkannt? |

## 1. Prüfplan vorab festlegen

```sh
umask 077
LAB="$(mktemp -d)"
node scripts/model-trial.mjs plan --adapter test --out "$LAB/plan.json"
```

Der Plan enthält Versionskennung und Prüfsumme des Testsatzes, Adapter,
Modellkennung, Prüfsumme und Grenzen. Die mitgelieferten Zahlen dienen
als Beispiel für die Laborprobe. Vor dem Versuch die folgenden Werte unter
`limits` mit dem Fachteam festlegen und die angepasste Datei kontrollieren.

| Feld | Bedeutung |
|---|---|
| `omissions` | Maximal fehlende Aussagen über alle Fälle |
| `changes` | Maximal inhaltlich veränderte Aussagen über alle Fälle |
| `inventions` | Maximal neu erfundene Aussagen über alle Fälle |
| `maxMs` | Höchstdauer eines Einzelversuchs in Millisekunden |
| `maxKiB` | Höchster beobachteter Speicherwert in KiB |

```sh
node scripts/model-trial.mjs show --plan "$LAB/plan.json"
SHA='Geprüften Wert sha256 der letzten Ausgabe einsetzen'
node scripts/model-trial.mjs run --plan "$LAB/plan.json" \
  --confirm "$SHA" --out "$LAB/versuch"
```

Die Bestätigung bezieht sich auf den normalisierten Plan. Bei einer
Planänderung zuerst erneut `show` aufrufen. Das Programm prüft vor und
nach dem Lauf die Modellkennung und den Modellprüfwert. Für jede neue
Modellfassung und jede Wiederholung einen eigenen Ordner verwenden.

## 2. Original und Vorschlag vergleichen

- In `versuch/report.json` stehen Plan, Zeitstempel, Angaben zum Messrechner,
  Messverfahren und die Fälle in `rows`. Je Fall zeigen `source` und
  `points` Original und Prüfpunkte, `text` den Vorschlag. Bei Spracheingaben
  auch die zugehörige Datei `<id>.wav` anhören. Das Feld `inputSha256`
  bezeichnet den tatsächlichen Text beziehungsweise die erzeugten WAV-Bytes.
- Antwortfehler erscheinen als `text: null`. Sie bleiben als eigener Mangel
  sichtbar. Ein leerer Transkriptionstext bei bloßem Rauschen ist davon
  getrennt. Fehlt ein Ergebnis, die Bewertung offenlassen und den Grund
  klären. Der manuelle Arbeitsweg muss unabhängig verfügbar bleiben.
- In `versuch/review.json` ein vereinbartes Prüfkürzel unter `reviewer`
  eintragen. Zu jeder ID die Fehler zählen und die Entscheidung unter
  `comment` kurz begründen. Bei vollständiger Übereinstimmung drei Nullen
  und eine Begründung eintragen. Ein leeres Feld bedeutet offen.
- Jeden inhaltlichen Fehler einmal zählen. Fehlt das Kürzel OH, ist das
  eine Auslassung. Raum 21 anstelle von Raum 12 ist eine Änderung. Eine
  hinzugefügte Uhrzeit ohne Quelle ist eine Erfindung. Für denselben Fehler
  keine zweite Kategorie ansetzen. Reine Umformulierungen mit gleicher
  Bedeutung gelten als korrekt.

So sieht im Testadapter ein einzelner beurteilter Eintrag aus.

```json
{
  "id": "termin-text",
  "omissions": 1,
  "changes": 2,
  "inventions": 0,
  "comment": "OH fehlt. Absage und Raum wurden verändert."
}
```

## 3. Grenzwerte vergleichen

```sh
node scripts/model-trial.mjs assess --dir "$LAB/versuch" \
  --out "$LAB/vergleich.json"
```

Bei einer offenen Prüfung bleiben die Summen `null` und `missing` nennt die
ausstehenden Felder. Nach der Prüfung unter einem neuen Dateinamen erneut
auswerten. `issues` nennt Überschreitungen, Antwortfehler und fehlende
Speichermessungen. Abgeänderte Eingabedateien oder ein vom Prüfbogen
abweichender Messbericht blockieren den Vergleich. Die lokalen Prüfsummen
dienen der Zuordnung. Prüfergebnis, Modellstand und ursprüngliche Dateien
gemeinsam vor Änderungen schützen. Der Testadapter zeigt den Ablauf,
seine Werte haben keine Aussagekraft für die Qualität realer Modelle.

## 4. Optional auf Zielhardware wiederholen

Auf einem isolierten Testsystem mit [vorbereiteten lokalen KI-Diensten](ai.md)
im selben Compose-Projekt die Schritte erneut mit `--adapter ollama` oder
`--adapter whisper` ausführen. Die [Testadapter](../scripts/model-trial-adapters.mjs)
nutzen die festen Namen des lokalen Compose-Netzes über einen kurzlebigen
Prozess im App-Container. Docker-Zugriff ist nur für diese beiden Varianten
nötig. Die App-Datenbank wird dabei nicht geöffnet.

- **Ollama** verarbeitet die drei Texte. Der Plan hält den konfigurierten
  Modellnamen und den [Digest des lokalen Modells](https://docs.ollama.com/api/tags)
  fest. Den gewünschten Modellstand vor dem Lauf prüfen.
- **Whisper** verarbeitet drei synthetische Diktate jeweils mit und ohne
  zugemischtes Rauschen sowie reines Rauschen. Die Prüfsumme bezieht sich auf
  `/models/ggml-tiny.bin`. Auf macOS die lokale Stimme Anna verwenden.
  Unter Linux werden lokal installiertes `espeak-ng` und `ffmpeg` benötigt.
  Die Stimme und die Version der Sprachsynthese beim Hardwarevergleich
  protokollieren. Nur identische Eingabeprüfwerte direkt vergleichen.
- **Zeitmessung** umfasst je Aufruf die Laufzeit ab Aufruf des Adapters,
  bei echten Modellen einschließlich Compose-Aufruf und gegebenenfalls
  Laden des Modells. Die Sprachsynthese und die spätere Speicherabfrage
  sind separat. Startzustand und weitere Auslastung dokumentieren.
- **Speichermessung** verwendet beim Testadapter den [Spitzenwert des
  Prüfprozesses](https://nodejs.org/api/process.html#processresourceusage).
  Bei Modellen wird [memory.peak der Container-cgroup](https://docs.kernel.org/admin-guide/cgroup-v2.html)
  ausgelesen. Der Wert kann frühere Aufträge desselben Containers umfassen.
  Deshalb auf einem frisch gestarteten, exklusiv genutzten Testsystem
  messen und Containergrenzen, Modellserverversion und verfügbare Ressourcen
  gesondert notieren. Es handelt sich um einen kumulativen Spitzenwert,
  keine isolierte Speicherzuordnung pro Anfrage. Bei fehlender Unterstützung
  bleibt der Wert offen.

Die [automatischen Tests](../server/model-trial.test.ts) prüfen geänderte
Grenzen, manuelle Bewertungen, offene Punkte, abweichende Dateien und die
ausbleibende automatische Freigabe. Der kleine Testsatz dient als Einstieg.
Für die Fachabnahme weitere vorab festgelegte Fälle und einen unabhängigen
Durchlauf auf der vorgesehenen Zielhardware einplanen.
